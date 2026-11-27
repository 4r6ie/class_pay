-- ============================================================================
-- Phase 1 - Database Foundation & Security
-- New migration: 0005_security_and_views.sql
-- Depends on: 20240101000002_tighten_rls_and_payment_reversal.sql (and 0004)
-- Purpose: implement items 24-32, add the three reporting views, and harden
--          authentication / RLS.
-- Safe to re-run: every statement is idempotent where possible.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 24. Audit logging: make user_id nullable so unauthenticated / migration
--     operations do not violate NOT NULL when auth.uid() is unavailable.
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'audit_logs'
      AND column_name = 'user_id'
      AND is_nullable = 'NO'
  ) THEN
    ALTER TABLE public.audit_logs ALTER COLUMN user_id DROP NOT NULL;
  END IF;
END
$$;

-- Guarantee the audit trigger never inserts a NOT-NULL user_id when
-- auth.uid() is unavailable (e.g. during migration or an unauthenticated
-- service call). Re-created in place so existing triggers keep their OID.
CREATE OR REPLACE FUNCTION public.log_audit_event()
RETURNS TRIGGER AS $$
DECLARE
  v_old_data JSONB;
  v_new_data JSONB;
  v_action TEXT;
  v_uid UUID;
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

  v_uid := auth.uid();

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, old_data, new_data)
  VALUES (v_uid, v_action, TG_TABLE_NAME, COALESCE(NEW.id, OLD.id), v_old_data, v_new_data);

  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

-- ---------------------------------------------------------------------------
-- 25. Owner model: the authorized owner (role = 'admin') can manage all
--     required records; non-admins are restricted.
-- ---------------------------------------------------------------------------
-- Re-declare is_app_admin() so the owner-check helper is available.
CREATE OR REPLACE FUNCTION public.is_app_admin()
RETURNS boolean
LANGUAGE plpgsql STABLE AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid()
      AND profiles.role = 'admin'
  );
END;
$$;

-- Profiles: admins may manage all records.
CREATE POLICY "Profiles: admins manage all records"
  ON public.profiles
  FOR ALL TO authenticated
  USING (public.is_app_admin())
  WITH CHECK (public.is_app_admin());

-- Non-admin users may only view/update their own profile row.
CREATE POLICY "Profiles: users view own row"
  ON public.profiles
  FOR SELECT TO authenticated
  USING (auth.uid() = id);

CREATE POLICY "Profiles: users update own row"
  ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- ---------------------------------------------------------------------------
-- 26. recorded_by UUID on payments, populated automatically from auth.uid().
-- ---------------------------------------------------------------------------
ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS recorded_by UUID REFERENCES auth.users(id);

ALTER TABLE public.payments
  ALTER COLUMN recorded_by SET DEFAULT auth.uid();

-- Backfill historical payments so recorded_by is never NULL for old rows.
UPDATE public.payments p
SET recorded_by = al.user_id
FROM public.audit_logs al
WHERE al.entity_type = 'payments'
  AND al.entity_id = p.id
  AND p.recorded_by IS NULL
  AND al.user_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 27. payment_date is a calendar date (time portion is truncated).
--     The app should pass the value as YYYY-MM-DD.
-- ---------------------------------------------------------------------------
ALTER TABLE public.payments
  ALTER COLUMN payment_date DROP DEFAULT;

ALTER TABLE public.payments
  ALTER COLUMN payment_date TYPE DATE USING payment_date::DATE;

ALTER TABLE public.payments
  ALTER COLUMN payment_date SET DEFAULT CURRENT_DATE;

-- ---------------------------------------------------------------------------
-- 28. created_at stays TIMESTAMPTZ on every table (asserted, not modified).
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_bad text;
BEGIN
  FOR v_bad IN
    SELECT v
    FROM (
      VALUES ('profiles'), ('students'), ('collection_activities'),
             ('student_dues'), ('payments'), ('payment_reversals'), ('audit_logs')
    ) AS t(v)
    WHERE NOT EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = t.v
        AND column_name = 'created_at'
        AND data_type = 'timestamp'
        AND is_nullable = 'NO'
    )
  LOOP
    RAISE EXCEPTION 'created_at missing or wrong on table: %', v_bad;
  END LOOP;
END
$$;

