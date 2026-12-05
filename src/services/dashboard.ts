import { supabase } from '@/lib/supabase';
import type {
  DashboardStats,
  MonthlyPaymentTotal,
  PaymentWithRelations,
  Student,
} from '@/types';

export interface DashboardFilters {
  dateFrom?: string;
  dateTo?: string;
}

export interface OutstandingBalanceSource {
  student_id: string;
  activity_id: string;
  balance: number;
  amount_due: number;
  total_paid: number;
  payment_status?: 'unpaid' | 'partial' | 'paid' | 'exempt';
}

/**
 * Dashboard service backed by the Phase 1 database views.
 *
 * All financial calculations use the database views so that reversed payments,
 * archived records, and exemptions are handled consistently across every
 * dashboard metric and report:
 *
 *  - v_due_balances: per-due expected/collected/balance and status. Dashboard
 *                    totals are computed from these rows after restricting them
 *                    to the active roster AND active activities, so dues that
 *                    belong to an archived activity never leak into totals.
 *  - v_activity_progress: per-activity aggregates, derived from v_student_totals.
 *  - v_student_totals: only used indirectly; the dashboard does not sum it
 *                      because it includes dues from archived activities.
 *
 * These views expose BOTH active and archived records. Dashboard metrics therefore
 * reference only the active roster (is_archived = false on students) and active,
 * non-archived activities.
 */
export class DashboardService {
  async getDashboardStats(filters: DashboardFilters = {}) {
    const { dateFrom, dateTo } = filters;
    const [
      dueBalancesResult,
      activeStudentsResult,
      activitiesResult,
      activityProgressResult,
      monthlyPaymentsResult,
      recentPaymentsResult,
    ] = await Promise.all([
      supabase.from('v_due_balances').select('*'),
      supabase
        .from('students')
        .select('id, last_name, first_name, middle_name')
        .eq('is_archived', false),
      supabase
        .from('collection_activities')
        .select('*')
        .eq('is_active', true)
        .eq('is_archived', false),
      supabase.from('v_activity_progress').select('*'),
      this.getMonthlyPaymentTotals({ dateFrom, dateTo }),
      this.getRecentPayments(),
    ]);

    const error =
      dueBalancesResult.error ||
      activeStudentsResult.error ||
      activitiesResult.error ||
      activityProgressResult.error ||
      monthlyPaymentsResult.error ||
      recentPaymentsResult.error ||
      null;

    if (error) {
      return { data: null, error };
    }

    const activeStudentsMap = new Map<string, Student>();
    for (const student of activeStudentsResult.data || []) {
      activeStudentsMap.set(student.id, student as Student);
    }
    const activeStudentIds = new Set(activeStudentsMap.keys());

    const activeActivitiesMap = new Map<string, { id: string; name: string }>();
    for (const activity of activitiesResult.data || []) {
      activeActivitiesMap.set(activity.id, { id: activity.id, name: activity.name });
    }
    const activeActivityIds = new Set(activeActivitiesMap.keys());

    const dueBalances = ((dueBalancesResult.data || []) as OutstandingBalanceSource[]).filter(
      (entry) =>
        activeStudentIds.has(entry.student_id) && activeActivityIds.has(entry.activity_id)
    );
    const activityProgress = (activityProgressResult.data || [])
      .filter((entry) => activeActivityIds.has(entry.activity_id));

    const monthlyPayments = (monthlyPaymentsResult.data || []) as MonthlyPaymentTotal[];
    const totals = summarizeDueBalances(dueBalances);

    const totalActiveStudents = activeStudentsMap.size;
    const totalCollectionActivities = activeActivitiesMap.size;

    const totalAmountDue = totals.totalAmountDue;
    const totalAmountCollected = totals.totalAmountCollected;
    const totalRemainingBalance = totals.totalRemainingBalance;
    const paidStudents = totals.paidStudents;
    const partiallyPaidStudents = totals.partiallyPaidStudents;
    const unpaidStudents = totals.unpaidStudents;
    const exemptStudents = totals.exemptStudents;

    const activityProgressList = activityProgress.map((entry) => ({
      activity_id: entry.activity_id,
      activity_name: activeActivitiesMap.get(entry.activity_id)?.name ?? 'Unknown',
      total_students: entry.total_students,
      total_due: entry.total_due,
      total_collected: entry.total_collected,
      total_remaining: entry.total_remaining,
      paid_count: entry.paid_count,
      partial_count: entry.partial_count,
      unpaid_count: entry.unpaid_count,
      exempt_count: entry.exempt_count,
      // Older view definitions did not expose progress_percentage.
      progress_percentage:
        entry.progress_percentage ??
        (entry.total_due > 0
          ? Math.min(100, Math.round((entry.total_collected / entry.total_due) * 100))
          : 0),
    }));

    const topOutstandingBalances = dueBalances
      .filter((entry) => entry.balance > 0)
      .sort((a, b) => b.balance - a.balance)
      .slice(0, 10)
      .map((entry) => {
        const student = activeStudentsMap.get(entry.student_id);
        return {
          student_id: entry.student_id,
          student_name: student ? fullName(student) : 'Unknown',
          activity_name: activeActivitiesMap.get(entry.activity_id)?.name ?? 'Unknown',
          balance: entry.balance,
          amount_due: entry.amount_due,
          total_paid: entry.total_paid,
        };
      });

    const data: DashboardStats = {
      total_active_students: totalActiveStudents,
      total_collection_activities: totalCollectionActivities,
      total_amount_due: totalAmountDue,
      total_amount_collected: totalAmountCollected,
      total_remaining_balance: totalRemainingBalance,
      paid_students: paidStudents,
      partially_paid_students: partiallyPaidStudents,
      unpaid_students: unpaidStudents,
      exempt_students: exemptStudents,
      recent_transactions: recentPaymentsResult.data || [],
      activity_progress: activityProgressList,
      monthly_payment_totals: monthlyPayments,
      top_outstanding_balances: topOutstandingBalances,
    };

    return { data, error: null };
  }

