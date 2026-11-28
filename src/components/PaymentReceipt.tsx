import { formatCurrency, formatDate } from '@/utils/formatters';
import type { PaymentWithRelations } from '@/types';

interface PaymentReceiptProps {
  payment: PaymentWithRelations;
  applicationName: string;
}

/**
 * PaymentReceipt renders a printable receipt for a recorded payment.
 *
 * Step 7: The receipt contains the application name, transaction reference,
 * student information, activity, amount paid, payment method, payment date,
 * remaining balance, and recorded-by user.
 *
 * The receipt includes a print-only area that is rendered when the user
 * triggers window.print(). The print styles in index.css style the receipt
 * for clean printing.
 */
export function PaymentReceipt({ payment, applicationName }: PaymentReceiptProps) {
  const remainingBalance = payment.student_due
    ? Math.max(0, payment.student_due.amount_due - payment.amount)
    : 0;

  return (
    <div>
      {/* Screen-only placeholder — the receipt is hidden on screen. */}
      <div className="no-print">
        <p className="text-sm text-gray-500">
          Receipt prints when you use the Print button below.
        </p>
      </div>

      {/* Print-only receipt — rendered when window.print() is triggered. */}
      <div
        id="receipt-print-area"
        className="print-receipt"
        dangerouslySetInnerHTML={{
          __html: renderReceiptHtml(payment, applicationName),
        }}
        style={{ display: 'none' }}
      />
    </div>
  );
}

// ── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Renders the receipt as an HTML string so the data is safely escaped and
 * the receipt can be printed via window.print().
 */
function renderReceiptHtml(payment: PaymentWithRelations, applicationName: string): string {
  const remainingBalance = payment.student_due
    ? Math.max(0, payment.student_due.amount_due - payment.amount)
    : 0;

  const studentName = `${payment.student_due?.student?.last_name ?? ''} ${payment.student_due?.student?.first_name ?? ''}`.trim();
  const studentNumber = payment.student_due?.student?.student_number ?? null;
  const classification = payment.student_due?.student?.classification ?? 'N/A';

  return `
    <div class="print-receipt">
      <h1>${escapeHtml(applicationName)}</h1>
      <p class="subtitle">Student Payment Receipt</p>

      <div class="field-row">
        <span class="field-label">Transaction Reference</span>
        <span class="field-value">#${escapeHtml(payment.id)}</span>
      </div>
      ${payment.reference_number ? `
      <div class="field-row">
        <span class="field-label">Ref #</span>
        <span class="field-value">${escapeHtml(payment.reference_number)}</span>
      </div>` : ''}

      <div class="receipt-details">
        <div>
          <p class="field-label">Student</p>
          <p class="field-value">${escapeHtml(studentName)}</p>
          ${studentNumber ? `<p class="field-label">Student No: ${escapeHtml(String(studentNumber))}</p>` : ''}
          <p class="field-label">${escapeHtml(classification)}</p>
        </div>
        <div>
          <p class="field-label">Activity</p>
          <p class="field-value">${escapeHtml(payment.student_due?.activity?.name ?? 'N/A')}</p>
        </div>
      </div>

      <div class="amount-paid">
        <span class="label">Amount Paid</span>
        <span class="value">${formatCurrency(payment.amount)}</span>
      </div>

      <div class="field-row">
        <span class="field-label">Payment Method</span>
        <span class="field-value">${escapeHtml(payment.payment_method.replace(/_/g, ' '))}</span>
      </div>

      <div class="field-row">
        <span class="field-label">Payment Date</span>
        <span class="field-value">${formatDate(payment.payment_date)}</span>
      </div>

      <div class="field-row">
        <span class="field-label">Recorded By</span>
        <span class="field-value">${escapeHtml(payment.recorded_by ?? 'N/A')}</span>
      </div>

      <div class="field-row">
        <span class="field-label">Remaining Balance</span>
        <span class="field-value">${formatCurrency(remainingBalance)}</span>
      </div>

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
