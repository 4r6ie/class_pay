import { buildReceiptHtml } from '@/utils/receipt';
import type { PaymentWithRelations } from '@/types';

interface PaymentReceiptProps {
  payment: PaymentWithRelations;
  applicationName: string;
  /**
   * Every payment recorded against the same student due, including reversed
   * rows. When omitted the receipt falls back to the single `payment`.
   */
  payments?: PaymentWithRelations[];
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
export function PaymentReceipt({ payment, applicationName, payments }: PaymentReceiptProps) {
  // Delegate the money math to the shared receipt helper so multiple
  // installments and reversed payments are handled correctly.
  const receiptPayments = payments && payments.length > 0 ? payments : [payment];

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
          __html: buildReceiptHtml(receiptPayments, applicationName),
        }}
        style={{ display: 'none' }}
      />
    </div>
  );
}
