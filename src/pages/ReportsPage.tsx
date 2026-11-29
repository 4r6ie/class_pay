import { useCallback, useEffect, useState } from 'react';
import { useReports } from '@/hooks/useReports';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/Table';
import { Badge } from '../components/ui/Table';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { formatCurrency, formatDate } from '../utils/formatters';
import { calculateDueStatus, getActivePayments } from '../utils/payments';
import { Download, Loader2, FileText, Users, DollarSign, Filter, AlertCircle, Upload, X, CheckCircle } from 'lucide-react';
import { parseISO, startOfDay, endOfDay, format } from 'date-fns';
import { BackupRestoreModal } from '../components/BackupRestoreModal';
import type { ImportResult, BackupPreview } from '@/services/backup';
import { backupService } from '@/services/backup';

type ReportType = 'summary' | 'students' | 'activities' | 'transactions' | 'unpaid' | 'partial';

interface SummaryMetric {
  metric: string;
  value: string | number;
}

interface ReportFilters {
  dateFrom: string;
  dateTo: string;
  activityId?: string;
  studentId?: string;
  paymentStatus?: 'all' | 'paid' | 'partial' | 'unpaid' | 'exempt';
  paymentMethod?: 'all' | 'cash' | 'gcash' | 'bank_transfer' | 'other';
  classificationFilter?: 'all' | 'regular' | 'irregular';
}

