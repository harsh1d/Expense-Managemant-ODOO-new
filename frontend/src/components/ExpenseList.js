import { useState, useEffect } from 'react';
import {
  Receipt,
  Filter,
  Search,
  CheckCircle,
  XCircle,
  Clock,
  MessageSquare,
  ChevronDown,
  MoreVertical,
  Eye
} from 'lucide-react';
import { toast } from 'sonner';
import { API } from '@/App';

const ExpenseList = ({ auth }) => {
  const [expenses, setExpenses] = useState([]);
  const [filteredExpenses, setFilteredExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedExpense, setSelectedExpense] = useState(null);
  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [approvalComment, setApprovalComment] = useState('');
  const [approvalAction, setApprovalAction] = useState('approve');
  const [actionLoading, setActionLoading] = useState(false);

  const { user, company, token } = auth;

  useEffect(() => {
    fetchExpenses();
  }, [token]);

  useEffect(() => {
    filterExpenses();
  }, [expenses, searchTerm, statusFilter]);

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

  const filterExpenses = () => {
    let filtered = expenses;

    // Filter by status
    if (statusFilter !== 'all') {
      filtered = filtered.filter(expense => expense.status === statusFilter);
    }

    // Filter by search term
    if (searchTerm) {
      filtered = filtered.filter(expense => 
        expense.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
        expense.category.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (expense.employee_name && expense.employee_name.toLowerCase().includes(searchTerm.toLowerCase()))
      );
    }

    setFilteredExpenses(filtered);
  };

  const handleApprovalAction = async () => {
    if (!selectedExpense) return;

    setActionLoading(true);
    try {
      const response = await fetch(`${API}/expenses/${selectedExpense.id}/approve`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          action: approvalAction,
          comment: approvalComment
        })
      });

      if (response.ok) {
        toast.success(`Expense ${approvalAction}d successfully`);
        setShowApprovalModal(false);
        setSelectedExpense(null);
        setApprovalComment('');
        await fetchExpenses();
      } else {
        const error = await response.json();
        toast.error(error.detail || 'Action failed');
      }
    } catch (error) {
      toast.error('Network error');
      console.error('Approval error:', error);
    } finally {
      setActionLoading(false);
    }
  };

  const openApprovalModal = (expense, action) => {
    setSelectedExpense(expense);
    setApprovalAction(action);
    setApprovalComment('');
    setShowApprovalModal(true);
  };

  const getStatusBadge = (status) => {
    const statusMap = {
      pending: { class: 'status-pending', text: 'Pending', icon: Clock },
      approved: { class: 'status-approved', text: 'Approved', icon: CheckCircle },
      rejected: { class: 'status-rejected', text: 'Rejected', icon: XCircle }
    };
    const { class: className, text, icon: Icon } = statusMap[status] || statusMap.pending;
    return (
      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${className}`}>
        <Icon className="w-3 h-3 mr-1" />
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

  const canApprove = (expense) => {
    return (user?.role === 'admin' || user?.role === 'manager') && 
           expense.status === 'pending' && 
           expense.employee_id !== user?.id;
  };

  if (loading) {
    return (
      <div className="animate-pulse space-y-6">
        <div className="h-12 bg-gray-200 rounded-xl" />
        <div className="h-96 bg-gray-200 rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6 fade-in">
      {/* Header & Filters */}
      <div className="bg-white/60 backdrop-blur-sm rounded-2xl p-6 border border-white/20">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h2 className="text-2xl font-bold text-gray-900 font-space-grotesk">
              Expense Management
            </h2>
            <p className="text-gray-600 mt-1">
              {user?.role === 'employee' 
                ? 'View and track your expenses' 
                : 'Review and approve team expenses'
              }
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
            {/* Search */}
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Search className="h-4 w-4 text-gray-400" />
              </div>
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                data-testid="search-input"
                placeholder="Search expenses..."
                className="w-full sm:w-64 pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors text-sm"
              />
            </div>

            {/* Status Filter */}
            <div className="relative">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                data-testid="status-filter"
                className="appearance-none bg-white border border-gray-300 rounded-lg pl-3 pr-10 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
              >
                <option value="all">All Status</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
              </select>
              <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                <ChevronDown className="h-4 w-4 text-gray-400" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Expenses Table */}
      <div className="bg-white/60 backdrop-blur-sm rounded-2xl border border-white/20 overflow-hidden">
        {filteredExpenses.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Expense Details
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Amount
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Date
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  {(user?.role === 'admin' || user?.role === 'manager') && (
                    <th className="px-6 py-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Actions
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {filteredExpenses.map((expense) => (
                  <tr key={expense.id} data-testid={`expense-${expense.id}`} className="hover:bg-gray-50/50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-start space-x-3">
                        <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-blue-600 rounded-lg flex items-center justify-center">
                          <Receipt className="w-5 h-5 text-white" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-gray-900 truncate">
                            {expense.description}
                          </p>
                          <p className="text-sm text-gray-500">
                            {expense.category}
                          </p>
                          {user?.role !== 'employee' && expense.employee_name && (
                            <p className="text-xs text-gray-400 mt-1">
                              by {expense.employee_name}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm font-medium text-gray-900">
                        {formatCurrency(expense.amount, expense.currency)}
                      </div>
                      {expense.currency !== company?.currency && (
                        <div className="text-xs text-gray-500">
                          ≈ {formatCurrency(expense.amount_in_company_currency)}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500">
                      {formatDate(expense.date)}
                    </td>
                    <td className="px-6 py-4">
                      {getStatusBadge(expense.status)}
                    </td>
                    {(user?.role === 'admin' || user?.role === 'manager') && (
                      <td className="px-6 py-4">
                        {canApprove(expense) ? (
                          <div className="flex items-center space-x-2">
                            <button
                              onClick={() => openApprovalModal(expense, 'approve')}
                              data-testid={`approve-${expense.id}`}
                              className="inline-flex items-center px-3 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-100 rounded-lg hover:bg-emerald-200 transition-colors"
                            >
                              <CheckCircle className="w-3 h-3 mr-1" />
                              Approve
                            </button>
                            <button
                              onClick={() => openApprovalModal(expense, 'reject')}
                              data-testid={`reject-${expense.id}`}
                              className="inline-flex items-center px-3 py-1.5 text-xs font-medium text-red-700 bg-red-100 rounded-lg hover:bg-red-200 transition-colors"
                            >
                              <XCircle className="w-3 h-3 mr-1" />
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400">
                            {expense.status === 'pending' && expense.employee_id === user?.id
                              ? 'Own expense'
                              : 'Processed'
                            }
                          </span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center py-12">
            <Receipt className="mx-auto h-12 w-12 text-gray-400" />
            <h3 className="mt-2 text-sm font-medium text-gray-900">
              {searchTerm || statusFilter !== 'all' ? 'No matching expenses' : 'No expenses found'}
            </h3>
            <p className="mt-1 text-sm text-gray-500">
              {searchTerm || statusFilter !== 'all'
                ? 'Try adjusting your search or filter criteria'
                : 'Get started by creating your first expense'
              }
            </p>
          </div>
        )}
      </div>

      {/* Approval Modal */}
      {showApprovalModal && selectedExpense && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-20 mx-auto p-5 border w-96 shadow-lg rounded-2xl bg-white">
            <div className="mt-3">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-gray-900 font-space-grotesk">
                  {approvalAction === 'approve' ? 'Approve' : 'Reject'} Expense
                </h3>
                <button
                  onClick={() => setShowApprovalModal(false)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div className="space-y-4">
                <div className="p-4 bg-gray-50 rounded-lg">
                  <p className="text-sm font-medium text-gray-900">{selectedExpense.description}</p>
                  <p className="text-sm text-gray-500 mt-1">
                    {formatCurrency(selectedExpense.amount, selectedExpense.currency)} • {selectedExpense.category}
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    by {selectedExpense.employee_name} • {formatDate(selectedExpense.date)}
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Comment {approvalAction === 'reject' ? '(Required)' : '(Optional)'}
                  </label>
                  <textarea
                    value={approvalComment}
                    onChange={(e) => setApprovalComment(e.target.value)}
                    data-testid="approval-comment"
                    rows={3}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors resize-none"
                    placeholder={`Add a comment for ${approvalAction}ing this expense...`}
                  />
                </div>

                <div className="flex items-center justify-end space-x-3 pt-4">
                  <button
                    onClick={() => setShowApprovalModal(false)}
                    className="btn-secondary"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleApprovalAction}
                    disabled={actionLoading || (approvalAction === 'reject' && !approvalComment.trim())}
                    data-testid="confirm-action-btn"
                    className={`btn-transition flex items-center space-x-2 px-4 py-2 rounded-lg font-medium text-sm disabled:opacity-50 ${
                      approvalAction === 'approve'
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                        : 'bg-red-600 text-white hover:bg-red-700'
                    }`}
                  >
                    {actionLoading ? (
                      <>
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" />
                        <span>Processing...</span>
                      </>
                    ) : (
                      <>
                        {approvalAction === 'approve' ? (
                          <CheckCircle className="w-4 h-4" />
                        ) : (
                          <XCircle className="w-4 h-4" />
                        )}
                        <span>{approvalAction === 'approve' ? 'Approve' : 'Reject'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ExpenseList;