-- ============================================================================
-- 0007_security_hardening.sql
-- Follow-up to 0006. Additional RLS hardening — no schema changes, no data loss.
-- ============================================================================

-- 1. profiles: drop every UPDATE policy that lacks a WITH CHECK preventing
--    role changes, then revoke the role column update from authenticated/anon.
--
--    Current UPDATE policies on public.profiles:
--      • "Profiles: users update own row" (0005/0006) uses
--        WITH CHECK (auth.uid() = id AND role = 'mayor'), which already blocks
--        role changes — nothing dropped here.
--    The column-level revoke below is still required.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Profiles: users update own row" ON public.profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;

CREATE POLICY "Profiles: users update own row" ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id AND role = 'mayor');

REVOKE UPDATE (role) ON public.profiles FROM authenticated, anon;

-- 2. Replace the "authenticated read" policies with SELECT policies using
--    public.is_app_admin(). Reads are now admin-only.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Authenticated users can view students" ON public.students;
CREATE POLICY "Students: admin read" ON public.students
  FOR SELECT TO authenticated
  USING (public.is_app_admin());

DROP POLICY IF EXISTS "Authenticated users can view activities" ON public.collection_activities;
CREATE POLICY "Activities: admin read" ON public.collection_activities
  FOR SELECT TO authenticated
  USING (public.is_app_admin());

DROP POLICY IF EXISTS "Authenticated users can view student_dues" ON public.student_dues;
CREATE POLICY "Student dues: admin read" ON public.student_dues
  FOR SELECT TO authenticated
  USING (public.is_app_admin());

DROP POLICY IF EXISTS "Authenticated users can view payments" ON public.payments;
CREATE POLICY "Payments: admin read" ON public.payments
  FOR SELECT TO authenticated
  USING (public.is_app_admin());

DROP POLICY IF EXISTS "Authenticated users can view reversals" ON public.payment_reversals;
CREATE POLICY "Reversals: admin read" ON public.payment_reversals
  FOR SELECT TO authenticated
  USING (public.is_app_admin());

DROP POLICY IF EXISTS "Authenticated users can view audit_logs" ON public.audit_logs;
CREATE POLICY "Audit logs: admin read" ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.is_app_admin());

-- 3. Remove SELECT grants for authenticated on profiles beyond the user's own
--    row (the RLS policy "Profiles: users view own row" still covers the user's
--    own row).
-- ---------------------------------------------------------------------------
REVOKE SELECT ON public.profiles FROM authenticated;

-- 4. Set security_invoker = true on all three views unconditionally (no version
--    check).
-- ---------------------------------------------------------------------------
ALTER VIEW public.v_due_balances SET (security_invoker = true);
ALTER VIEW public.v_activity_progress SET (security_invoker = true);
ALTER VIEW public.v_student_totals SET (security_invoker = true);

-- 5. Revoke EXECUTE on the reverse_payment RPC from PUBLIC and anon so that
--    only the view owner (authenticated users with is_app_admin) can call it.
-- ---------------------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION public.reverse_payment(uuid, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.reverse_payment(uuid, text) FROM anon;
