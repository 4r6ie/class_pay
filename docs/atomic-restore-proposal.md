# Atomic Restore Proposal — **NOT APPLIED**

Status: **proposal only. No migration, RPC, or remote database change has been applied.**
Do not run this against any Supabase project without a verified backup, an
isolated restore test, and explicit approval.

## Why this exists

`src/services/backup.ts` restores a JSON backup with sequential PostgREST
requests. A browser client cannot open a PostgreSQL transaction spanning those
requests. The current implementation:

1. validates the payload,
2. checks for duplicate/orphan records,
3. aborts if any incoming id already exists in the database,
4. upserts tables in dependency order, and
5. on failure deletes the rows it inserted and re-upserts any captured
   pre-import snapshot rows.

Step 5 is **compensation**, not atomicity. A network failure, process crash, or
permission error during rollback can still leave partial data.

## Proposed server-side function (not applied)

The following sketch would move the whole restore into one PostgreSQL function
so that a single transaction either commits or rolls back. It is intentionally
kept here as a proposal because applying it requires a migration and remote
database access, both of which are out of scope for this repository-only pass.

```sql
-- NOT APPLIED — proposal only.
-- Suggested name and shape; review SECURITY DEFINER, search_path, grants,
-- RLS implications, and idempotency before considering a migration.
create or replace function public.restore_backup(payload jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_counts jsonb;
begin
  -- Caller must be allowed to write every table below. SECURITY INVOKER keeps
  -- PostgreSQL RLS in force; do not switch to SECURITY DEFINER without an
  -- explicit review.
  if not public.is_app_admin() then
    raise exception 'restore_backup: admin required';
  end if;

  insert into public.students
  select * from jsonb_populate_recordset(null::public.students, payload->'students')
  on conflict (id) do update set
    student_number = excluded.student_number,
    last_name = excluded.last_name,
    first_name = excluded.first_name,
    middle_name = excluded.middle_name,
    classification = excluded.classification,
    course_year = excluded.course_year,
    notes = excluded.notes,
    is_archived = excluded.is_archived,
    updated_at = now();

  -- ... repeat for collection_activities, student_dues, payments,
  --     payment_reversals in dependency order ...

  select jsonb_build_object(
    'students', jsonb_array_length(coalesce(payload->'students', '[]'::jsonb)),
    'activities', jsonb_array_length(coalesce(payload->'activities', '[]'::jsonb)),
    'student_dues', jsonb_array_length(coalesce(payload->'student_dues', '[]'::jsonb)),
    'payments', jsonb_array_length(coalesce(payload->'payments', '[]'::jsonb)),
    'reversals', jsonb_array_length(coalesce(payload->'reversals', '[]'::jsonb))
  ) into v_counts;

  return v_counts;
end;
$$;

-- NOT APPLIED — proposal only.
-- revoke execute on function public.restore_backup(jsonb) from public, anon;
-- grant execute on function public.restore_backup(jsonb) to authenticated;
```

## Preconditions before any future application

- Resolve DB-001 through DB-006 and reconcile the migration ledger.
- Confirm `public.is_app_admin()` exists and matches the deployed policy model.
- Decide whether restore is merge-only or allowed to overwrite existing rows.
- Run the function against an isolated database restored from a verified backup.
- Verify counts, totals, reversals, and RLS behavior after the restore.
- Keep `scripts/verify-database.mjs` as a read-only post-restore check.
