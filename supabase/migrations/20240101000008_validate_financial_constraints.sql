-- ============================================================================
-- 20240101000008_validate_financial_constraints.sql
--
-- PROPOSAL ONLY — NOT APPLIED TO ANY DATABASE.
-- Apply after 20240101000007_single_owner_admin.sql.
--
-- Consolidates the Phase 1 integrity guarantees. These statements are
-- non-destructive and idempotent; they do not modify any application data.
-- ============================================================================

-- The strict positive-amount constraint was added NOT VALID in 0005 so legacy
-- rows could not block deployment. There are no payment rows in this project,
-- so validating it makes the guarantee active for all future writes.
ALTER TABLE public.payments VALIDATE CONSTRAINT payments_amount_positive_check;

-- Audit rows created by migrations or unauthenticated service calls must be
-- allowed to have no user. Keep the column nullable.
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

-- Historical payments may predate recorded_by; keep the column nullable while
-- new rows continue to default to auth.uid().
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'payments'
      AND column_name = 'recorded_by'
      AND is_nullable = 'NO'
  ) THEN
    ALTER TABLE public.payments ALTER COLUMN recorded_by DROP NOT NULL;
  END IF;
END
$$;
