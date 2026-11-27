import { activitiesService } from '@/services/activities';
import { paymentsService } from '@/services/payments';
import { studentsService } from '@/services/students';
import type {
  ActivityProgress,
  DashboardStats,
  PaymentWithRelations,
  StudentDueWithRelations,
} from '@/types';
import { calculateCollectionSummary } from '@/utils/payments';

export class DashboardService {
  async getDashboardStats() {
    const [regularResult, irregularResult, activitiesResult, duesResult, paymentsResult] =
      await Promise.all([
        studentsService.getStudents({ classification: 'regular', isArchived: false }),
        studentsService.getStudents({ classification: 'irregular', isArchived: false }),
        activitiesService.getActivities({ isActive: true, isArchived: false }),
        paymentsService.getStudentDues(),
        paymentsService.getPayments(),
      ]);

    const error =
      regularResult.error ||
      irregularResult.error ||
      activitiesResult.error ||
      duesResult.error ||
      paymentsResult.error ||
      null;

    if (error) {
      return { data: null, error };
    }

    const regularStudents = regularResult.data || [];
    const irregularStudents = irregularResult.data || [];
    const activities = activitiesResult.data || [];
    const studentDues = duesResult.data || [];
    const payments = paymentsResult.data || [];

    const summary = calculateCollectionSummary(studentDues, payments);
    const activityProgress = buildActivityProgress(studentDues, payments);

    const data: DashboardStats = {
      total_regular_students: regularStudents.length,
      total_irregular_students: irregularStudents.length,
      total_active_activities: activities.length,
      total_expected_collections: summary.totalExpected,
      total_collected: summary.totalCollected,
      total_outstanding: summary.totalOutstanding,
      fully_paid_count: summary.fullyPaid,
      partially_paid_count: summary.partiallyPaid,
      unpaid_count: summary.unpaid,
      recent_transactions: payments.slice(0, 10),
      activity_progress: activityProgress,
    };

    return { data, error: null };
  }
}

function buildActivityProgress(
  dues: StudentDueWithRelations[],
  payments: PaymentWithRelations[]
): ActivityProgress[] {
  const paidByDue = new Map<string, number>();

  for (const payment of payments) {
    if (payment.is_reversed) continue;
    paidByDue.set(
      payment.student_due_id,
      (paidByDue.get(payment.student_due_id) ?? 0) + payment.amount
    );
  }

  const progressByActivity = new Map<string, ActivityProgress>();

  for (const due of dues) {
    let progress = progressByActivity.get(due.activity_id);

    if (!progress) {
      progress = {
        activity_id: due.activity_id,
        activity_name: due.activity?.name || 'Unknown',
        total_students: 0,
        total_due: 0,
        total_collected: 0,
        fully_paid: 0,
        partially_paid: 0,
        unpaid: 0,
        exempt: 0,
        progress_percentage: 0,
      };
      progressByActivity.set(due.activity_id, progress);
    }

    progress.total_students += 1;

    if (due.is_exempt) {
      progress.exempt += 1;
      continue;
    }

    const amountPaid = paidByDue.get(due.id) ?? 0;
    progress.total_due += due.amount_due;
    progress.total_collected += amountPaid;

    if (amountPaid <= 0) {
      progress.unpaid += 1;
    } else if (amountPaid >= due.amount_due) {
      progress.fully_paid += 1;
    } else {
      progress.partially_paid += 1;
    }
  }

  return Array.from(progressByActivity.values()).map((progress) => ({
    ...progress,
    progress_percentage:
      progress.total_due > 0
        ? Math.min(
            100,
            Math.round((progress.total_collected / progress.total_due) * 100)
          )
        : 0,
  }));
}

export const dashboardService = new DashboardService();
