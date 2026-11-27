-- Migration: harden RLS on financial/master tables and support payment reversals
--
-- Access model:
-- - any authenticated user: read master/financial data; insert payments (mayor can record payments)
-- - admin role (public.profiles.role = 'admin'): full write access on students,
--   collection_activities, student_dues and payments
-- - mayor role: read-only everywhere, plus payment inserts

-- 1. Add reversal marker columns to payments
ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS is_reversed BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS reversed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS reversal_reason TEXT;

CREATE INDEX IF NOT EXISTS idx_payments_is_reversed ON public.payments(is_reversed);

-- 2. Helper: true only when the caller's profile has role 'admin'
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

-- 3. students: authenticated read, admin write only
DROP POLICY IF EXISTS "Authenticated users can view students" ON public.students;
DROP POLICY IF EXISTS "Authenticated users can insert students" ON public.students;
DROP POLICY IF EXISTS "Authenticated users can update students" ON public.students;
DROP POLICY IF EXISTS "Authenticated users can delete students" ON public.students;

CREATE POLICY "Students: authenticated read" ON public.students
  FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY "Students: admin insert" ON public.students
  FOR INSERT WITH CHECK (public.is_app_admin());

CREATE POLICY "Students: admin update" ON public.students
  FOR UPDATE USING (public.is_app_admin());

CREATE POLICY "Students: admin delete" ON public.students
  FOR DELETE USING (public.is_app_admin());

-- 4. collection_activities: authenticated read, admin write only
DROP POLICY IF EXISTS "Authenticated users can view activities" ON public.collection_activities;
DROP POLICY IF EXISTS "Authenticated users can insert activities" ON public.collection_activities;
DROP POLICY IF EXISTS "Authenticated users can update activities" ON public.collection_activities;
DROP POLICY IF EXISTS "Authenticated users can delete activities" ON public.collection_activities;

CREATE POLICY "Activities: authenticated read" ON public.collection_activities
  FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY "Activities: admin insert" ON public.collection_activities
  FOR INSERT WITH CHECK (public.is_app_admin());

CREATE POLICY "Activities: admin update" ON public.collection_activities
  FOR UPDATE USING (public.is_app_admin());

CREATE POLICY "Activities: admin delete" ON public.collection_activities
  FOR DELETE USING (public.is_app_admin());

-- 5. student_dues: authenticated read, admin write only
DROP POLICY IF EXISTS "Authenticated users can view student_dues" ON public.student_dues;
DROP POLICY IF EXISTS "Authenticated users can insert student_dues" ON public.student_dues;
DROP POLICY IF EXISTS "Authenticated users can update student_dues" ON public.student_dues;
DROP POLICY IF EXISTS "Authenticated users can delete student_dues" ON public.student_dues;

CREATE POLICY "Student dues: authenticated read" ON public.student_dues
  FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY "Student dues: admin insert" ON public.student_dues
  FOR INSERT WITH CHECK (public.is_app_admin());

CREATE POLICY "Student dues: admin update" ON public.student_dues
  FOR UPDATE USING (public.is_app_admin());

CREATE POLICY "Student dues: admin delete" ON public.student_dues
  FOR DELETE USING (public.is_app_admin());

-- 6. payments: authenticated read + insert, admin update/delete only
--    (mayor keeps read-only access plus the ability to record new payments)
DROP POLICY IF EXISTS "Authenticated users can view payments" ON public.payments;
DROP POLICY IF EXISTS "Authenticated users can insert payments" ON public.payments;
DROP POLICY IF EXISTS "Authenticated users can update payments" ON public.payments;
DROP POLICY IF EXISTS "Authenticated users can delete payments" ON public.payments;

CREATE POLICY "Payments: authenticated read" ON public.payments
  FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY "Payments: authenticated insert" ON public.payments
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Payments: admin update" ON public.payments
  FOR UPDATE USING (public.is_app_admin());

CREATE POLICY "Payments: admin delete" ON public.payments
  FOR DELETE USING (public.is_app_admin());

-- 7. payment_reversals and audit_logs keep their existing policies
--    (authenticated users can view and insert audit trail records).
--    profiles keeps owner read/update policies.