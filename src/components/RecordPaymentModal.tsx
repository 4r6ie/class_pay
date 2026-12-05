import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import type { PaymentMethod, StudentDueWithRelations } from '@/types';
import { formatCurrency, parseCurrency, getTodayDateInputValue } from '@/utils/formatters';
import { PAYMENT_METHODS } from '@/types';

// Form type used by the record-payment modal (matches the Zod schema).
export type PaymentForm = {
  student_due_id: string;
  amount: string;
  payment_method: PaymentMethod;
  reference_number?: string;
  notes?: string;
  payment_date: string;
};

export interface RecordPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: PaymentForm) => Promise<void>;
  payableStudentDues: StudentDueWithRelations[];
  initialData?: Partial<PaymentForm>;
  loading?: boolean;
}

export function RecordPaymentModal({
  isOpen,
  onClose,
  onSave,
  payableStudentDues,
  initialData,
  loading = false,
}: RecordPaymentModalProps) {
  const createForm = useForm<PaymentForm>({
    resolver: zodResolver(
      z.object({
        student_due_id: z.string().min(1, 'Student due is required'),
        amount: z.string().min(1, 'Amount is required').refine((val) => parseCurrency(val) > 0, 'Amount must be greater than 0'),
        payment_method: z.enum(['cash', 'gcash', 'bank_transfer', 'other']),
        reference_number: z.string().optional(),
        notes: z.string().optional(),
        payment_date: z.string().min(1, 'Payment date is required'),
      })
    ),
    defaultValues: {
      student_due_id: '',
      amount: '',
      payment_method: 'cash',
      reference_number: '',
      notes: '',
      payment_date: getTodayDateInputValue(),
      ...initialData,
    },
  });

  const { reset } = createForm;

  // The modal stays mounted while closed. Reset it every time it opens so a
  // previous draft does not leak into the next payment, and apply any
  // initialData passed by the parent (e.g. a pre-selected student due).
  useEffect(() => {
    if (!isOpen) return;
    reset({
      student_due_id: '',
      amount: '',
      payment_method: 'cash',
      reference_number: '',
      notes: '',
      payment_date: getTodayDateInputValue(),
      ...initialData,
    });
  }, [isOpen, initialData, reset]);

  const handleSave = async (data: PaymentForm) => {
    // The validation ensures amount > 0. Pass the raw amount string to onSave
    // so the parent (PaymentsPage) can convert it to integer centavos via
    // parseCurrency(). This keeps a single conversion point.
    await onSave(data);
  };

  if (!isOpen) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Record Payment"
      size="lg"
      aria-label="Record payment modal"
    >
      <form onSubmit={createForm.handleSubmit(handleSave)} className="space-y-4" noValidate>
        <div className="rounded-lg bg-blue-50 border border-blue-200 p-3 text-sm text-blue-900">
          This records a payment made outside ClassPay. ClassPay does not collect, receive, process, hold, or transfer money.
        </div>
        <Select
          label="Student &amp; Activity *"
          options={payableStudentDues.map((d) => ({
            value: d.id,
            label: `${d.student.first_name} ${d.student.last_name} - ${d.activity.name} (${formatCurrency(d.amount_due)})`,
          }))}
          placeholder="Select student and activity"
          helperText={payableStudentDues.length === 0 ? 'No payable dues found. Create an activity and assign students first.' : undefined}
          {...createForm.register('student_due_id')}
          error={createForm.formState.errors.student_due_id?.message}
        />
        <div className="grid grid-cols-2 gap-4">
          <Input
            label="Amount *"
            type="text"
            placeholder="₱0.00"
            {...createForm.register('amount')}
            error={createForm.formState.errors.amount?.message}
            autoComplete="off"
          />
          <Select
            label="Payment Method *"
            options={PAYMENT_METHODS.map((m) => ({ value: m.value, label: m.label }))}
            {...createForm.register('payment_method')}
          />
        </div>
        <Input
          label="Reference Number (optional)"
          {...createForm.register('reference_number')}
          autoComplete="off"
        />
        <Input
          label="Notes (optional)"
          {...createForm.register('notes')}
          autoComplete="off"
        />
        <Input
          label="Payment Date *"
          type="date"
          {...createForm.register('payment_date')}
          error={createForm.formState.errors.payment_date?.message}
        />
        <div className="flex justify-end gap-3 pt-4">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={loading}>
            {loading ? 'Recording...' : 'Record Payment'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
