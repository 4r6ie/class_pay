import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { PaymentReceipt } from './PaymentReceipt';
import { formatCurrency } from '@/utils/formatters';
import type { CollectionActivity, PaymentWithRelations, Student, StudentDueWithRelations } from '@/types';

const student: Student = {
  id: 's-1',
  student_number: 1,
  last_name: 'Reyes',
  first_name: 'Juan',
  middle_name: null,
  classification: 'regular',
  course_year: 'Grade 1',
  notes: null,
  is_archived: false,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

const activity: CollectionActivity = {
  id: 'act-1',
  name: 'School Supplies',
  description: null,
  default_amount_due: 10000,
  deadline: null,
  is_active: true,
  is_archived: false,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

const due: StudentDueWithRelations = {
  id: 'due-1',
  student_id: 's-1',
  activity_id: 'act-1',
  amount_due: 10000,
  is_exempt: false,
  exemption_reason: null,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
  student,
  activity,
};

function makePayment(
  overrides: Partial<PaymentWithRelations> & Pick<PaymentWithRelations, 'id' | 'amount'>
): PaymentWithRelations {
  return {
    student_due_id: 'due-1',
    payment_method: 'cash',
    reference_number: null,
    notes: null,
    payment_date: '2026-02-01',
    created_at: '2026-02-01T00:00:00.000Z',
    updated_at: '2026-02-01T00:00:00.000Z',
    is_reversed: overrides.is_reversed ?? false,
    reversed_at: null,
    reversal_reason: null,
    student_due: due,
    ...overrides,
  };
}

function receiptHtml(payments: PaymentWithRelations[]): string {
  const { container } = render(<PaymentReceipt payments={payments} applicationName="ClassPay" />);
  return container.querySelector('#receipt-print-area')?.innerHTML ?? '';
}

describe('PaymentReceipt', () => {
  it('excludes reversed payments from the total and balance', () => {
    const html = receiptHtml([
      makePayment({ id: 'p-1', amount: 4000 }),
      makePayment({ id: 'p-2', amount: 5000 }),
      makePayment({ id: 'p-reversed', amount: 5000, is_reversed: true, reversed_at: '2026-02-03T00:00:00.000Z', reversal_reason: 'Wrong amount' }),
    ]);

    expect(html).toContain(formatCurrency(9000));
    expect(html).toContain(formatCurrency(1000));
    expect(html).not.toContain(formatCurrency(14000));
    expect(html).toMatch(/reversed payment/i);
  });

  it('renders a valid receipt when there are no payments', () => {
    const html = receiptHtml([]);

    expect(html).toContain('No active payments');
    expect(html).toContain(formatCurrency(0));
  });

  it('states that the payment was made outside ClassPay and is not processed by ClassPay', () => {
    const html = receiptHtml([makePayment({ id: 'p-1', amount: 5000 })]);

    expect(html).toContain('made outside ClassPay');
    expect(html).toContain('does not collect, receive, process, hold, or transfer money');
  });

  it('shows zero paid and the full balance when every payment is reversed', () => {
    const html = receiptHtml([
      makePayment({ id: 'p-reversed', amount: 5000, is_reversed: true, reversed_at: '2026-02-03T00:00:00.000Z', reversal_reason: 'Reversed' }),
    ]);

    expect(html).toContain(formatCurrency(0));
    expect(html).toContain(formatCurrency(10000));
    expect(html).toMatch(/reversed payment/i);
  });

  it('clamps an overpayment to a zero remaining balance', () => {
    const html = receiptHtml([makePayment({ id: 'p-1', amount: 12000 })]);

    expect(html).toContain(formatCurrency(12000));
    expect(html).toContain(formatCurrency(0));
  });
});