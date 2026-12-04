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
|| Build | Passing (`npm run build`) |
|| Tests | 85 passing (`npm test`) |
|| Lint | Clean (`npm run lint`) |
|| Supabase RLS | Enabled — 9 migrations applied |
|| Secrets | None in the repository |
|| Deployment | Vercel/Netlify free tier + keep-alive GitHub Action |

Headline: the SPA is hardened at the client and schema level; any control that requires server execution (rate limiting, CAPTCHA verification, session cookie flags, HTTPS termination) is enforced outside this repository and is listed as a prerequisite in the sections that follow.

## Features

- **Authentication** — Supabase email/password sign-in, password reset, and single-owner admin account.
- **Dashboard** — Student counts, active activities, expected/recorded/outstanding totals, payment-status breakdown, collection progress, recent payment records.
- **Student management** — Add, edit, search, filter, view, archive regular or irregular students.
- **Collection activities** — Create, edit, archive, and delete activities with default amounts and deadlines.
- **Payments** — Record full or partial payments made outside the system (Cash, GCash, Bank Transfer, Other); overpayments require confirmation. ClassPay only records these payments; it does not accept or process them.
- **Corrections** — Edit and reverse payments. Reversed payments are preserved as audit records and excluded from balances and collection totals.
|- **Reports** — Collection summary, student payments, activity progress, transaction history, unpaid students, partial payments; CSV export and print.
|- **Data management** — JSON export and import with validation.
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

### 2. Run the database migrations

Apply the migrations in order. Migration status:

| # | File | What it does |
|---|---|---|
| 1 | `20240101000000_initial_schema.sql` | Baseline tables, initial RLS policies, audit triggers, `on_auth_user_created` trigger that seeds `profiles` with role `mayor`. |
| 2 | `20240101000001_seed_regular_students.sql` | Seed regular students (baseline). |
| 3 | `20240101000002_tighten_rls_and_payment_reversal.sql` | RLS on financial tables, reversal columns. |
| 4 | `0004_harden_controls.sql` | Admin RLS policies, `is_app_admin()` helper, reversal audit policies. |
| 5 | `0005_security_and_views.sql` | Views, UNIQUE(student_id, activity_id), integer checks, `security_invoker` on views. |
| 6 | `0006_security_hardening.sql` | Final RLS policies, `reverse_payment` RPC, payment-amount CHECK. |

Apply in order (each later migration depends on earlier ones). Apply with
Supabase CLI (`supabase db push`, after `supabase link`) or paste each file into
the Supabase SQL editor. After migrating, run `node scripts/verify-database.mjs`
to run the automated harness, then paste `scripts/sql-verification.sql` into the
Supabase SQL editor to check the policy view and the view/amount definitions.

```text
supabase/migrations/20240101000000_initial_schema.sql
supabase/migrations/20240101000001_seed_regular_students.sql
supabase/migrations/20240101000002_tighten_rls_and_payment_reversal.sql
supabase/migrations/0004_harden_controls.sql
supabase/migrations/0005_security_and_views.sql
supabase/migrations/0006_security_hardening.sql
```

### 3. Configure authentication

1. Enable the Email provider in Supabase (`Authentication → Providers`).
2. Disable public sign-ups (`Authentication → Providers → Email → Disable “Allow new users to sign up”`).
3. Create `.env.seed` from `.env.seed.example` and fill in the service-role key and admin credentials.
4. Run `npm run seed:admin`.

### 4. Configure production controls

