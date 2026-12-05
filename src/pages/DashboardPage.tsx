import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  ArrowRight,
  Award,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  CircleDot,
  ClipboardList,
  Clock3,
  Hand,
  PieChart,
  RefreshCw,
  TrendingUp,
  Users,
  Wallet,
  XCircle,
  Zap,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useDashboard } from '@/hooks/useDashboard';
import { formatCurrency, formatCurrencyCompact, formatDate } from '@/utils/formatters';
import { PAYMENT_METHODS, type PaymentWithRelations } from '@/types';

const METHOD_STYLES: Record<string, string> = {
  cash: 'bg-success-container text-on-success-container',
  gcash: 'bg-info-container text-on-info-container',
  bank_transfer: 'bg-violet-container text-on-violet-container',
  other: 'bg-light-surface-container text-light-on-surface-variant',
};

function percent(value: number, total: number): number {
  return total > 0 ? Math.round((value / total) * 100) : 0;
}

function getSchoolYear(date = new Date()): string {
  const year = date.getFullYear();
  const start = date.getMonth() >= 5 ? year : year - 1;
  return `${start}–${start + 1}`;
}

function monthLabel(key: string): string {
  const [year, month] = key.split('-').map(Number);
  if (!year || !month) return key;
  return new Date(year, month - 1, 1).toLocaleString('en-PH', { month: 'short' });
}

function shortLabel(value: string): string {
  return value.length > 16 ? `${value.slice(0, 14)}…` : value;
}

function studentName(transaction: PaymentWithRelations): string {
  const student = transaction.student_due?.student;
  if (!student) return 'Unknown student';
  return [student.first_name, student.last_name].filter(Boolean).join(' ');
}

function methodLabel(method: string): string {
  return PAYMENT_METHODS.find((item) => item.value === method)?.label ?? 'Other';
}

function EmptyState({ children }: { children: string }) {
  return (
    <div className="flex h-full min-h-40 items-center justify-center rounded-xl bg-light-surface-container-low px-4 text-center font-body text-sm text-light-on-surface-variant">
      {children}
    </div>
  );
}

function DashboardSkeleton({ displayName }: { displayName: string }) {
  return (
    <div className="min-h-screen bg-light-background">
      <header className="bg-gradient-to-r from-header-start to-header-end px-4 py-5 text-white sm:px-6">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15">
              <Hand className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-headline text-xl font-bold sm:text-2xl">
                Welcome back, {displayName}!
              </h1>
              <p className="font-body text-sm text-white/85">Loading your class collection overview…</p>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 px-4 py-5 sm:px-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((item) => (
            <div
              key={item}
              className="h-28 animate-pulse rounded-2xl border border-light-outline-variant/60 bg-light-surface-container"
            />
          ))}
        </div>
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="h-72 animate-pulse rounded-2xl border border-light-outline-variant bg-light-surface-container" />
          <div className="h-72 animate-pulse rounded-2xl border border-light-outline-variant bg-light-surface-container" />
        </div>
        <div className="h-80 animate-pulse rounded-2xl border border-light-outline-variant bg-light-surface-container" />
      </main>
    </div>
  );
}

