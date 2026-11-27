import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  CheckCircle,
  Clock,
  DollarSign,
  FileText,
  UserPlus,
  Users,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { Badge, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/Table';
import { Button } from '../components/ui/Button';
import { formatCurrency, formatRelativeTime } from '../utils/formatters';
import { useDashboard } from '@/hooks/useDashboard';

const PIE_COLORS = ['#22c55e', '#f59e0b', '#ef4444'];

function renderPieLabel({ name, percent }: { name?: string; percent?: number }) {
  return `${name ?? ''} ${((percent ?? 0) * 100).toFixed(0)}%`;
}

export function DashboardPage() {
  const { stats, loading, error, refresh } = useDashboard();

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((index) => (
            <Card key={index}>
              <CardContent className="h-24 animate-pulse bg-gray-100 rounded" />
            </Card>
          ))}
        </div>
        <Card>
          <CardContent className="h-64 animate-pulse bg-gray-100 rounded" />
        </Card>
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-12">
        <AlertCircle className="h-12 w-12 text-red-500 mx-auto mb-4" />
        <p className="text-gray-600">{error}</p>
        <Button onClick={refresh} className="mt-4">Retry</Button>
      </div>
    );
  }

  const statCards = [
    {
      title: 'Regular Students',
      value: stats?.total_regular_students ?? 0,
      icon: Users,
      color: 'text-blue-600 bg-blue-100',
    },
    {
      title: 'Irregular Students',
      value: stats?.total_irregular_students ?? 0,
      icon: UserPlus,
      color: 'text-purple-600 bg-purple-100',
    },
    {
      title: 'Active Activities',
      value: stats?.total_active_activities ?? 0,
      icon: FileText,
      color: 'text-green-600 bg-green-100',
    },
    {
      title: 'Total Collected',
      value: formatCurrency(stats?.total_collected ?? 0),
      icon: DollarSign,
      color: 'text-primary-600 bg-primary-100',
    },
  ];

  const statusCards = [
    {
      title: 'Fully Paid',
      value: stats?.fully_paid_count ?? 0,
      icon: CheckCircle,
      color: 'text-green-600 bg-green-100',
    },
    {
      title: 'Partially Paid',
      value: stats?.partially_paid_count ?? 0,
      icon: Clock,
      color: 'text-amber-600 bg-amber-100',
    },
    {
      title: 'Unpaid',
      value: stats?.unpaid_count ?? 0,
      icon: AlertCircle,
      color: 'text-red-600 bg-red-100',
    },
    {
      title: 'Outstanding',
      value: formatCurrency(stats?.total_outstanding ?? 0),
      icon: AlertCircle,
      color: 'text-red-600 bg-red-100',
    },
  ];

  const pieData = stats
    ? [
        { name: 'Paid', value: stats.fully_paid_count },
        { name: 'Partial', value: stats.partially_paid_count },
        { name: 'Unpaid', value: stats.unpaid_count },
      ].filter((entry) => entry.value > 0)
    : [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-gray-500">Overview of class payment collections</p>
        </div>
        <Button variant="primary" onClick={refresh} loading={loading}>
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
                    <XAxis
                      type="number"
                      tickFormatter={(value) =>
                        formatCurrency(typeof value === 'number' ? value : 0)
                      }
                    />
                    <YAxis dataKey="activity_name" type="category" width={120} />
                    <Tooltip
                      formatter={(value) => [
                        formatCurrency(
                          typeof value === 'number' ? value : Number(value) || 0
                        ),
                        'Amount',
                      ]}
                    />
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
            {pieData.length > 0 ? (
              <div className="h-64 flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={2}
                      dataKey="value"
                      nameKey="name"
                      label={renderPieLabel}
                    >
                      {pieData.map((entry, index) => (
                        <Cell key={entry.name} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value) => [
                        typeof value === 'number' ? value : Number(value) || 0,
                        'Records',
                      ]}
                    />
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
                  {stats.recent_transactions.slice(0, 10).map((transaction) => (
                    <TableRow key={transaction.id}>
                      <TableCell className="whitespace-nowrap">
                        {formatRelativeTime(transaction.payment_date)}
                      </TableCell>
                      <TableCell>
                        {transaction.student_due?.student
                          ? `${transaction.student_due.student.last_name}, ${transaction.student_due.student.first_name}`
                          : 'N/A'}
                      </TableCell>
                      <TableCell className="max-w-xs truncate">
                        {transaction.student_due?.activity?.name || 'N/A'}
                      </TableCell>
                      <TableCell className="text-right font-mono">
                        {formatCurrency(transaction.amount)}
                      </TableCell>
                      <TableCell className="capitalize">{transaction.payment_method}</TableCell>
                      <TableCell>
                        <Badge variant={transaction.is_reversed ? 'danger' : 'success'}>
                          {transaction.is_reversed ? 'Reversed' : 'Recorded'}
                        </Badge>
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
