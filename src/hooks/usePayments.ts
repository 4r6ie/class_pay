import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { paymentsService, type CreatePaymentData, type PaymentFilters, type StudentDueFilters, type UpdatePaymentData } from '@/services/payments';
import type { PaymentWithRelations, StudentDueWithRelations } from '@/types';

interface ReversePaymentInput {
  paymentId: string;
  reason: string;
}

export function usePayments() {
  const [payments, setPayments] = useState<PaymentWithRelations[]>([]);
  const [studentDues, setStudentDues] = useState<StudentDueWithRelations[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Realtime subscription for payment changes (Step 8: cross-client consistency).
  // The same Supabase database is used on the phone and laptop, so a new
  // payment on one client is pushed to all other connected clients.
  const channelRef = useRef<{ unsubscribe: () => void } | null>(null);

  useEffect(() => {
    // Realtime payload rows contain only the raw `payments` columns, without
    // the joined student/activity relations. Re-fetch the full row so the UI
    // never replaces a good record with one whose relations are undefined.
    const refreshPayment = async (id: string) => {
      const { data, error: fetchError } = await paymentsService.getPayment(id);
      if (fetchError || !data) return;

      setPayments((prev) => {
        const exists = prev.some((payment) => payment.id === data.id);
        return exists
          ? prev.map((payment) => (payment.id === data.id ? data : payment))
          : [data, ...prev];
      });
    };

    const refreshFromPayload = (payload: { new?: unknown }) => {
      const row = payload.new as { id?: string } | null;
      if (row?.id) void refreshPayment(row.id);
    };

    const channel = supabase
      .channel('payments-table')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'payments',
        },
        refreshFromPayload
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'payments',
        },
        refreshFromPayload
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'payments',
        },
        (payload) => {
          const deletedPayment = payload.old as PaymentWithRelations;
          setPayments((prev) => prev.filter((p) => p.id !== deletedPayment.id));
        }
      )
      .subscribe();

    channelRef.current = channel;

    return () => {
      if (channelRef.current) {
        channelRef.current.unsubscribe();
        channelRef.current = null;
      }
    };
  }, []);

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
    async ({ paymentId, reason }: ReversePaymentInput) => {
      setError(null);

      try {
        const { error: serviceError } = await paymentsService.reversePayment({
          paymentId,
          reason,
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