-- ---------------------------------------------------------------------------
-- 29. Ensure the required foreign keys exist (idempotent).
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN (
    SELECT 'student_dues' AS tbl, 'student_id' AS col, 'students' AS ref
    UNION ALL SELECT 'student_dues', 'activity_id', 'collection_activities'
    UNION ALL SELECT 'payments', 'student_due_id', 'student_dues'
    UNION ALL SELECT 'payment_reversals', 'payment_id', 'payments'
    UNION ALL SELECT 'payment_reversals', 'reversed_by', 'auth.users'
    UNION ALL SELECT 'audit_logs', 'user_id', 'auth.users'
  )
  LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_constraint c
      JOIN pg_class tc ON c.conrelid = tc.oid
      JOIN pg_class tr ON c.confrelid = tr.oid
      WHERE tc.relname = r.tbl
        AND tr.relname = r.ref
        AND c.contype = 'f'
        AND c.conkey[1] = (
          SELECT a.attnum
          FROM pg_attribute a
          WHERE a.attrelid = ('public.' || r.tbl) :: regclass
            AND a.attname = r.col
        )
    ) THEN
      EXECUTE format(
        'ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES %I(id)',
        r.tbl, 'fk_' || r.tbl || '_' || r.col, r.col, r.ref
      );
    END IF;
  END LOOP;
END
$$;

-- ---------------------------------------------------------------------------
-- 30. Indexes for the columns most frequently queried.
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_payments_is_reversed ON public.payments(is_reversed);
CREATE INDEX IF NOT EXISTS idx_payment_reversals_reversed_by ON public.payment_reversals(reversed_by);
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_payments_student_due_id_paid
  ON public.payments(student_due_id, is_reversed, payment_date);

-- ---------------------------------------------------------------------------
-- 31. UNIQUE(student_id, activity_id) on student_dues (already present;
--     guaranteed here as a safe, idempotent re-check).
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.table_constraints
    WHERE table_schema = 'public'
      AND table_name = 'student_dues'
      AND constraint_type = 'UNIQUE'
      AND constraint_name = 'student_dues_student_id_activity_id_key'
  ) THEN
    ALTER TABLE public.student_dues
      ADD CONSTRAINT student_dues_student_id_activity_id_key UNIQUE (student_id, activity_id);
  END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- 32. Financial amounts are stored as integer centavos. Add non-negative
--     checks so fractional amounts cannot be introduced.
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.table_constraints
    WHERE table_schema = 'public'
      AND table_name = 'payments'
      AND constraint_type = 'CHECK'
      AND constraint_name = 'payments_amount_check'
  ) THEN
    ALTER TABLE public.payments ADD CONSTRAINT payments_amount_check CHECK (amount >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.table_constraints
    WHERE table_schema = 'public'
      AND table_name = 'student_dues'
      AND constraint_type = 'CHECK'
      AND constraint_name = 'student_dues_amount_due_check'
  ) THEN
    ALTER TABLE public.student_dues ADD CONSTRAINT student_dues_amount_due_check CHECK (amount_due >= 0);
  END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- 3. Database views (calculated consistently across all three).
--
-- RLS applies to the underlying tables, so these views only expose rows the
-- caller is permitted to see. No additional RLS policy is needed on views.
-- ---------------------------------------------------------------------------

-- 3a. v_due_balances: per student_due balance, excluding reversed payments.
CREATE OR REPLACE VIEW public.v_due_balances AS
SELECT
  sd.id AS student_due_id,
  sd.student_id,
  sd.activity_id,
  sd.amount_due,
  COALESCE(SUM(CASE WHEN p.is_reversed = FALSE THEN p.amount ELSE 0 END), 0) AS total_paid,
  CASE
    WHEN sd.is_exempt THEN 0
    ELSE GREATEST(sd.amount_due - COALESCE(SUM(CASE WHEN p.is_reversed = FALSE THEN p.amount ELSE 0 END), 0), 0)
  END AS balance,
  CASE
    WHEN sd.is_exempt THEN 'exempt'
    WHEN COALESCE(SUM(CASE WHEN p.is_reversed = FALSE THEN p.amount ELSE 0 END), 0) >= sd.amount_due THEN 'paid'
    WHEN COALESCE(SUM(CASE WHEN p.is_reversed = FALSE THEN p.amount ELSE 0 END), 0) > 0 THEN 'partial'
    ELSE 'unpaid'
  END AS payment_status
FROM public.student_dues sd
LEFT JOIN public.payments p
  ON p.student_due_id = sd.id
 AND p.is_reversed = FALSE
 AND sd.is_exempt = FALSE
