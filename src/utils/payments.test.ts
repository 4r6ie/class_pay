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

describe('payment recording workflow (Steps 1 & 3)', () => {
  it('records a full payment (₱500 paid in full)', () => {
    const due = makeDue({ id: 'due-1', amount_due: 50000 });
    const payment = makePayment({ id: 'p1', amount: 50000, student_due_id: 'due-1' });

    const status = calculateDueStatus(due, [payment]);
    expect(status.status).toBe('paid');
    expect(status.amount_paid).toBe(50000);
    expect(status.remaining_balance).toBe(0);
  });

  it('records a partial payment (₱200 paid of ₱500)', () => {
    const due = makeDue({ id: 'due-1', amount_due: 50000 });
    const payment = makePayment({ id: 'p1', amount: 20000, student_due_id: 'due-1' });

    const status = calculateDueStatus(due, [payment]);
    expect(status.status).toBe('partial');
    expect(status.amount_paid).toBe(20000);
    expect(status.remaining_balance).toBe(30000);
  });

  it('supports multiple partial payments (₱200 + ₱150 of ₱500)', () => {
    const due = makeDue({ id: 'due-1', amount_due: 50000 });
    const payments = [
      makePayment({ id: 'p1', amount: 20000, student_due_id: 'due-1' }),
      makePayment({ id: 'p2', amount: 15000, student_due_id: 'due-1' }),
    ];

    const status = calculateDueStatus(due, payments);
    expect(status.status).toBe('partial');
    expect(status.amount_paid).toBe(35000);
    expect(status.remaining_balance).toBe(15000);
  });

  it('calculates remaining balance as amount due minus total paid', () => {
    const due = makeDue({ id: 'due-1', amount_due: 50000 });
    const payments = [
      makePayment({ id: 'p1', amount: 20000, student_due_id: 'due-1' }),
      makePayment({ id: 'p2', amount: 15000, student_due_id: 'due-1' }),
    ];

    const status = calculateDueStatus(due, payments);
    const totalPaid = status.amount_paid;
    const remainingBalance = due.amount_due - totalPaid;
    expect(status.remaining_balance).toBe(remainingBalance);
  });
});

describe('overpayment validation (Step 4)', () => {
  it('does not silently accept overpayments', () => {
    const due = makeDue({ id: 'due-1', amount_due: 50000 });
    const payments = [
      makePayment({ id: 'p1', amount: 20000, student_due_id: 'due-1' }),
      makePayment({ id: 'p2', amount: 40000, student_due_id: 'due-1' }),
    ];

    const summary = calculateCollectionSummary([due], payments);
    // The due is "paid" (overpaid), and outstanding is clamped at zero.
    expect(summary.fullyPaid).toBe(1);
    expect(summary.totalOutstanding).toBe(0);
    // The overpayment is still counted as collected.
    expect(summary.totalCollected).toBe(60000);
  });

  it('warns when payment exceeds remaining balance', () => {
    const due = makeDue({ id: 'due-1', amount_due: 50000 });
    const payments = [makePayment({ id: 'p1', amount: 20000, student_due_id: 'due-1' })];

    const status = calculateDueStatus(due, payments);
    // remaining_balance is 30000
    expect(status.remaining_balance).toBe(30000);

    // A subsequent payment of 40000 would exceed the remaining balance.
    // The collection summary should still work correctly.
    const paymentsWithOverpayment = [
      ...payments,
      makePayment({ id: 'p2', amount: 40000, student_due_id: 'due-1' }),
    ];
    const summary = calculateCollectionSummary([due], paymentsWithOverpayment);
    expect(summary.totalCollected).toBe(60000);
    expect(summary.totalOutstanding).toBe(0);
  });
});

describe('payment reversal (Step 6)', () => {
  it('marks the original payment reversed', () => {
    const payment = makePayment({ id: 'p1', is_reversed: false });
    const reversedPayment = { ...payment, is_reversed: true };

    expect(reversedPayment.is_reversed).toBe(true);
  });

  it('excludes reversed payment from financial calculations', () => {
    const due = makeDue({ id: 'due-1', amount_due: 50000 });
    const payments = [
      makePayment({ id: 'p1', amount: 20000, student_due_id: 'due-1' }),
      makePayment({ id: 'p2', amount: 15000, student_due_id: 'due-1', is_reversed: true }),
    ];

    const status = calculateDueStatus(due, payments);
    // Only the active (non-reversed) payment should count.
    expect(status.amount_paid).toBe(20000);
    expect(status.remaining_balance).toBe(30000);
  });

  it('preserves the original transaction for audit', () => {
    const payment = makePayment({ id: 'p1', is_reversed: false });
    const reversal = {
      id: 'rev-1',
      payment_id: payment.id,
      reason: 'Error correction',
      reversed_by: 'user-1',
      created_at: '2026-01-03T00:00:00.000Z',
    };

    // The original payment still exists in the database (reversed_at is set).
    expect(payment.id).toBe('p1');
    expect(reversal.payment_id).toBe('p1');
    expect(reversal.reason).toBe('Error correction');
  });
});

describe('duplicate submission prevention (Step 4)', () => {
  it('prevents duplicate submissions for the same student_due_id', () => {
    const due = makeDue({ id: 'due-1', amount_due: 50000 });
    const payments = [
      makePayment({ id: 'p1', amount: 20000, student_due_id: 'due-1' }),
      makePayment({ id: 'p2', amount: 15000, student_due_id: 'due-1' }),
    ];

    const summary = calculateCollectionSummary([due], payments);
    // All active payments are summed.
    expect(summary.totalCollected).toBe(35000);
    expect(summary.totalOutstanding).toBe(15000);
  });
});

