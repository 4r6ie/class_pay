import { supabase } from '@/lib/supabase';
import type {
  CollectionActivity,
  PaymentWithRelations,
  Student,
  StudentDueWithRelations,
} from '@/types';
import { calculateCollectionSummary } from '@/utils/payments';

export interface ReportFilters {
  dateFrom: string;
  dateTo: string;
  activityId?: string;
  studentId?: string;
  paymentStatus?: 'all' | 'paid' | 'partial' | 'unpaid' | 'exempt';
  paymentMethod?: 'all' | 'cash' | 'gcash' | 'bank_transfer' | 'other';
  classificationFilter?: 'all' | 'regular' | 'irregular';
}

export interface ReportData {
  students: Student[];
  activities: CollectionActivity[];
  student_dues: StudentDueWithRelations[];
  payments: PaymentWithRelations[];
}

export interface SummaryReport {
  totalExpected: number;
  totalCollected: number;
  totalOutstanding: number;
  fullyPaid: number;
  partiallyPaid: number;
  unpaid: number;
  exempt: number;
}

/**
 * Reports service.
 *
 * Every report is derived from the same filtered record set so that the
 * dashboard, payment history, and reports always reconcile against one source
 * of truth. Filters are applied as follows:
 *
 *  - dateFrom / dateTo   : payments only (aggregation window).
 *  - activityId          : the chosen collection activities.
 *  - studentId           : one student's dues and payments.
 *  - paymentMethod       : payments only (which methods contributed).
 *  - paymentStatus       : payments whose parent student_due holds this status.
 *  - classificationFilter: the student roster subset (regular / irregular).
 *
 * Reversed payments and archived records are excluded, and exemptions are
 * respected, via the database views and the shared calculation helpers.
 */
export class ReportsService {
  async getReportData(filters: ReportFilters) {
    const {
      dateFrom,
      dateTo,
      activityId,
      studentId,
      paymentStatus = 'all',
      paymentMethod = 'all',
      classificationFilter = 'all',
    } = filters;

    // Students: active roster subset.
    let studentsQuery = supabase.from('students').select('*').eq('is_archived', false);
    if (classificationFilter !== 'all') {
      studentsQuery = studentsQuery.eq('classification', classificationFilter);
    }
    if (studentId) {
      studentsQuery = studentsQuery.eq('id', studentId);
    }

    // Activities: active only.
    let activitiesQuery = supabase.from('collection_activities').select('*').eq('is_archived', false);
    if (activityId) {
      activitiesQuery = activitiesQuery.eq('id', activityId);
    }

    // The roster and activity list define the scope. Dues and payments are
    // fetched next and then restricted to exactly those students/activities,
    // so a classification filter cannot leak unrelated dues into the totals.
    const [studentsResult, activitiesResult] = await Promise.all([
      studentsQuery,
      activitiesQuery,
    ]);

    if (studentsResult.error || activitiesResult.error) {
      return { data: null, error: studentsResult.error || activitiesResult.error };
    }

    const students = (studentsResult.data || []) as Student[];
    const activities = (activitiesResult.data || []) as CollectionActivity[];
    const studentIds = new Set(students.map((student) => student.id));
    const activityIds = new Set(activities.map((activity) => activity.id));

    const [duesResult, paymentsResult] = await Promise.all([
      supabase
        .from('student_dues')
        .select('*, student:students(*), activity:collection_activities(*)'),
      supabase
        .from('payments')
        .select(
          '*, student_due:student_dues(*, student:students(*), activity:collection_activities(*))'
        )
        .eq('is_reversed', false),
    ]);

    if (duesResult.error || paymentsResult.error) {
      return { data: null, error: duesResult.error || paymentsResult.error };
    }

    const allDues = ((duesResult.data || []) as StudentDueWithRelations[]).filter(
      (due) => studentIds.has(due.student_id) && activityIds.has(due.activity_id)
    );
    const dueById = new Map(allDues.map((due) => [due.id, due]));

    // Status must be computed from every active payment for the due, not only
    // the payments that fall inside the date/method window.
    const allScopedPayments = ((paymentsResult.data || []) as PaymentWithRelations[]).filter(
      (payment) => !payment.is_reversed && dueById.has(payment.student_due_id)
    );

    let studentDues = allDues;
    let payments = allScopedPayments;

    if (paymentStatus !== 'all') {
      const statuses = this.computePaymentStatuses(studentDues, allScopedPayments);
      studentDues = studentDues.filter((due) => statuses.get(due.id) === paymentStatus);
      const filteredDueIds = new Set(studentDues.map((due) => due.id));
      payments = payments.filter((payment) => filteredDueIds.has(payment.student_due_id));
    }

    if (dateFrom) {
      const fromDate = normalizeDateOnly(dateFrom);
      payments = payments.filter(
        (payment) => normalizeDateOnly(payment.payment_date) >= fromDate
      );
    }
    if (dateTo) {
      const toDate = normalizeDateOnly(dateTo);
      payments = payments.filter(
        (payment) => normalizeDateOnly(payment.payment_date) <= toDate
      );
    }
    if (paymentMethod && paymentMethod !== 'all') {
      payments = payments.filter((payment) => payment.payment_method === paymentMethod);
    }

    return {
      data: { students, activities, student_dues: studentDues, payments },
      error: null,
    };
  }

