import { supabase } from '@/lib/supabase';
import type { Student, CollectionActivity, StudentDue, Payment } from '@/types';

export interface ReportFilters {
  dateFrom: string;
  dateTo: string;
  classificationFilter?: 'all' | 'regular' | 'irregular';
}

export interface ReportData {
  students: Student[];
  activities: CollectionActivity[];
  student_dues: (StudentDue & { student: Student; activity: CollectionActivity })[];
  payments: (Payment & { student_due: any })[];
}

export interface SummaryReport {
  totalExpected: number;
  totalCollected: number;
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

    const [
      { data: students },
      { data: activities },
      { data: studentDues },
      { data: payments },
    ] = await Promise.all([
      studentQuery,
      supabase.from('collection_activities').select('*').eq('is_archived', false),
      supabase
        .from('student_dues')
        .select('*, student:students(*), activity:collection_activities(*)'),
      supabase
        .from('payments')
        .select('*, student_due:student_dues(student:students(*), activity:collection_activities(*))')
        .gte('payment_date', dateFrom)
        .lte('payment_date', dateTo)
        .order('payment_date', { ascending: false }),
    ]);

    return {
      data: {
        students: (students || []) as Student[],
        activities: (activities || []) as CollectionActivity[],
        student_dues: (studentDues || []) as ReportData['student_dues'],
        payments: (payments || []) as ReportData['payments'],
      },
      error: null,
    };
  }

  generateSummaryReport(reportData: ReportData): SummaryReport {
    const { student_dues, payments } = reportData;

    let totalExpected = 0;
    let totalCollected = 0;
    let fullyPaid = 0;
    let partiallyPaid = 0;
    let unpaid = 0;
    let exempt = 0;

    student_dues.forEach((due) => {
      if (due.is_exempt) {
        exempt++;
        return;
      }

      totalExpected += due.amount_due;
      const duePayments = payments.filter((p) => p.student_due_id === due.id);
      const amountPaid = duePayments.reduce((sum, p) => sum + p.amount, 0);
      totalCollected += amountPaid;

      if (amountPaid <= 0) {
        unpaid++;
      } else if (amountPaid >= due.amount_due) {
        fullyPaid++;
      } else {
        partiallyPaid++;
      }
    });

    return {
      totalExpected,
      totalCollected,
      fullyPaid,
      partiallyPaid,
      unpaid,
      exempt,
    };
  }

  exportToCSV(data: any[], filename: string) {
    if (data.length === 0) return;

    const headers = Object.keys(data[0]);
    const csvRows = [
      headers.join(','),
      ...data.map((row) =>
        headers
          .map((h) => {
            const cell = row[h];
            return typeof cell === 'string' && cell.includes(',') ? `"${cell}"` : cell;
          })
          .join(',')
      ),
    ];

    const csvContent = csvRows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}

export const reportsService = new ReportsService();