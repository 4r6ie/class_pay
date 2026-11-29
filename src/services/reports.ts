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

    // Student dues: scoped to activity + student when provided.
    let duesQuery = supabase
      .from('student_dues')
      .select('*, student:students(*), activity:collection_activities(*)');
    if (activityId) duesQuery = duesQuery.eq('activity_id', activityId);
    if (studentId) duesQuery = duesQuery.eq('student_id', studentId);

    // Payments: full relations, filtered by date / activity / student / method.
    let paymentsQuery = supabase
      .from('payments')
      .select(
        '*, student_due:student_dues(*, student:students(*), activity:collection_activities(*))'
      )
      .eq('is_reversed', false);
    if (dateFrom) paymentsQuery = paymentsQuery.gte('payment_date', dateFrom);
    if (dateTo) paymentsQuery = paymentsQuery.lte('payment_date', dateTo);
    if (activityId) paymentsQuery = paymentsQuery.eq('student_due.activity_id', activityId);
    if (studentId) paymentsQuery = paymentsQuery.eq('student_due.student_id', studentId);
    if (paymentMethod && paymentMethod !== 'all') {
      paymentsQuery = paymentsQuery.eq('payment_method', paymentMethod);
    }

    const [studentsResult, activitiesResult, duesResult, paymentsResult] = await Promise.all([
      studentsQuery,
      activitiesQuery,
      duesQuery,
      paymentsQuery,
    ]);

    const error =
      studentsResult.error ||
      activitiesResult.error ||
      duesResult.error ||
      paymentsResult.error ||
      null;

    if (error) {
      return { data: null, error };
    }

    const students = (studentsResult.data || []) as Student[];
    const activities = (activitiesResult.data || []) as CollectionActivity[];
    const studentDues = (duesResult.data || []) as StudentDueWithRelations[];
    let payments = (paymentsResult.data || []) as PaymentWithRelations[];

    // Apply the payment status filter using the parent due's computed status.
    if (paymentStatus !== 'all') {
      payments = this.applyPaymentStatusFilter(
        studentDues,
        payments,
        paymentStatus
      );
    }

    return {
      data: { students, activities, student_dues: studentDues, payments },
      error,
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

  /** Keeps only payments whose parent due matches the requested status. */
  private applyPaymentStatusFilter(
    dues: StudentDueWithRelations[],
    payments: PaymentWithRelations[],
    status: ReportFilters['paymentStatus']
  ): PaymentWithRelations[] {
    const statuses = this.computePaymentStatuses(dues, payments);
    return payments.filter((payment) => statuses.get(payment.student_due_id) === status);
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