export function ReportsPage() {
  const { reportData, summary, loading, error, fetchReportData, exportCSV } = useReports();
  const [dateRange, setDateRange] = useState<{ from: string; to: string }>({
    from: format(new Date(new Date().getFullYear(), 0, 1), 'yyyy-MM-dd'),
    to: format(new Date(), 'yyyy-MM-dd'),
  });
  const [reportType, setReportType] = useState<ReportType>('summary');
  const [classificationFilter, setClassificationFilter] = useState<'all' | 'regular' | 'irregular'>('all');
  const [activityId, setActivityId] = useState<string | undefined>();
  const [studentId, setStudentId] = useState<string | undefined>();
  const [paymentStatus, setPaymentStatus] = useState<'all' | 'paid' | 'partial' | 'unpaid' | 'exempt'>('all');
  const [paymentMethod, setPaymentMethod] = useState<'all' | 'cash' | 'gcash' | 'bank_transfer' | 'other'>('all');
  const [showBackupRestore, setShowBackupRestore] = useState(false);
  const [backupResult, setBackupResult] = useState<ImportResult | null>(null);

  const activityOptions = reportData?.activities.map((a) => ({ value: a.id, label: a.name })) ?? [];
  const studentOptions = reportData?.students.map((s) => ({ value: s.id, label: `${s.last_name}, ${s.first_name}` })) ?? [];

  const loadReport = useCallback(() => {
    if (!dateRange.from || !dateRange.to) return;

    const fromDate = startOfDay(parseISO(dateRange.from)).toISOString();
    const toDate = endOfDay(parseISO(dateRange.to)).toISOString();

    void fetchReportData({
      dateFrom: fromDate,
      dateTo: toDate,
      activityId,
      studentId,
      paymentStatus,
      paymentMethod,
      classificationFilter,
    });
  }, [dateRange, activityId, studentId, paymentStatus, paymentMethod, classificationFilter, fetchReportData]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const generateSummaryReport = (): SummaryMetric[] => {
    if (!summary) return [];

    return [
      { metric: 'Total Expected', value: formatCurrency(summary.totalExpected) },
      { metric: 'Total Collected', value: formatCurrency(summary.totalCollected) },
      { metric: 'Outstanding', value: formatCurrency(summary.totalOutstanding) },
      { metric: 'Fully Paid', value: summary.fullyPaid },
      { metric: 'Partially Paid', value: summary.partiallyPaid },
      { metric: 'Unpaid', value: summary.unpaid },
      { metric: 'Exempt', value: summary.exempt },
    ];
  };

  const generateStudentReport = () => {
    if (!reportData) return [];

    const { students, student_dues, payments } = reportData;

    return students.map((student) => {
      const studentDues = student_dues.filter((d) => d.student_id === student.id);
      let totalDue = 0;
      let totalPaid = 0;
      let fullyPaid = 0;
      let partial = 0;
      let unpaid = 0;
      let exempt = 0;

      studentDues.forEach((due) => {
        if (due.is_exempt) {
          exempt++;
          return;
        }

        const status = calculateDueStatus(due, payments);
        totalDue += due.amount_due;
        totalPaid += status.amount_paid;

        if (status.status === 'paid') fullyPaid++;
        else if (status.status === 'partial') partial++;
        else unpaid++;
      });

      return {
        student_number: student.student_number || '—',
        name: `${student.last_name}, ${student.first_name}`,
        classification: student.classification,
        total_due: formatCurrency(totalDue),
        total_paid: formatCurrency(totalPaid),
        balance: formatCurrency(Math.max(0, totalDue - totalPaid)),
        fully_paid: fullyPaid,
        partial,
        unpaid,
        exempt,
      };
    });
  };

  const generateActivityReport = () => {
    if (!reportData) return [];

    const { activities, student_dues, payments } = reportData;

    return activities.map((activity) => {
      const activityDues = student_dues.filter((d) => d.activity_id === activity.id);
      let totalDue = 0;
      let totalCollected = 0;
      let fullyPaid = 0;
      let partial = 0;
      let unpaid = 0;
      let exempt = 0;

      activityDues.forEach((due) => {
        if (due.is_exempt) {
          exempt++;
          return;
        }

        const status = calculateDueStatus(due, payments);
        totalDue += due.amount_due;
        totalCollected += status.amount_paid;

        if (status.status === 'paid') fullyPaid++;
        else if (status.status === 'partial') partial++;
        else unpaid++;
      });

      return {
        activity: activity.name,
        total_students: activityDues.length,
        total_due: formatCurrency(totalDue),
        total_collected: formatCurrency(totalCollected),
        progress: totalDue > 0 ? Math.min(100, Math.round((totalCollected / totalDue) * 100)) : 0,
        fully_paid: fullyPaid,
        partial,
        unpaid,
        exempt,
      };
    });
  };

  const generateTransactionReport = () => {
    if (!reportData) return [];

    return getActivePayments(reportData.payments).map((payment) => ({
      date: formatDate(payment.payment_date),
      student: payment.student_due?.student
        ? `${payment.student_due.student.last_name}, ${payment.student_due.student.first_name}`
        : 'N/A',
      activity: payment.student_due?.activity?.name || 'N/A',
      amount: formatCurrency(payment.amount),
      method: payment.payment_method,
      reference: payment.reference_number || '—',
    }));
  };

  const generateUnpaidReport = () => {
    if (!reportData) return [];

    const { student_dues, payments, students } = reportData;
    const unpaid: Array<Record<string, string | number>> = [];

    student_dues.forEach((due) => {
      if (due.is_exempt) return;

      const status = calculateDueStatus(due, payments);
      if (status.status !== 'unpaid') return;

      const student = students.find((s) => s.id === due.student_id);
      unpaid.push({
        student_number: student?.student_number || '—',
        name: student ? `${student.last_name}, ${student.first_name}` : 'N/A',
        classification: student?.classification || 'N/A',
        activity: due.activity?.name || 'N/A',
        amount_due: formatCurrency(due.amount_due),
      });
    });

    return unpaid;
  };

  const generatePartialReport = () => {
    if (!reportData) return [];

    const { student_dues, payments, students } = reportData;
    const partial: Array<Record<string, string | number>> = [];

    student_dues.forEach((due) => {
      if (due.is_exempt) return;

      const status = calculateDueStatus(due, payments);
      if (status.status !== 'partial') return;

      const student = students.find((s) => s.id === due.student_id);
      partial.push({
        student_number: student?.student_number || '—',
        name: student ? `${student.last_name}, ${student.first_name}` : 'N/A',
        classification: student?.classification || 'N/A',
        activity: due.activity?.name || 'N/A',
        amount_due: formatCurrency(due.amount_due),
        amount_paid: formatCurrency(status.amount_paid),
        balance: formatCurrency(status.remaining_balance),
      });
    });

    return partial;
  };

  const handleExport = () => {
    let data: Array<Record<string, unknown>> = [];
    let filename = '';

    switch (reportType) {
      case 'summary':
        data = generateSummaryReport() as unknown as Array<Record<string, unknown>>;
        filename = 'collection_summary';
        break;
      case 'students':
        data = generateStudentReport() as Array<Record<string, unknown>>;
        filename = 'student_payment_report';
        break;
      case 'activities':
        data = generateActivityReport() as Array<Record<string, unknown>>;
        filename = 'activity_collection_report';
        break;
      case 'transactions':
        data = generateTransactionReport() as Array<Record<string, unknown>>;
        filename = 'transaction_history';
        break;
      case 'unpaid':
        data = generateUnpaidReport();
        filename = 'unpaid_students';
        break;
      case 'partial':
        data = generatePartialReport();
        filename = 'partial_payments';
        break;
    }

    exportCSV(data, `${filename}_${format(new Date(), 'yyyy-MM-dd')}.csv`);
  };

  const handleImportComplete = (result: ImportResult) => {
    setBackupResult(result);
    setShowBackupRestore(false);
  };

  const renderReportContent = () => {
    if (!reportData) {
      return <div className="py-8 text-center text-gray-500">No report data available.</div>;
    }

    switch (reportType) {
      case 'summary':
        return (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {generateSummaryReport().map((item) => (
              <Card key={item.metric}>
                <CardContent className="p-4">
                  <p className="text-sm text-gray-500">{item.metric}</p>
                  <p className="text-2xl font-bold text-gray-900 mt-1">{item.value}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        );
      case 'students':
        return (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Total Due</TableHead>
                  <TableHead className="text-right">Total Paid</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                  <TableHead>Paid</TableHead>
                  <TableHead>Partial</TableHead>
                  <TableHead>Unpaid</TableHead>
                  <TableHead>Exempt</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {generateStudentReport().map((row) => (
                  <TableRow key={`${row.student_number}-${row.name}`}>
                    <TableCell>{row.student_number}</TableCell>
                    <TableCell>{row.name}</TableCell>
                    <TableCell><Badge variant={row.classification === 'regular' ? 'info' : 'warning'}>{row.classification}</Badge></TableCell>
                    <TableCell className="text-right">{row.total_due}</TableCell>
                    <TableCell className="text-right">{row.total_paid}</TableCell>
                    <TableCell className="text-right text-red-600">{row.balance}</TableCell>
                    <TableCell>{row.fully_paid}</TableCell>
                    <TableCell>{row.partial}</TableCell>
                    <TableCell>{row.unpaid}</TableCell>
                    <TableCell>{row.exempt}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        );
      case 'activities':
        return (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Activity</TableHead>
                  <TableHead>Students</TableHead>
                  <TableHead className="text-right">Total Due</TableHead>
                  <TableHead className="text-right">Collected</TableHead>
                  <TableHead>Progress</TableHead>
                  <TableHead>Paid</TableHead>
                  <TableHead>Partial</TableHead>
                  <TableHead>Unpaid</TableHead>
                  <TableHead>Exempt</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {generateActivityReport().map((row) => (
                  <TableRow key={row.activity}>
                    <TableCell>{row.activity}</TableCell>
                    <TableCell>{row.total_students}</TableCell>
                    <TableCell className="text-right">{row.total_due}</TableCell>
                    <TableCell className="text-right">{row.total_collected}</TableCell>
                    <TableCell>
                      <div className="w-32 h-2 bg-gray-200 rounded-full overflow-hidden">
                        <div className="h-full bg-primary-600" style={{ width: `${row.progress}%` }} />
                      </div>
                      <span className="text-xs text-gray-500">{row.progress}%</span>
                    </TableCell>
                    <TableCell>{row.fully_paid}</TableCell>
                    <TableCell>{row.partial}</TableCell>
                    <TableCell>{row.unpaid}</TableCell>
                    <TableCell>{row.exempt}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        );
      case 'transactions':
        return (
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
                </TableRow>
              </TableHeader>
              <TableBody>
                {generateTransactionReport().map((row, index) => (
                  <TableRow key={`${row.date}-${row.student}-${index}`}>
                    <TableCell>{row.date}</TableCell>
                    <TableCell>{row.student}</TableCell>
                    <TableCell>{row.activity}</TableCell>
                    <TableCell className="text-right font-mono text-green-600">{row.amount}</TableCell>
                    <TableCell className="capitalize">{row.method}</TableCell>
                    <TableCell>{row.reference}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        );
      case 'unpaid':
        return (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Activity</TableHead>
                  <TableHead className="text-right">Amount Due</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {generateUnpaidReport().map((row, index) => (
                  <TableRow key={`${row.student_number}-${row.activity}-${index}`}>
                    <TableCell>{row.student_number}</TableCell>
                    <TableCell>{row.name}</TableCell>
                    <TableCell><Badge variant={row.classification === 'regular' ? 'info' : 'warning'}>{row.classification}</Badge></TableCell>
                    <TableCell>{row.activity}</TableCell>
                    <TableCell className="text-right text-red-600">{row.amount_due}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        );
      case 'partial':
        return (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Activity</TableHead>
                  <TableHead className="text-right">Amount Due</TableHead>
                  <TableHead className="text-right">Paid</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {generatePartialReport().map((row, index) => (
                  <TableRow key={`${row.student_number}-${row.activity}-${index}`}>
                    <TableCell>{row.student_number}</TableCell>
                    <TableCell>{row.name}</TableCell>
                    <TableCell><Badge variant={row.classification === 'regular' ? 'info' : 'warning'}>{row.classification}</Badge></TableCell>
                    <TableCell>{row.activity}</TableCell>
                    <TableCell className="text-right">{row.amount_due}</TableCell>
                    <TableCell className="text-right">{row.amount_paid}</TableCell>
                    <TableCell className="text-right text-amber-600">{row.balance}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        );
    }
  };

  const reportTypes: Array<{ value: ReportType; label: string; icon: typeof DollarSign }> = [
    { value: 'summary', label: 'Collection Summary', icon: DollarSign },
    { value: 'students', label: 'Student Payments', icon: Users },
    { value: 'activities', label: 'Activity Progress', icon: FileText },
    { value: 'transactions', label: 'Transaction History', icon: FileText },
    { value: 'unpaid', label: 'Unpaid Students', icon: Filter },
    { value: 'partial', label: 'Partial Payments', icon: Filter },
  ];

  const paymentStatusOptions = [
    { value: 'all', label: 'All statuses' },
    { value: 'unpaid', label: 'Unpaid' },
    { value: 'partial', label: 'Partial' },
    { value: 'paid', label: 'Paid' },
    { value: 'exempt', label: 'Exempt' },
  ];

  const paymentMethodOptions = [
    { value: 'all', label: 'All methods' },
    { value: 'cash', label: 'Cash' },
    { value: 'gcash', label: 'GCash' },
    { value: 'bank_transfer', label: 'Bank Transfer' },
    { value: 'other', label: 'Other' },
  ];

  if (loading && !reportData) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Reports</h1>
          <p className="text-gray-500">Generate and export collection reports</p>
        </div>
        <div className="p-8 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary-600 mx-auto mb-2" />
          <p className="text-gray-500">Loading report data...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Reports</h1>
          <p className="text-gray-500">Generate and export collection reports, then download a full backup.</p>
        </div>
      </div>

      {error && (
        <div
          className="flex items-center justify-between gap-2 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm"
          role="alert"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-5 w-5 flex-shrink-0" />
            {error}
          </span>
          <Button variant="outline" size="sm" onClick={loadReport}>
            Retry
          </Button>
        </div>
      )}

      {/* Report controls + filters */}
      <Card>
        <CardContent className="pt-0">
          <div className="flex flex-col lg:flex-row gap-4">
            {/* Date range + report type */}
            <div className="flex flex-wrap items-start gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">From</label>
                <Input
                  type="date"
                  value={dateRange.from}
                  onChange={(e) => setDateRange((prev) => ({ ...prev, from: e.target.value }))}
                  className="w-40"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">To</label>
                <Input
                  type="date"
                  value={dateRange.to}
                  onChange={(e) => setDateRange((prev) => ({ ...prev, to: e.target.value }))}
                  className="w-40"
                />
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <Select
                  value={reportType}
                  onChange={(e) => setReportType(e.target.value as ReportType)}
                  options={reportTypes.map((t) => ({ value: t.value, label: t.label }))}
                  className="w-48"
                  label="Report"
                />
                <Select
                  value={classificationFilter}
                  onChange={(e) => setClassificationFilter(e.target.value as typeof classificationFilter)}
                  options={[
                    { value: 'all', label: 'All Students' },
                    { value: 'regular', label: 'Regular Only' },
                    { value: 'irregular', label: 'Irregular Only' },
                  ]}
                  className="w-40"
                  label="Classification"
                />
                <Select
                  value={activityId}
                  onChange={(e) => setActivityId(e.target.value || undefined)}
                  options={[{ value: '', label: 'All Activities' }, ...activityOptions]}
                  className="w-48"
                  label="Activity"
                />
                <Select
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value || undefined)}
                  options={[{ value: '', label: 'All Students' }, ...studentOptions]}
                  className="w-48"
                  label="Student"
                />
                <Select
                  value={paymentStatus}
                  onChange={(e) => setPaymentStatus(e.target.value as typeof paymentStatus)}
                  options={paymentStatusOptions}
                  className="w-44"
                  label="Payment status"
                />
                <Select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as typeof paymentMethod)}
                  options={paymentMethodOptions}
                  className="w-44"
                  label="Payment method"
                />
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex flex-wrap items-end gap-3 lg:ml-auto">
              <Button onClick={handleExport} variant="secondary">
                <Download className="h-4 w-4 mr-2" />
                Export CSV
              </Button>
              <Button variant="outline" onClick={() => setShowBackupRestore(true)}>
                <Upload className="h-4 w-4 mr-2" />
                Backup / Restore
              </Button>
              <Button onClick={loadReport} variant="outline">
                Apply Filters
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Report content */}
      <Card>
        <CardHeader>
          <CardTitle>{reportTypes.find((t) => t.value === reportType)?.label || 'Report'}</CardTitle>
        </CardHeader>
        <CardContent>
          {renderReportContent()}
        </CardContent>
      </Card>

      {/* Backup / restore result banner */}
      {backupResult && (
        <div
          className={`flex items-center gap-2 p-3 rounded-lg text-sm ${
            backupResult.success
              ? 'bg-green-50 border border-green-200 text-green-700'
              : 'bg-red-50 border border-red-200 text-red-700'
          }`}
          role="status"
        >
          {backupResult.success ? (
            <CheckCircle className="h-5 w-5 flex-shrink-0" />
          ) : (
            <AlertCircle className="h-5 w-5 flex-shrink-0" />
          )}
          <span>{backupResult.success ? 'Restore complete.' : `Restore failed: ${backupResult.error}`}</span>
        </div>
      )}

      <BackupRestoreModal
        open={showBackupRestore}
        onClose={() => setShowBackupRestore(false)}
        onImportComplete={handleImportComplete}
      />
    </div>
  );
}
