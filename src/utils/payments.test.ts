import { describe, it, expect } from 'vitest';
import {
  calculateCollectionSummary,
  calculateDueStatus,
  calculatePaymentStatus,
  getActivePayments,
  getPaymentsForDue,
  sumPayments,
} from './payments';
import type { Payment, StudentDue } from '@/types';

function makeDue(overrides: Partial<StudentDue> = {}): StudentDue {
  return {
    id: 'due-1',
    student_id: 'student-1',
    activity_id: 'activity-1',
    amount_due: 10000,
    is_exempt: false,
    exemption_reason: null,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makePayment(overrides: Partial<Payment> = {}): Payment {
  return {
    id: 'payment-1',
    student_due_id: 'due-1',
    amount: 5000,
    payment_method: 'cash',
    reference_number: null,
    notes: null,
    payment_date: '2026-01-02T00:00:00.000Z',
    created_at: '2026-01-02T00:00:00.000Z',
    updated_at: '2026-01-02T00:00:00.000Z',
    is_reversed: false,
    reversed_at: null,
    reversal_reason: null,
    ...overrides,
  };
}

describe('payment calculations', () => {
  it('excludes reversed payments from active payments', () => {
    const active = makePayment({ id: 'active' });
    const reversed = makePayment({ id: 'reversed', is_reversed: true });

    expect(getActivePayments([active, reversed])).toEqual([active]);
    expect(sumPayments([active, reversed])).toBe(5000);
    expect(getPaymentsForDue([active, reversed], 'due-1')).toEqual([active]);
  });

  it('calculates unpaid, partial, paid, and exempt statuses', () => {
    expect(calculatePaymentStatus(10000, 0, false).status).toBe('unpaid');
    expect(calculatePaymentStatus(10000, 5000, false).status).toBe('partial');
    expect(calculatePaymentStatus(10000, 10000, false).status).toBe('paid');
    expect(calculatePaymentStatus(10000, 15000, false).remaining_balance).toBe(0);
    expect(calculatePaymentStatus(10000, 0, true).status).toBe('exempt');
  });

  it('calculates a due status from active payments only', () => {
    const due = makeDue();
    const payments = [
      makePayment({ id: 'p1', amount: 4000 }),
      makePayment({ id: 'p2', amount: 3000 }),
      makePayment({ id: 'p3', amount: 1000, is_reversed: true }),
    ];

    const status = calculateDueStatus(due, payments);
    expect(status.status).toBe('partial');
    expect(status.amount_paid).toBe(7000);
    expect(status.remaining_balance).toBe(3000);
  });

  it('summarizes expected, collected, outstanding, and counts', () => {
    const dues = [
      makeDue({ id: 'due-1', amount_due: 10000 }),
      makeDue({ id: 'due-2', amount_due: 10000 }),
      makeDue({ id: 'due-3', amount_due: 10000 }),
      makeDue({ id: 'due-4', amount_due: 10000, is_exempt: true }),
    ];
    const payments = [
      makePayment({ id: 'p1', student_due_id: 'due-1', amount: 10000 }),
      makePayment({ id: 'p2', student_due_id: 'due-2', amount: 2500 }),
      makePayment({ id: 'p3', student_due_id: 'due-2', amount: 1000, is_reversed: true }),
    ];

    const summary = calculateCollectionSummary(dues, payments);

    expect(summary.totalExpected).toBe(30000);
    expect(summary.totalCollected).toBe(12500);
    expect(summary.totalOutstanding).toBe(17500);
    expect(summary.fullyPaid).toBe(1);
    expect(summary.partiallyPaid).toBe(1);
    expect(summary.unpaid).toBe(1);
    expect(summary.exempt).toBe(1);
  });

  it('clamps outstanding at zero when a due is overpaid', () => {
    const dues = [makeDue({ id: 'due-1', amount_due: 10000 })];
    const payments = [makePayment({ id: 'p1', student_due_id: 'due-1', amount: 15000 })];

    const summary = calculateCollectionSummary(dues, payments);

    expect(summary.totalCollected).toBe(15000);
    expect(summary.totalOutstanding).toBe(0);
    expect(summary.fullyPaid).toBe(1);
  });
});
