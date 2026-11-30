-- ============================================================================
-- 20240101000006_restrict_authenticated_access.sql
--
-- PROPOSAL ONLY — NOT APPLIED TO ANY DATABASE.
-- Apply after 20240101000005_security_hardening.sql.
--
-- Why this is needed:
--   0002 created "authenticated read" policies on students, activities,
--   student_dues and payments, plus an authenticated payments INSERT policy.
--   0001 left "Authenticated users can view reversals" and
--   "Authenticated users can view audit_logs" in place.
--   In a single-owner application those grants let ANY authenticated user
--   read confidential student/payment data. With public signup disabled this
--   is contained today, but it is a real authorization gap.
--
-- This migration replaces those permissive policies with admin-only policies
-- using public.is_app_admin() from 0005. It does not modify any existing
-- migration and does not change data.
-- ============================================================================

-- students
DROP POLICY IF EXISTS "Authenticated users can view students" ON public.students;
DROP POLICY IF EXISTS "Students: authenticated read" ON public.students;
CREATE POLICY "Students: admin read" ON public.students
  FOR SELECT TO authenticated
  USING (public.is_app_admin());

-- collection_activities
DROP POLICY IF EXISTS "Authenticated users can view activities" ON public.collection_activities;
DROP POLICY IF EXISTS "Activities: authenticated read" ON public.collection_activities;
CREATE POLICY "Activities: admin read" ON public.collection_activities
  FOR SELECT TO authenticated
  USING (public.is_app_admin());

-- student_dues
DROP POLICY IF EXISTS "Authenticated users can view student_dues" ON public.student_dues;
DROP POLICY IF EXISTS "Student dues: authenticated read" ON public.student_dues;
CREATE POLICY "Student dues: admin read" ON public.student_dues
  FOR SELECT TO authenticated
  USING (public.is_app_admin());

-- payments: read AND insert must be admin-only
DROP POLICY IF EXISTS "Authenticated users can view payments" ON public.payments;
DROP POLICY IF EXISTS "Payments: authenticated read" ON public.payments;
CREATE POLICY "Payments: admin read" ON public.payments
  FOR SELECT TO authenticated
  USING (public.is_app_admin());

DROP POLICY IF EXISTS "Payments: authenticated insert" ON public.payments;
CREATE POLICY "Payments: admin insert" ON public.payments
  FOR INSERT TO authenticated
  WITH CHECK (public.is_app_admin());

-- payment_reversals
DROP POLICY IF EXISTS "Authenticated users can view reversals" ON public.payment_reversals;
CREATE POLICY "Reversals: admin read" ON public.payment_reversals
  FOR SELECT TO authenticated
  USING (public.is_app_admin());

-- audit_logs (column-level grants from 0005 remain intact)
DROP POLICY IF EXISTS "Authenticated users can view audit_logs" ON public.audit_logs;
CREATE POLICY "Audit logs: admin read" ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.is_app_admin());
