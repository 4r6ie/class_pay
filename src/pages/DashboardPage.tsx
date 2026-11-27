import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/Table';
import { Badge } from '../components/ui/Table';
import { Button } from '../components/ui/Button';
import { formatCurrency, formatRelativeTime } from '../utils/formatters';
import { Users, FileText, DollarSign, AlertCircle, CheckCircle, Clock } from 'lucide-react';
import { studentsService } from '@/services/students';
import { activitiesService } from '@/services/activities';
import { paymentsService } from '@/services/payments';

interface DashboardStats {
  total_students: number;
  total_active_activities: number;
  total_expected_collections: number;
  total_collected: number;
  total_outstanding: number;
  fully_paid_count: number;
  partially_paid_count: number;
  unpaid_count: number;
  recent_transactions: any[];
  activity_progress: any[];
}

export function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchDashboardStats();
  }, []);

  const fetchDashboardStats = async () => {
    try {
      setLoading(true);
      setError(null);

      // Fetch all data in parallel
      const [
        { data: regularStudents = [] },
        { data: irregularStudents = [] },
        { data: activities = [] },
        { data: studentDues = [] },
        { data: payments = [] },
      ] = await Promise.all([
        studentsService.getStudents({ classification: 'regular', isArchived: false }),
        studentsService.getStudents({ classification: 'irregular', isArchived: false }),
        activitiesService.getActivities({ isActive: true, isArchived: false }),
        paymentsService.getStudentDues(),
        paymentsService.getPayments(),
      ]);

      const regularCount = regularStudents.length;
      const irregularCount = irregularStudents.length;
      const activeActivitiesCount = activities.length;

      // Calculate totals
      let totalExpected = 0;
      let totalCollected = 0;
      let fullyPaid = 0;
      let partiallyPaid = 0;
      let unpaid = 0;

      const activityProgressMap = new Map();

      // Process student dues
      studentDues?.forEach((due) => {
        if (due.is_exempt) return;

        const activityId = due.activity_id;
        if (!activityProgressMap.has(activityId)) {
          activityProgressMap.set(activityId, {
            activity_id: activityId,
            activity_name: due.activity?.name || 'Unknown',
            total_students: 0,
            total_due: 0,
            total_collected: 0,
            fully_paid: 0,
            partially_paid: 0,
            unpaid: 0,
            exempt: 0,
          });
        }

        const progress = activityProgressMap.get(activityId);
        progress.total_students += 1;
        progress.total_due += due.amount_due;

        // Calculate payments for this due
        const duePayments = payments?.filter(p => p.student_due_id === due.id) || [];
        const amountPaid = duePayments.reduce((sum, p) => sum + p.amount, 0);
        progress.total_collected += amountPaid;

        totalExpected += due.amount_due;
        totalCollected += amountPaid;

        if (amountPaid >= due.amount_due) {
          fullyPaid += 1;
          progress.fully_paid += 1;
        } else if (amountPaid > 0) {
          partiallyPaid += 1;
          progress.partially_paid += 1;
        } else {
          unpaid += 1;
          progress.unpaid += 1;
        }
      });

      // Add exempt count
      studentDues?.forEach((due) => {
        if (due.is_exempt) {
          const progress = activityProgressMap.get(due.activity_id);
          if (progress) progress.exempt += 1;
        }
      });

      const activityProgress = Array.from(activityProgressMap.values()).map(a => ({
        ...a,
        progress_percentage: a.total_due > 0 ? Math.round((a.total_collected / a.total_due) * 100) : 0,
      }));

      setStats({
        total_regular_students: regularCount || 0,
        total_irregular_students: irregularCount || 0,
        total_active_activities: activeActivitiesCount || 0,
        total_expected_collections: totalExpected,
        total_collected: totalCollected,
        total_outstanding: totalExpected - totalCollected,
        fully_paid_count: fullyPaid,
        partially_paid_count: partiallyPaid,
        unpaid_count: unpaid,
        recent_transactions: payments.slice(0, 10),
        activity_progress: activityProgress,
      });
    } catch (err) {
      console.error('Error fetching dashboard stats:', err);
      setError('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => (
            <Card key={i}><CardContent className="h-24 animate-pulse bg-gray-100 rounded" /></Card>
          ))}
        </div>
        <Card><CardContent className="h-64 animate-pulse bg-gray-100 rounded" /></Card>
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-12">
        <AlertCircle className="h-12 w-12 text-red-500 mx-auto mb-4" />
        <p className="text-gray-600">{error}</p>
        <Button onClick={fetchDashboardStats} className="mt-4">Retry</Button>
      </div>
    );
  }

  const statCards = [
    {
      title: 'Regular Students',
      value: stats?.total_regular_students || 0,
      icon: Users,
      color: 'text-blue-600 bg-blue-100',
    },
    {
      title: 'Irregular Students',
      value: stats?.total_irregular_students || 0,
      icon: UserPlus,
      color: 'text-purple-600 bg-purple-100',
    },
    {
      title: 'Active Activities',
      value: stats?.total_active_activities || 0,
      icon: FileText,
      color: 'text-green-600 bg-green-100',
    },
    {
      title: 'Total Collected',
      value: formatCurrency(stats?.total_collected || 0),
      icon: DollarSign,
      color: 'text-primary-600 bg-primary-100',
    },
  ];

  const statusCards = [
    {
      title: 'Fully Paid',
      value: stats?.fully_paid_count || 0,
      icon: CheckCircle,
      color: 'text-green-600 bg-green-100',
    },
    {
      title: 'Partially Paid',
      value: stats?.partially_paid_count || 0,
      icon: Clock,
      color: 'text-amber-600 bg-amber-100',
    },
    {
      title: 'Unpaid',
      value: stats?.unpaid_count || 0,
      icon: AlertCircle,
      color: 'text-red-600 bg-red-100',
    },
    {
      title: 'Outstanding',
      value: formatCurrency(stats?.total_outstanding || 0),
      icon: AlertCircle,
      color: 'text-red-600 bg-red-100',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-gray-500">Overview of class payment collections</p>
        </div>
        <Button variant="primary" onClick={fetchDashboardStats} loading={loading}>
          Refresh
        </Button>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((stat) => (
          <Card key={stat.title}>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-500">{stat.title}</p>
                  <p className="text-2xl font-bold text-gray-900 mt-1">{stat.value}</p>
                </div>
                <div className={`p-3 rounded-xl ${stat.color}`}>
                  <stat.icon className="h-6 w-6" />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Status Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statusCards.map((stat) => (
          <Card key={stat.title}>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-500">{stat.title}</p>
                  <p className="text-2xl font-bold text-gray-900 mt-1">{stat.value}</p>
                </div>
                <div className={`p-3 rounded-xl ${stat.color}`}>
                  <stat.icon className="h-6 w-6" />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Charts and Recent Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Collection Progress by Activity */}
        <Card>
          <CardHeader>
            <CardTitle>Collection Progress by Activity</CardTitle>
          </CardHeader>
          <CardContent>
            {stats && stats.activity_progress.length > 0 ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.activity_progress} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis type="number" tickFormatter={(v: number) => formatCurrency(v ?? 0)} />
                    <YAxis dataKey="activity_name" type="category" width={120} />
                    <Tooltip formatter={(value: any) => [formatCurrency(typeof value === 'number' ? value : 0), 'Amount']} />
                    <Bar dataKey="total_due" name="Total Due" fill="#e5e7eb" radius={[0, 4, 4, 0]} />
                    <Bar dataKey="total_collected" name="Collected" fill="#22c55e" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-64 flex items-center justify-center text-gray-500">
                No active collection activities
              </div>
            )}
          </CardContent>
        </Card>

        {/* Payment Status Distribution */}
        <Card>
          <CardHeader>
            <CardTitle>Payment Status Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            {stats && (stats.fully_paid_count || stats.partially_paid_count || stats.unpaid_count) > 0 ? (
              <div className="h-64 flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={[
                        { name: 'Paid', value: stats.fully_paid_count, color: '#22c55e' },
                        { name: 'Partial', value: stats.partially_paid_count, color: '#f59e0b' },
                        { name: 'Unpaid', value: stats.unpaid_count, color: '#ef4444' },
                      ].filter(d => d.value > 0)}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={2}
                      dataKey="value"
                      nameKey="name"
                      label={({ name, percent }) => `${name} ${((percent ?? 0) * 100).toFixed(0)}%`}
                    >
                      {[
                        { name: 'Paid', value: stats.fully_paid_count, color: '#22c55e' },
                        { name: 'Partial', value: stats.partially_paid_count, color: '#f59e0b' },
                        { name: 'Unpaid', value: stats.unpaid_count, color: '#ef4444' },
                      ].filter(d => d.value > 0).map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value: any) => [typeof value === 'number' ? value : 0, 'Records']} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-64 flex items-center justify-center text-gray-500">
                No payment data available
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Transactions */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Recent Transactions</CardTitle>
        </CardHeader>
        <CardContent>
          {stats && stats.recent_transactions.length > 0 ? (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Student</TableHead>
                    <TableHead>Activity</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stats.recent_transactions.slice(0, 10).map((txn) => (
                    <TableRow key={txn.id}>
                      <TableCell className="whitespace-nowrap">
                        {formatRelativeTime(txn.payment_date)}
                      </TableCell>
                      <TableCell>
                        {txn.student_due?.student?.last_name}, {txn.student_due?.student?.first_name}
                      </TableCell>
                      <TableCell className="max-w-xs truncate">
                        {txn.student_due?.activity?.name || 'N/A'}
                      </TableCell>
                      <TableCell className="text-right font-mono">
                        {formatCurrency(txn.amount)}
                      </TableCell>
                      <TableCell className="capitalize">{txn.payment_method}</TableCell>
                      <TableCell>
                        <Badge variant="success">Recorded</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="text-center py-8 text-gray-500">
              No recent transactions
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}