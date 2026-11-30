-- ============================================================================
-- 0006_security_hardening.sql
--
-- Follow-up to 0004 and 0005. Fixes the policy interactions that made the
-- previous hardening ineffective and closes the remaining privilege gaps.
--
-- Apply after:
--   20240101000000_initial_schema.sql
--   20240101000001_seed_regular_students.sql
--   20240101000002_tighten_rls_and_payment_reversal.sql
--   0004_harden_controls.sql
--   0005_security_and_views.sql
--
-- The statements are idempotent where PostgreSQL allows it.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. profiles: a non-admin may update their own row but may never change role.
--
-- 0005 created a second permissive UPDATE policy whose WITH CHECK was only
-- `auth.uid() = id`. Because permissive policies are OR-ed, it cancelled the
-- role guard from 0004. Replace it with a role-preserving policy. Admins are
-- still covered by the "admins manage all records" policy.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Profiles: users update own row" ON public.profiles;

CREATE POLICY "Profiles: users update own row" ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id AND role = 'mayor');

-- Remove the older duplicate policy as well; the two policies above are the
-- complete owner model.
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;

-- ---------------------------------------------------------------------------
-- 2. payment_reversals: drop the stale authenticated-insert policy from the
--    initial schema. Only the admin-only policy from 0004 may remain.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Authenticated users can insert reversals" ON public.payment_reversals;

-- Make sure the admin policy exists even if 0004 was partially applied.
DROP POLICY IF EXISTS "Reversals: admin insert only" ON public.payment_reversals;
CREATE POLICY "Reversals: admin insert only" ON public.payment_reversals
  FOR INSERT TO authenticated
  WITH CHECK (public.is_app_admin());

-- ---------------------------------------------------------------------------
-- 3. Helper functions: pin the search path and run with the function owner's
--    privileges where the function must bypass RLS.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_app_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE profiles.id = auth.uid()
      AND profiles.role = 'admin'
  );
$$;

REVOKE ALL ON FUNCTION public.is_app_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_app_admin() TO authenticated;

-- The audit trigger must be able to insert even when the calling user is not
-- an admin. 0004 made audit_logs INSERT admin-only, which caused ordinary
-- payment inserts to fail inside the trigger.
CREATE OR REPLACE FUNCTION public.log_audit_event()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_old_data JSONB;
  v_new_data JSONB;
  v_action TEXT;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_action := 'INSERT';
    v_new_data := to_jsonb(NEW);
  ELSIF TG_OP = 'UPDATE' THEN
    v_action := 'UPDATE';
    v_old_data := to_jsonb(OLD);
    v_new_data := to_jsonb(NEW);
  ELSIF TG_OP = 'DELETE' THEN
    v_action := 'DELETE';
    v_old_data := to_jsonb(OLD);
    v_new_data := NULL;
  END IF;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, old_data, new_data)
  VALUES (auth.uid(), v_action, TG_TABLE_NAME, COALESCE(NEW.id, OLD.id), v_old_data, v_new_data);

  RETURN COALESCE(NEW, OLD);
END;
$$;

-- Profile creation must be idempotent; retries or duplicate auth triggers must
-- not fail with a primary-key violation.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (NEW.id, NEW.email, NEW.raw_user_meta_data->>'full_name', 'mayor')
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. Schema and table privileges.
--
-- The anon role must not reach application data at all (public sign-up is
-- disabled). The authenticated role keeps the reads the SPA needs; writes are
-- still gated by RLS. CREATE on the public schema is removed.
-- ---------------------------------------------------------------------------
REVOKE ALL ON SCHEMA public FROM anon;
REVOKE ALL ON SCHEMA public FROM authenticated;
GRANT USAGE ON SCHEMA public TO authenticated;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon;

-- Read access for signed-in users.
GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- audit_logs contains full row snapshots; the app does not read it, so keep
-- the column grant narrow (0004 behaviour).
REVOKE SELECT ON public.audit_logs FROM authenticated;
GRANT SELECT (id, action, entity_type, entity_id, created_at) ON public.audit_logs TO authenticated;

-- Writes are permitted at the table level and then constrained by RLS.
GRANT INSERT, UPDATE, DELETE ON public.students TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.collection_activities TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.student_dues TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.payments TO authenticated;
GRANT INSERT ON public.payment_reversals TO authenticated;
GRANT UPDATE ON public.profiles TO authenticated;
GRANT INSERT ON public.audit_logs TO authenticated;

-- ---------------------------------------------------------------------------
-- 5. Views: make them honour the caller's RLS instead of the view owner's.
--    security_invoker is available on PostgreSQL 15+ (Supabase default).
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF current_setting('server_version_num')::int >= 150000 THEN
    ALTER VIEW public.v_due_balances SET (security_invoker = true);
    ALTER VIEW public.v_activity_progress SET (security_invoker = true);
    ALTER VIEW public.v_student_totals SET (security_invoker = true);
  END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- 6. Financial integrity: payments must be strictly positive. Existing rows
--    are not rewritten; the constraint is added NOT VALID so it applies to
--    new and updated rows without failing on legacy data.
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.payments'::regclass
      AND conname = 'payments_amount_positive_check'
  ) THEN
    ALTER TABLE public.payments
      ADD CONSTRAINT payments_amount_positive_check CHECK (amount > 0) NOT VALID;
  END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- 7. Atomic reversal RPC.
--
-- Reversing a payment used to be two client calls. This function performs the
-- payment update and the reversal audit insert in one transaction, so a
-- failure cannot leave a reversed payment without its audit record.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reverse_payment(p_payment_id UUID, p_reason TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_payment public.payments;
  v_reversal public.payment_reversals;
BEGIN
  IF NOT public.is_app_admin() THEN
    RAISE EXCEPTION 'Only an administrator can reverse payments'
      USING ERRCODE = '42501';
  END IF;

  IF p_reason IS NULL OR btrim(p_reason) = '' THEN
    RAISE EXCEPTION 'A reversal reason is required'
      USING ERRCODE = '22023';
  END IF;

  -- Lock the payment row before mutating it so that two concurrent reversals
  -- on the same payment cannot both commit. Under SECURITY INVOKER this query
  -- is authorized by the admin-only RLS policy on public.payments.
  SELECT *
  INTO v_payment
  FROM public.payments
  WHERE id = p_payment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment not found or already reversed'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_payment.is_reversed THEN
    RAISE EXCEPTION 'Payment already reversed'
      USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.payments
  SET is_reversed = true,
      reversed_at = now(),
      reversal_reason = p_reason
  WHERE id = p_payment_id
  RETURNING * INTO v_payment;

  INSERT INTO public.payment_reversals (payment_id, reason, reversed_by)
  VALUES (p_payment_id, p_reason, auth.uid())
  RETURNING * INTO v_reversal;

  RETURN jsonb_build_object(
    'payment', to_jsonb(v_payment),
    'reversal', to_jsonb(v_reversal)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reverse_payment(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reverse_payment(UUID, TEXT) TO authenticated;