  private async getMonthlyPaymentTotals(filters: DashboardFilters = {}) {
    const { dateFrom, dateTo } = filters;
    let query = supabase
      .from('payments')
      .select('id, amount, is_reversed, payment_date')
      .eq('is_reversed', false);
    if (dateFrom) query = query.gte('payment_date', dateFrom);
    if (dateTo) query = query.lte('payment_date', dateTo);

    const { data, error } = await query.order('payment_date', { ascending: true });
    if (error) return { data: null, error };

    const buckets = new Map<string, { collected: number; count: number }>();
    for (const payment of data || []) {
      const date = new Date(payment.payment_date);
      const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      const bucket = buckets.get(monthKey) ?? { collected: 0, count: 0 };
      bucket.collected += payment.amount;
      bucket.count += 1;
      buckets.set(monthKey, bucket);
    }

    const monthly = Array.from(buckets.entries()).map(([month, value]) => ({
      month,
      collected: value.collected,
      payment_count: value.count,
    }));

    return { data: monthly, error: null };
  }

  private async getRecentPayments() {
    const { data, error } = await supabase
      .from('payments')
      .select(
        '*, student_due:student_dues(*, student:students(*), activity:collection_activities(*))'
      )
      .eq('is_reversed', false)
      .order('payment_date', { ascending: false })
      .limit(10);
    return {
      data: (data || []) as PaymentWithRelations[],
      error,
    };
  }
}

function dueStatus(entry: OutstandingBalanceSource) {
  if (entry.payment_status) return entry.payment_status;
  // Fallback for older view definitions that do not expose payment_status.
  if (entry.balance === 0 && entry.total_paid === 0) return 'exempt';
  if (entry.total_paid >= entry.amount_due) return 'paid';
  if (entry.total_paid > 0) return 'partial';
  return 'unpaid';
}

/**
 * Aggregates per-due rows that have already been restricted to the active
 * roster and active activities. Exempt dues contribute zero expected amount.
 */
function summarizeDueBalances(entries: OutstandingBalanceSource[]) {
  let totalAmountDue = 0;
  let totalAmountCollected = 0;
  let totalRemainingBalance = 0;
  let paidStudents = 0;
  let partiallyPaidStudents = 0;
  let unpaidStudents = 0;
  let exemptStudents = 0;

  for (const entry of entries) {
    const status = dueStatus(entry);
    totalAmountDue += status === 'exempt' ? 0 : entry.amount_due;
    totalAmountCollected += entry.total_paid;
    totalRemainingBalance += entry.balance;

    if (status === 'paid') paidStudents += 1;
    else if (status === 'partial') partiallyPaidStudents += 1;
    else if (status === 'exempt') exemptStudents += 1;
    else unpaidStudents += 1;
  }

  return {
    totalAmountDue,
    totalAmountCollected,
    totalRemainingBalance,
    paidStudents,
    partiallyPaidStudents,
    unpaidStudents,
    exemptStudents,
  };
}

function fullName(student: Pick<Student, 'last_name' | 'first_name' | 'middle_name'>): string {
  return [student.last_name, student.first_name, student.middle_name]
    .filter((part): part is string => Boolean(part && part.trim()))
    .join(' ');
}

export const dashboardService = new DashboardService();
