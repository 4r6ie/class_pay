import { useState, useCallback } from 'react';
import { paymentsService } from '@/services/payments';
import { calculatePaymentStatus, type Payment, type StudentDue } from '@/types';

export function usePayments() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [studentDues, setStudentDues] = useState<StudentDue[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchStudentDues = useCallback(async (filters?: any) => {
    setLoading(true);
    setError(null);
    try {
      const { data, error } = await paymentsService.getStudentDues(filters);
      if (error) throw error;
      setStudentDues(data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch student dues');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchPayments = useCallback(async (filters?: any) => {
    setLoading(true);
    setError(null);
    try {
      const { data, error } = await paymentsService.getPayments(filters);
      if (error) throw error;
      setPayments(data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch payments');
    } finally {
      setLoading(false);
    }
  }, []);

  const recordPayment = useCallback(async (data: any) => {
    try {
      const { data: newPayment, error } = await paymentsService.recordPayment(data);
      if (error) throw error;
      if (newPayment) setPayments((prev) => [newPayment, ...prev]);
      return { data: newPayment, error };
    } catch (err) {
      const e = err instanceof Error ? err : new Error('Failed to record payment');
      setError(e.message);
      return { data: null, error: e };
    }
  }, []);

  const updatePayment = useCallback(async (id: string, updates: any) => {
    try {
      const { data, error } = await paymentsService.updatePayment(id, updates);
      if (error) throw error;
      if (data) {
        setPayments((prev) => prev.map((p) => (p.id === id ? data : p)));
      }
      return { data, error };
    } catch (err) {
      const e = err instanceof Error ? err : new Error('Failed to update payment');
      setError(e.message);
      return { data: null, error: e };
    }
  }, []);

  const reversePayment = useCallback(async ({ paymentId, reason, reversedBy }: { paymentId: string; reason: string; reversedBy: string }) => {
    try {
      const { error } = await paymentsService.reversePayment({ paymentId, reason, reversedBy });
      if (error) throw error;
      return { error: null };
    } catch (err) {
      const e = err instanceof Error ? err : new Error('Failed to reverse payment');
      setError(e.message);
      return { error: e };
    }
  }, []);

  const calculateStatus = useCallback(
    (amountDue: number, amountPaid: number, isExempt: boolean): PaymentStatus => {
      return calculatePaymentStatus(amountDue, amountPaid, isExempt);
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
    calculateStatus,
  };
}