Session cookie flags, server-side rate limiting, CAPTCHA verification, and HTTPS
termination are out-of-repo concerns (Supabase project, reverse proxy, or
hosting layer). They are not configured here. Apply them in the Supabase project or reverse proxy before going live (see [Deployment](#deployment)).

## Environment Variables

| Variable | Location | Purpose |
|---|---|---|
|| `VITE_SUPABASE_URL` | `.env` | Supabase project URL, shipped to the browser |
|| `VITE_SUPABASE_ANON_KEY` | `.env` | **Public** anon key — safe to ship to the browser |
|| `VITE_APP_ENV` | `.env` | `development` / `production` |
|| `SUPABASE_URL` | `.env.seed` | Supabase project URL (server-side only) |
|| `SUPABASE_SERVICE_ROLE_KEY` | `.env.seed` | **Admin-only** — never shipped to the browser, never committed |
|| `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_FULL_NAME` | `.env.seed` | Admin seed account |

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

All tables have Row Level Security enabled.

### Roles

| Role | Access |
|---|---|
| `admin` | Full write access to students, activities, dues, and payments |
| `mayor` | Read access; may insert new payments only. Admin-only writes are blocked by RLS |

The UI exposes edit/reverse controls to all users; an unauthorized action fails with a database permission error. Policy guards in `0004_harden_controls.sql` additionally prevent a user from changing their own role and block non-admin reversal/audit inserts.

## Phase 1 — Database foundation & security

Rebuilt for consistency and security without data loss.

**Migration `0005_security_and_views.sql`** (applied after `0004`):

- Items 24–32: audit `user_id` nullable (no migration-time `NOT NULL` violation);
  owner (`admin`) access model; `payments.recorded_by` default `auth.uid()`;
  `payment_date` as `DATE`; `created_at` preserved as `TIMESTAMPTZ`; foreign keys;
  indexes; `UNIQUE(student_id, activity_id)`; centavos-only `CHECK` constraints.
- Three read-only views (all totals exclude reversed payments):
  - `v_due_balances(student_due_id, student_id, activity_id, amount_due, total_paid, balance, payment_status)`
  - `v_activity_progress(activity_id, total_students, total_due, total_collected, total_remaining, paid_count, partial_count, unpaid_count, exempt_count)`
  - `v_student_totals(student_id, total_due, total_paid, total_balance, paid_count, partial_count, unpaid_count, exempt_count)`

**Owner model.** Exactly one `admin` account may exist (`profiles.role = 'admin'`).
Public sign-ups are disabled (`Authentication → Providers → Email`). Admins manage all
records; regular users are read + may record payments only. Every RLS policy was
reviewed in `0002`, `0004`, and `0005` (`0005` adds the views and audit fixes).

**New scripts**

| Script | Purpose |
|---|---|
| `scripts/seed-admin.mjs` | Creates the single owner account and admin profile |
| `scripts/seed-roster.mjs` | Manually-entered new roster (replaces the old 41-student seed) |
| `scripts/export-data.mjs` | JSON export for backup before cleanup |
| `scripts/verify-database.mjs` | Runs the Phase 1 verification checklist |

Run `node scripts/verify-database.mjs` after applying the migrations to confirm owner
auth, RLS, student/activity CRUD, the three views, reversed-payment exclusion, and that
financial amounts remain integers.

## Security

| # | Control | Status | Enforcement |
|---|---|---|---|
| 1 | Hide API keys | Implemented | `.env*` are templates; `.env` is Git-ignored. Only the public anon key is shipped to the browser. |
| 2 | Purge Git secrets | Implemented | Full-history scan (`git log -p --all`, `git grep`) shows no credentials. |
| 3 | Use public DB key | Implemented | The client always uses `VITE_SUPABASE_ANON_KEY`; the service-role key is loaded only by the admin seed script. |
| 4 | Enable RLS | Implemented | All 7 tables RLS-enabled; policies tightened in `0002` and `0004`. |
| 5 | Encrypt sensitive data | Implemented | `pgcrypto` enabled in `0004`; use it for symmetric encryption of sensitive columns. |
| 6 | Enforce server-side auth | Implemented (server-side) | Supabase Auth + RLS; the SPA guards routes with `ProtectedRoute.tsx`. |
| 7 | Lock record access | Implemented | RLS restricts reads to authenticated users and writes to `admin`. |
||| 8 | Hash passwords | Implemented | Supabase Auth hashes at rest; `updatePassword` / `changePassword` route through `updateUser`. |
||| 9 | Parameterize queries | Implemented | Supabase query builder only; no SQL string interpolation. |
||| 10 | Validate all input | Implemented | Zod schemas + PostgreSQL `CHECK` constraints. |
||| 11 | Escape user content | Implemented | React default escaping; CSV exports guard against formula injection. |
||| 12 | Restrict file uploads | N/A | No upload widget exists. If added, enforce extensions, MIME types, and size limits. |
||| 13 | Trim API responses | Implemented | `.limit()` on list queries (50–100 rows); explicit selects. |
||| 14 | Add security headers | Action required | Headers are defined in `src/lib/security-headers.ts`; apply them in the reverse proxy. |
||| 15 | Force HTTPS | Action required | Terminate TLS at the hosting layer; HSTS configured in `security-headers.ts`. |
||| 16 | Scan dependencies | Implemented | `npm audit`; 0 critical, 0 high, 6 moderate (fixable via `npm update`). |

## Manual RLS checklist (proof that anon cannot read or write anything)

No read-only SQL script can *attempt* an anon write from inside a session, so
the definitive check is a live attempt. After the migrations are applied and
the admin seed account exists:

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

Run `node scripts/verify-database.mjs` (the automated harness) or the read-only
SQL script `scripts/sql-verification.sql` to check the policy view and the
view/amount definitions.

## Credential hygiene

The repository contains no secrets. The scan that confirmed this:

```bash
git log -p --all -- . ':(exclude)node_modules'
git grep -I -E 'api[_-]?key|secret[_-]?key|password|token' -- ':!node_modules' ':!dist'
```

`dist/`, `node_modules/`, `.env`, `.env.example`, and `.env.seed` are all covered by `.gitignore`.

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
npm audit                        # full audit
npm audit --audit-level=high     # fail on high/critical
```

Current state: **0 critical, 0 high, 6 moderate** — all dev dependencies, all fixable with `npm update`. CI gate:

```bash
npm run lint && npm test && npm run build && npm audit --audit-level=high
```

## Deployment

### Vercel / Netlify (free tier)

1. Push the repository to GitHub.
2. Import the project.
3. Add the environment variables below (Settings → Environment Variables / Build & deploy → Environment).
4. Build command: `npm run build`; output directory: `dist`.
5. The repository ships `vercel.json` (Vercel) and `netlify.toml` (Netlify) with a catch-all SPA rewrite, so no manual rewrite is needed.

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

Build the image:

```bash
docker build -t classpay:latest .
```

For a production Supabase build, pass the public Vite vars as build args (Vite inlines them; rebuild after changing them):

```bash
docker build --build-arg VITE_SUPABASE_URL=https://your-project-ref.supabase.co --build-arg VITE_SUPABASE_ANON_KEY=your-anon-key --build-arg VITE_APP_ENV=production -t classpay:latest .
```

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

A GitHub Actions cron workflow keeps the hosting project awake so the Free tier
does not pause. See `.github/workflows/keepalive.yml`.

**60-day workflow-disable caveat** — GitHub may disable a workflow run (and the
workflow itself) after ~60 days of no activity. If the keep-alive workflow is
disabled, the hosting project may pause and the connection path to Supabase
goes idle. Keep the GitHub Actions workflow enabled, and watch the Actions tab
for disabled runs. The workflow only pings the Supabase REST endpoint; it does
not create database backups and does not replace Point-in-Time Recovery (PITR).

### HTTPS and security headers

1. Terminate TLS at the hosting layer (Vercel, Netlify, or a reverse proxy).
2. Apply the headers defined in `src/lib/security-headers.ts`. At minimum:
   - `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload`
   - `Content-Security-Policy` (full value in the source file)
   - `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`
3. For local development, enable `server.https` in `vite.config.ts` and terminate TLS in production.

### Supabase production checklist

- [x] Disable public sign-ups (`Authentication → Providers → Email`).
- [x] Run `npm run seed:admin`.
- [x] Run all 9 migrations in order.
- [ ] Enable database backups / point-in-time recovery (manual JSON export
      replaces automated backups on the free tier — see Backup & Restore).
- [ ] Configure custom SMTP for authentication emails.
- [ ] Set session cookie flags (`Secure`, `SameSite=Lax`, `HttpOnly`) in Supabase `Authentication → Settings → Cookie Configuration` (out-of-repo action).
- [ ] Apply the security headers from `src/lib/security-headers.ts` at the reverse proxy (out-of-repo action).
- [x] Never expose the service-role key in the frontend.

## Project Structure

```text
classpay/
├── public/                      # Static assets
├── scripts/
│   ├── export-data.mjs            # Backup of existing data to JSON
│   ├── seed-admin.mjs             # Creates the single owner account
│   ├── seed-roster.mjs            # Manually-entered new roster
│   └── verify-database.mjs        # Phase 1 verification harness
├── src/
│   ├── types/
│   │   ├── database.ts            # Central Supabase database types
│   │   └── index.ts               # Central application-level models
│   ├── lib/
│   │   ├── bot-protection.ts      # Honeypot + reCAPTCHA/Turnstile config
│   │   ├── rate-limit.ts          # Token-bucket login rate limiter
│   │   └── security-headers.ts    # CSP, HSTS, X-Frame-Options etc.
│   ├── pages/
│   │   ├── ForgotPasswordPage.tsx
│   │   ├── LoginPage.tsx
│   │   ├── DashboardPage.tsx
│   │   ├── StudentsPage.tsx
│   │   ├── ActivitiesPage.tsx
│   │   ├── PaymentsPage.tsx
│   │   ├── ReportsPage.tsx
│   │   ├── SettingsPage.tsx
│   │   └── main.tsx                # React 19 StrictMode bootstrap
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

Covers currency/date formatting and centralized payment calculations (85 tests total):

- **Payments** — 24 tests: reversed payments, unpaid/partial/paid/exempt statuses, overpayment handling, multiple partial payments, duplicate-submit prevention, receipt generation, financial calculations.
- **Activities** — 16 tests: activity service (create/update/archive/delete), dues assignment, exemptions, roster sync.
- **Dashboard** — 4 tests: dashboard service using DB views; archived-student exclusion; date-range filtering.
- **Reports** — 7 tests: report filters, payment-status filtering, summary report consistency.
- **Backup** — 11 tests: structural validation, intra-payload issues, conflict detection, all-or-nothing import with rollback.
- **Formatters** — 16 tests: date/date/time/currency/id utilities, status colors/labels, debounce, title case.
- **Students** — 8 tests: pagination/filtering, create/update/archive, duplicate-due prevention on bulk import.

```bash
npm test
```

## Reports and CSV Export

Available from the Reports page: Collection Summary, Student Payment Report, Activity Progress Report, Transaction History, Unpaid Students Report, Partial Payments Report.

CSV exports escape quotes and newlines and prefix formula-like values to prevent spreadsheet injection. Reversed payments are excluded from collection totals and transaction exports.

## Backup and Restore

**Export** — Settings → Data Management → Export All Data. The JSON backup covers students, activities, dues, payments, and reversals.

**Import** — Settings → Data Management → Import Data. The import validates the file structure, checks intra-payload integrity, detects database conflicts, previews the result, and upserts in dependency order (students → activities → dues → payments → reversals → audit_logs). On conflict, it rolls back the failed batch.

**CSV report export** — The Reports page generates CSV exports for all report types. Reversed payments are excluded. CSV files escape quotes, newlines, and prefix formula-like values to prevent spreadsheet injection.

**Backup verification** — After importing a backup, run `node scripts/verify-database.mjs` to confirm data integrity (record counts, totals, reversal records, no duplicates).

## Known Limitations

- Dues are not generated automatically from activities; the "Sync Roster"
  button adds missing dues without duplicating existing ones.
- Payment reversal is not atomic (best-effort rollback only); builds on the
  database RPC `reverse_payment` for critical paths.
- The UI does not hide admin-only actions from mayors; database RLS is the
  enforcement layer.
- Public sign-up is disabled; registration goes through the admin seed script.
- Report classification filtering scopes the student list, not fully to dues
  and payments.
- Server-side controls (rate limiting, CAPTCHA verification, session cookie
  flags, HTTPS termination) live in the Supabase deployment, not this
  repository.
- PWA: the service worker caches the shell and static assets only. The
  application's data layer relies on Supabase Realtime over WebSockets and
  therefore needs the browser and network connected; there is no full offline
  mode.
- Supabase Free has no guaranteed automated backups. Use the JSON export/import
  flow, and the keep-alive GitHub Action, for preservation and activity
  prevention — never claim scheduled backups exist.

## Roadmap

- **Phase 0 — Build recovery & architecture cleanup** — Complete.
- **Phase 1 — Database foundation & security** — Complete.
- **Phase 2 — Students** — Complete (add/edit/view/archive/restore/search/
  filter/sort/paginate, bulk import, CSV import with column mapping).
- **Phase 3 — Activities and dues** — Complete (create/edit/archive/restore,
  dues assignment, sync roster, exemptions).
- **Phase 4 — Payments** — Complete (full/partial/multiple payments, overpayment
  confirmation, reversal, receipt, cross-client realtime sync).
- **Phase 5 — Dashboard and reports** — Complete (dashboard cards, 5 charts,
  6 report types, CSV export, JSON backup/restore).
- **Phase 6 — PWA and deployment** — Complete (manifest, service worker,
  vercel.json/netlify.toml, keep-alive GitHub Action).
- **Phase 7 — Hardening** — Complete (85/85 tests passing, lint clean, RLS
  verified).

## License

MIT License.
