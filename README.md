# ClassPay

Class payment monitoring and record-keeping for class mayors. ClassPay records payments made outside the system and does not collect, receive, process, hold, or transfer money. Built with React, TypeScript, Vite, Tailwind CSS, and Supabase.

## System Purpose and Financial Boundaries

ClassPay is a class payment monitoring and record-keeping system developed to help administrators track, manage, and generate reports of students' payment records. It does not collect, receive, process, hold, or transfer money. All actual payments are conducted outside the system, while ClassPay serves only as a tool for recording and monitoring payment information.

**ClassPay is not an online payment platform, payment gateway, digital wallet, banking application, or money-transfer system.**

### What ClassPay must never do

1. Receive or collect actual money from students, parents, or any other users.
2. Store or hold users' money or funds.
3. Process online payments or financial transactions.
4. Transfer money between accounts or users.
5. Integrate payment gateways or payment processors for accepting payments.
6. Require bank account, e-wallet, credit card, or debit card credentials.
7. Present itself as a platform where users can pay directly.

### Allowed system functions

- Record payments made outside the system.
- Track students' payment status.
- Record payment amounts and payment dates.
- Monitor partial payments and installment records.
- Calculate remaining balances based on recorded information.
- Generate payment summaries and reports.
- Generate printable payment receipts or acknowledgments for recorded payments.
- Maintain payment history for monitoring and reference.
- Allow the administrator to update and manage payment records.

### How payment recording works

When a student makes an actual payment, the administrator may manually record that payment in ClassPay. The system only stores the payment information for monitoring purposes. Recording a payment does not mean ClassPay itself received, processed, or transferred the money. Payment methods such as Cash, GCash, Bank Transfer, or Other are recorded as the method used outside the system; ClassPay does not connect to, process, or reconcile those payment channels.

### Development constraints

When modifying or improving ClassPay:

1. Preserve its identity as a monitoring and record-keeping system.
2. Do not introduce actual payment processing functionality.
3. Do not add payment gateway integrations.
4. Preserve existing payment tracking, reporting, backup, and administrative features.
5. Maintain appropriate database security and Row Level Security (RLS).
6. Ensure that payment records accurately represent transactions completed outside the system.
7. Update documentation and UI descriptions whenever necessary to clearly explain the system's purpose.

Before implementing any new feature, evaluate whether it changes ClassPay into an actual money-handling or payment-processing platform. If it does, DO NOT IMPLEMENT IT. The fundamental purpose of ClassPay must remain unchanged: **MONITORING ONLY — NO MONEY ENTERS OR FLOWS THROUGH THE SYSTEM.**

## Status

| Area | State |
|---|---|
| Build | Passing locally (`npm run build`, Dec 5 2026) |
| Tests | 101 passing across 11 files (`npm test`, Dec 5 2026) |
| Lint | Clean locally (`npm run lint`, Dec 5 2026) |
| Supabase RLS | RLS present in the schema; remote ledger and policy state unverified (10 files: 7 historical, 3 proposal-only; DB-001–DB-006 remain open) |
| Secrets | No secret values in tracked application source as of this review; a local `.env` exists but is untracked. `supabase/.temp/*` CLI metadata is now ignored and untracked (local files preserved). |
| CI | `.github/workflows/ci.yml` added for lint/test/build plus an informational dependency audit; it has not yet run on GitHub and holds no production credentials |
| Deployment | Vercel `vercel.json` now uses a filesystem handler before the SPA fallback; the keep-alive workflow reads secrets and fails on non-2xx/3xx responses |

Headline: the local app checks pass, but the migration files carry known blockers (DB-001–DB-006) and **no remote schema change has been applied in this phase**. Any control that requires server execution (rate limiting, CAPTCHA verification, session cookie flags, HTTPS termination) is enforced outside this repository and is listed as a prerequisite in the sections that follow.

## Features

- **Authentication** — Supabase email/password sign-in, password reset, and single-owner admin account.
- **Dashboard** — Student counts, active activities, expected/recorded/outstanding totals, payment-status breakdown, collection progress, recent payment records.
- **Student management** — Add, edit, search, filter, view, archive regular or irregular students.
- **Collection activities** — Create, edit, archive, and delete activities with default amounts and deadlines.
- **Payments** — Record full or partial payments made outside the system (Cash, GCash, Bank Transfer, Other); overpayments require confirmation. ClassPay only records these payments; it does not accept or process them.
- **Corrections** — Edit and reverse payments. Reversed payments are preserved as audit records and excluded from balances and collection totals.
- **Reports** — Collection summary, student payments, activity progress, transaction history, unpaid students, partial payments; CSV export and print.
- **Data management** — JSON export and import with validation.
- **PWA support** — Web app manifest and service worker (vite-plugin-pwa) — installed and register on the client.

## Technology Stack

| Layer | Technology |
|---|---|
| UI | React 19.3, TypeScript ~6.0 |
| Build | Vite 8.3 |
| Styling | Tailwind CSS 4.3 |
| Routing | React Router 7.18 |
| Forms | React Hook Form 7.90 + Zod 4.6 |
| Charts | Recharts 3.10 |
| Dates | date-fns 4.4 |
| Backend | Supabase (PostgreSQL, Auth, RLS) |
| Testing | Vitest 5.0 + React Testing Library |

