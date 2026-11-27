# ClassPay - Class Payment Tracker

A responsive web application for tracking class payments and contributions. Built with React, TypeScript, Tailwind CSS, and Supabase.

## Features

- **Student Management**: Manage 41 preloaded regular students + unlimited irregular students
- **Collection Activities**: Create unlimited payment activities with custom amounts per student
- **Payment Recording**: Record full/partial payments with multiple methods (Cash, GCash, Bank Transfer)
- **Audit Trail**: Payment corrections with full history preservation
- **Reports**: Export CSV reports for summaries, students, activities, transactions
- **Responsive Design**: Works on mobile phones and desktop browsers
- **Secure**: Supabase Auth with Row Level Security

## Tech Stack

- **Frontend**: React 18 + TypeScript + Vite
- **Styling**: Tailwind CSS
- **Backend**: Supabase (PostgreSQL + Auth + Real-time)
- **Charts**: Recharts
- **Forms**: React Hook Form + Zod
- **Routing**: React Router v6
- **Testing**: Vitest + React Testing Library

## Prerequisites

- Node.js 18+ and npm
- Supabase account (free tier works)
- Git

## Quick Start

### 1. Clone and Install

```bash
cd classpay
npm install
```

### 2. Set Up Supabase

1. Create a new project at [supabase.com](https://supabase.com)
2. Go to Settings → API and copy:
   - Project URL
   - Anon (public) key
3. Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
# Edit .env with your Supabase credentials
```

### 3. Run Database Migrations

1. In Supabase Dashboard, go to SQL Editor
2. Run the migration files in order:
   - `supabase/migrations/20240101000000_initial_schema.sql`
   - `supabase/migrations/20240101000001_seed_regular_students.sql`

### 4. Configure Authentication

1. In Supabase Dashboard, go to Authentication → Settings
2. Enable Email provider
3. Optionally configure email templates
4. For first admin user, sign up through the app, then in Supabase Dashboard:
   - Go to Authentication → Users
   - Find your user and edit `raw_user_meta_data` to add `"role": "admin"`

### 5. Start Development Server

```bash
npm run dev
```

Open http://localhost:5173 in your browser.

## Project Structure

```
classpay/
├── public/                 # Static assets
├── src/
│   ├── components/         # React components
│   │   ├── ui/            # Reusable UI components
│   │   ├── Layout.tsx     # Main layout with navigation
│   │   └── ProtectedRoute.tsx
│   ├── context/           # React context providers
│   │   └── AuthContext.tsx
│   ├── hooks/             # Custom React hooks
│   ├── lib/               # Library configurations
│   │   └── supabase.ts    # Supabase client + types
│   ├── pages/             # Page components
│   │   ├── LoginPage.tsx
│   │   ├── DashboardPage.tsx
│   │   ├── StudentsPage.tsx
│   │   ├── IrregularStudentsPage.tsx
│   │   ├── ActivitiesPage.tsx
│   │   ├── PaymentsPage.tsx
│   │   ├── ReportsPage.tsx
│   │   └── SettingsPage.tsx
│   ├── services/          # Business logic services
│   ├── types/             # TypeScript type definitions
│   ├── utils/             # Utility functions
│   ├── App.tsx            # Main app with routing
│   ├── main.tsx           # Entry point
│   └── index.css          # Global styles + Tailwind
├── supabase/
│   └── migrations/        # Database migration files
├── .env.example           # Environment variables template
├── tailwind.config.js     # Tailwind configuration
├── tsconfig.json          # TypeScript configuration
├── vite.config.ts         # Vite configuration
└── package.json
```

## Database Schema

The application uses the following main tables:

- **profiles** - User profiles (extends auth.users)
- **students** - Student records (regular/irregular classification)
- **collection_activities** - Payment activities/collections
- **student_dues** - Junction table linking students to activities with custom amounts/exemptions
- **payments** - Payment transactions
- **payment_reversals** - Audit trail for payment corrections
- **audit_logs** - General audit logging

All tables have Row Level Security (RLS) policies restricting access to authenticated users.

## Deployment

### Deploy to Vercel

1. Push your code to GitHub
2. Import project in Vercel
3. Add environment variables:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Deploy

### Deploy to Netlify

1. Connect your GitHub repository
2. Build command: `npm run build`
3. Publish directory: `dist`
4. Add environment variables

### Supabase Production Checklist

- [ ] Enable Point-in-Time Recovery (PITR) in Database settings
- [ ] Configure custom SMTP for authentication emails
- [ ] Set up custom domain in Supabase Auth settings
- [ ] Review and tighten RLS policies if needed
- [ ] Enable database backups in Supabase Dashboard

## Using on Mobile and Desktop

After deployment, the app works on any device with a web browser:

1. **Desktop**: Open the deployed URL in Chrome/Firefox/Edge
2. **Mobile**: Open the same URL in Safari/Chrome mobile
3. **Sync**: Data is stored in Supabase, so changes sync automatically across devices
4. **Offline**: The app requires internet connection (no offline mode)

## Backup and Recovery

### Automated (Supabase)
- Daily backups with 7-day retention (Pro plan)
- Point-in-time recovery available

### Manual Export
1. Go to Settings → Data Management
2. Click "Export All Data" to download JSON backup
3. Store backup securely

### Restore from Backup
1. Go to Settings → Data Management
2. Select backup JSON file
3. Click "Import Data" (⚠️ overwrites existing data)

## CSV Export

Reports can be exported as CSV from the Reports page:
- Collection Summary
- Student Payment Report
- Activity Progress Report
- Transaction History
- Unpaid Students Report
- Partial Payments Report

## Troubleshooting

### "Missing Supabase environment variables"
- Ensure `.env` file exists with correct values
- Restart dev server after changing `.env`

### "Failed to fetch data"
- Check Supabase project is running
- Verify RLS policies allow authenticated access
- Check browser console for detailed errors

### "Authentication not working"
- Verify email provider is enabled in Supabase
- Check redirect URLs in Auth settings
- Clear browser cache/cookies

### "Migration errors"
- Run migrations in order
- Check for duplicate key conflicts (seed uses ON CONFLICT DO NOTHING)

## Development Commands

```bash
npm run dev          # Start development server
npm run build        # Build for production
npm run preview      # Preview production build
npm run lint         # Run ESLint
npm run test         # Run tests
npm run test:ui      # Run tests with UI
```

## Testing

```bash
# Run all tests
npm run test

# Run tests with coverage
npm run test -- --coverage

# Run tests in watch mode
npm run test -- --watch
```

## License

MIT License - Feel free to use for personal or educational purposes.

## Support

For issues or questions, please check the troubleshooting section or create an issue in the repository.