import { supabase } from '@/lib/supabase';
import type {
  CollectionActivity,
  Payment,
  PaymentReversal,
  Student,
  StudentDue,
} from '@/types';

export interface BackupData {
  exported_at: string;
  version: string;
  students: Student[];
  activities: CollectionActivity[];
  student_dues: StudentDue[];
  payments: Payment[];
  reversals: PaymentReversal[];
}

export class BackupService {
  async exportAll() {
    const [studentsResult, activitiesResult, duesResult, paymentsResult, reversalsResult] =
      await Promise.all([
        supabase.from('students').select('*'),
        supabase.from('collection_activities').select('*'),
        supabase.from('student_dues').select('*'),
        supabase.from('payments').select('*'),
        supabase.from('payment_reversals').select('*'),
      ]);

    const error =
      studentsResult.error ||
      activitiesResult.error ||
      duesResult.error ||
      paymentsResult.error ||
      reversalsResult.error ||
      null;

    if (error) {
      return { data: null, error };
    }

    const data: BackupData = {
      exported_at: new Date().toISOString(),
      version: '1.0',
      students: (studentsResult.data || []) as Student[],
      activities: (activitiesResult.data || []) as CollectionActivity[],
      student_dues: (duesResult.data || []) as StudentDue[],
      payments: (paymentsResult.data || []) as Payment[],
      reversals: (reversalsResult.data || []) as PaymentReversal[],
    };

    return { data, error: null };
  }

  async importAll(input: unknown) {
    if (!isBackupData(input)) {
      return { error: new Error('Invalid backup file format') };
    }

    const steps: Array<{ label: string; run: () => PromiseLike<{ error: unknown }> }> = [
      {
        label: 'students',
        run: () => supabase.from('students').upsert(input.students, { onConflict: 'id' }),
      },
      {
        label: 'collection activities',
        run: () =>
          supabase
            .from('collection_activities')
            .upsert(input.activities, { onConflict: 'id' }),
      },
      {
        label: 'student dues',
        run: () =>
          supabase.from('student_dues').upsert(input.student_dues, { onConflict: 'id' }),
      },
      {
        label: 'payments',
        run: () => supabase.from('payments').upsert(input.payments, { onConflict: 'id' }),
      },
      {
        label: 'payment reversals',
        run: () =>
          supabase
            .from('payment_reversals')
            .upsert(input.reversals ?? [], { onConflict: 'id' }),
      },
    ];

    for (const step of steps) {
      const { error } = await step.run();
      if (error) {
        const message =
          error instanceof Error
            ? error.message
            : typeof error === 'object' && error !== null && 'message' in error
              ? String((error as { message: unknown }).message)
              : 'Unknown database error';
        return { error: new Error(`Failed to import ${step.label}: ${message}`) };
      }
    }

    return { error: null };
  }
}

export function isBackupData(value: unknown): value is BackupData {
  if (!isRecord(value)) return false;

  return (
    Array.isArray(value.students) &&
    Array.isArray(value.activities) &&
    Array.isArray(value.student_dues) &&
    Array.isArray(value.payments) &&
    (value.reversals === undefined || Array.isArray(value.reversals))
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export const backupService = new BackupService();
