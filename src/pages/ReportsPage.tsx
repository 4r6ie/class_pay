import { useEffect, useState } from 'react';
import { reportsService } from '@/services/reports';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/Table';
import { Badge } from '../components/ui/Table';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { formatCurrency, formatDate } from '../utils/formatters';
import { Download, Loader2, FileText, Users, DollarSign, Filter } from 'lucide-react';
import { parseISO, startOfDay, endOfDay, format } from 'date-fns';
import type { ReportData } from '@/services/reports';

export function ReportsPage() {
  const [reportData, setReportData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState<{ from: string; to: string }>({
    from: format(new Date(new Date().getFullYear(), 0, 1), 'yyyy-MM-dd'),
    to: format(new Date(), 'yyyy-MM-dd'),
  });
  const [reportType, setReportType] = useState<'summary' | 'students' | 'activities' | 'transactions' | 'unpaid' | 'partial'>('summary');
  const [classificationFilter, setClassificationFilter] = useState<'all' | 'regular' | 'irregular'>('all');

  useEffect(() => {
    fetchReportData();
  }, [dateRange, classificationFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  const fetchReportData = async () => { // TS-FIX
    try {
      setLoading(true);
      
      const fromDate = startOfDay(parseISO(dateRange.from)).toISOString();
      const toDate = endOfDay(parseISO(dateRange.to)).toISOString();

      const { data, error } = await reportsService.getReportData({
        dateFrom: fromDate,
        dateTo: toDate,
        classificationFilter,
      });
      if (error) throw error;
      setReportData(data);
    } catch (err) {
      console.error('Error fetching report data:', err);
    } finally {
      setLoading(false);
    }
  };

  const generateStudentReport = () => {
    if (!reportData) return [];
    
    const { students, student_dues, payments } = reportData;
    
    return students.map(student => {
      const studentDues = student_dues.filter(d => d.student_id === student.id);
      let totalDue = 0;
      let totalPaid = 0;
      let fullyPaid = 0;
      let partial = 0;
      let unpaid = 0;
      let exempt = 0;

      studentDues.forEach(due => {
        const duePayments = payments.filter(p => p.student_due_id === due.id);
        const amountPaid = duePayments.reduce((sum, p) => sum + p.amount, 0);
        
        if (due.is_exempt) {
          exempt++;
        } else {
          totalDue += due.amount_due;
          totalPaid += amountPaid;
          if (amountPaid >= due.amount_due) fullyPaid++;
          else if (amountPaid > 0) partial++;
          else unpaid++;
        }
      });

      return {
        student_number: student.student_number || '—',
        name: `${student.last_name}, ${student.first_name}`,
        classification: student.classification,
        total_due: formatCurrency(totalDue),
        total_paid: formatCurrency(totalPaid),
        balance: formatCurrency(totalDue - totalPaid),
        fully_paid: fullyPaid,
        partial: partial,
        unpaid: unpaid,
        exempt: exempt,
      };
    });
  };

  const generateActivityReport = () => {
    if (!reportData) return [];
    
    const { activities, student_dues, payments } = reportData;
    
    return activities.map(activity => {
      const activityDues = student_dues.filter(d => d.activity_id === activity.id);
      let totalDue = 0;
      let totalCollected = 0;
      let fullyPaid = 0;
      let partial = 0;
      let unpaid = 0;
      let exempt = 0;

      activityDues.forEach(due => {
        const duePayments = payments.filter(p => p.student_due_id === due.id);
        const amountPaid = duePayments.reduce((sum, p) => sum + p.amount, 0);
        
        if (due.is_exempt) {
          exempt++;
        } else {
          totalDue += due.amount_due;
          totalCollected += amountPaid;
          if (amountPaid >= due.amount_due) fullyPaid++;
          else if (amountPaid > 0) partial++;
          else unpaid++;
        }
      });

      return {
        activity: activity.name,
        total_students: activityDues.length,
        total_due: formatCurrency(totalDue),
        total_collected: formatCurrency(totalCollected),
        progress: totalDue > 0 ? Math.round((totalCollected / totalDue) * 100) : 0,
        fully_paid: fullyPaid,
        partial: partial,
        unpaid: unpaid,
        exempt: exempt,
      };
    });
  };

  const generateTransactionReport = () => {
    if (!reportData) return [];
    
    return reportData.payments.map(payment => ({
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
    const unpaid: any[] = [];

    student_dues.forEach(due => {
      if (due.is_exempt) return;
      const duePayments = payments.filter(p => p.student_due_id === due.id);
      const amountPaid = duePayments.reduce((sum, p) => sum + p.amount, 0);
      
      if (amountPaid === 0) {
        const student = students.find(s => s.id === due.student_id);
        unpaid.push({
          student_number: student?.student_number || '—',
          name: student ? `${student.last_name}, ${student.first_name}` : 'N/A',
          classification: student?.classification || 'N/A',
          activity: due.activity?.name || 'N/A',
          amount_due: formatCurrency(due.amount_due),
        });
      }
    });

    return unpaid;
  };

  const generatePartialReport = () => {
    if (!reportData) return [];
    
    const { student_dues, payments, students } = reportData;
    const partial: any[] = [];

    student_dues.forEach(due => {
      if (due.is_exempt) return;
      const duePayments = payments.filter(p => p.student_due_id === due.id);
      const amountPaid = duePayments.reduce((sum, p) => sum + p.amount, 0);
      
      if (amountPaid > 0 && amountPaid < due.amount_due) {
        const student = students.find(s => s.id === due.student_id);
        partial.push({
          student_number: student?.student_number || '—',
          name: student ? `${student.last_name}, ${student.first_name}` : 'N/A',
          classification: student?.classification || 'N/A',
          activity: due.activity?.name || 'N/A',
          amount_due: formatCurrency(due.amount_due),
          amount_paid: formatCurrency(amountPaid),
          balance: formatCurrency(due.amount_due - amountPaid),
        });
      }
    });

    return partial;
  };

  const exportToCSV = (data: any[], filename: string) => {
    if (data.length === 0) return;
    
    const headers = Object.keys(data[0]);
    const rows = data.map(row => headers.map(h => `"${row[h] || ''}"`).join(','));
    const csv = [headers.join(','), ...rows].join('\n');
    
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${filename}_${format(new Date(), 'yyyy-MM-dd')}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const handleExport = () => {
    let data: any[] = [];
    let filename = '';

    switch (reportType) {
      case 'summary':
        data = generateSummaryReport();
        filename = 'collection_summary';
        break;
      case 'students':
        data = generateStudentReport();
        filename = 'student_payment_report';
        break;
      case 'activities':
        data = generateActivityReport();
        filename = 'activity_collection_report';
        break;
      case 'transactions':
        data = generateTransactionReport();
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

    exportToCSV(data, filename);
  };

  const renderReportContent = () => {
    switch (reportType) {
      case 'summary':
        return (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {generateSummaryReport().map((item, i) => (
              <Card key={i}>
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
                {generateStudentReport().map((row, i) => (
                  <TableRow key={i}>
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
                {generateActivityReport().map((row, i) => (
                  <TableRow key={i}>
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
                {generateTransactionReport().map((row, i) => (
                  <TableRow key={i}>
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
                {generateUnpaidReport().map((row, i) => (
                  <TableRow key={i}>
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
                {generatePartialReport().map((row, i) => (
                  <TableRow key={i}>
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

  const reportTypes = [
    { value: 'summary', label: 'Collection Summary', icon: DollarSign },
    { value: 'students', label: 'Student Payments', icon: Users },
    { value: 'activities', label: 'Activity Progress', icon: FileText },
    { value: 'transactions', label: 'Transaction History', icon: FileText },
    { value: 'unpaid', label: 'Unpaid Students', icon: Filter },
    { value: 'partial', label: 'Partial Payments', icon: Filter },
  ];

  if (loading) {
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
          <p className="text-gray-500">Generate and export collection reports</p>
        </div>
      </div>

      {/* Report Controls */}
      <Card>
        <CardContent className="pt-0">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex items-center gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">From</label>
                <Input
                  type="date"
                  value={dateRange.from}
                  onChange={(e) => setDateRange(prev => ({ ...prev, from: e.target.value }))}
                  className="w-40"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">To</label>
                <Input
                  type="date"
                  value={dateRange.to}
                  onChange={(e) => setDateRange(prev => ({ ...prev, to: e.target.value }))}
                  className="w-40"
                />
              </div>
            </div>
            <div className="flex items-end gap-3">
              <Select
                value={reportType}
                onChange={(e) => setReportType(e.target.value as any)}
                options={reportTypes.map(t => ({ value: t.value, label: t.label }))}
                className="w-48"
              />
              <Select
                value={classificationFilter}
                onChange={(e) => setClassificationFilter(e.target.value as any)}
                options={[
                  { value: 'all', label: 'All Students' },
                  { value: 'regular', label: 'Regular Only' },
                  { value: 'irregular', label: 'Irregular Only' },
                ]}
                className="w-40"
              />
              <Button onClick={handleExport} variant="secondary">
                <Download className="h-4 w-4 mr-2" />
                Export CSV
              </Button>
              <Button onClick={() => window.print()} variant="outline">
                Print
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Report Content */}
      <Card>
        <CardHeader>
          <CardTitle>{reportTypes.find(t => t.value === reportType)?.label || 'Report'}</CardTitle>
        </CardHeader>
        <CardContent>
          {renderReportContent()}
        </CardContent>
      </Card>
    </div>
  );
}