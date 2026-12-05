import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { PaymentReceipt } from './PaymentReceipt';
import { formatCurrency, formatDate } from '@/utils/formatters';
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

function receiptHtml(payment: PaymentWithRelations): string {
  const { container } = render(<PaymentReceipt payment={payment} applicationName="ClassPay" />);
  return container.querySelector('#receipt-print-area')?.innerHTML ?? '';
}

describe('PaymentReceipt', () => {
  it('renders the recorded payment and remaining balance', () => {
    const html = receiptHtml(makePayment({ id: 'p-1', amount: 4000 }));

    expect(html).toContain('ClassPay');
    expect(html).toContain('Student Payment Receipt');
    expect(html).toContain('Reyes Juan');
    expect(html).toContain('School Supplies');
    expect(html).toContain(formatCurrency(4000));
    expect(html).toContain('cash');
    expect(html).toContain(formatDate('2026-02-01'));
    expect(html).toContain(formatCurrency(6000));
  });

  it('escapes HTML in student, activity, and reference data', () => {
    const html = receiptHtml(
      makePayment({
              id: 'p-<script>alert(1)</script>',
              amount: 1000,
              reference_number: '<img src=x onerror=alert(1)>',
        student_due: {
          ...due,
          student: { ...student, last_name: '<b>Reyes</b>' },
          activity: { ...activity, name: '<i>Activity</i>' },
        },
      }),
    );

    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('&lt;b&gt;Reyes&lt;/b&gt;');
  });

  it('clamps an overpayment to a zero remaining balance', () => {
    const html = receiptHtml(makePayment({ id: 'p-1', amount: 12000 }));

    expect(html).toContain(formatCurrency(12000));
    expect(html).toContain(formatCurrency(0));
  });

  it('uses all payments for the same due and excludes reversed rows', () => {
    const first = makePayment({ id: 'p-1', amount: 4000 });
    const second = makePayment({ id: 'p-2', amount: 3000 });
    const reversed = makePayment({
      id: 'p-3',
      amount: 2000,
      is_reversed: true,
      reversal_reason: 'Duplicate',
    });

    const { container } = render(
      <PaymentReceipt
        payment={second}
        payments={[first, second, reversed]}
        applicationName="ClassPay"
      />
    );
    const html = container.querySelector('#receipt-print-area')?.innerHTML ?? '';

    // Total paid is 7000 (not just the 3000 in the viewed payment), leaving
    // 3000 of the 10000 due. The reversed 2000 is excluded entirely.
    expect(html).toContain(formatCurrency(7000));
    expect(html).toContain(formatCurrency(3000));
    expect(html).not.toContain(formatCurrency(9000));
    expect(html).toContain('1 reversed payment');
  });

  it('shows N/A when recorded_by is missing', () => {
    const html = receiptHtml(makePayment({ id: 'p-1', amount: 1000 }));

    expect(html).toContain('N/A');
  });
});