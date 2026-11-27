import type { Payment, PaymentStatus, StudentDue } from '@/types';

/**
 * Minimal payment shape required by the calculation helpers.
 * Keeping these structural types makes the helpers easy to test and reuse.
 */
export type PaymentLike = Pick<Payment, 'student_due_id' | 'amount' | 'is_reversed'>;
export type DueLike = Pick<StudentDue, 'id' | 'amount_due' | 'is_exempt'>;

export interface CollectionSummary {
  totalExpected: number;
  totalCollected: number;
  totalOutstanding: number;
  fullyPaid: number;
  partiallyPaid: number;
  unpaid: number;
  exempt: number;
}

/**
 * Reversed payments are audit records, not money received. They must never be
 * included in balances, collection totals, or payment status calculations.
 */
export function isActivePayment(payment: Pick<Payment, 'is_reversed'>): boolean {
  return !payment.is_reversed;
}

export function getActivePayments<T extends Pick<Payment, 'is_reversed'>>(payments: T[]): T[] {
  return payments.filter(isActivePayment);
}

export function getPaymentsForDue<T extends PaymentLike>(
  payments: T[],
  studentDueId: string
): T[] {
  return payments.filter(
    (payment) => payment.student_due_id === studentDueId && !payment.is_reversed
  );
}

export function sumPayments(payments: PaymentLike[]): number {
  return getActivePayments(payments).reduce((sum, payment) => sum + payment.amount, 0);
}

export function calculatePaymentStatus(
  amountDue: number,
  amountPaid: number,
  isExempt: boolean
): PaymentStatus {
  if (isExempt) {
    return {
      status: 'exempt',
      amount_due: amountDue,
      amount_paid: amountPaid,
      remaining_balance: 0,
    };
  }

  const remaining = amountDue - amountPaid;

  if (amountPaid <= 0) {
    return {
      status: 'unpaid',
      amount_due: amountDue,
      amount_paid: 0,
      remaining_balance: Math.max(0, amountDue),
    };
  }

  if (remaining <= 0) {
    return {
      status: 'paid',
      amount_due: amountDue,
      amount_paid: amountPaid,
      remaining_balance: 0,
    };
  }

  return {
    status: 'partial',
    amount_due: amountDue,
    amount_paid: amountPaid,
    remaining_balance: remaining,
  };
}

export function calculateDueStatus(due: DueLike, payments: PaymentLike[]): PaymentStatus {
  const amountPaid = sumPayments(getPaymentsForDue(payments, due.id));
  return calculatePaymentStatus(due.amount_due, amountPaid, due.is_exempt);
}

/**
 * Single source of truth for expected/collected/outstanding totals and
 * payment-status counts. Overpayments are counted as money collected, but
 * outstanding balances are clamped at zero per due.
 */
export function calculateCollectionSummary(
  dues: DueLike[],
  payments: PaymentLike[]
): CollectionSummary {
  const paidByDue = new Map<string, number>();

  for (const payment of payments) {
    if (payment.is_reversed) continue;
    paidByDue.set(
      payment.student_due_id,
      (paidByDue.get(payment.student_due_id) ?? 0) + payment.amount
    );
  }

  let totalExpected = 0;
  let totalCollected = 0;
  let totalOutstanding = 0;
  let fullyPaid = 0;
  let partiallyPaid = 0;
  let unpaid = 0;
  let exempt = 0;

  for (const due of dues) {
    if (due.is_exempt) {
      exempt += 1;
      continue;
    }

    const amountPaid = paidByDue.get(due.id) ?? 0;

    totalExpected += due.amount_due;
    totalCollected += amountPaid;
    totalOutstanding += Math.max(0, due.amount_due - amountPaid);

    if (amountPaid <= 0) {
      unpaid += 1;
    } else if (amountPaid >= due.amount_due) {
      fullyPaid += 1;
    } else {
      partiallyPaid += 1;
    }
  }

  return {
    totalExpected,
    totalCollected,
    totalOutstanding,
    fullyPaid,
    partiallyPaid,
    unpaid,
    exempt,
  };
}
