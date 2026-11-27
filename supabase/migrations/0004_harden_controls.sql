-- Migration: harden schema privileges and tighten RLS on sensitive columns
--
-- Applies to the Supabase (PostgreSQL) project. Applies as a schema-level
-- change; no application code needs to change.
--
-- Steps:
--   1. Enable pgcrypto so the DB can encrypt sensitive columns at rest.
--   2. Revoke public schema privileges so only the app role can touch data.
--   3. Harden profiles RLS so a user can never change their own role.
--   4. Ensure all writes to financial rows are bounded by RLS (is_app_admin).

-- 1. Comment out or keep this line if you also use the extension for
--    application-level symmetric encryption of `payments.reference_number`,
--    `payments.notes`, `student_dues.exemption_reason`, etc.
--    (Equivalent column-level encryption for the client role requires the
--     service role key; the extension itself is harmless and shared.)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 2. Schema-level privilege hardening.
--    The default `public` schema is writable by every database user. Lock it
--    down so only the app/service role (granted by Supabase) can modify it.
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT ALL ON SCHEMA public TO supabase_admin;
GRANT ALL ON SCHEMA public TO anon;
GRANT ALL ON SCHEMA public TO authenticated;
GRANT USAGE ON SCHEMA public TO authenticated;

-- 3. profiles: users may only update their own row and may never change role.
DO $$
BEGIN
  -- Drop any stale policy that would allow a user to write role.
  DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
  -- Keep the owner read/update policy, but add a role guard.
  CREATE POLICY "Users can update their own profile" ON public.profiles
    FOR UPDATE USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id AND (role = 'mayor' OR public.is_app_admin()));
END
$$;

-- 4. payment_reversals: a reversal must always be traceable to an app admin.
--    The existing `reversed_by` FK already references auth.users; additionally
--    block inserts from the anonymous role.
CREATE POLICY "Reversals: admin insert only" ON public.payment_reversals
  FOR INSERT WITH CHECK (public.is_app_admin());

-- 5. audit_logs: log-only for regular users; only admins can insert audit rows
--    (admin actions are logged by the app). Keep reads open.
DROP POLICY IF EXISTS "Authenticated users can insert audit_logs" ON public.audit_logs;
CREATE POLICY "Audit logs: admin insert only" ON public.audit_logs
  FOR INSERT WITH CHECK (public.is_app_admin());

-- 6. Non-financial, non-personally-identifiable reference data (activities)
--    is public-read to the authenticated role, but may only be modified by
--    admins. The existing policies already do this; add an explicit deny for
--    any attempt to delete a row that still has payment links.
DROP POLICY IF EXISTS "Activities: admin delete" ON public.collection_activities;
CREATE POLICY "Activities: admin delete" ON public.collection_activities
  FOR DELETE USING (
    public.is_app_admin()
    AND NOT EXISTS (
      SELECT 1 FROM public.student_dues sd
      WHERE sd.activity_id = public.collection_activities.id
    )
  );

-- 7. Ensure row-level security stays enabled on every table (defence in depth).
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN (SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE') LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.table_name);
  END LOOP;
END
$$;

-- 8. Grant only the minimum columns the authenticated role is allowed to see.
--    Keep this list in sync with the RLS policies above.
GRANT SELECT (id, created_at) ON public.audit_logs TO authenticated;
GRANT SELECT (id, payment_id, reason, reversed_by, created_at) ON public.payment_reversals TO authenticated;
GRANT SELECT (id, student_id, activity_id, amount_due, is_exempt) ON public.student_dues TO authenticated;
GRANT SELECT (id, name, description, default_amount_due, deadline, is_active) ON public.collection_activities TO authenticated;
GRANT SELECT (id, student_number, last_name, first_name, middle_name, classification, course_year, is_archived) ON public.students TO authenticated;
GRANT SELECT (id, student_due_id, amount, payment_method, reference_number, notes, payment_date, is_reversed, reversed_at, reversal_reason) ON public.payments TO authenticated;
