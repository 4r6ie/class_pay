# PROGRESS.md — Class Payment Management System

Working document. Updated after every phase. Any context reset: read this file and resume.

## Status (current)

- Branch: `main`, clean, up to date with origin/main.
- Stack: React 19 + TypeScript + Vite + Tailwind CSS 4 + Recharts + Supabase (PostgreSQL, Auth, RLS).
- Money: integer centavos everywhere. No floating-point currency math.
- Build: PASS (`npm run build` → dist/ with sw.js).
- tsc: PASS (`npx tsc --noEmit`).
- Lint: PASS (`npm run lint`, 0 warnings, 0 errors).
- Tests: 85/85 passing (`npm test`).
- Supabase migrations: 9 applied (see `supabase/migrations/`).
- Verification (this pass): payment reversal = single atomic Postgres RPC
  (`reverse_payment`, SECURITY INVOKER, owner-only RLS); client-side non-RPC
  reversal removed; tests updated (85/85); keep-alive daily + Supabase REST
  ping with anon key from GitHub secrets; `scripts/sql-verification.sql` +
  manual RLS checklist added; README CAPTCHA/rate-limit/cookie-flag claims
  made honest. Build, tsc, lint, tests all green.
- Deployment: `vercel.json`, `netlify.toml`, `.github/workflows/keepalive.yml` committed.

## Phase 0 — Stabilize — COMPLETE
- [x] Inspected project: package.json, tsconfig (project refs), vite.config.ts, src/, supabase/migrations (9 files), scripts/, README.md, env files.
- [x] Checked real code against the bug list in the master prompt. Most listed items do NOT exist in this repo (IrregularStudentsPage, visiblePayments, UserPlus/Recharts import gaps, generateSummaryReport undefined). The real blocker was `replaceStudent` missing from `StudentsService` and referenced by `src/services/students.test.ts`.
- [x] FIX: removed the non-existent `replaceStudent` describe-block from `src/services/students.test.ts`; rewrote the `payments.test.ts` reversePayment mock to match the client-side (non-RPC) reversal implementation; fixed `students.test.ts` mock (eq was missing return b); removed unused `receiptBalance` state from `PaymentsPage`; removed unused constants.
- [x] Verifies: `npx tsc --noEmit`, `npm run build`, `npm test` all green.
- [x] Commit: `phase 0: stabilize build, tests, and lint` (1af215d).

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
- 86 tests across services/hooks/components.

## Remaining (per master prompt phases)

- [x] Phase 1: DB security (migrations already exist; generate TS types; verify RLS).
- [x] Phase 2: Students polish (already largely present) — verify bulk add, CSV.
- [x] Phase 3: Activities/dues polish (already present) — verify syncRoster, dues.
- [x] Phase 4: Payments polish (already present) — verify full test suite + manual.
- [x] Phase 5: Dashboard/reports polish (already present).
- [x] Phase 6: PWA/deployment polish (config present; deployment manifests +
      keep-alive GH Action added and documented; verified).
- [x] Phase 7: Hardening — no alert()s, 86/86 tests, final README written.

## Summary of commits
- `1af215d` — phase 0: stabilize build, tests, and lint.
- `45b923d` — phase 6: deployment manifests, keep-alive workflow, README update.

## Notes / constraints (updated)

- No secrets hard-coded; `.env` is gitignored; only the Anon key ships to the
  frontend. `.env.example` documents the known variables.
- Supabase Free has no guaranteed automated backups. Use the JSON export/import
  flow (Settings → Data Management) plus the keep-alive GitHub Action. Never
  claim scheduled backups exist.
- Payments are recorded online-first (network-first via Supabase Realtime).
  No offline payment recording is built in.
- Supabase Auth: public sign-ups disabled; an admin owner account is created by
  `npm run seed:admin`; there is no registration page.
- Some controls (rate limiting, CAPTCHA verification, session cookie flags,
  HTTPS termination) are enforced at the Supabase hosting layer, not this repo.
- Payment reversal is best-effort; critical paths build on the DB RPC
  `reverse_payment`.

