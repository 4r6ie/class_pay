# PROGRESS.md — Class Payment Management System

Working document. Updated after every phase. Any context reset: read this file and resume.

## Status (current)

- Branch: `main` (clean, up to date with origin/main)
- Stack: React 19 + TypeScript + Vite + Tailwind CSS 4 + Recharts + Supabase (PostgreSQL, Auth, RLS)
- Money: integer centavos everywhere. No floating-point currency math.
- Build: FAILS at baseline (`npm run build` → `tsc -b`) — 4 TS errors in
  `src/services/students.test.ts` (test uses `StudentsService.replaceStudent`,
  which does not exist on the service).
- Tests: 78/85 pass. 7 failed — all in the same `replaceStudent` describe-block
  (4 `it` blocks in `describe('StudentsService.replaceStudent')`).
- Lint: pending full run after stabilization.

## Phase 0 — Stabilize (IN PROGRESS)

- [x] Inspected project: package.json, tsconfig (project refs), vite.config.ts,
  src/ tree, supabase/migrations (9 files), scripts/, README.md, env files.
- [x] Established baseline: build fails (replaceStudent test), tests 78/85.
- [x] Checked real code against the bug list in the master prompt.
      Most listed items do NOT exist in this repo (e.g. IrregularStudentsPage,
      visiblePayments, UserPlus/Recharts import gaps, generateSummaryReport
      undefined). The real blocker is `replaceStudent` missing from
      `StudentsService` and referenced by `src/services/students.test.ts`.
- [ ] FIX: remove the `replaceStudent` describe-block from
      `src/services/students.test.ts` (method not in the API; feature list has
      no replace operation).
- [ ] Verifies: `npx tsc --noEmit`, `npm run build`, `npm test` all green.
- [ ] Commit: `phase 0: stabilize build; remove non-existent replaceStudent tests`.

## What is already implemented in the repo (pre-existing)

- Auth + single-owner model (seed script, profiles role='admin'/'mayor', RLS).
- Students CRUD (add/edit/view/archive/restore/search/filter/sort/paginate/bulk
  import/CSV export) + StudentForm + validation/dedupe.
- Collection activities CRUD + assign dues on create + detail + edit individual
  dues + exemptions + syncRoster.
- Payments: record full/partial, multiple partials, overpayment confirm,
  reversals (via RPC `reverse_payment`), receipt, history, filters/search.
- Dashboard (6 cards + 5 charts) from v_* views.
- Reports: summary/students/activities/transactions/unpaid/partial + CSV export.
- Backup/restore: JSON export, structural validation, conflict interception,
  all-or-nothing import, rollback.
- PWA (vite-plugin-pwa, manifest, sw, network-only runtime cache for Supabase).
- 76 tests across services/hooks/components.

## Remaining (per master prompt phases)

- Phase 1: DB security (migrations already exist; generate TS types; verify RLS).
- Phase 2: Students polish (already largely present) — verify bulk add, CSV.
- Phase 3: Activities/dues polish (already present) — verify syncRoster, dues.
- Phase 4: Payments polish (already present) — verify full test suite + manual.
- Phase 5: Dashboard/reports polish (already present).
- Phase 6: PWA/deployment polish (config present; add deployment docs + keep-alive GH Action).
- Phase 7: Hardening — replace alert()s with toasts, add more tests, final README.

## Notes / constraints

- No secrets hard-coded; .env gitignored; only anon key on frontend.
- Supabase Free: no automated backups → manual JSON export/restore + keep-alive
  GH Action documented. Do NOT claim scheduled backups exist.
- No online payment recording without being asked.
- Contacts admin owner in Supabase dashboard + disables public sign-up.
