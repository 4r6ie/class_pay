import { supabase } from '@/lib/supabase';
import type {
  Payment,
  PaymentMethod,
  PaymentWithRelations,
  StudentDueWithRelations,
} from '@/types';

export interface PaymentFilters {
  activityId?: string;
  studentId?: string;
  status?: 'all' | 'unpaid' | 'partial' | 'paid' | 'exempt';
  searchQuery?: string;
}

export interface StudentDueFilters {
  activityId?: string;
  studentId?: string;
}

export interface CreatePaymentData {
  student_due_id: string;
  amount: number;
  payment_method: PaymentMethod;
  reference_number?: string | null;
  notes?: string | null;
  payment_date: string;
}

export interface UpdatePaymentData {
  amount?: number;
  payment_method?: PaymentMethod;
  reference_number?: string | null;
  notes?: string | null;
  payment_date?: string;
}

export interface ReversePaymentData {
  paymentId: string;
  reason: string;
  reversedBy: string;
}

export class PaymentsService {
  async getStudentDues(filters: StudentDueFilters = {}) {
    let query = supabase
      .from('student_dues')
      .select('*, student:students(*), activity:collection_activities(*)');

    if (filters.activityId) {
      query = query.eq('activity_id', filters.activityId);
    }

    if (filters.studentId) {
      query = query.eq('student_id', filters.studentId);
    }

    const { data, error } = await query;
    return {
      data: (data || []) as StudentDueWithRelations[],
      error,
    };
  }

  async getPayments(filters: PaymentFilters = {}) {
    let query = supabase
      .from('payments')
      .select(
        '*, student_due:student_dues(*, student:students(*), activity:collection_activities(*))'
      )
      .order('payment_date', { ascending: false });

    if (filters.activityId) {
      query = query.eq('student_due.activity_id', filters.activityId);
    }

    if (filters.studentId) {
      query = query.eq('student_due.student_id', filters.studentId);
    }

    query = query.order('payment_date', { ascending: false }).limit(50);

    const { data, error } = await query;
    return {
      data: (data || []) as PaymentWithRelations[],
      error,
    };
  }

  /** Every payment for one due, including reversed rows (callers filter). */
  async getPaymentsForDue(studentDueId: string) {
    const { data, error } = await supabase
      .from('payments')
      .select('id, student_due_id, amount, is_reversed')
      .eq('student_due_id', studentDueId);
    return { data: (data || []) as Pick<Payment, 'id' | 'student_due_id' | 'amount' | 'is_reversed'>[], error };
  }

  async recordPayment(data: CreatePaymentData) {
    const { data: newPayment, error } = await supabase
      .from('payments')
      .insert(data)
      .select(
        '*, student_due:student_dues(*, student:students(*), activity:collection_activities(*))'
      )
      .single();
    return { data: newPayment as PaymentWithRelations | null, error };
  }

  async updatePayment(id: string, updates: UpdatePaymentData) {
    const { data, error } = await supabase
      .from('payments')
      .update(updates)
      .eq('id', id)
      .select(
        '*, student_due:student_dues(*, student:students(*), activity:collection_activities(*))'
      )
      .single();
    return { data: data as PaymentWithRelations | null, error };
  }

  async reversePayment({ paymentId, reason, reversedBy }: ReversePaymentData) {
    // Mark the payment as reversed so it is excluded from balances and totals.
    // The reversal record is inserted separately; Phase 3 will make this atomic.
    const { data: payment, error: updateError } = await supabase
      .from('payments')
      .update({
        is_reversed: true,
        reversed_at: new Date().toISOString(),
        reversal_reason: reason,
      })
      .eq('id', paymentId)
      .eq('is_reversed', false)
      .select()
      .single();

    if (updateError) return { data: null, error: updateError };

    const { data, error } = await supabase
      .from('payment_reversals')
      .insert({ payment_id: paymentId, reason, reversed_by: reversedBy })
      .select()
      .single();

    if (error) {
      // Best-effort rollback so a failed audit insert does not silently leave
      // the payment reversed without a reversal record.
      await supabase
        .from('payments')
        .update({
          is_reversed: false,
          reversed_at: null,
          reversal_reason: null,
        })
        .eq('id', paymentId);

      return { data: null, error };
    }

    return { data: { payment, reversal: data }, error };
  }
}

export const paymentsService = new PaymentsService();
