import { supabase } from '@/lib/supabase';
import type { Payment, StudentDue, PaymentStatus } from '@/types';

export interface PaymentFilters {
  activityId?: string;
  studentId?: string;
  status?: 'all' | 'unpaid' | 'partial' | 'paid' | 'exempt';
  searchQuery?: string;
}

export interface CreatePaymentData {
  student_due_id: string;
  amount: number;
  payment_method: 'cash' | 'gcash' | 'bank_transfer' | 'other';
  reference_number?: string | null;
  notes?: string | null;
  payment_date: string;
}

export interface UpdatePaymentData {
  amount?: number;
  payment_method?: 'cash' | 'gcash' | 'bank_transfer' | 'other';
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
  async getStudentDues(filters: {
    activityId?: string;
    studentId?: string;
  } = {}) {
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
    return { data: (data || []) as (StudentDue & { student: any; activity: any })[], error };
  }

  async getPayments(filters: PaymentFilters = {}) {
    let query = supabase
      .from('payments')
      .select('*, student_due:student_dues(student:students(*), activity:collection_activities(*))')
      .order('payment_date', { ascending: false });

    if (filters.activityId) {
      query = query.eq('student_due.activity_id', filters.activityId);
    }

    const { data, error } = await query;
    return { data: (data || []) as Payment[], error };
  }

  async recordPayment(data: CreatePaymentData) {
    const { data: newPayment, error } = await supabase
      .from('payments')
      .insert(data)
      .select()
      .single();
    return { data: newPayment as Payment | null, error };
  }

  async updatePayment(id: string, updates: UpdatePaymentData) {
    const { data, error } = await supabase
      .from('payments')
      .update(updates)
      .eq('id', id)
      .select()
      .single();
    return { data: data as Payment | null, error };
  }

  async reversePayment({ paymentId, reason, reversedBy }: ReversePaymentData) {
    // Mark the payment as reversed so it is excluded from balances and totals
    const { error: updateError } = await supabase
      .from('payments')
      .update({
        is_reversed: true,
        reversed_at: new Date().toISOString(),
        reversal_reason: reason,
      })
      .eq('id', paymentId);

    if (updateError) return { data: null, error: updateError };

    const { data, error } = await supabase
      .from('payment_reversals')
      .insert({ payment_id: paymentId, reason, reversed_by: reversedBy })
      .select()
      .single();
    return { data, error };
  }
}

export const paymentsService = new PaymentsService();