export function DashboardPage() {
  const { stats, loading, error, refresh } = useDashboard();
  const { user, profile } = useAuth();

  const displayName =
    profile?.full_name?.trim() || user?.email?.split('@')[0] || 'Class Mayor';
  const schoolYear = getSchoolYear();

  if (loading && !stats) {
    return <DashboardSkeleton displayName={displayName} />;
  }

  if (error && !stats) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-light-background p-6">
        <div className="w-full max-w-md rounded-2xl border border-light-outline-variant bg-white p-8 text-center shadow-sm">
          <AlertCircle className="mx-auto h-12 w-12 text-light-error" aria-hidden="true" />
          <h1 className="mt-4 font-headline text-xl font-bold text-light-on-surface">
            Could not load the dashboard
          </h1>
          <p className="mt-2 font-body text-sm text-light-on-surface-variant">{error}</p>
          <button
            type="button"
            onClick={refresh}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-primary-brand px-4 py-2.5 font-label text-sm font-semibold text-white transition-colors hover:bg-primary-700"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Retry
          </button>
        </div>
      </div>
    );
  }

  const totalStudents = stats?.total_active_students ?? 0;
  const totalDue = stats?.total_amount_due ?? 0;
  const collected = stats?.total_amount_collected ?? 0;
  const outstanding = stats?.total_remaining_balance ?? 0;
  const collectedPercent = percent(collected, totalDue);
  const outstandingPercent = percent(outstanding, totalDue);

  const statusItems = [
    {
      label: 'Fully Paid',
      value: stats?.paid_students ?? 0,
      icon: CheckCircle2,
      iconClass: 'bg-success-container text-success',
      barClass: 'bg-success',
    },
    {
      label: 'Partially Paid',
      value: stats?.partially_paid_students ?? 0,
      icon: CircleDot,
      iconClass: 'bg-warning-container text-warning',
      barClass: 'bg-warning',
    },
    {
      label: 'Unpaid',
      value: stats?.unpaid_students ?? 0,
      icon: XCircle,
      iconClass: 'bg-light-error-container text-light-error',
      barClass: 'bg-light-error',
    },
    {
      label: 'Exempt',
      value: stats?.exempt_students ?? 0,
      icon: Award,
      iconClass: 'bg-violet-container text-light-secondary',
      barClass: 'bg-light-secondary',
    },
  ];
  const statusTotal = statusItems.reduce((total, item) => total + item.value, 0);

  const activityData = [...(stats?.activity_progress ?? [])]
    .sort((a, b) => b.total_due - a.total_due)
    .slice(0, 4)
    .map((activity) => ({
      name: activity.activity_name,
      collected: activity.total_collected,
      remaining: activity.total_remaining,
    }));

  const trendData = [...(stats?.monthly_payment_totals ?? [])]
    .sort((a, b) => a.month.localeCompare(b.month))
    .slice(-6)
    .map((entry) => ({
      month: monthLabel(entry.month),
      collected: entry.collected,
    }));

  const recentTransactions = (stats?.recent_transactions ?? []).slice(0, 5);
  const outstandingBalances = (stats?.top_outstanding_balances ?? []).slice(0, 5);
  const collectionActivities = [...(stats?.activity_progress ?? [])]
    .sort((a, b) => b.total_due - a.total_due)
    .slice(0, 4);

  return (
    <div className="min-h-screen bg-light-background">
      <header className="bg-gradient-to-r from-header-start to-header-end px-4 py-5 text-light-on-primary sm:px-6">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-light-on-primary/15">
              <Hand className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-headline text-xl font-bold text-balance sm:text-2xl">
                Welcome back, {displayName}!
              </h1>
              <p className="font-body text-sm text-pretty text-light-on-primary/85">
                Here&apos;s your class collection overview.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={refresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-full bg-light-on-primary/15 px-3 py-1.5 font-label text-xs font-semibold text-light-on-primary ring-1 ring-light-on-primary/20 transition-colors hover:bg-light-on-primary/25 disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              Refresh
            </button>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-light-on-primary/20 bg-light-on-primary/15 px-3 py-1.5 text-light-on-primary">
              <CalendarDays className="h-4 w-4" aria-hidden="true" />
              <span className="font-label text-xs font-semibold tabular-nums">
                SY {schoolYear}
              </span>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 px-4 py-5 sm:px-6">
        <section aria-label="Key metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <article className="flex h-full items-center gap-4 rounded-2xl border border-light-outline-variant/60 bg-light-primary-container p-5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-brand text-light-on-primary">
              <Users className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="font-body text-[13px] text-light-on-primary-container">Total Students</p>
              <p className="font-headline text-[28px] font-bold leading-tight tabular-nums text-light-on-surface">
                {totalStudents}
              </p>
              <p className="font-label text-xs font-semibold text-on-success-container">
                Active roster
              </p>
            </div>
          </article>

          <article className="flex h-full items-center gap-4 rounded-2xl border border-light-outline-variant/60 bg-violet-container p-5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-light-secondary text-light-on-secondary">
              <Wallet className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="font-body text-[13px] text-on-violet-container">Total Due</p>
              <p className="font-headline text-[28px] font-bold leading-tight tabular-nums text-light-on-surface">
                {formatCurrencyCompact(totalDue)}
              </p>
              <p className="font-label text-xs font-semibold text-light-secondary">
                Expected collection
              </p>
            </div>
          </article>

          <article className="flex h-full items-center gap-4 rounded-2xl border border-light-outline-variant/60 bg-success-container p-5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-success text-on-success">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="font-body text-[13px] text-on-success-container">Collected</p>
              <p className="font-headline text-[28px] font-bold leading-tight tabular-nums text-light-on-surface">
                {formatCurrencyCompact(collected)}
              </p>
              <p className="font-label text-xs font-semibold tabular-nums text-success">
                {collectedPercent}% of total due
              </p>
            </div>
          </article>

          <article className="flex h-full items-center gap-4 rounded-2xl border border-light-outline-variant/60 bg-warning-container p-5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-warning text-on-warning">
              <Clock3 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="font-body text-[13px] text-on-warning-container">Outstanding</p>
              <p className="font-headline text-[28px] font-bold leading-tight tabular-nums text-light-on-surface">
                {formatCurrencyCompact(outstanding)}
              </p>
              <p className="font-label text-xs font-semibold tabular-nums text-warning">
                {outstandingPercent}% remaining
              </p>
            </div>
          </article>
        </section>

        <section className="grid gap-5 lg:grid-cols-2">
          <article className="flex h-full flex-col justify-between gap-5 rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest p-5 shadow-sm">
            <header className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <PieChart className="h-5 w-5 text-light-primary" aria-hidden="true" />
                <h2 className="font-title text-base font-bold text-light-on-surface">
                  Student Payment Status
                </h2>
              </div>
              <Link
                to="/students"
                className="inline-flex items-center gap-1 font-label text-xs font-semibold text-light-primary hover:underline"
              >
                View Details
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </header>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {statusItems.map((item) => (
                <div key={item.label} className="flex flex-col items-center gap-1 text-center">
                  <div className={`mb-1 flex h-8 w-8 items-center justify-center rounded-full ${item.iconClass}`}>
                    <item.icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <span className="font-headline text-2xl font-bold tabular-nums text-light-on-surface">
                    {item.value}
                  </span>
                  <span className="font-label text-xs font-semibold text-light-on-surface">
                    {item.label}
                  </span>
                  <span className="font-body text-[11px] tabular-nums text-light-on-surface-variant">
                    ({percent(item.value, statusTotal)}%)
                  </span>
                </div>
              ))}
            </div>

            <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-light-surface-container">
              {statusTotal > 0 ? (
                statusItems.map((item) => (
                  <div
                    key={item.label}
                    className={`h-full ${item.barClass}`}
                    style={{ width: `${percent(item.value, statusTotal)}%` }}
                    title={`${item.label}: ${percent(item.value, statusTotal)}%`}
                  />
                ))
              ) : (
                <div className="h-full w-full bg-light-surface-container-high" />
              )}
            </div>
          </article>

          <article className="flex h-full flex-col gap-4 rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest p-5 shadow-sm">
            <header className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-light-primary" aria-hidden="true" />
                <h2 className="font-title text-base font-bold text-light-on-surface">
                  Collection by Activity
                </h2>
              </div>
              <div className="flex items-center gap-4">
                <span className="inline-flex items-center gap-1.5 font-label text-xs font-semibold text-light-on-surface-variant">
                  <span className="h-2.5 w-2.5 rounded-full bg-primary-brand" />
                  Collected
                </span>
                <span className="inline-flex items-center gap-1.5 font-label text-xs font-semibold text-light-on-surface-variant">
                  <span className="h-2.5 w-2.5 rounded-full bg-light-secondary-container" />
                  Remaining
                </span>
              </div>
            </header>

            <div className="h-60 w-full">
              {activityData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={activityData} margin={{ top: 24, right: 8, left: -12, bottom: 0 }} barGap={6}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E6F0" />
                    <XAxis
                      dataKey="name"
                      tickFormatter={(value) => shortLabel(String(value))}
                      tick={{ fill: '#434655', fontSize: 11 }}
                      tickLine={false}
                      axisLine={{ stroke: '#C3C6D7' }}
                      interval={0}
                    />
                    <YAxis
                      tickFormatter={(value) => formatCurrencyCompact(Number(value))}
                      tick={{ fill: '#737686', fontSize: 11 }}
                      tickLine={false}
                      axisLine={false}
                      width={58}
                    />
                    <Tooltip
                      formatter={(value, name) => [
                        formatCurrency(typeof value === 'number' ? value : 0),
                        name === 'collected' ? 'Collected' : 'Remaining',
                      ]}
                      contentStyle={{
                        borderRadius: 12,
                        borderColor: '#E2E6F0',
                        fontFamily: 'Instrument Sans, sans-serif',
                        fontSize: 12,
                      }}
                    />
                    <Bar dataKey="collected" name="Collected" fill="#1D5CE5" radius={[6, 6, 0, 0]} maxBarSize={28} />
                    <Bar dataKey="remaining" name="Remaining" fill="#9F94FA" radius={[6, 6, 0, 0]} maxBarSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <EmptyState>No active collection activities</EmptyState>
              )}
            </div>
          </article>
        </section>

        <section className="grid gap-5 lg:grid-cols-2">
          <article className="flex h-full flex-col gap-4 rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest p-5 shadow-sm">
            <header className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-light-primary" aria-hidden="true" />
                <h2 className="font-title text-base font-bold text-light-on-surface">
                  Payment Collection Trend
                </h2>
              </div>
              <span className="rounded-lg border border-light-outline-variant bg-light-surface-container-low px-3 py-1 font-label text-xs font-semibold text-light-on-surface-variant">
                Last 6 months
              </span>
            </header>

            <div className="h-56 w-full">
              {trendData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trendData} margin={{ top: 16, right: 8, left: -12, bottom: 0 }}>
                    <defs>
                      <linearGradient id="dashboardTrendFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#1D5CE5" stopOpacity={0.22} />
                        <stop offset="100%" stopColor="#1D5CE5" stopOpacity={0.01} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E6F0" />
                    <XAxis
                      dataKey="month"
                      tick={{ fill: '#434655', fontSize: 11 }}
                      tickLine={false}
                      axisLine={{ stroke: '#C3C6D7' }}
                    />
                    <YAxis
                      tickFormatter={(value) => formatCurrencyCompact(Number(value))}
                      tick={{ fill: '#737686', fontSize: 11 }}
                      tickLine={false}
                      axisLine={false}
                      width={58}
                    />
                    <Tooltip
                      formatter={(value) => [
                        formatCurrency(typeof value === 'number' ? value : 0),
                        'Recorded',
                      ]}
                      contentStyle={{
                        borderRadius: 12,
                        borderColor: '#E2E6F0',
                        fontFamily: 'Instrument Sans, sans-serif',
                        fontSize: 12,
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="collected"
                      name="Recorded"
                      stroke="#1D5CE5"
                      strokeWidth={2.5}
                      fill="url(#dashboardTrendFill)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <EmptyState>No payment data recorded yet</EmptyState>
              )}
            </div>
          </article>

          <article className="flex h-full flex-col gap-4 rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest p-5 shadow-sm">
            <header className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Zap className="h-5 w-5 text-warning" aria-hidden="true" />
                <h2 className="font-title text-base font-bold text-light-on-surface">
                  Recent Transactions
                </h2>
              </div>
              <Link
                to="/payments"
                className="inline-flex items-center gap-1 font-label text-xs font-semibold text-light-primary hover:underline"
              >
                View All
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </header>

            {recentTransactions.length > 0 ? (
              <div className="w-full overflow-x-auto rounded-xl border border-light-outline-variant">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-light-outline-variant bg-light-surface-container-low">
                      <th scope="col" className="whitespace-nowrap px-2.5 py-2 font-label text-xs font-semibold text-light-on-surface-variant">Student</th>
                      <th scope="col" className="whitespace-nowrap px-2.5 py-2 font-label text-xs font-semibold text-light-on-surface-variant">Activity</th>
                      <th scope="col" className="whitespace-nowrap px-2.5 py-2 font-label text-xs font-semibold text-light-on-surface-variant">Amount</th>
                      <th scope="col" className="whitespace-nowrap px-2.5 py-2 font-label text-xs font-semibold text-light-on-surface-variant">Date</th>
                      <th scope="col" className="whitespace-nowrap px-2.5 py-2 font-label text-xs font-semibold text-light-on-surface-variant">Method</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {recentTransactions.map((transaction) => (
                      <tr key={transaction.id}>
                        <td className="whitespace-nowrap px-2.5 py-2 font-body text-[13px] text-light-on-surface">
                          {studentName(transaction)}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2 font-body text-[13px] text-light-on-surface-variant">
                          {transaction.student_due?.activity?.name ?? '—'}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2 font-label text-xs font-semibold tabular-nums text-light-on-surface">
                          {formatCurrency(transaction.amount)}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2 font-body text-[13px] tabular-nums text-light-on-surface-variant">
                          {formatDate(transaction.payment_date)}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2">
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 font-label text-[11px] font-semibold ${
                              METHOD_STYLES[transaction.payment_method] ?? METHOD_STYLES.other
                            }`}
                          >
                            {methodLabel(transaction.payment_method)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState>No recent transactions</EmptyState>
            )}
          </article>
        </section>

        <section className="grid gap-5 lg:grid-cols-2">
          <article className="flex h-full flex-col gap-4 rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest p-5 shadow-sm">
            <header className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-5 w-5 text-light-error" aria-hidden="true" />
                <h2 className="font-title text-base font-bold text-light-on-surface">
                  Outstanding Balances
                </h2>
              </div>
              <Link
                to="/students"
                className="inline-flex items-center gap-1 font-label text-xs font-semibold text-light-primary hover:underline"
              >
                View All
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </header>

            {outstandingBalances.length > 0 ? (
              <div className="w-full overflow-x-auto rounded-xl border border-light-outline-variant">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-light-outline-variant bg-light-surface-container-low">
                      <th scope="col" className="whitespace-nowrap px-2.5 py-2 font-label text-xs font-semibold text-light-on-surface-variant">Student</th>
                      <th scope="col" className="whitespace-nowrap px-2.5 py-2 font-label text-xs font-semibold text-light-on-surface-variant">Activity</th>
                      <th scope="col" className="whitespace-nowrap px-2.5 py-2 font-label text-xs font-semibold text-light-on-surface-variant">Due</th>
                      <th scope="col" className="whitespace-nowrap px-2.5 py-2 font-label text-xs font-semibold text-light-on-surface-variant">Paid</th>
                      <th scope="col" className="whitespace-nowrap px-2.5 py-2 font-label text-xs font-semibold text-light-on-surface-variant">Balance</th>
                      <th scope="col" className="whitespace-nowrap px-2.5 py-2 font-label text-xs font-semibold text-light-on-surface-variant">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {outstandingBalances.map((balance) => {
                      const status =
                        balance.balance <= 0
                          ? { label: 'Paid', className: 'bg-success-container text-on-success-container' }
                          : balance.total_paid > 0
                            ? { label: 'Partial', className: 'bg-warning-container text-on-warning-container' }
                            : { label: 'Unpaid', className: 'bg-light-error-container text-light-on-error-container' };

                      return (
                        <tr key={`${balance.student_id}-${balance.activity_name}`}>
                          <td className="whitespace-nowrap px-2.5 py-2.5 font-body text-[13px] text-light-on-surface">
                            {balance.student_name}
                          </td>
                          <td className="whitespace-nowrap px-2.5 py-2.5 font-body text-[13px] text-light-on-surface-variant">
                            {balance.activity_name}
                          </td>
                          <td className="whitespace-nowrap px-2.5 py-2.5 font-body text-[13px] tabular-nums text-light-on-surface">
                            {formatCurrency(balance.amount_due)}
                          </td>
                          <td className="whitespace-nowrap px-2.5 py-2.5 font-body text-[13px] tabular-nums text-light-on-surface">
                            {formatCurrency(balance.total_paid)}
                          </td>
                          <td className="whitespace-nowrap px-2.5 py-2.5 font-label text-xs font-semibold tabular-nums text-light-on-surface">
                            {formatCurrency(balance.balance)}
                          </td>
                          <td className="whitespace-nowrap px-2.5 py-2.5">
                            <span className={`inline-flex items-center rounded-full px-2 py-0.5 font-label text-[11px] font-semibold ${status.className}`}>
                              {status.label}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState>No outstanding balances</EmptyState>
            )}
          </article>

          <article className="flex h-full flex-col gap-4 rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest p-5 shadow-sm">
            <header className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ClipboardList className="h-5 w-5 text-light-primary" aria-hidden="true" />
                <h2 className="font-title text-base font-bold text-light-on-surface">
                  Collection Activities
                </h2>
              </div>
              <Link
                to="/activities"
                className="inline-flex items-center gap-1 font-label text-xs font-semibold text-light-primary hover:underline"
              >
                View All
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </header>

            {collectionActivities.length > 0 ? (
              <div className="w-full overflow-x-auto rounded-xl border border-light-outline-variant">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-light-outline-variant bg-light-surface-container-low">
                      <th scope="col" className="whitespace-nowrap px-2.5 py-2 font-label text-xs font-semibold text-light-on-surface-variant">Activity</th>
                      <th scope="col" className="whitespace-nowrap px-2.5 py-2 font-label text-xs font-semibold text-light-on-surface-variant">Due</th>
                      <th scope="col" className="whitespace-nowrap px-2.5 py-2 font-label text-xs font-semibold text-light-on-surface-variant">Collected</th>
                      <th scope="col" className="whitespace-nowrap px-2.5 py-2 font-label text-xs font-semibold text-light-on-surface-variant">Remaining</th>
                      <th scope="col" className="whitespace-nowrap px-2.5 py-2 font-label text-xs font-semibold text-light-on-surface-variant">Progress</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {collectionActivities.map((activity) => {
                      const progress = Math.min(100, Math.max(0, activity.progress_percentage));
                      const barClass =
                        progress >= 100 ? 'bg-success' : progress >= 50 ? 'bg-primary-brand' : 'bg-warning';

                      return (
                        <tr key={activity.activity_id}>
                          <td className="whitespace-nowrap px-2.5 py-2.5 font-body text-[13px] text-light-on-surface">
                            {activity.activity_name}
                          </td>
                          <td className="whitespace-nowrap px-2.5 py-2.5 font-body text-[13px] tabular-nums text-light-on-surface">
                            {formatCurrency(activity.total_due)}
                          </td>
                          <td className="whitespace-nowrap px-2.5 py-2.5 font-body text-[13px] tabular-nums text-light-on-surface">
                            {formatCurrency(activity.total_collected)}
                          </td>
                          <td className="whitespace-nowrap px-2.5 py-2.5 font-body text-[13px] tabular-nums text-light-on-surface">
                            {formatCurrency(activity.total_remaining)}
                          </td>
                          <td className="whitespace-nowrap px-2.5 py-2.5">
                            <div className="flex items-center gap-2">
                              <div className="h-2 w-12 overflow-hidden rounded-full bg-light-surface-container">
                                <div className={`h-full rounded-full ${barClass}`} style={{ width: `${progress}%` }} />
                              </div>
                              <span className="font-label text-[11px] font-semibold tabular-nums text-light-on-surface-variant">
                                {progress}%
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState>No active collection activities</EmptyState>
            )}
          </article>
        </section>
      </main>
    </div>
  );
}