  /** Computes the payment status of every due, used to apply the paymentStatus filter. */
  private computePaymentStatuses(
    dues: StudentDueWithRelations[],
    payments: PaymentWithRelations[]
  ): Map<string, string> {
    const paidByDue = new Map<string, number>();
    for (const payment of payments) {
      if (payment.is_reversed) continue;
      paidByDue.set(
        payment.student_due_id,
        (paidByDue.get(payment.student_due_id) ?? 0) + payment.amount
      );
    }

    const statusMap = new Map<string, string>();
    for (const due of dues) {
      let amountPaid = paidByDue.get(due.id) ?? 0;

      if (due.is_exempt) {
        statusMap.set(due.id, 'exempt');
      } else if (amountPaid >= due.amount_due) {
        statusMap.set(due.id, 'paid');
      } else if (amountPaid > 0) {
        statusMap.set(due.id, 'partial');
      } else {
        statusMap.set(due.id, 'unpaid');
      }
    }
    return statusMap;
  }

  generateSummaryReport(reportData: ReportData): SummaryReport {
    const summary = calculateCollectionSummary(
      reportData.student_dues,
      reportData.payments
    );

    return {
      totalExpected: summary.totalExpected,
      totalCollected: summary.totalCollected,
      totalOutstanding: summary.totalOutstanding,
      fullyPaid: summary.fullyPaid,
      partiallyPaid: summary.partiallyPaid,
      unpaid: summary.unpaid,
      exempt: summary.exempt,
    };
  }

  exportToCSV(data: Array<Record<string, unknown>>, filename: string) {
    if (data.length === 0) return;

    const headers = Object.keys(data[0]);
    const csvRows = [
      headers.map(escapeCsvCell).join(','),
      ...data.map((row) => headers.map((header) => escapeCsvCell(row[header])).join(',')),
    ];

    const csvContent = `\uFEFF${csvRows.join('\r\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }
}

/**
 * Normalizes either a YYYY-MM-DD date or a full ISO timestamp to a
 * YYYY-MM-DD string. Comparing date-only strings keeps range filters
 * inclusive of the entire end day and avoids invalid values such as
 * "2026-01-01T00:00:00.000ZT00:00:00".
 */
function normalizeDateOnly(value: string): string {
  // Date-only values and ISO timestamps both begin with the calendar date.
  // Using the literal prefix keeps the comparison timezone-independent.
  const prefix = /^(\d{4}-\d{2}-\d{2})/.exec(value);
  if (prefix) return prefix[1];

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;

  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const day = String(parsed.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '""';

  let text = String(value);

  // Prevent spreadsheet formula injection when opening exported CSV files.
  if (/^[=+\-@]/.test(text)) {
    text = `'${text}`;
  }

  return `"${text.replace(/"/g, '""')}"`;
}

export const reportsService = new ReportsService();