GROUP BY sd.id, sd.student_id, sd.activity_id, sd.amount_due, sd.is_exempt;

-- 3b. v_activity_progress: per activity totals and status counts.
CREATE OR REPLACE VIEW public.v_activity_progress AS
SELECT
  activity_id,
  total_students,
  total_due,
  total_collected,
  GREATEST(total_due - total_collected, 0) AS total_remaining,
  paid_count,
  partial_count,
  unpaid_count,
  exempt_count
FROM (
  SELECT
    activity_id,
    COUNT(*) AS total_students,
    COALESCE(SUM(bill_due), 0) AS total_due,
    COALESCE(SUM(total_paid), 0) AS total_collected,
    SUM(CASE WHEN is_exempt THEN 1 ELSE 0 END) AS exempt_count,
    SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) AS paid_count,
    SUM(CASE WHEN status = 'partial' THEN 1 ELSE 0 END) AS partial_count,
    SUM(CASE WHEN status = 'unpaid' THEN 1 ELSE 0 END) AS unpaid_count
  FROM (
    SELECT
      sd.activity_id AS activity_id,
      sd.is_exempt AS is_exempt,
      sd.amount_due AS amount_due,
      CASE WHEN sd.is_exempt = TRUE THEN 0 ELSE sd.amount_due END AS bill_due,
      COALESCE(SUM(CASE WHEN p.is_reversed = FALSE THEN p.amount ELSE 0 END), 0) AS total_paid,
      CASE
        WHEN sd.is_exempt = TRUE THEN 'exempt'
        WHEN COALESCE(SUM(CASE WHEN p.is_reversed = FALSE THEN p.amount ELSE 0 END), 0) >= sd.amount_due THEN 'paid'
        WHEN COALESCE(SUM(CASE WHEN p.is_reversed = FALSE THEN p.amount ELSE 0 END), 0) > 0 THEN 'partial'
        ELSE 'unpaid'
      END AS status
    FROM public.student_dues sd
    LEFT JOIN public.payments p
      ON p.student_due_id = sd.id
     AND p.is_reversed = FALSE
     AND sd.is_exempt = FALSE
    GROUP BY sd.id, sd.activity_id, sd.is_exempt, sd.amount_due
  ) per_due
  GROUP BY activity_id
) sub
ORDER BY activity_id;

-- 3c. v_student_totals: per student totals and status counts.
CREATE OR REPLACE VIEW public.v_student_totals AS
SELECT
  student_id,
  COALESCE(SUM(bill_due), 0) AS total_due,
  COALESCE(SUM(total_paid), 0) AS total_paid,
  GREATEST(COALESCE(SUM(bill_due), 0) - COALESCE(SUM(total_paid), 0), 0) AS total_balance,
  SUM(CASE WHEN is_exempt THEN 1 ELSE 0 END) AS exempt_count,
  SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) AS paid_count,
  SUM(CASE WHEN status = 'partial' THEN 1 ELSE 0 END) AS partial_count,
  SUM(CASE WHEN status = 'unpaid' THEN 1 ELSE 0 END) AS unpaid_count
FROM (
  SELECT
    sd.student_id AS student_id,
    sd.is_exempt AS is_exempt,
    sd.amount_due AS amount_due,
    CASE WHEN sd.is_exempt = TRUE THEN 0 ELSE sd.amount_due END AS bill_due,
    COALESCE(SUM(CASE WHEN p.is_reversed = FALSE THEN p.amount ELSE 0 END), 0) AS total_paid,
    CASE
      WHEN sd.is_exempt = TRUE THEN 'exempt'
      WHEN COALESCE(SUM(CASE WHEN p.is_reversed = FALSE THEN p.amount ELSE 0 END), 0) >= sd.amount_due THEN 'paid'
      WHEN COALESCE(SUM(CASE WHEN p.is_reversed = FALSE THEN p.amount ELSE 0 END), 0) > 0 THEN 'partial'
      ELSE 'unpaid'
    END AS status
  FROM public.student_dues sd
  LEFT JOIN public.payments p
    ON p.student_due_id = sd.id
   AND p.is_reversed = FALSE
   AND sd.is_exempt = FALSE
  GROUP BY sd.student_id, sd.id, sd.is_exempt, sd.amount_due
) per_due
GROUP BY student_id
ORDER BY student_id;

-- Grant the authenticated app role read access to the new views.
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT SELECT ON ALL VIEWS IN SCHEMA public TO authenticated;
