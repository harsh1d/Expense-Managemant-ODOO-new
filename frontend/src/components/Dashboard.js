import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Receipt,
  DollarSign,
  Clock,
  CheckCircle,
  XCircle,
  TrendingUp,
  Users,
  Plus
} from 'lucide-react';
import { toast } from 'sonner';
import { API } from '@/App';

const Dashboard = ({ auth }) => {
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const { user, company, token } = auth;

  useEffect(() => {
    fetchExpenses();
  }, [token]);

  const fetchExpenses = async () => {
    try {
      const response = await fetch(`${API}/expenses`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (response.ok) {
        const data = await response.json();
        setExpenses(data);
      } else {
        toast.error('Failed to fetch expenses');
      }
    } catch (error) {
      toast.error('Network error');
      console.error('Fetch expenses error:', error);
    } finally {
      setLoading(false);
    }
  };

  // Calculate statistics
  const stats = {
    total: expenses.length,
    pending: expenses.filter(e => e.status === 'pending').length,
    approved: expenses.filter(e => e.status === 'approved').length,
    rejected: expenses.filter(e => e.status === 'rejected').length,
    totalAmount: expenses
      .filter(e => e.status === 'approved')
      .reduce((sum, e) => sum + (e.amount_in_company_currency || 0), 0)
  };

  // Recent expenses (last 5)
  const recentExpenses = expenses.slice(0, 5);

  const StatCard = ({ title, value, icon: Icon, color, subtitle, testId }) => (
    <div data-testid={testId} className="bg-white/60 backdrop-blur-sm rounded-2xl p-6 border border-white/20 card-hover">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-gray-600">{title}</p>
          <p className="text-3xl font-bold text-gray-900 mt-1">{value}</p>
          {subtitle && <p className="text-sm text-gray-500 mt-1">{subtitle}</p>}
        </div>
        <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${color}`}>
          <Icon className="w-6 h-6 text-white" />
        </div>
      </div>
    </div>
  );

  const getStatusBadge = (status) => {
    const statusMap = {
      pending: { class: 'status-pending', text: 'Pending' },
      approved: { class: 'status-approved', text: 'Approved' },
      rejected: { class: 'status-rejected', text: 'Rejected' }
    };
    const { class: className, text } = statusMap[status] || statusMap.pending;
    return (
      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${className}`}>
        {text}
      </span>
    );
  };

  const formatCurrency = (amount, currency = company?.currency) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency || 'USD'
    }).format(amount);
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  };

  if (loading) {
    return (
      <div className="animate-pulse space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-24 bg-gray-200 rounded-2xl" />
          ))}
        </div>
        <div className="h-96 bg-gray-200 rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-8 fade-in">
      {/* Welcome Section */}
      <div className="bg-gradient-to-r from-blue-600 to-indigo-700 rounded-2xl p-8 text-white">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold font-space-grotesk">
              Welcome back, {user?.name}!
            </h1>
            <p className="text-blue-100 mt-2">
              Here's an overview of your expense activity
            </p>
          </div>
          <div className="hidden md:block">
            <Link
              to="/expenses/new"
              data-testid="dashboard-new-expense-btn"
              className="bg-white/20 backdrop-blur-sm text-white px-6 py-3 rounded-xl font-semibold btn-transition hover:bg-white/30 hover:scale-105 flex items-center space-x-2"
            >
              <Plus className="w-5 h-5" />
              <span>New Expense</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard
          title="Total Expenses"
          value={stats.total}
          icon={Receipt}
          color="bg-gradient-to-br from-blue-500 to-blue-600"
          testId="total-expenses-card"
        />
        <StatCard
          title="Pending"
          value={stats.pending}
          icon={Clock}
          color="bg-gradient-to-br from-amber-500 to-amber-600"
          testId="pending-expenses-card"
        />
        <StatCard
          title="Approved"
          value={stats.approved}
          icon={CheckCircle}
          color="bg-gradient-to-br from-emerald-500 to-emerald-600"
          testId="approved-expenses-card"
        />
        <StatCard
          title="Total Amount"
          value={formatCurrency(stats.totalAmount)}
          icon={DollarSign}
          color="bg-gradient-to-br from-indigo-500 to-indigo-600"
          subtitle="Approved expenses"
          testId="total-amount-card"
        />
      </div>

      {/* Recent Expenses */}
      <div className="bg-white/60 backdrop-blur-sm rounded-2xl border border-white/20 overflow-hidden">
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-gray-900 font-space-grotesk">
              Recent Expenses
            </h3>
            <Link
              to="/expenses"
              data-testid="view-all-expenses-link"
              className="text-blue-600 hover:text-blue-700 font-medium text-sm btn-transition"
            >
              View all
            </Link>
          </div>
        </div>

        <div className="overflow-x-auto">
          {recentExpenses.length > 0 ? (
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Description
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Amount
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Category
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Date
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {recentExpenses.map((expense) => (
                  <tr key={expense.id} data-testid={`expense-row-${expense.id}`} className="hover:bg-gray-50/50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-gray-900">{expense.description}</div>
                      {user?.role !== 'employee' && expense.employee_name && (
                        <div className="text-sm text-gray-500">by {expense.employee_name}</div>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">
                        {formatCurrency(expense.amount, expense.currency)}
                      </div>
                      {expense.currency !== company?.currency && (
                        <div className="text-xs text-gray-500">
                          ≈ {formatCurrency(expense.amount_in_company_currency)}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {expense.category}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {formatDate(expense.date)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {getStatusBadge(expense.status)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="text-center py-12">
              <Receipt className="mx-auto h-12 w-12 text-gray-400" />
              <h3 className="mt-2 text-sm font-medium text-gray-900">No expenses yet</h3>
              <p className="mt-1 text-sm text-gray-500">Get started by creating your first expense.</p>
              <div className="mt-6">
                <Link
                  to="/expenses/new"
                  data-testid="empty-state-new-expense-btn"
                  className="btn-primary inline-flex items-center space-x-2"
                >
                  <Plus className="w-5 h-5" />
                  <span>New Expense</span>
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Quick Actions for Admin/Manager */}
      {(user?.role === 'admin' || user?.role === 'manager') && (
        <div className="bg-white/60 backdrop-blur-sm rounded-2xl p-6 border border-white/20">
          <h3 className="text-lg font-semibold text-gray-900 font-space-grotesk mb-4">
            Quick Actions
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Link
              to="/expenses"
              data-testid="review-expenses-btn"
              className="flex items-center p-4 bg-blue-50 rounded-xl border border-blue-200 hover:bg-blue-100 transition-colors"
            >
              <div className="w-10 h-10 bg-blue-500 rounded-lg flex items-center justify-center mr-4">
                <Receipt className="w-5 h-5 text-white" />
              </div>
              <div>
                <h4 className="font-medium text-gray-900">Review Expenses</h4>
                <p className="text-sm text-gray-600">{stats.pending} pending approval</p>
              </div>
            </Link>
            
            {user?.role === 'admin' && (
              <Link
                to="/users"
                data-testid="manage-users-btn"
                className="flex items-center p-4 bg-green-50 rounded-xl border border-green-200 hover:bg-green-100 transition-colors"
              >
                <div className="w-10 h-10 bg-green-500 rounded-lg flex items-center justify-center mr-4">
                  <Users className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h4 className="font-medium text-gray-900">Manage Users</h4>
                  <p className="text-sm text-gray-600">Add employees & managers</p>
                </div>
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default Dashboard;