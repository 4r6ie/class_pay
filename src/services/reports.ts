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

export class ReportsService {
  async getReportData(filters: ReportFilters) {
    const { dateFrom, dateTo, classificationFilter = 'all' } = filters;

    let studentQuery = supabase
      .from('students')
      .select('*')
      .eq('is_archived', false);

    if (classificationFilter !== 'all') {
      studentQuery = studentQuery.eq('classification', classificationFilter);
    }

    const [studentsResult, activitiesResult, duesResult, paymentsResult] = await Promise.all([
      studentQuery,
      supabase.from('collection_activities').select('*').eq('is_archived', false),
      supabase
        .from('student_dues')
        .select('*, student:students(*), activity:collection_activities(*)'),
      supabase
        .from('payments')
        .select(
          '*, student_due:student_dues(*, student:students(*), activity:collection_activities(*))'
        )
        .gte('payment_date', dateFrom)
        .lte('payment_date', dateTo)
        .order('payment_date', { ascending: false })
        .limit(100),
    ]);

    const error =
      studentsResult.error ||
      activitiesResult.error ||
      duesResult.error ||
      paymentsResult.error ||
      null;

    return {
      data: {
        students: (studentsResult.data || []) as Student[],
        activities: (activitiesResult.data || []) as CollectionActivity[],
        student_dues: (duesResult.data || []) as StudentDueWithRelations[],
        payments: (paymentsResult.data || []) as PaymentWithRelations[],
      },
      error,
    };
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
