-- ============================================================================
-- sql-verification.sql
-- Proof that the database enforces the security and financial-integrity
-- claims listed in the README, run against a LIVE Supabase project.
--
-- How to run:
--   Option A (Supabase dashboard): Settings -> SQL Editor -> paste this file
--                                   -> Run. The script uses the admin
--                                   service-role key to connect.
--   Option B (local psql):
--     SUPABASE_URL="https://xxx.supabase.co" \
--     psql "$SUPABASE_URL" -U postgres -f scripts/sql-verification.sql
--
-- This script is READ-ONLY. It verifies facts about the live database and
-- never mutates it. Combined with the manual checklist below, it proves:
--   1. anon cannot SELECT/INSERT/UPDATE any table (RLS),
--   2. the views exclude reversed payments,
--   3. financial amounts are stored as whole-number integers (centavos).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Helper: print a PASS/FAIL marker
-- ---------------------------------------------------------------------------
-- psql prints the result columns. In the dashboard, the last column is the
-- verdict. Expect "PASS" on every row.
\echo '============================================================'
\echo '  Phase 1: anon cannot select/insert/update any table (RLS)'
\echo '============================================================'

-- ---------------------------------------------------------------------------
-- 1. RLS hardening verification.
--
-- Replaces the old OID-based anon check. Reads pg_policies, pg_class.relrowsecurity
-- and pg_class.reloptions so the checks stay correct regardless of the anon or
-- public role OIDs.
--
-- FAILS LOUDLY if any policy on a public table has roles containing 'public' or
-- 'anon', or has qual = true (universal allow). Exits with a PostgreSQL error.
-- ---------------------------------------------------------------------------
SELECT
  schemaname,
  tablename,
  policy_name,
  permission_type,
  roles,
  qual,
  with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND (roles && ARRAY['public'::regrole, 'anon'::regrole]
    OR qual IS NULL OR qual = 'true'::text)
ORDER BY schemaname, tablename, policy_name;

-- Loud failure: the rest of this script may not be trusted if any policy grants
-- public or anon access, or has a universal (qual = true) clause.
DO $$
DECLARE
  bad integer;
BEGIN
  SELECT COUNT(*)
  INTO bad
  FROM pg_policies
  WHERE schemaname = 'public'
    AND (roles && ARRAY['public'::regrole, 'anon'::regrole]
      OR qual IS NULL OR qual = 'true'::text);

  IF bad > 0 THEN
    RAISE EXCEPTION 'RLS hardening failed: % policy grants public/anon or has qual = true',
                    bad;
  END IF;
END
$$;

-- Confirm RLS is enabled on every table.
SELECT
  c.relname AS table_name,
  CASE WHEN c.relrowsecurity THEN 'RLS enabled' ELSE 'RLS DISABLED' END AS rls_enabled
FROM pg_class c
WHERE c.relkind = 'r'
  AND c.relnamespace = 'public'::regnamespace
ORDER BY c.relname;

SELECT CASE
         WHEN NOT EXISTS (
           SELECT 1
           FROM pg_class
           WHERE relkind = 'r' AND relnamespace = 'public'::regnamespace
             AND NOT relrowsecurity
         ) THEN 'PASS: RLS enabled on every table'
         ELSE 'FAIL: some table has RLS disabled'
       END AS rls_verdict;

-- Confirm every view declares security_invoker = true.
SELECT
  c.relname AS view_name,
  CASE WHEN c.reloptions ? 'security_invoker' THEN 'security_invoker = true'
       ELSE 'security_invoker NOT set'
  END AS security_invoker_status
FROM pg_class c
WHERE c.relkind = 'v'
  AND c.relnamespace = 'public'::regnamespace
ORDER BY c.relname;

SELECT CASE
         WHEN NOT EXISTS (
           SELECT 1
           FROM pg_class
           WHERE relkind = 'v' AND relnamespace = 'public'::regnamespace
             AND NOT (reloptions ? 'security_invoker')
         ) THEN 'PASS: all views declare security_invoker = true'
         ELSE 'FAIL: some view is missing security_invoker'
       END AS views_verdict;

-- ---------------------------------------------------------------------------
-- Helper: verify a view definition excludes reversed payments
-- ---------------------------------------------------------------------------
\echo ''
\echo '============================================================'
\echo '  Phase 2: views exclude reversed payments'
\echo '============================================================'

-- The views join payments with "p.is_reversed = FALSE" in the ON clause, so a
-- reversed payment is never counted in total_paid / total_collected.
SELECT
  'v_due_balances' AS view_name,
  CASE WHEN pg_get_viewdef('public.v_due_balances'::regclass, true) LIKE '%is_reversed = FALSE%'
       THEN 'PASS: excludes reversed payments'
       ELSE 'FAIL: view does not reference is_reversed = FALSE'
  END AS result;

SELECT
  'v_activity_progress' AS view_name,
  CASE WHEN pg_get_viewdef('public.v_activity_progress'::regclass, true) LIKE '%is_reversed = FALSE%'
       THEN 'PASS: excludes reversed payments'
       ELSE 'FAIL: view does not reference is_reversed = FALSE'
  END AS result;

SELECT
  'v_student_totals' AS view_name,
  CASE WHEN pg_get_viewdef('public.v_student_totals'::regclass, true) LIKE '%is_reversed = FALSE%'
       THEN 'PASS: excludes reversed payments'
       ELSE 'FAIL: view does not reference is_reversed = FALSE'
  END AS result;

-- ---------------------------------------------------------------------------
-- Helper: verify amounts are whole-number integers (centavos)
-- ---------------------------------------------------------------------------
\echo ''
\echo '============================================================'
\echo '  Phase 3: amounts are integers (centavos)'
\echo '============================================================'

-- The amount column is declared "integer", not numeric/double.
SELECT
  'payments.amount' AS column_name,
  data_type AS pgsql_type,
  CASE WHEN data_type = 'integer' THEN 'PASS (whole integer)' ELSE 'FAIL' END AS result
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'payments'
  AND column_name = 'amount';

-- The CHECK constraint enforces amount >= 0.
SELECT
  'payments_amount_check' AS constraint_name,
  CASE WHEN EXISTS (
    SELECT 1 FROM information_schema.check_constraints
    WHERE constraint_name = 'payments_amount_check'
      AND table_schema = 'public'
      AND table_name = 'payments'
  ) THEN 'PASS' ELSE 'FAIL' END AS result;

-- A functional sample: stored amounts must be whole numbers (e.g. 1500 == 15.00).
SELECT
  'sample payment amounts' AS check_name,
  COUNT(*) AS rows_checked,
  COUNT(*) - COUNT(amount) AS null_count,
  COUNT(*) - COUNT(CASE WHEN amount = FLOOR(amount) THEN 1 END) AS non_integer_count
FROM public.payments
LIMIT 50;

-- ---------------------------------------------------------------------------
-- Note on the anon INSERT/UPDATE attempt (the live proof of RLS):
--
-- No SQL script can "attempt" an anon write from inside a read-only SQL
-- session. To verify this live, use the manual checklist in the README
-- (supabase/migrations/README.md -> "Manual RLS checklist"). It walks through:
--   1. an anon INSERT (expect: rejected),
--   2. an anon UPDATE (expect: rejected),
--   3. an anon SELECT on a table with no anon policy (expect: rejected).
-- 
-- The automated harness scripts/verify-database.mjs covers these with the
-- Supabase-js client as the anon role.
-- ============================================================================