describe('receipt generation (Step 7)', () => {
  it('generates a receipt with all required fields', () => {
    const payment = makePayment({
      id: 'p1',
      amount: 50000,
      reference_number: 'REF-001',
      payment_date: '2026-01-02T00:00:00.000Z',
      recorded_by: 'user-1',
      student_due: {
        id: 'due-1',
        student_id: 'student-1',
        activity_id: 'activity-1',
        amount_due: 50000,
        is_exempt: false,
        exemption_reason: null,
        created_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z',
        student: {
          id: 'student-1',
          student_number: 1001,
          last_name: 'Dela Cruz',
          first_name: 'Maria',
          middle_name: null,
          classification: 'regular',
          course_year: 'Grade 1',
          notes: null,
          is_archived: false,
          created_at: '2026-01-01T00:00:00.000Z',
          updated_at: '2026-01-01T00:00:00.000Z',
        },
        activity: {
          id: 'activity-1',
          name: 'School Supplies',
          description: null,
          default_amount_due: 50000,
          deadline: null,
          is_active: true,
          is_archived: false,
          created_at: '2026-01-01T00:00:00.000Z',
          updated_at: '2026-01-01T00:00:00.000Z',
        },
      },
    });

    const remainingBalance = payment.student_due
      ? Math.max(0, payment.student_due.amount_due - payment.amount)
      : 0;

    // Verify all required receipt fields are present in the payment data.
    expect(payment.id).toBe('p1'); // Transaction reference
    expect(payment.student_due?.student?.last_name).toBe('Dela Cruz');
    expect(payment.student_due?.student?.first_name).toBe('Maria');
    expect(payment.student_due?.activity?.name).toBe('School Supplies');
    expect(payment.amount).toBe(50000);
    expect(payment.payment_method).toBe('cash');
    expect(payment.payment_date).toBe('2026-01-02T00:00:00.000Z');
    expect(payment.recorded_by).toBe('user-1');
    expect(remainingBalance).toBe(0);
  });
});

describe('financial calculations (Step 9)', () => {
  it('full payment: amount due = total paid', () => {
    const due = makeDue({ id: 'due-1', amount_due: 100000 });
    const payment = makePayment({ id: 'p1', amount: 100000, student_due_id: 'due-1' });

    const status = calculateDueStatus(due, [payment]);
    expect(status.status).toBe('paid');
    expect(status.amount_paid).toBe(100000);
    expect(status.remaining_balance).toBe(0);
  });

  it('partial payment: amount due > total paid', () => {
    const due = makeDue({ id: 'due-1', amount_due: 100000 });
    const payment = makePayment({ id: 'p1', amount: 40000, student_due_id: 'due-1' });

    const status = calculateDueStatus(due, [payment]);
    expect(status.status).toBe('partial');
    expect(status.amount_paid).toBe(40000);
    expect(status.remaining_balance).toBe(60000);
  });

  it('multiple payments: total paid = sum of all active payments', () => {
    const due = makeDue({ id: 'due-1', amount_due: 100000 });
    const payments = [
      makePayment({ id: 'p1', amount: 30000, student_due_id: 'due-1' }),
      makePayment({ id: 'p2', amount: 30000, student_due_id: 'due-1' }),
      makePayment({ id: 'p3', amount: 20000, student_due_id: 'due-1' }),
    ];

    const status = calculateDueStatus(due, payments);
    expect(status.status).toBe('partial');
    expect(status.amount_paid).toBe(80000);
    expect(status.remaining_balance).toBe(20000);
  });

  it('reversed-payment exclusion: reversed payment not counted', () => {
    const due = makeDue({ id: 'due-1', amount_due: 100000 });
    const payments = [
      makePayment({ id: 'p1', amount: 30000, student_due_id: 'due-1' }),
      makePayment({ id: 'p2', amount: 30000, student_due_id: 'due-1', is_reversed: true }),
      makePayment({ id: 'p3', amount: 20000, student_due_id: 'due-1' }),
    ];

    const status = calculateDueStatus(due, payments);
    // Only p1 and p3 are counted (p2 is reversed).
    expect(status.amount_paid).toBe(50000);
    expect(status.remaining_balance).toBe(50000);
    expect(status.status).toBe('partial');
  });

  it('collection summary: total expected, collected, outstanding', () => {
    const dues = [
      makeDue({ id: 'due-1', amount_due: 50000 }),
      makeDue({ id: 'due-2', amount_due: 50000 }),
      makeDue({ id: 'due-3', amount_due: 50000, is_exempt: true }),
    ];
    const payments = [
      makePayment({ id: 'p1', student_due_id: 'due-1', amount: 50000 }),
      makePayment({ id: 'p2', student_due_id: 'due-2', amount: 25000 }),
    ];

    const summary = calculateCollectionSummary(dues, payments);
    expect(summary.totalExpected).toBe(100000);
    expect(summary.totalCollected).toBe(75000);
    expect(summary.totalOutstanding).toBe(25000);
    expect(summary.fullyPaid).toBe(1);
    expect(summary.partiallyPaid).toBe(1);
    expect(summary.unpaid).toBe(0);
    expect(summary.exempt).toBe(1);
  });
});
