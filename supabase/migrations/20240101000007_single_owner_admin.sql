-- ============================================================================
-- 20240101000007_single_owner_admin.sql
--
-- PROPOSAL ONLY — NOT APPLIED TO ANY DATABASE.
-- Apply after 20240101000006_restrict_authenticated_access.sql.
--
-- Single-owner enforcement at the database layer. The seed script updates one
-- existing owner and never creates a second account, but the schema itself
-- should also reject a second admin profile.
-- ============================================================================

-- At most one profile may have role = 'admin'.
CREATE UNIQUE INDEX IF NOT EXISTS profiles_one_admin_only
  ON public.profiles (role)
  WHERE role = 'admin';

-- Default activity amounts are stored as integer centavos and must never be
-- negative. Exemptions and custom dues remain independent of this default.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.table_constraints
    WHERE table_schema = 'public'
      AND table_name = 'collection_activities'
      AND constraint_type = 'CHECK'
      AND constraint_name = 'collection_activities_default_amount_check'
  ) THEN
    ALTER TABLE public.collection_activities
      ADD CONSTRAINT collection_activities_default_amount_check
      CHECK (default_amount_due >= 0);
  END IF;
END
$$;