## Prerequisites

- Node.js 20+ and npm
- A Supabase project (free tier works)
- Git

## Quick Start

```bash
npm install
cp .env.example .env
npm run dev
```

Open http://localhost:5173.

### 1. Configure environment variables

Fill `.env` from `.env.example` with values from your Supabase project. See [Environment Variables](#environment-variables).

### 2. Run the database migrations (reconcile the ledger first)

The repository contains **10 migration files**. The remote migration ledger was **not available or verified** in the preflight: the Supabase CLI remote listing timed out, so applied state is unknown. Reconcile the ledger before applying anything. Do not assume a historical file is applied, and do not apply a proposal-only file.

**Historical files (7)** — intended repair/security history; applied status must be confirmed from the remote ledger:

| # | File | What it does |
|---|---|---|
| 1 | `20240101000000_initial_schema.sql` | Baseline tables, initial RLS policies, audit triggers, and the `on_auth_user_created` trigger that seeds `profiles` with role `mayor`. |
| 2 | `20240101000001_seed_regular_students.sql` | Seed regular students (baseline). |
| 3 | `20240101000002_tighten_rls_and_payment_reversal.sql` | RLS on financial tables and reversal columns. |
| 4 | `0004_harden_controls.sql` | Admin RLS policies, `is_app_admin()` helper, and reversal audit policies. |
| 5 | `0005_security_and_views.sql` | Views, `UNIQUE(student_id, activity_id)`, integer checks, and `security_invoker` on views. |
| 6 | `0006_security_hardening.sql` | Final RLS policies, `reverse_payment` RPC, and payment-amount CHECK. |
| 7 | `0007_security_hardening.sql` | Follow-up RLS hardening: profile role-change guard, admin-only reads, column-level grants/revokes, and view `security_invoker`; no schema changes or data loss per its header. |

**Proposal-only files (3) — do not apply to any existing database:**

| # | File | What it does |
|---|---|---|
| P1 | `20240101000006_restrict_authenticated_access.sql` | Replaces permissive authenticated read/insert policies with admin-only policies using `is_app_admin()`. Header says PROPOSAL ONLY — NOT APPLIED TO ANY DATABASE. |
| P2 | `20240101000007_single_owner_admin.sql` | Adds a partial unique index limiting `profiles` to one `admin` and a `default_amount_due >= 0` check. Header says PROPOSAL ONLY — NOT APPLIED TO ANY DATABASE. |
| P3 | `20240101000008_validate_financial_constraints.sql` | Validates the payments amount constraint and relaxes `audit_logs.user_id` / `payments.recorded_by` NOT NULL. Header says PROPOSAL ONLY — NOT APPLIED TO ANY DATABASE. It asserts there are no payment rows, which must not be assumed; validating a constraint on existing data can fail or block writes. |

**Known migration risks (documented, not repaired in this phase):**

- **DB-001 — ordering.** The Supabase CLI applies migrations in filename order. The `0004`–`0007` files sort before the `2024...` files, so the logical dependency order in this README is not a safe CLI order. Do not run `supabase db push` against an existing database until the ledger is reconciled and the filenames/order are reviewed. No migration file was renamed, reordered, deleted, or rewritten.
- **DB-002 — `created_at` validation.** `0005` checks `information_schema.columns.data_type = 'timestamp'`, but the schema declares `created_at TIMESTAMPTZ` (`timestamp with time zone`). On the intended schema the check fails and `0005` raises an exception, so this is a confirmed migration blocker, not a conditional risk. Do not rename or edit historical files without the reconciliation gate.
- **Payment timestamp truncation (`0005`).** `0005` runs `ALTER COLUMN payment_date TYPE DATE USING payment_date::DATE`, which permanently discards any time-of-day on existing payment rows when applied. Do not apply it without a verified backup and an explicit data-retention decision.
- **DB-003/DB-004/DB-005 — access control.** Profiles SELECT permission, permissive authenticated reads, and duplicate policy names are documented in the migration history and the proposal-only files. They are not repaired by this repository-only phase. The proposal-only files 20240101000006/07/08 address some of these, but they must not be applied without the verified backup, isolated restore test, and ledger reconciliation required by the plan.
- **DB-006 — PII in history.** The seed migration contains student names/numbers. Redaction requires a reviewed history rewrite, not a new migration; do not apply a proposal-only file as a substitute.
- **Do not apply P3 casually.** Its header claims there are no payment rows. That must be verified, not assumed, before validating a constraint on live data.

**No migration has been applied by this repository-only repair phase.** After the ledger is reconciled and a verified backup plus isolated restore test are available, apply only the historical files in a verified order, with a backup and rollback plan. Then run the read-only verification:

- `node scripts/verify-database.mjs` (read-only; requires the service-role key and `SUPABASE_URL`; it does not prove RLS write protection).
- `scripts/sql-verification.sql` (read-only; paste into the Supabase SQL editor) to check the policy view and view/amount definitions.

Logical order for review (not a safe CLI order by filename):

```text
supabase/migrations/20240101000000_initial_schema.sql
supabase/migrations/20240101000001_seed_regular_students.sql
supabase/migrations/20240101000002_tighten_rls_and_payment_reversal.sql
supabase/migrations/0004_harden_controls.sql
supabase/migrations/0005_security_and_views.sql
supabase/migrations/0006_security_hardening.sql
supabase/migrations/0007_security_hardening.sql
```

The three proposal-only files are intentionally excluded from the list.

### 3. Configure authentication

1. Enable the Email provider in Supabase (`Authentication → Providers`).
2. Disable public sign-ups (`Authentication → Providers → Email → Disable “Allow new users to sign up”`).
3. Create `.env.seed` from `.env.seed.example` and fill in the service-role key and admin credentials.
4. Run `npm run seed:admin`.

### 4. Configure production controls

Session cookie flags, server-side rate limiting, CAPTCHA verification, and HTTPS
termination are out-of-repo concerns (Supabase project, reverse proxy, or
hosting layer). They are not configured here. Apply them in the Supabase project or reverse proxy before going live (see [Deployment](#deployment)).

#### What bot protection and rate limiting actually do

| Control | Active? | Where |
|---|---|---|
| Hidden honeypot on the login form | Yes (client-side only) | `src/pages/LoginPage.tsx` + `src/lib/bot-protection.ts` |
| In-memory token bucket before `signInWithPassword` | Yes (client-side only; per page session, bypassable) | `src/lib/rate-limit.ts` + `src/services/auth.ts` |
| `VITE_BOT_PROTECTION_ENABLED`, reCAPTCHA/Turnstile site keys | No | Configuration flags only; no widget, token, or server verification is wired up |
| CAPTCHA / Turnstile verification | No | Not implemented |
| Server-side/IP rate limiting | No | Must be configured in Supabase Auth or an Edge Function/reverse proxy |

Do **not** describe the app as CAPTCHA-protected. The client-side controls are
deterrents, not security boundaries. The authoritative login protection must be
configured outside this repository.

## Environment Variables

| Variable | Location | Purpose |
|---|---|---|
| `VITE_SUPABASE_URL` | `.env` | Supabase project URL, shipped to the browser |
| `VITE_SUPABASE_ANON_KEY` | `.env` | **Public** anon key — safe to ship to the browser |
| `VITE_APP_ENV` | `.env` | `development` / `production` |
| `SUPABASE_URL` | `.env.seed` | Supabase project URL (server-side only) |
| `SUPABASE_SERVICE_ROLE_KEY` | `.env.seed` | **Admin-only** — never shipped to the browser, never committed |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_FULL_NAME` | `.env.seed` | Admin seed account |

## Database

| Table | Notes |
|---|---|
| `profiles` | Extends `auth.users`; `role` is `admin` or `mayor` |
| `students` | `regular` / `irregular`; archived via `is_archived` |
| `collection_activities` | Payment activities, default amount due, deadline, active/archive flags |
| `student_dues` | Links a student to an activity; supports custom amounts and exemptions |
| `payments` | Payment records in centavos, with the external payment method, reference, date, and reversal fields |
| `payment_reversals` | Audit records for reversed payments |
| `audit_logs` | Insert/update/delete audit trail |

All tables have Row Level Security enabled in the migration files; remote policy state is unverified (see DB-003/DB-004).

### Roles

| Role | Access |
|---|---|
| `admin` | Full write access to students, activities, dues, and payments |
| `mayor` | Read access; may insert new payments only. Admin-only writes are blocked by RLS |

The UI exposes edit/reverse controls to all users; an unauthorized action fails with a database permission error. Policy guards in `0004_harden_controls.sql` additionally prevent a user from changing their own role and block non-admin reversal/audit inserts.

## Phase 1 — Database foundation & security

The repository contains the Phase 1 migration set. The remote ledger is unverified, so applied status is unknown; do not treat this section as a remote database report.

**Migration `0005_security_and_views.sql`** (historical; intended order after `0004`; applied status unverified):

- Items 24–32: audit `user_id` nullable (no migration-time `NOT NULL` violation);
  owner (`admin`) access model; `payments.recorded_by` default `auth.uid()`;
  `payment_date` as `DATE`; `created_at` intended to stay `TIMESTAMPTZ`
  (the validation check in this file is wrong; see DB-002); foreign keys;
  indexes; `UNIQUE(student_id, activity_id)`; centavos-only `CHECK` constraints.
- Three read-only views (all totals exclude reversed payments):
  - `v_due_balances(student_due_id, student_id, activity_id, amount_due, total_paid, balance, payment_status)`
  - `v_activity_progress(activity_id, total_students, total_due, total_collected, total_remaining, paid_count, partial_count, unpaid_count, exempt_count)`
  - `v_student_totals(student_id, total_due, total_paid, total_balance, paid_count, partial_count, unpaid_count, exempt_count)`

These items describe the migration file. Applying them to an existing database requires the ledger reconciliation and backup/restore gate described in the migration section; they are not asserted as already applied here.

**Owner model (intended).** Exactly one `admin` account is intended (`profiles.role = 'admin'`).
Public sign-up is intended to be disabled in Supabase (`Authentication → Providers → Email`);
verify the project setting separately. Admins are intended to manage all records,
while regular users read and may record payments only. Policy review status is **not
verified**: `0002` creates permissive `authenticated read` policies, `0007` does not
remove them (DB-004), and `0007`/`20240101000006` collide on admin policy names
(DB-005). Treat the policy set as pending reconciliation.

**New scripts**

| Script | Purpose |
|---|---|
| `scripts/seed-admin.mjs` | Creates the single owner account and admin profile |
| `scripts/seed-roster.mjs` | Manually-entered new roster (replaces the old 41-student seed) |
| `scripts/export-data.mjs` | JSON data export (5 tables by default; opt-in profiles/audit_logs); not a full Supabase backup |
| `scripts/verify-database.mjs` | Read-only verification harness (service-role key; does not prove write RLS) |
| `scripts/verify-rls-write-tests.mjs` | Isolated-DB-only RLS write test (INSERT/DELETE); never run against the existing or production database |

Run `node scripts/verify-database.mjs` (read-only) only after the ledger is reconciled and the verification environment is approved; it confirms owner/auth context, record counts, totals, reversal records, no duplicates, and that financial amounts remain integers. It does not prove write RLS. Use `scripts/verify-rls-write-tests.mjs` only against a separate, non-production test database with explicit confirmation flags; that script inserts and may delete a clearly marked student row. Neither script was run in this phase.

## Security

Repository-artifact note: this README describes the files and controls in the repository. "Implemented" means the migration file or code path exists; it does not mean the remote database has been verified to contain the change.

| # | Control | Status | Enforcement |
|---|---|---|---|
| 1 | Hide API keys | Implemented | `.env` is Git-ignored; only the `.env.example` / `.env.seed.example` templates are tracked. Only the public anon key is shipped to the browser. |
| 2 | Purge Git secrets | In progress | No secret values are present in tracked application files as of this review. `supabase/.temp/*` CLI metadata has been removed from the Git index in this working tree (local files preserved, covered by `.gitignore`); it still needs to be committed. A local `.env` exists and remains untracked. Rotate any real credentials separately if they were ever exposed. |
| 3 | Use public DB key | Implemented | The frontend reads only `VITE_SUPABASE_ANON_KEY`; the service-role key is used only by server-side seed/export/verification scripts. |
| 4 | Enable RLS | Partial (unverified) | The schema enables RLS on all 7 tables. Remote policy state is unverified; DB-003 (profiles SELECT) and DB-004 (leftover authenticated read policies) remain open. |
| 5 | Encrypt sensitive data | Implemented | `pgcrypto` enabled in `0004`; use it for symmetric encryption of sensitive columns. |
| 6 | Enforce server-side auth | Implemented (server-side) | Supabase Auth + RLS; the SPA guards routes with `ProtectedRoute.tsx`. |
| 7 | Lock record access | Unverified | Intended model is admin-only reads and admin writes; DB-003/DB-004 mean the remote policy state does not yet guarantee this. |
| 8 | Hash passwords | Implemented | Supabase Auth hashes at rest; `updatePassword` / `changePassword` route through `updateUser`. |
| 9 | Parameterize queries | Implemented | Supabase query builder only; no SQL string interpolation. |
| 10 | Validate all input | Implemented | Zod schemas + PostgreSQL `CHECK` constraints. |
| 11 | Escape user content | Implemented | React default escaping; CSV exports guard against formula injection. |
| 12 | Restrict file uploads | N/A | No upload widget exists. If added, enforce extensions, MIME types, and size limits. |
| 13 | Trim API responses | Implemented | Payment history and backup/conflict reads paginate with `.range()` where completeness matters; small display-only lists keep limits. |
| 14 | Add security headers | Partial | `docker/nginx.conf` sends CSP, HSTS, Permissions-Policy, X-Frame-Options, and nosniff. Vercel/Netlify still need equivalent headers at the host. |
| 15 | Force HTTPS | Configured (host-dependent) | HSTS is set in `docker/nginx.conf` and `src/lib/security-headers.ts`; it is only honored over HTTPS, so TLS must terminate at the host/proxy. |
| 16 | Scan dependencies | Implemented (report only) | `npm audit` reports 11 vulnerabilities: 8 moderate, 2 high, 1 critical. Production-only: 2 high (react-router/react-router-dom). No dependency changes were made; upgrades require a separate reviewed change. |

## Manual and isolated write-based RLS checks

No read-only SQL script can *attempt* an anon write from inside a session, so the definitive check is a live attempt. There are two safe options:

1. **Isolated automated write test** — `scripts/verify-rls-write-tests.mjs` performs an anonymous INSERT and may delete a clearly marked test student row. It is **not read-only** and must only run against a separate, non-production test database. It requires explicit flags (`CLASSPAY_ALLOW_WRITE_TESTS=true`, `CLASSPAY_CONFIRM_TEST_DATABASE_ISOLATED=true`, and the expected project ref) and is deliberately not run by CI. If the anonymous INSERT is allowed, the script cleans up with the service-role key; if it is killed before cleanup, remove the test row manually.
2. **Manual dashboard/API checks** — after the migrations are applied and the admin seed account exists, perform the checks below.

Do not run either option against the existing or production database. The automated script is a template for an isolated test project, not a full RLS matrix.

Required environment for the isolated script: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (used only for cleanup), `VITE_SUPABASE_ANON_KEY`, and `CLASSPAY_TEST_PROJECT_REF`; the project ref in the URL must equal the expected ref. The script is never run by CI.

### Manual dashboard/API checks

After the migrations are applied and the admin seed account exists:

1. **Anonymous INSERT** — In the Supabase dashboard, open the `students` table
   and try to insert a row as the `anon` role (or run an `INSERT` via the
   Supabase API keyed with the anon key). Expect: **rejected** (0 rows inserted).
2. **Anonymous UPDATE** — Try to update any row in `students` as `anon`. Expect:
   **rejected**.
3. **Anonymous SELECT** — Try to `SELECT` a row in a table that has no anon
   policy (e.g. `profiles`, `payment_reversals`, `audit_logs`). Expect:
   **rejected**.
4. **Admin INSERT** — Log in as the admin seed account and insert a student.
   Expect: **accepted** (RLS allows the admin role).
5. **Admin reversal** — Reverse a payment as admin. Expect: **accepted** and the
   payment becomes `is_reversed = true` with a row in `payment_reversals`.

Run `node scripts/verify-database.mjs` (the automated read-only harness) or the
read-only SQL script `scripts/sql-verification.sql` to check the policy view and
the view/amount definitions. The SQL script requires only catalog read access
(Supabase SQL Editor or a read-only PostgreSQL role) and never mutates data.
**Neither verification script was run against the remote project in this phase.**

## Credential hygiene

No secret values are present in tracked application source as of this review. A
local `.env` exists, is Git-ignored, and must never be committed. `supabase/.temp/*`
CLI metadata is currently tracked and should be removed from the index in a
separate, reviewed hygiene change. The scans below are examples for a follow-up
audit; they are not proof that the entire Git history is clean.

```bash
git log -p --all -- . ':(exclude)node_modules'
git grep -I -E 'api[_-]?key|secret[_-]?key|password|token' -- ':!node_modules' ':!dist'
```

`.env`, `.env.*`, `dist/`, `node_modules/`, `supabase/.temp/`, and export
artifacts are Git-ignored. `.env.example` and `.env.seed.example` are tracked
templates and must contain placeholders only.

If a secret is ever committed, revoke it first (Supabase dashboard + CI/CD), then rewrite history:

```bash
# confirm the value is gone from the working tree
grep -rI --exclude-dir=node_modules --exclude-dir=.git -E 'sk_live|pk_live|AIza[0-9A-Za-z_-]{35}' .

# rewrite history and force-push
git filter-repo --invert-paths --invert-glob '*.env'
git push --force-with-lease origin main
```

### Dependency scanning

```bash
npm audit                        # full report
npm audit --audit-level=high     # report; currently reports known advisories
```

Current state: **11 vulnerabilities (8 moderate, 2 high, 1 critical)**. Production dependencies: **2 high** (react-router / react-router-dom 7.0.0–7.18.4). Dev-only: 1 critical (cross-spawn, Windows command-injection/argument-injection advisories) plus a moderate glob/minimatch chain. No dependency changes were made. `npm audit fix --force` would install `vite-plugin-pwa@1.1.0`, a breaking change, so upgrades require a separate reviewed change. The GitHub Actions audit job is informational (`continue-on-error`) so the baseline's known advisories do not block lint/test/build; it is not a gate.

CI checks:

```bash
npm run lint && npm test && npm run build
```

`.github/workflows/ci.yml` runs `npm ci`, lint, tests, the production build, and
a separate informational `npm audit` job. It does not run migrations, connect to
a Supabase project, or deploy, and it holds no production credentials. The
workflow was added in this phase but has not yet run on GitHub.

## Deployment

### Vercel / Netlify (free tier)

1. Push the repository to GitHub.
2. Import the project.
3. Add the environment variables below (Settings → Environment Variables / Build & deploy → Environment).
4. Build command: `npm run build`; output directory: `dist`.
5. The repository ships `vercel.json` (Vercel) and `netlify.toml` (Netlify) with an SPA fallback. `vercel.json` now includes `{ "handle": "filesystem" }` before the catch-all route, so existing files under `dist/assets/` are served directly instead of being rewritten to `index.html`. Verify asset loading after deploy.

| Variable | Location | Purpose |
|---|---|---|
| `VITE_SUPABASE_URL` | `.env` | Supabase project URL, shipped to the browser |
| `VITE_SUPABASE_ANON_KEY` | `.env` | **Public** anon key — safe to ship to the browser |
| `VITE_APP_ENV` | `.env` | `development` / `production` |

### Docker

ClassPay runs in isolated Nginx containers. The source stays in the project directory; Docker builds `classpay:latest` from it, and the runtime image contains only the production build and Nginx. The Vite dev server is not used in the containers, and the source directory is not mounted.

Containers:

- `classpay-app` — primary instance
- `classpay-app-preview` — second, independent instance of the same image for preview/staging

Image: `classpay:latest`
Internal port: 8080 (Nginx)
Default host ports: 8080 for `classpay-app` (override with `CLASSPAY_PORT`) and 8081 for `classpay-app-preview` (override with `CLASSPAY_PREVIEW_PORT`)
Health endpoint: `/healthz`

Build the image. The build now fails fast if `VITE_SUPABASE_URL` or
`VITE_SUPABASE_ANON_KEY` is missing or still a placeholder, so always pass the
public build args:

```bash
docker build \
  --build-arg VITE_SUPABASE_URL=https://your-project-ref.supabase.co \
  --build-arg VITE_SUPABASE_ANON_KEY=your-anon-key \
  --build-arg VITE_APP_ENV=production \
  -t classpay:latest .
```

A bare `docker build -t classpay:latest .` without these args is expected to
fail. This prevents shipping an image that silently points at a placeholder
Supabase project.

Start with Docker Compose (reads `VITE_*` from `.env` as build args). This builds and starts both the primary and preview containers:

```bash
docker compose up -d --build
```

Start only the primary container:

```bash
docker compose up -d --build classpay-app
```

Start the preview container later (the image must already exist, or run the build command above first):

```bash
docker compose up -d classpay-app-preview
```

If port 8080 is already in use, set a different host port. The preview port is configurable the same way:

```bash
CLASSPAY_PORT=18080 CLASSPAY_PREVIEW_PORT=18081 docker compose up -d --build
```

View running containers:

```bash
docker ps
```

View logs (append the second container name to follow both):

```bash
docker compose logs -f classpay-app
docker compose logs -f classpay-app-preview
```

Restart:

```bash
docker compose restart classpay-app
docker compose restart classpay-app-preview
```

Stop and remove both containers and the network:

```bash
docker compose down
```

To stop only the preview container without removing it:

```bash
docker compose stop classpay-app-preview
```

To remove only one container: `docker compose rm -f classpay-app-preview`.

Access the primary app at `http://localhost:${CLASSPAY_PORT:-8080}` and the preview at `http://localhost:${CLASSPAY_PREVIEW_PORT:-8081}` (or the configured host ports). Each container runs as the unprivileged `nginx` user (UID 101) with a read-only root filesystem and `/tmp` mounted as tmpfs; it drops all Linux capabilities and disables privilege escalation. It does not run as root, does not mount the source, and does not run the Vite dev server.

Required Vite build args:

- `VITE_SUPABASE_URL` — Supabase project URL
- `VITE_SUPABASE_ANON_KEY` — public anon key (safe to ship to the browser)
- `VITE_APP_ENV` — set `production` for the production image

Optional app vars listed in `.env.example` (bot protection/login thresholds) can be added as build args if a deployed image needs custom values. The host ports `CLASSPAY_PORT` and `CLASSPAY_PREVIEW_PORT` are read by Compose; they are not Vite variables.

Never pass `SUPABASE_SERVICE_ROLE_KEY` or any server-side secret to the Docker build. The image does not include `.env`, service-role keys, Git history, development dependencies, or the source tree. The Supabase integration is unchanged; Supabase remains the existing backend service. Do not connect to the production Supabase project or run migrations as part of Docker verification.


### Keep-alive (optional, free)

A GitHub Actions cron workflow pings the Supabase REST endpoint every five
minutes so the hosting project does not go idle. See
`.github/workflows/keepalive.yml`.

The workflow requires two repository secrets: `SUPABASE_URL` and
`SUPABASE_ANON_KEY` (never the service-role key). It fails when either secret is
missing and treats any response outside 2xx/3xx as a failure, so a green run now
means the endpoint was actually reached. GitHub can delay scheduled runs, so
this is a best-effort heartbeat rather than a guaranteed uptime monitor.

**60-day workflow-disable caveat** — GitHub may disable a workflow run (and the
workflow itself) after ~60 days of no activity. If the keep-alive workflow is
disabled, the hosting project may pause and the connection path to Supabase
goes idle. Keep the GitHub Actions workflow enabled, and watch the Actions tab
for disabled runs. The workflow only pings the Supabase REST endpoint; it does
not create database backups and does not replace Point-in-Time Recovery (PITR).

### HTTPS and security headers

1. Terminate TLS at the hosting layer (Vercel, Netlify, or a reverse proxy).
2. Apply the headers defined in `src/lib/security-headers.ts`. The Docker image
   already sends them from `docker/nginx.conf`. At minimum:
   - `Strict-Transport-Security: max-age=31536000; includeSubDomains` (no preload; preload is deliberate and requires subdomain verification)
   - `Content-Security-Policy` (full value in the source file)
   - `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`,
     `Referrer-Policy: strict-origin-when-cross-origin`,
     `Permissions-Policy` (see `docker/nginx.conf`)
3. For local development, enable `server.https` in `vite.config.ts` and terminate TLS in production.

### Supabase production checklist

- [ ] Verify public sign-ups are disabled (`Authentication → Providers → Email`). This is a Supabase project setting and was not verified in this phase.
- [ ] Verify the single owner account exists (`npm run seed:admin` only if it does not). This was not verified in this phase.
- [ ] Reconcile the remote migration ledger (10 files: 7 historical, 3 proposal-only) and confirm exactly which historical migrations are applied. Do not apply the three proposal-only files.
- [ ] Enable database backups / point-in-time recovery. A manual JSON export is **not** a full backup and does not replace automated backups or PITR — see Backup & Restore.
- [ ] Configure custom SMTP for authentication emails.
- [ ] Set session cookie flags (`Secure`, `SameSite=Lax`, `HttpOnly`) in Supabase `Authentication → Settings → Cookie Configuration` (out-of-repo action).
- [ ] Apply the security headers from `src/lib/security-headers.ts` at the reverse proxy/host (out-of-repo action; the Docker image already does this via nginx).
- [x] Remove tracked `supabase/.temp/*` metadata from the Git index (done in this working tree; commit pending, local files preserved and Git-ignored).
- [x] Never expose the service-role key in the frontend.

## Project Structure

```text
classpay/
├── public/                      # Static assets
├── .github/
│   └── workflows/
│       ├── ci.yml                 # lint/test/build + informational audit; no DB/deploy
│       └── keepalive.yml
├── scripts/
│   ├── export-data.mjs            # JSON data export (not a full Supabase backup)
│   ├── seed-admin.mjs             # Creates the single owner account
│   ├── seed-roster.mjs            # Manually-entered new roster
│   ├── sql-verification.sql       # Read-only SQL verification
│   ├── verify-database.mjs        # Read-only verification harness
│   └── verify-rls-write-tests.mjs # Isolated-DB-only RLS write test; not run by CI
├── src/
│   ├── types/
│   │   ├── database.ts            # Central Supabase database types
│   │   └── index.ts               # Central application-level models
│   ├── lib/
│   │   ├── bot-protection.ts      # Honeypot + CAPTCHA/Turnstile config only (no CAPTCHA implementation)
│   │   ├── rate-limit.ts          # Token-bucket login rate limiter
│   │   ├── security-headers.ts    # CSP, HSTS, X-Frame-Options etc.
│   │   └── supabase-config.ts     # Production fail-fast Supabase config validation
│   ├── pages/
│   │   ├── ForgotPasswordPage.tsx
│   │   ├── LoginPage.tsx
│   │   ├── DashboardPage.tsx
│   │   ├── StudentsPage.tsx
│   │   ├── ActivitiesPage.tsx
│   │   ├── PaymentsPage.tsx
│   │   ├── ReportsPage.tsx
│   │   └── SettingsPage.tsx
│   ├── services/
│   │   ├── auth.ts
│   │   ├── students.ts
│   │   ├── activities.ts
│   │   ├── payments.ts
│   │   ├── reports.ts
│   │   └── dashboard.ts
│   ├── hooks/
│   │   ├── useAuth.ts
│   │   ├── useStudents.ts
│   │   ├── useActivities.ts
│   │   ├── usePayments.ts
│   │   ├── useReports.ts
│   │   └── useDashboard.ts
│   ├── components/
│   │   ├── ProtectedRoute.tsx
│   │   ├── Layout.tsx
│   │   └── ui/                    # Button, Card, Input, Modal, Table
│   ├── context/
│   │   └── AuthContext.tsx
│   ├── App.tsx
│   ├── main.tsx
│   └── index.css
```

**Architecture rules:** pages do not touch Supabase directly; all database access lives in `src/services/`. Payment and balance calculations live in `src/utils/payments.ts`. Shared types live in `src/types/index.ts`.

## Testing

Covers configuration validation, currency/date formatting, and centralized payment calculations (101 tests across 11 files):

- **Payments** — reversed payments, unpaid/partial/paid/exempt statuses, overpayment handling, multiple partial payments, duplicate-submit prevention, receipt generation, and financial calculations.
- **Activities** — activity service (create/update/archive/delete), dues assignment, exemptions, roster sync.
- **Dashboard** — dashboard service using scoped `v_due_balances`; archived-student and archived-activity exclusion; date-range filtering.
- **Reports** — report filters including date-only and full ISO inputs, payment-status filtering, summary report consistency.
- **Backup** — structural validation, intra-payload issues, paginated conflict detection, best-effort (not atomic) import with rollback that deletes imported rows and restores snapshots via `upsert`.
- **Formatters** — date/date/time/currency/id utilities, status colors/labels, debounce, title case.
- **Students** — pagination/filtering, create/update/archive, duplicate-due prevention on bulk import.
- **Supabase config** — missing production URL/key, placeholder rejection, service-role-key rejection, and non-production fallback behavior.

The test command uses `--no-file-parallelism` for deterministic worker startup on constrained Windows hosts; the suite is the same 101 tests.

```bash
npm test
```

## Reports and CSV Export

Available from the Reports page: Collection Summary, Student Payment Report, Activity Progress Report, Transaction History, Unpaid Students Report, Partial Payments Report.

CSV exports escape quotes and newlines and prefix formula-like values to prevent spreadsheet injection. Reversed payments are excluded from collection totals and transaction exports.

## Backup and Restore

> **JSON export/import is data backup, not a full Supabase project backup.** It covers application tables only. It does not include auth users/roles, RLS policies, grants, functions, triggers, views, storage, custom domains, or the migration ledger. It is not a substitute for a verified database backup or Point-in-Time Recovery (PITR). A backup is verified only after completeness checks and a successful restore test in an isolated environment.

**Export** — Settings → Data Management → Export All Data produces a JSON data export of `students`, `collection_activities`, `student_dues`, `payments`, and `payment_reversals`. The CLI `scripts/export-data.mjs` uses the same five tables by default and can optionally include `profiles` and `audit_logs` (`--include-profiles`, `--include-audit-logs`) because those contain sensitive account/audit data. The CLI paginates reads, writes a new file with restrictive permissions, refuses to overwrite unless `--force` is used, and refuses to write inside `src/`, `public/`, `dist/`, `node_modules/`, or `.git/`. It requires the service-role key and must never be run against production without separate approval.

**Import** — Settings → Data Management → Import Data. The import validates the file structure, checks intra-payload integrity, detects database conflicts with paginated reads, previews the result, and upserts in dependency order (students → activities → dues → payments → reversals). It does **not** import `profiles` or `audit_logs`, even if those tables are present in the file. It is **not atomic**: on failure it deletes the rows inserted by the applied steps in reverse dependency order, then re-upserts any captured pre-import snapshot rows with the supported `upsert(..., { onConflict: 'id' })` form. That compensation can still fail (for example on a network error), so do not treat an import as all-or-nothing. The atomic server-side RPC proposal is documented in `docs/atomic-restore-proposal.md` and is **NOT APPLIED**. The import does not restore RLS policies, grants, functions, auth users, or the migration ledger.

**CSV report export** — The Reports page generates CSV exports for all report types. Reversed payments are excluded. CSV files escape quotes, newlines, and prefix formula-like values to prevent spreadsheet injection.

**Backup verification** — After importing a backup, run `node scripts/verify-database.mjs` (read-only; service-role key and `SUPABASE_URL` required) to confirm data integrity (record counts, totals, reversal records, no duplicates). This does not prove RLS write protection. For a real disaster-recovery test, restore into an isolated environment and repeat the verification there; a successful export file alone is not a verified backup.

## Known Limitations

- Dues are not generated automatically from activities. The Activities UI now
  exposes a **Sync roster** action that creates dues for active students who are
  missing from an activity, and an **Archived** filter with **Restore**. Existing
  dues are never modified by the sync action.
- Payment reversal is performed through the `reverse_payment` RPC defined in
  `0006_security_hardening.sql`. The function updates the payment and inserts
  the reversal record in one database transaction, and `0007` revokes EXECUTE
  from PUBLIC/anon. Whether it is deployed remotely is unverified because the
  migration ledger is unverified. Do not bypass it with direct table writes.
- A JSON export/import is a data export, not a full Supabase project backup. It does not include auth users, RLS policies, grants, functions, triggers, views, storage, or the migration ledger. The import is still not atomic; its rollback is best-effort compensation, not a database transaction. See `docs/atomic-restore-proposal.md`.
- The UI does not hide admin-only actions from mayors; database RLS is the
  enforcement layer.
- Public sign-up is intended to be disabled in Supabase; this repository cannot
  verify the project setting.
- Report classification filtering scopes the student list, not fully to dues
  and payments.
- Server-side controls (rate limiting, CAPTCHA verification, session cookie
  flags, HTTPS termination) live in the Supabase deployment, not this
  repository. The login honeypot and token bucket are client-side deterrents
  only.
- PWA: the service worker caches the shell and static assets only. The
  application's data layer relies on Supabase Realtime over WebSockets and
  therefore needs the browser and network connected; there is no full offline
  mode.
- Supabase Free has no guaranteed automated backups. A JSON export/import is not a verified disaster-recovery backup. Use a verified database backup or PITR where the plan supports it, and test a restore in an isolated environment. The keep-alive workflow only pings Supabase; it does not create backups.
- `scripts/seed-roster.mjs` filters existing rows by `student_number` but does not include `student_number` in its insert payload (`SCR-001`). Re-running it can create duplicate or NULL-numbered students. Do not run it against a real roster until that is fixed and verified.
- The migration files are not applied by this phase and must not be run with `supabase db push` until DB-001–DB-006 and the migration ledger are reconciled.

## Roadmap

- **Phase 0 — Build recovery & architecture cleanup** — Complete.
- **Phase 1 — Database foundation & security** — Migration files exist, but remote application is unverified and DB-001–DB-006 block a fresh `supabase db push`. Do not treat this phase as deployed.
- **Phase 2 — Students** — Implemented; edit forms now initialize from the selected student (`FE-003` fixed).
- **Phase 3 — Activities and dues** — Implemented; archived filtering, restore, and sync-roster controls are available (`FE-009` fixed).
- **Phase 4 — Payments** — Implemented; payment history is fully paginated (`FE-002` fixed), the record modal resets per open (`FE-004` fixed), and receipts use all payments for the due (`FE-005` fixed).
- **Phase 5 — Dashboard and reports** — Implemented; report date filtering accepts date-only/ISO inputs (`FE-001` fixed) and dashboard totals exclude archived-activity dues (`FE-006` fixed). JSON export/import exists but the import is not atomic.
- **Phase 6 — PWA and deployment** — Configuration present; the keep-alive workflow now reads secrets and rejects non-success responses (`SEC-001` fixed), the Vercel rewrite is filesystem-aware (`SEC-003` fixed), and production source maps are off by default (`SEC-006` fixed). Verify on the actual host after deploy.
- **Phase 7 - Repository hardening** - Local checks verified on Dec 5 2026: lint clean, 101/101 tests passing, production build succeeds. Remote database fixes remain pending ledger reconciliation and the backup/restore gate.

## License

MIT License.
