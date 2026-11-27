import { useCallback, useState } from 'react';
import {
  paymentsService,
  type CreatePaymentData,
  type PaymentFilters,
  type StudentDueFilters,
  type UpdatePaymentData,
} from '@/services/payments';
import type { PaymentWithRelations, StudentDueWithRelations } from '@/types';

interface ReversePaymentInput {
  paymentId: string;
  reason: string;
  reversedBy: string;
}

export function usePayments() {
  const [payments, setPayments] = useState<PaymentWithRelations[]>([]);
  const [studentDues, setStudentDues] = useState<StudentDueWithRelations[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchStudentDues = useCallback(async (filters: StudentDueFilters = {}) => {
    setLoading(true);
    setError(null);

    try {
      const { data, error: serviceError } = await paymentsService.getStudentDues(filters);
      if (serviceError) throw serviceError;
      setStudentDues(data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch student dues');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchPayments = useCallback(async (filters: PaymentFilters = {}) => {
    setLoading(true);
    setError(null);

    try {
      const { data, error: serviceError } = await paymentsService.getPayments(filters);
      if (serviceError) throw serviceError;
      setPayments(data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch payments');
    } finally {
      setLoading(false);
    }
  }, []);

  const recordPayment = useCallback(async (data: CreatePaymentData) => {
    setError(null);

    try {
      const { data: newPayment, error: serviceError } =
        await paymentsService.recordPayment(data);
      if (serviceError) throw serviceError;
      if (newPayment) setPayments((prev) => [newPayment, ...prev]);
      return { data: newPayment, error: null };
    } catch (err) {
      const normalized = err instanceof Error ? err : new Error('Failed to record payment');
      setError(normalized.message);
      return { data: null, error: normalized };
    }
  }, []);

  const updatePayment = useCallback(async (id: string, updates: UpdatePaymentData) => {
    setError(null);

    try {
      const { data, error: serviceError } = await paymentsService.updatePayment(id, updates);
      if (serviceError) throw serviceError;
      if (data) {
        setPayments((prev) => prev.map((payment) => (payment.id === id ? data : payment)));
      }
      return { data, error: null };
    } catch (err) {
      const normalized = err instanceof Error ? err : new Error('Failed to update payment');
      setError(normalized.message);
      return { data: null, error: normalized };
    }
  }, []);

  const reversePayment = useCallback(
    async ({ paymentId, reason, reversedBy }: ReversePaymentInput) => {
      setError(null);

      try {
        const { error: serviceError } = await paymentsService.reversePayment({
          paymentId,
          reason,
          reversedBy,
        });
        if (serviceError) throw serviceError;

        const reversedAt = new Date().toISOString();
        setPayments((prev) =>
          prev.map((payment) =>
            payment.id === paymentId
              ? {
                  ...payment,
                  is_reversed: true,
                  reversed_at: reversedAt,
                  reversal_reason: reason,
                }
              : payment
          )
        );

        return { error: null };
      } catch (err) {
        const normalized = err instanceof Error ? err : new Error('Failed to reverse payment');
        setError(normalized.message);
        return { error: normalized };
      }
    },
    []
  );

  return {
    payments,
    studentDues,
    loading,
    error,
    fetchStudentDues,
    fetchPayments,
    recordPayment,
    updatePayment,
    reversePayment,
  };
}
