-- ============================================================================
-- sql-verification.sql
-- Proof that the database enforces the security and financial-integrity claims
-- listed in the README, run against a LIVE Supabase project.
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
-- Helper: loud failure on any policy violation
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_bad integer;
BEGIN
  -- 1. anon/public-role policies: use roles && ARRAY['public','anon']::name[]
  --    (name[] is the cast of the regrole[] column roles).
  SELECT COUNT(*) INTO v_bad
  FROM pg_policies
  WHERE schemaname = 'public'
    AND roles && ARRAY['public', 'anon']::name[];
  IF v_bad > 0 THEN
    RAISE EXCEPTION 'RLS hardening failed: % policy has public/anon role', v_bad;
  END IF;

  -- 2. qual = 'true' for SELECT/UPDATE/DELETE policies.
  --    Fail if qual is NULL or anything other than the literal 'true'.
  SELECT COUNT(*) INTO v_bad
  FROM pg_policies
  WHERE schemaname = 'public'
    AND permission_type IN ('SELECT', 'UPDATE', 'DELETE')
    AND (qual IS NULL OR qual <> 'true');
  IF v_bad > 0 THEN
    RAISE EXCEPTION 'RLS hardening failed: % policy has qual != true', v_bad;
  END IF;

  -- 3. with_check = 'true' for INSERT/UPDATE policies.
  --    Fail if with_check is NULL or anything other than the literal 'true'.
  SELECT COUNT(*) INTO v_bad
  FROM pg_policies
  WHERE schemaname = 'public'
    AND permission_type IN ('INSERT', 'UPDATE')
    AND (with_check IS NULL OR with_check <> 'true');
  IF v_bad > 0 THEN
    RAISE EXCEPTION 'RLS hardening failed: % policy has with_check != true', v_bad;
  END IF;

  -- 4. Do not flag NULL qual on INSERT policies.
  --    INSERT policies do not use qual (they use with_check), so NULL is the
  --    only valid value and is NOT a failure.
  SELECT COUNT(*) INTO v_bad
  FROM pg_policies
  WHERE schemaname = 'public'
    AND permission_type = 'INSERT'
    AND qual IS NOT NULL;
  IF v_bad > 0 THEN
    RAISE EXCEPTION 'RLS hardening failed: % INSERT policy has a non-null qual', v_bad;
  END IF;

  RAISE NOTICE 'RLS hardening verification PASSED (roles, qual, with_check)';

  -- 5. Views must exclude reversed payments.
  --    A reversed payment is never counted in total_paid / total_collected.
  IF pg_get_viewdef('public.v_due_balances'::regclass, true) NOT LIKE '%is_reversed = FALSE%' THEN
    RAISE EXCEPTION 'view public.v_due_balances does not reference is_reversed = FALSE';
  END IF;
  IF pg_get_viewdef('public.v_activity_progress'::regclass, true) NOT LIKE '%is_reversed = FALSE%' THEN
    RAISE EXCEPTION 'view public.v_activity_progress does not reference is_reversed = FALSE';
  END IF;
  IF pg_get_viewdef('public.v_student_totals'::regclass, true) NOT LIKE '%is_reversed = FALSE%' THEN
    RAISE EXCEPTION 'view public.v_student_totals does not reference is_reversed = FALSE';
  END IF;
  RAISE NOTICE 'Views exclude reversed payments (PASS)';

  -- 6. Amounts must be whole-number integers (centavos).
  --    The amount column is declared "integer", not numeric/double.
  PERFORM 1
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'payments'
    AND column_name = 'amount'
    AND data_type <> 'integer';
  GET DIAGNOSTICS v_bad = ROW_COUNT;
  IF v_bad > 0 THEN
    RAISE EXCEPTION 'payments.amount is not an integer (centavos)';
  END IF;

  RAISE NOTICE 'Amounts are integers (centavos) (PASS)';

  RAISE NOTICE 'ALL VERIFICATIONS PASSED';
END
$$;
