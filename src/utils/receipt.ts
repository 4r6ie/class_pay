import { formatCurrency, formatDate } from '@/utils/formatters';
import type { PaymentWithRelations } from '@/types';

export interface ReceiptTotals {
  totalPaid: number;
  originalDue: number;
  remainingBalance: number;
  activePayments: PaymentWithRelations[];
  reversedCount: number;
}

/**
 * Single source of truth for receipt money. Reversed payments are audit
 * records, not money received, so they are excluded from totals and lines.
 */
export function getReceiptTotals(payments: PaymentWithRelations[]): ReceiptTotals {
  const activePayments = payments.filter((payment) => !payment.is_reversed);
  const reversedCount = payments.length - activePayments.length;
  const totalPaid = activePayments.reduce((sum, payment) => sum + payment.amount, 0);
  const originalDue = payments[0]?.student_due?.amount_due ?? 0;

  return {
    totalPaid,
    originalDue,
    remainingBalance: Math.max(0, originalDue - totalPaid),
    activePayments,
    reversedCount,
  };
}

/**
 * Renders the receipt as an HTML string so the data is safely escaped and
 * the receipt can be printed via window.print().
 */
export function buildReceiptHtml(payments: PaymentWithRelations[], applicationName: string): string {
  const { totalPaid, originalDue, remainingBalance, activePayments, reversedCount } =
    getReceiptTotals(payments);

  // Fall back to the first payment for the header even if it is reversed so the
  // student/activity names are still available; the totals use active rows.
  const firstPayment = activePayments[0] ?? payments[0];
  const studentName = firstPayment
    ? `${firstPayment.student_due?.student?.last_name ?? ''} ${firstPayment.student_due?.student?.first_name ?? ''}`.trim()
    : '';
  const studentNumber = firstPayment ? firstPayment.student_due?.student?.student_number ?? null : null;
  const classification = firstPayment ? firstPayment.student_due?.student?.classification ?? 'N/A' : 'N/A';
  const activityName = firstPayment ? firstPayment.student_due?.activity?.name ?? 'N/A' : 'N/A';
  const recordedBy = firstPayment?.recorded_by ?? null;

  // Each active payment line lists its reference, amount, method, date, and
  // running balance so the receipt is self-contained for multiple installments.
  const paymentLines = activePayments.map((payment, index) => {
    const paidThrough = activePayments.slice(0, index + 1).reduce((sum, item) => sum + item.amount, 0);
    const runningBalance = Math.max(0, originalDue - paidThrough);
    return `
      <div class="payment-line">
        <p class="field-label">Payment ${index + 1}</p>
        <div class="field-row">
          <span class="field-label">Transaction Reference</span>
          <span class="field-value">#${escapeHtml(payment.id)}</span>
        </div>
        ${payment.reference_number ? `
        <div class="field-row">
          <span class="field-label">Ref #</span>
          <span class="field-value">${escapeHtml(payment.reference_number)}</span>
        </div>` : ''}
        <div class="field-row">
          <span class="field-label">Amount</span>
          <span class="field-value">${formatCurrency(payment.amount)}</span>
        </div>
        <div class="field-row">
          <span class="field-label">Method</span>
          <span class="field-value">${escapeHtml(payment.payment_method.replace(/_/g, ' '))}</span>
        </div>
        <div class="field-row">
          <span class="field-label">Date</span>
          <span class="field-value">${formatDate(payment.payment_date)}</span>
        </div>
        <div class="field-row">
          <span class="field-label">Remaining Balance</span>
          <span class="field-value">${formatCurrency(runningBalance)}</span>
        </div>
      </div>`;
  }).join('');

  const reversedNote =
    reversedCount > 0
      ? `<div class="reversed-note">${reversedCount} reversed payment${reversedCount === 1 ? '' : 's'} excluded from totals.</div>`
      : '';

  return `
    <div class="print-receipt">
      <h1>${escapeHtml(applicationName)}</h1>
      <p class="subtitle">Student Payment Receipt</p>
      <p class="disclaimer">This receipt records a payment made outside ClassPay. ClassPay does not collect, receive, process, hold, or transfer money.</p>

      <div class="receipt-details">
        <div>
          <p class="field-label">Student</p>
          <p class="field-value">${escapeHtml(studentName)}</p>
          ${studentNumber ? `<p class="field-label">Student No: ${escapeHtml(String(studentNumber))}</p>` : ''}
          <p class="field-label">${escapeHtml(classification)}</p>
        </div>
        <div>
          <p class="field-label">Activity</p>
          <p class="field-value">${escapeHtml(activityName)}</p>
        </div>
      </div>

      <div class="amount-paid">
        <span class="label">Total Paid</span>
        <span class="value">${formatCurrency(totalPaid)}</span>
      </div>

      <div class="field-row">
        <span class="field-label">Total Due</span>
        <span class="field-value">${formatCurrency(originalDue)}</span>
      </div>

      <div class="field-row">
        <span class="field-label">Remaining Balance</span>
        <span class="field-value">${formatCurrency(remainingBalance)}</span>
      </div>

      <div class="field-row">
        <span class="field-label">Recorded By</span>
        <span class="field-value">${escapeHtml(recordedBy ?? 'N/A')}</span>
      </div>

      <div class="payment-lines">
        ${paymentLines || '<div class="no-active-payments">No active payments.</div>'}
      </div>

      ${reversedNote}

      <div class="footer">
        <span>${escapeHtml(applicationName)} — Payment Receipt</span>
        <span>Page 1 of 1</span>
      </div>
    </div>
  `;
}

/** Simple HTML escape to prevent injection via payment data. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}