import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/Table';
import { Badge } from '../components/ui/Table';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { formatCurrency, parseCurrency, calculatePaymentStatus, getStatusLabel } from '../utils/formatters';
import { Plus, Edit, Eye, Loader2, ArrowLeft, RefreshCw, Filter } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { usePayments } from '@/hooks/usePayments';
import { useAuth } from '@/hooks/useAuth';
import type { CollectionActivity, Payment, Student, StudentDue } from '@/types';



const paymentSchema = z.object({
  student_due_id: z.string().min(1, 'Student due is required'),
  amount: z.string().min(1, 'Amount is required').refine(val => parseCurrency(val) > 0, 'Amount must be greater than 0'),
  payment_method: z.enum(['cash', 'gcash', 'bank_transfer', 'other']),
  reference_number: z.string().optional(),
  notes: z.string().optional(),
  payment_date: z.string().min(1, 'Payment date is required'),
});

type PaymentForm = z.infer<typeof paymentSchema>;

export function PaymentsPage() {
  const { user } = useAuth();
  const {
    payments,
    studentDues,
    loading: paymentsLoading,
    fetchStudentDues,
    fetchPayments,
    recordPayment,
    updatePayment,
    reversePayment,
  } = usePayments();
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unpaid' | 'partial' | 'paid' | 'exempt'>('all');
  const [creatingPayment, setCreatingPayment] = useState(false);
  const [editingPayment, setEditingPayment] = useState<Payment | null>(null);
  const [viewingPayment, setViewingPayment] = useState<Payment | null>(null);
  const [reversingPayment, setReversingPayment] = useState<Payment | null>(null);
  const [reverseReason, setReverseReason] = useState('');

  const createForm = useForm<PaymentForm>({
    resolver: zodResolver(paymentSchema),
    defaultValues: {
      student_due_id: '',
      amount: '',
      payment_method: 'cash',
      reference_number: '',
      notes: '',
      payment_date: new Date().toISOString().split('T')[0],
    },
  });

  const editForm = useForm<PaymentForm>({
    resolver: zodResolver(paymentSchema),
  });

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      await fetchStudentDues();
      await fetchPayments();
      if (mounted) setLoading(false);
    };
    load();
    return () => {
      mounted = false;
    };
  }, [fetchStudentDues, fetchPayments]);

  // Calculate payment status for each student due
  const getStudentDueStatus = (due: StudentDue) => {
    const duePayments = payments.filter(p => p.student_due_id === due.id && !p.is_reversed);
    const totalPaid = duePayments.reduce((sum, p) => sum + p.amount, 0);
    return calculatePaymentStatus(due.amount_due, totalPaid, due.is_exempt);
  };

  const filteredStudentDues = studentDues.filter(due => {
    const status = getStudentDueStatus(due);
    const query = searchQuery.toLowerCase();
    const studentName = `${due.student?.last_name} ${due.student?.first_name}`.toLowerCase();
    const activityName = due.activity?.name.toLowerCase() ?? '';
    
    const matchesSearch = studentName.includes(query) || activityName.includes(query);
    const matchesStatus = statusFilter === 'all' || status.status === statusFilter;
    
    return matchesSearch && matchesStatus;
  });

  const handleCreate = async (data: PaymentForm) => {
    try {
      const due = studentDues.find(d => d.id === data.student_due_id);
      if (!due) throw new Error('Student due not found');

      const amount = parseCurrency(data.amount);
      const status = getStudentDueStatus(due);
      
      if (amount > status.remaining_balance && status.remaining_balance > 0) {
        const confirmOverpay = confirm(
          `This payment (${formatCurrency(amount)}) exceeds the remaining balance (${formatCurrency(status.remaining_balance)}). ` +
          `Do you want to proceed with the overpayment?`
        );
        if (!confirmOverpay) return;
      }

      const { error } = await recordPayment({
        student_due_id: data.student_due_id,
        amount,
        payment_method: data.payment_method,
        reference_number: data.reference_number || null,
        notes: data.notes || null,
        payment_date: data.payment_date,
      });

      if (error) throw error;
      createForm.reset({
        student_due_id: '',
        amount: '',
        payment_method: 'cash',
        reference_number: '',
        notes: '',
        payment_date: new Date().toISOString().split('T')[0],
      });
      setCreatingPayment(false);
      fetchPayments();
    } catch (err) {
      console.error('Error creating payment:', err);
      alert('Failed to record payment');
    }
  };

  const handleEdit = (payment: Payment) => {
    editForm.reset({
      student_due_id: payment.student_due_id,
      amount: formatCurrency(payment.amount),
      payment_method: payment.payment_method,
      reference_number: payment.reference_number || '',
      notes: payment.notes || '',
      payment_date: payment.payment_date.split('T')[0],
    });
    setEditingPayment(payment);
  };

  const handleSaveEdit = async (data: PaymentForm) => {
    if (!editingPayment) return;

    try {
      const { error } = await updatePayment(editingPayment.id, {
        amount: parseCurrency(data.amount),
        payment_method: data.payment_method,
        reference_number: data.reference_number || null,
        notes: data.notes || null,
        payment_date: data.payment_date,
      });

      if (error) throw error;
      setEditingPayment(null);
      fetchPayments();
    } catch (err) {
      console.error('Error updating payment:', err);
      alert('Failed to update payment');
    }
  };

  const handleReverse = async () => {
    if (!reversingPayment) return;

    try {
      const { error } = await reversePayment({
        paymentId: reversingPayment.id,
        reason: reverseReason,
        reversedBy: user?.id || '',
      });

      if (error) throw error;
      setReversingPayment(null);
      setReverseReason('');
      await fetchPayments();
    } catch (err) {
      console.error('Error reversing payment:', err);
      alert('Failed to reverse payment');
    }
  };

  const handleView = (payment: Payment) => {
    setViewingPayment(payment);
  };

  // Get the full name of a student
  const getFullName = (student: StudentDue['student']) => {
    if (!student) return 'N/A';
    const parts = [student.last_name, student.first_name];
    if (student.middle_name) parts.splice(1, 0, student.middle_name);
    return parts.join(' ');
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Payments</h1>
            <p className="text-gray-500">Record and manage student payments</p>
          </div>
        </div>
        <div className="p-8 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary-600 mx-auto mb-2" />
          <p className="text-gray-500">Loading payment data...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Payments</h1>
          <p className="text-gray-500">Record and manage student payments</p>
        </div>
        <Button onClick={() => setCreatingPayment(true)}>
          <Plus className="h-4 w-4 mr-2" />
          Record Payment
        </Button>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-0">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="relative flex-1 max-w-md">
              <Filter className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
              <Input
                placeholder="Search student or activity..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              options={[
                { value: 'all', label: 'All Status' },
                { value: 'unpaid', label: 'Unpaid' },
                { value: 'partial', label: 'Partial' },
                { value: 'paid', label: 'Paid' },
                { value: 'exempt', label: 'Exempt' },
              ]}
              className="w-44"
            />
          </div>
        </CardContent>
      </Card>

      {/* Payments Table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Student Payment Records</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {filteredStudentDues.length === 0 ? (
            <div className="p-8 text-center text-gray-500">
              No payment records found matching your criteria.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student</TableHead>
                    <TableHead>Activity</TableHead>
                    <TableHead className="text-right">Amount Due</TableHead>
                    <TableHead className="text-right">Amount Paid</TableHead>
                    <TableHead className="text-right">Balance</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-48">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredStudentDues.map((due) => {
                    const status = getStudentDueStatus(due);
                    return (
                      <TableRow key={due.id}>
                        <TableCell>
                          <div>
                            <p className="font-medium">{getFullName(due.student)}</p>
                            <p className="text-xs text-gray-500 capitalize">{due.student?.classification}</p>
                          </div>
                        </TableCell>
                        <TableCell className="max-w-xs truncate">{due.activity?.name}</TableCell>
                        <TableCell className="text-right font-mono">{formatCurrency(due.amount_due)}</TableCell>
                        <TableCell className="text-right font-mono">{formatCurrency(status.amount_paid)}</TableCell>
                        <TableCell className="text-right font-mono text-red-600">
                          {formatCurrency(status.remaining_balance)}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              status.status === 'paid' ? 'success' :
                              status.status === 'partial' ? 'warning' :
                              status.status === 'exempt' ? 'neutral' : 'danger'
                            }
                          >
                            {getStatusLabel(status.status)}
                          </Badge>
                          {due.is_exempt && <span className="ml-1 text-xs text-gray-500">(Exempt)</span>}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            {!due.is_exempt && status.status !== 'paid' && (
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => {
                                  createForm.setValue('student_due_id', due.id);
                                  createForm.setValue('amount', formatCurrency(status.remaining_balance));
                                  setCreatingPayment(true);
                                }}
                                className="h-8 px-3 text-xs"
                              >
                                Pay
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleView(visiblePayments.find(p => p.student_due_id === due.id)!)}
                              className="h-8 w-8 p-0"
                              aria-label="View payment history"
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Transaction History */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Transaction History</CardTitle>
          <Button variant="ghost" size="sm" onClick={fetchPayments} loading={paymentsLoading}>
            <RefreshCw className="h-4 w-4 mr-1" />
            Refresh
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {payments.length === 0 ? (
            <div className="p-8 text-center text-gray-500">
              No transactions recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Student</TableHead>
                    <TableHead>Activity</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead>Reference</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-32">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {payments.slice(0, 50).map((payment) => (
                    <TableRow key={payment.id}>
                      <TableCell className="whitespace-nowrap">
                        {new Date(payment.payment_date).toLocaleDateString()}
                      </TableCell>
                      <TableCell>
                        {payment.student_due?.student ? getFullName(payment.student_due.student) : 'N/A'}
                      </TableCell>
                      <TableCell className="max-w-xs truncate">
                        {payment.student_due?.activity?.name || 'N/A'}
                      </TableCell>
                      <TableCell className="text-right font-mono text-green-600">
                        {formatCurrency(payment.amount)}
                      </TableCell>
                      <TableCell className="capitalize">{payment.payment_method}</TableCell>
                      <TableCell className="text-gray-500">{payment.reference_number || '—'}</TableCell>
                      <TableCell>
                        <Badge variant="success">Recorded</Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleView(payment)}
                            className="h-8 w-8 p-0"
                            aria-label="View payment"
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleEdit(payment)}
                            className="h-8 w-8 p-0"
                            aria-label="Edit payment"
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => { setReversingPayment(payment); setReverseReason(''); }}
                            className="h-8 w-8 p-0 text-red-600 hover:text-red-700 hover:bg-red-50"
                            aria-label="Reverse payment"
                          >
                            <ArrowLeft className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Payment History Summary */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Payment Summary</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {payments.length === 0 ? (
              <p className="text-gray-500 text-center">No payments recorded yet.</p>
            ) : (
              <>
                <div className="flex justify-between">
                  <span className="text-gray-600">Total Payments</span>
                  <span className="font-mono text-gray-900">{formatCurrency(payments.reduce((sum, p) => sum + p.amount, 0))}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Payment Methods</span>
                  <span className="font-medium text-gray-900">
                    {payments.filter(p => p.payment_method === 'cash').length} cash,
                    {payments.filter(p => p.payment_method === 'gcash').length} GCash,
                    {payments.filter(p => p.payment_method === 'bank_transfer').length} bank,
                    {payments.filter(p => p.payment_method === 'other').length} other
                  </span>
                </div>
                <div className="border-t pt-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Last Payment</span>
                    <span className="font-medium text-gray-900">
                      {payments[0]?.payment_date ? new Date(payments[0].payment_date).toLocaleDateString() : '—'}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Latest Amount</span>
                    <span className="font-mono font-medium text-gray-900">{formatCurrency(payments[0]?.amount || 0)}</span>
                  </div>
                </div>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Record Payment Modal */}
      <Modal
        isOpen={creatingPayment}
        onClose={() => { createForm.reset({ student_due_id: '', amount: '', payment_method: 'cash', reference_number: '', notes: '', payment_date: new Date().toISOString().split('T')[0] }); setCreatingPayment(false); }}
        title="Record Payment"
        size="lg"
      >
        <form onSubmit={createForm.handleSubmit(handleCreate)} className="space-y-4">
          <Select
            label="Student & Activity *"
            options={studentDues.map(d => ({
              value: d.id,
              label: `${getFullName(d.student)} - ${d.activity?.name || 'N/A'} (${formatCurrency(d.amount_due)})`,
            }))}
            placeholder="Select student and activity"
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
            />
            <Select
              label="Payment Method *"
              options={[
                { value: 'cash', label: 'Cash' },
                { value: 'gcash', label: 'GCash' },
                { value: 'bank_transfer', label: 'Bank Transfer' },
                { value: 'other', label: 'Other' },
              ]}
              {...createForm.register('payment_method')}
            />
          </div>
          <Input
            label="Reference Number (optional)"
            {...createForm.register('reference_number')}
          />
          <Input
            label="Notes (optional)"
            {...createForm.register('notes')}
          />
          <Input
            label="Payment Date *"
            type="date"
            {...createForm.register('payment_date')}
            error={createForm.formState.errors.payment_date?.message}
          />
          <div className="flex justify-end gap-3 pt-4">
            <Button type="button" variant="ghost" onClick={() => { createForm.reset({ student_due_id: '', amount: '', payment_method: 'cash', reference_number: '', notes: '', payment_date: new Date().toISOString().split('T')[0] }); setCreatingPayment(false); }}>
              Cancel
            </Button>
            <Button type="submit">Record Payment</Button>
          </div>
        </form>
      </Modal>

      {/* Edit Payment Modal */}
      <Modal
        isOpen={!!editingPayment}
        onClose={() => setEditingPayment(null)}
        title="Edit Payment"
        size="lg"
      >
        <form onSubmit={editForm.handleSubmit(handleSaveEdit)} className="space-y-4">
          <Select
            label="Student & Activity *"
            options={studentDues.map(d => ({
              value: d.id,
              label: `${getFullName(d.student)} - ${d.activity?.name || 'N/A'}`,
            }))}
            {...editForm.register('student_due_id')}
          />
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Amount *"
              type="text"
              placeholder="₱0.00"
              {...editForm.register('amount')}
              error={editForm.formState.errors.amount?.message}
            />
            <Select
              label="Payment Method *"
              options={[
                { value: 'cash', label: 'Cash' },
                { value: 'gcash', label: 'GCash' },
                { value: 'bank_transfer', label: 'Bank Transfer' },
                { value: 'other', label: 'Other' },
              ]}
              {...editForm.register('payment_method')}
            />
          </div>
          <Input
            label="Reference Number (optional)"
            {...editForm.register('reference_number')}
          />
          <Input
            label="Notes (optional)"
            {...editForm.register('notes')}
          />
          <Input
            label="Payment Date *"
            type="date"
            {...editForm.register('payment_date')}
          />
          <div className="flex justify-end gap-3 pt-4">
            <Button type="button" variant="ghost" onClick={() => setEditingPayment(null)}>
              Cancel
            </Button>
            <Button type="submit">Save Changes</Button>
          </div>
        </form>
      </Modal>

      {/* Reverse Payment Modal */}
      <Modal
        isOpen={!!reversingPayment}
        onClose={() => { setReversingPayment(null); setReverseReason(''); }}
        title="Reverse Payment"
        size="md"
      >
        <div className="space-y-4">
          <p className="text-gray-600">
            Are you sure you want to reverse this payment of <strong>{reversingPayment ? formatCurrency(reversingPayment.amount) : ''}</strong>?
            This will create a reversal record in the audit trail.
          </p>
          <Input
            label="Reason for Reversal *"
            value={reverseReason}
            onChange={(e) => setReverseReason(e.target.value)}
            required
          />
          <div className="flex justify-end gap-3 pt-4">
            <Button variant="ghost" onClick={() => { setReversingPayment(null); setReverseReason(''); }}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleReverse} disabled={!reverseReason.trim()}>
              Reverse Payment
            </Button>
          </div>
        </div>
      </Modal>

      {/* View Payment Modal */}
      <Modal
        isOpen={!!viewingPayment}
        onClose={() => setViewingPayment(null)}
        title="Payment Details"
        size="md"
      >
        {viewingPayment && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-gray-500">Student</p>
                <p className="font-medium">{viewingPayment.student_due?.student ? getFullName(viewingPayment.student_due.student) : 'N/A'}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Activity</p>
                <p className="font-medium">{viewingPayment.student_due?.activity?.name || 'N/A'}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Amount</p>
                <p className="font-medium font-mono text-green-600">{formatCurrency(viewingPayment.amount)}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Method</p>
                <p className="font-medium capitalize">{viewingPayment.payment_method}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Reference</p>
                <p className="font-medium">{viewingPayment.reference_number || '—'}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Date</p>
                <p className="font-medium">{new Date(viewingPayment.payment_date).toLocaleDateString()}</p>
              </div>
            </div>
            {viewingPayment.notes && (
              <div>
                <p className="text-sm text-gray-500">Notes</p>
                <p className="font-medium">{viewingPayment.notes}</p>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}