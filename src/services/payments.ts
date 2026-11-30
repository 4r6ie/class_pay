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

  async reversePayment({ paymentId, reason }: ReversePaymentData) {
    // Single PostgreSQL RPC call. The function is SECURITY INVOKER, so
    // PostgreSQL applies RLS to the UPDATE and INSERT inside the function,
    // and the `is_app_admin()` gate inside `reverse_payment` ensures only an
    // admin can reverse a payment. Both statements succeed or the whole
    // transaction rolls back — no partial state.
    const { data, error } = await supabase
      .rpc('reverse_payment', { p_payment_id: paymentId, p_reason: reason });

    return { data, error };
  }
}

export const paymentsService = new PaymentsService();
