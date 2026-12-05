-- ============================================================================
-- sql-verification.sql
--
-- READ-ONLY verification queries for the ClassPay Supabase schema.
--
-- Required permissions:
--   A read-only SQL session (Supabase SQL Editor as the project owner, or a
--   PostgreSQL role with SELECT on catalogs). This script does not INSERT,
--   UPDATE, DELETE, or change any database object.
--
-- Safety:
--   Do not run this against a production project as part of an automated job.
--   Review the output manually. A FAIL here is a finding, not an automatic
--   instruction to change the database.
--
-- What this checks:
--   1. RLS is enabled on the seven application tables.
--   2. No policy is granted to the anon or public role.
--   3. No authenticated policy is a blanket USING (true) / WITH CHECK (true)
--      policy (which would bypass the intended admin-only read model).
--   4. The three aggregate views exclude reversed payments.
--   5. payments.amount is an integer (centavos), not numeric/float.
--   6. Basic table privileges: authenticated can read profiles; anon cannot
--      read students.
--
-- It does not prove that the remote migration ledger contains these changes.
-- Reconcile the ledger separately (see README.md).
-- ============================================================================

DO $$
DECLARE
  v_bad integer;
  v_table text;
  v_view text;
BEGIN
  -- 1. RLS must be enabled on every application table.
  FOREACH v_table IN ARRAY ARRAY[
    'profiles',
    'students',
    'collection_activities',
    'student_dues',
    'payments',
    'payment_reversals',
    'audit_logs'
  ]
  LOOP
    IF to_regclass('public.' || v_table) IS NULL THEN
      RAISE EXCEPTION 'Required table is missing: public.%', v_table;
    END IF;

    SELECT COUNT(*) INTO v_bad
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = v_table
      AND c.relkind = 'r'
      AND c.relrowsecurity = FALSE;

    IF v_bad > 0 THEN
      RAISE EXCEPTION 'RLS is not enabled on public.%', v_table;
    END IF;
  END LOOP;

  RAISE NOTICE 'RLS enabled on application tables (PASS)';

  -- 2. No policy may target the anon or public role.
  SELECT COUNT(*) INTO v_bad
  FROM pg_policies
  WHERE schemaname = 'public'
    AND roles && ARRAY['public', 'anon']::name[];

  IF v_bad > 0 THEN
    RAISE EXCEPTION 'RLS hardening failed: % policy/policies granted to public or anon', v_bad;
  END IF;

  RAISE NOTICE 'No public/anon policies (PASS)';

  -- 2b. Sensitive reads must be gated by the project's admin helper. This is
  --     the check that catches the DB-004 class of regression (leftover
  --     "authenticated read" policies).
  SELECT COUNT(*) INTO v_bad
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename IN (
      'students',
      'collection_activities',
      'student_dues',
      'payments',
      'payment_reversals',
      'audit_logs'
    )
    AND cmd = 'SELECT'
    AND 'authenticated' = ANY(roles)
    AND coalesce(qual, '') NOT LIKE '%is_app_admin()%';

  IF v_bad > 0 THEN
    RAISE EXCEPTION 'RLS hardening failed: % sensitive SELECT policy/policies do not use is_app_admin()', v_bad;
  END IF;

  RAISE NOTICE 'Sensitive reads are admin-gated (PASS)';

  -- 3. Flag blanket permissive policies. A policy with no USING clause, or a
  --    literal USING (true), is open to every member of its role. Likewise for
  --    WITH CHECK on INSERT/UPDATE. Note: pg_policies.qual is text and may be
  --    formatted as "true" or "(true)".
  SELECT COUNT(*) INTO v_bad
  FROM pg_policies
  WHERE schemaname = 'public'
    AND 'authenticated' = ANY(roles)
    AND cmd IN ('SELECT', 'UPDATE', 'DELETE')
    AND lower(btrim(coalesce(qual, ''))) IN ('', 'true', '(true)');

  IF v_bad > 0 THEN
    RAISE EXCEPTION 'RLS hardening failed: % authenticated policy/policies use USING (true) or no USING clause', v_bad;
  END IF;

  SELECT COUNT(*) INTO v_bad
  FROM pg_policies
  WHERE schemaname = 'public'
    AND 'authenticated' = ANY(roles)
    AND cmd IN ('INSERT', 'UPDATE')
    AND lower(btrim(coalesce(with_check, ''))) IN ('', 'true', '(true)');

  IF v_bad > 0 THEN
    RAISE EXCEPTION 'RLS hardening failed: % authenticated policy/policies use WITH CHECK (true) or no WITH CHECK clause', v_bad;
  END IF;

  RAISE NOTICE 'No blanket authenticated policies (PASS)';

  -- 4. Views must exclude reversed payments.
  FOREACH v_view IN ARRAY ARRAY[
    'v_due_balances',
    'v_activity_progress',
    'v_student_totals'
  ]
  LOOP
    IF to_regclass('public.' || v_view) IS NULL THEN
      RAISE EXCEPTION 'Required view is missing: public.%', v_view;
    END IF;

    IF lower(pg_get_viewdef(('public.' || v_view)::regclass, true))
       NOT LIKE '%is_reversed = false%' THEN
      RAISE EXCEPTION 'View public.% does not reference is_reversed = FALSE', v_view;
    END IF;
  END LOOP;

  RAISE NOTICE 'Views exclude reversed payments (PASS)';

  -- 5. Amounts must be whole-number integers (centavos).
  SELECT COUNT(*) INTO v_bad
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'payments'
    AND column_name = 'amount'
    AND data_type <> 'integer';

  IF v_bad > 0 THEN
    RAISE EXCEPTION 'payments.amount is not an integer (centavos)';
  END IF;

  RAISE NOTICE 'Amounts are integers (centavos) (PASS)';

  -- 6. Basic privilege sanity checks. These are catalog checks only; they do
  --    not attempt a read as the anon/authenticated role.
  IF NOT has_table_privilege('authenticated', 'public.profiles', 'SELECT') THEN
    RAISE EXCEPTION 'authenticated lacks SELECT on public.profiles; profile reads will fail';
  END IF;

  IF has_table_privilege('anon', 'public.students', 'SELECT') THEN
    RAISE EXCEPTION 'anon unexpectedly has SELECT on public.students';
  END IF;

  RAISE NOTICE 'Basic table privileges look correct (PASS)';
  RAISE NOTICE 'ALL VERIFICATIONS PASSED';
END
$$;
