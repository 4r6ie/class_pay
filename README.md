# ClassPay - Class Payment Tracker

A responsive web application for tracking class payments and contributions. Built with React, TypeScript, Vite, Tailwind CSS, and Supabase.

> **Current status:** Phase 0 (build recovery and architecture cleanup) is complete. The application builds and the existing test suite passes. Student-dues generation, role-aware UI enforcement, atomic payment reversals, and PWA support are planned for later phases. See [Known limitations](#known-limitations).

## Features

- **Authentication**: Supabase email/password sign-in, password reset, and profile management (single-owner admin account).
- **Dashboard**: Student counts, active activities, expected/collected/outstanding totals, payment-status breakdown, collection progress charts, and recent transactions.
- **Student Management**: Add, edit, search, filter, view, and archive regular or irregular students.
- **Collection Activities**: Create, edit, archive, and permanently delete collection activities with default amounts and deadlines.
- **Payment Recording**: Record full or partial payments against existing student dues using Cash, GCash, Bank Transfer, or Other. Overpayments require confirmation.
- **Payment Corrections**: Edit recorded payments and reverse them with a reason. Reversed payments are preserved as audit records and excluded from balances and collection totals.
- **Reports**: Collection summary, student payments, activity progress, transaction history, unpaid students, and partial payments. CSV export and print views are available.
- **Data Management**: Export a JSON backup and import a previous backup.
- **Responsive UI**: Mobile-first layout with a collapsible sidebar and responsive tables.
- **Security**: Supabase Auth and Row Level Security (RLS) on all financial and master-data tables.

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
| Backend | Supabase (PostgreSQL, Auth, Row Level Security) |
| Testing | Vitest 5.0 + React Testing Library |

## Prerequisites

- Node.js 20+ and npm
- A Supabase project (the free tier works)
- Git

## Quick Start

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env` and fill in the values from your Supabase project:

```bash
cp .env.example .env
```

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key-here
```

**Never commit `.env`.** It is ignored by Git. Only the public anon key belongs in the frontend; never put the Supabase service-role key in a `VITE_*` variable or in this repository.

### 3. Run the database migrations

In the Supabase Dashboard, open the SQL Editor and run these files in order:

1. `supabase/migrations/20240101000000_initial_schema.sql`
2. `supabase/migrations/20240101000001_seed_regular_students.sql`
3. `supabase/migrations/20240101000002_tighten_rls_and_payment_reversal.sql`

The seed migration inserts the 41 regular students and uses `ON CONFLICT DO NOTHING` to avoid duplicates.

### 4. Configure authentication

1. In Supabase, go to **Authentication → Providers** and enable the Email provider.
2. In Supabase, go to **Authentication → Providers → Email** and disable "Allow new users to sign up" (public registration is not supported).
3. Create a local `.env.seed` file using `.env.seed.example` as a template.
4. Obtain the Supabase service-role key from Supabase → Settings → API.
5. Configure the required admin environment variables in `.env.seed`.
6. Run:

```bash
npm run seed:admin
```

The script creates or updates the admin account and assigns the `admin` role in the `profiles` table.

### 5. Start the development server

```bash
npm run dev
```

Open http://localhost:5173.

## Project Structure

```text
classpay/
├── public/                       # Static assets
├── src/
│   ├── assets/                   # Images used by the app
│   ├── components/
│   │   ├── ui/                   # Reusable Button, Card, Input, Modal, Table
│   │   ├── Layout.tsx            # Responsive app shell and navigation
│   │   └── ProtectedRoute.tsx    # Auth guard
│   ├── context/
│   │   └── AuthContext.tsx       # Authentication and profile context
│   ├── hooks/
│   │   ├── useActivities.ts
│   │   ├── useAuth.ts
│   │   ├── useDashboard.ts
│   │   ├── usePayments.ts
│   │   ├── useReports.ts
│   │   └── useStudents.ts
│   ├── lib/
│   │   └── supabase.ts           # Supabase client and database types
│   ├── pages/
│   │   ├── ActivitiesPage.tsx
│   │   ├── DashboardPage.tsx
│   │   ├── ForgotPasswordPage.tsx
│   │   ├── LoginPage.tsx
│   │   ├── PaymentsPage.tsx
│   │   ├── ReportsPage.tsx
│   │   ├── SettingsPage.tsx
│   │   └── StudentsPage.tsx
│   ├── scripts/
│   │   └── seed-admin.mjs          # Admin account seeding script
│   ├── services/
│   │   ├── activities.ts
│   │   ├── auth.ts
│   │   ├── backup.ts
│   │   ├── dashboard.ts
│   │   ├── payments.ts
│   │   ├── reports.ts
│   │   └── students.ts
│   ├── test/                     # Vitest setup and test declarations
│   ├── types/
│   │   └── index.ts              # Central TypeScript definitions
│   ├── utils/
│   │   ├── formatters.ts         # Currency, date, and display helpers
│   │   └── payments.ts           # Central payment and balance calculations
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── supabase/
│   └── migrations/
├── .env.example
├── index.html
├── package.json
├── tailwind.config.js
├── tsconfig.json
├── vite.config.ts
└── vitest.config.ts
```

### Architecture rules

- Pages do not query Supabase directly.
- Database operations live in `src/services/`.
- Hooks call services and manage loading, error, and local state.
- Payment, balance, and collection-total calculations live in `src/utils/payments.ts`.
- Shared TypeScript types live in `src/types/index.ts`.

## Database Schema

- **profiles** — User profiles extending `auth.users`, with `admin` and `mayor` roles.
- **students** — Student records, classification (`regular` / `irregular`), and archive flag.
- **collection_activities** — Payment activities, default amount due, deadline, active/archive flags.
- **student_dues** — Links a student to an activity with a custom amount due or exemption.
- **payments** — Payment transactions in centavos, with method, reference, date, and reversal fields.
- **payment_reversals** — Audit records for reversed payments.
- **audit_logs** — General insert/update/delete audit trail.

All tables have Row Level Security enabled.

### Roles

- **admin** — Full write access to students, activities, dues, and payments.
- **mayor** — Read access, plus the ability to insert new payments. Updating or deleting payments is admin-only under the current RLS policies.

The UI does not yet hide admin-only actions from mayors; this is tracked for the security phase.

## Available Scripts

```bash
npm run dev          # Start the Vite development server
npm run build        # Type-check and build for production
npm run preview      # Preview the production build
npm run lint         # Run ESLint
npm test             # Run all tests once
npm run test:watch   # Run tests in watch mode
npm run test:coverage
npm run seed:admin   # Create or update the admin account
```

## Testing

The current suite covers currency/date formatting and the centralized payment calculations, including:

- Reversed payments are excluded from balances.
- Unpaid, partial, paid, and exempt statuses.
- Expected, collected, outstanding, and status-count summaries.
- Overpayment handling.

Run the suite with:

```bash
npm test
```

## Reports and CSV Export

Reports are available from the **Reports** page:

- Collection Summary
- Student Payment Report
- Activity Progress Report
- Transaction History
- Unpaid Students Report
- Partial Payments Report

CSV exports escape quotes and newlines and prefix formula-like values to reduce spreadsheet injection risk. Reversed payments are excluded from collection totals and transaction exports.

## Backup and Restore

### Export

Go to **Settings → Data Management → Export All Data**. The JSON backup includes students, activities, student dues, payments, and payment reversals.

### Import

Select a backup JSON file and choose **Import Data**. The import validates the file structure and upserts records in dependency order. A failed step stops the import and reports which table failed; the current import is not a single database transaction, so keep a fresh backup before importing.

## Deployment

### Vercel

1. Push the repository to GitHub.
2. Import the project in Vercel.
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the project environment variables.
4. Build command: `npm run build`; output directory: `dist`.
5. Add a rewrite so client-side routes fall back to `index.html`:

```json
{ "source": "/(.*)", "destination": "/index.html" }
```

### Netlify

1. Connect the repository.
2. Build command: `npm run build`; publish directory: `dist`.
3. Add the same environment variables.
4. Add a `_redirects` file in `public/`:

```text
/*  /index.html  200
```

### Supabase production checklist

- [ ] Disable public sign-ups in Supabase (Authentication → Providers → Email → Disable "Allow new users to sign up").
- [ ] Run `npm run seed:admin` to create the administrator account.
- [ ] Enable database backups / point-in-time recovery where available.
- [ ] Configure custom SMTP for authentication emails.
- [ ] Review RLS policies after the security phase.
- [ ] Never expose the service-role key in the frontend.

## Known Limitations

These are intentionally **not** claimed as complete:

1. **Student dues are not generated automatically.** Creating a collection activity does not create `student_dues` rows yet. Payments can only be recorded against dues that already exist. This is the next planned feature phase.
2. **PWA support is not implemented.** There is no web app manifest or service worker yet.
3. **Role-aware UI is pending.** The database restricts admin writes, but the UI still shows edit/reverse actions to all users. A mayor attempting an admin-only action will receive a database permission error.
4. **Payment reversal is not atomic.** The payment is marked reversed and the reversal record is inserted in separate requests. A best-effort rollback is attempted if the audit insert fails; a database function will make this transactional in a later phase.
5. **Public sign-up is disabled.** Registration is handled exclusively through the admin seed script.
6. **Report filtering needs further work.** Classification filtering currently applies to the student list; dues and payments are not fully scoped to the selected classification/date range.

## Troubleshooting

### "Missing Supabase environment variables"

- Ensure `.env` exists and contains `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- Restart the dev server after changing `.env`.

### "Failed to fetch data"

- Verify the Supabase project is running.
- Confirm the migrations have been applied.
- Check that the signed-in user has the expected role and that RLS policies allow the operation.
- Inspect the browser console for the underlying Supabase error.

### Authentication issues

- Verify the Email provider is enabled.
- Check the redirect URLs in Supabase Auth settings.
- Clear browser cookies/cache if a stale session persists.

### Migration errors

- Run migrations in the order listed above.
- The seed migration is safe to re-run because it uses `ON CONFLICT DO NOTHING`.

## Roadmap

- **Phase 0 — Build recovery and architecture cleanup (complete)**: TypeScript/build recovery, centralized types and calculations, service-layer cleanup, Git baseline, documentation.
- **Phase 1 — Financial integrity and reporting**: Complete report scoping, expanded financial tests, and consistency checks.
- **Phase 2 — Dues workflow**: Transactional dues generation, student assignment, custom amounts, and exemptions.
- **Phase 3 — Security**: RLS hardening, role-aware UI, atomic reversals, and sign-up restrictions.
- **Phase 4 — PWA and UX polish**: Manifest, service worker, offline handling, and mobile refinements.

## License

MIT License — free to use for personal or educational purposes.
