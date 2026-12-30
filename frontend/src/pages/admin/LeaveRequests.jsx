import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Inbox, RotateCcw } from 'lucide-react';
import { api, apiErrorMessage } from '../../api/client.js';
import { useToast } from '../../context/ToastContext.jsx';
import Avatar from '../../components/Avatar.jsx';
import StatusPill from '../../components/StatusPill.jsx';
import EmptyState from '../../components/EmptyState.jsx';
import { LoadingBlock } from '../../components/Loading.jsx';
import LeaveReviewModal from '../../components/LeaveReviewModal.jsx';
import { formatDateRange, formatDateTime } from '../../utils/format.js';

const TYPE_LABELS = { casual: 'Casual', sick: 'Sick', earned: 'Earned', unpaid: 'Unpaid' };
const STATUS_TABS = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'cancelled', label: 'Cancelled' },
];

export default function LeaveRequests() {
  const toast = useToast();
  const [leaves, setLeaves] = useState([]);
  const [counts, setCounts] = useState({ pending: 0, approved: 0, rejected: 0, cancelled: 0 });
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('');
  const [employeeFilter, setEmployeeFilter] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const [reviewLeave, setReviewLeave] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api
      .get('/admin/employees')
      .then((response) => {
        if (!cancelled) setEmployees(response.data.employees);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const loadLeaves = useCallback(async () => {
    if (from && to && from > to) {
      setError('The "from" date must be on or before the "to" date.');
      setLoading(false);
      return;
    }
    setError('');
    setLoading(true);
    const params = new URLSearchParams();
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (typeFilter) params.set('leave_type', typeFilter);
    if (employeeFilter) params.set('employee_id', employeeFilter);
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    try {
      const response = await api.get(`/leaves?${params.toString()}`);
      setLeaves(response.data.leaves);
      setCounts(response.data.counts);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Unable to load leave requests.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, typeFilter, employeeFilter, from, to, toast]);

  useEffect(() => {
    loadLeaves();
  }, [loadLeaves]);

  const totalCount = counts.pending + counts.approved + counts.rejected + counts.cancelled;
  const hasFilters = statusFilter !== 'all' || typeFilter || employeeFilter || from || to;

  const clearFilters = () => {
    setStatusFilter('all');
    setTypeFilter('');
    setEmployeeFilter('');
    setFrom('');
    setTo('');
  };

  const tabCount = useMemo(
    () => ({
      all: totalCount,
      pending: counts.pending,
      approved: counts.approved,
      rejected: counts.rejected,
      cancelled: counts.cancelled,
    }),
    [counts, totalCount],
  );

  return (
    <div className="stack">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-head-title">Leave requests</h1>
          <p className="page-head-sub">Review applications, add a note and keep the team calendar up to date.</p>
        </div>
      </div>

      <section className="card" style={{ overflow: 'hidden' }}>
        <div className="card-pad" style={{ paddingBottom: 18 }}>
          <div className="toolbar" style={{ marginBottom: 16 }}>
            <div className="tabs" role="tablist" aria-label="Filter by status">
              {STATUS_TABS.map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={statusFilter === tab.value}
                  className={`tab ${statusFilter === tab.value ? 'active' : ''}`}
                  onClick={() => setStatusFilter(tab.value)}
                >
                  {tab.label}
                  <span className="tab-count">{tabCount[tab.value] ?? 0}</span>
                </button>
              ))}
            </div>
            {hasFilters ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>
                <RotateCcw size={14} /> Clear filters
              </button>
            ) : null}
          </div>

          <div className="filter-bar">
            <div className="field">
              <label htmlFor="leave-type-filter">Leave type</label>
              <select
                id="leave-type-filter"
                className="select"
                value={typeFilter}
                onChange={(event) => setTypeFilter(event.target.value)}
              >
                <option value="">All types</option>
                <option value="casual">Casual leave</option>
                <option value="sick">Sick leave</option>
                <option value="earned">Earned leave</option>
                <option value="unpaid">Unpaid leave</option>
              </select>
            </div>
            <div className="field" style={{ minWidth: 190 }}>
              <label htmlFor="leave-employee-filter">Employee</label>
              <select
                id="leave-employee-filter"
                className="select"
                value={employeeFilter}
                onChange={(event) => setEmployeeFilter(event.target.value)}
              >
                <option value="">All employees</option>
                {employees.map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employee.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="leave-from">From</label>
              <input
                id="leave-from"
                type="date"
                className="input"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="leave-to">To</label>
              <input
                id="leave-to"
                type="date"
                className="input"
                value={to}
                onChange={(event) => setTo(event.target.value)}
              />
            </div>
          </div>

          {error ? (
            <div className="form-error" role="alert" style={{ marginTop: 14 }}>
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{error}</span>
            </div>
          ) : null}
        </div>

        {loading ? (
          <LoadingBlock label="Loading leave requests..." />
        ) : leaves.length ? (
          <div className="table-wrap">
            <table className="table" style={{ minWidth: 940 }}>
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Type</th>
                  <th>Period</th>
                  <th>Reason</th>
                  <th>Status</th>
                  <th>Applied</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {leaves.map((leave) => (
                  <tr key={leave.id}>
                    <td>
                      <div className="emp-cell">
                        <Avatar name={leave.employee.full_name} size={36} />
                        <div>
                          <div className="emp-cell-name">{leave.employee.full_name}</div>
                          <div className="emp-cell-sub">
                            {leave.employee.employee_code} · {leave.employee.department}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className={`type-tag type-${leave.leave_type}`}>{TYPE_LABELS[leave.leave_type]}</span>
                    </td>
                    <td>
                      <div className="cell-strong" style={{ whiteSpace: 'nowrap' }}>
                        {formatDateRange(leave.start_date, leave.end_date)}
                      </div>
                      <div className="cell-muted">
                        {leave.total_days} working day{leave.total_days === 1 ? '' : 's'}
                      </div>
                    </td>
                    <td style={{ maxWidth: 260 }}>
                      <div className="small" title={leave.reason} style={{ lineHeight: 1.5 }}>
                        {leave.reason.length > 90 ? `${leave.reason.slice(0, 90)}…` : leave.reason}
                      </div>
                    </td>
                    <td style={{ maxWidth: 230 }}>
                      <StatusPill status={leave.status} />
                      {leave.admin_comment ? (
                        <div className="cell-muted" style={{ marginTop: 4, whiteSpace: 'normal' }}>
                          “{leave.admin_comment}”
                        </div>
                      ) : null}
                    </td>
                    <td className="cell-muted" style={{ whiteSpace: 'nowrap' }}>
                      {formatDateTime(leave.created_at)}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      {leave.status === 'pending' ? (
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => setReviewLeave(leave)}>
                          Review
                        </button>
                      ) : (
                        <span className="muted small">Processed</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={Inbox}
            title="No leave requests match these filters"
            text="Try changing the status tab or clearing the date and employee filters."
            action={
              hasFilters ? (
                <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>
                  <RotateCcw size={14} /> Clear filters
                </button>
              ) : null
            }
          />
        )}
      </section>

      <LeaveReviewModal
        leave={reviewLeave}
        open={Boolean(reviewLeave)}
        onClose={() => setReviewLeave(null)}
        onDone={() => loadLeaves()}
      />
    </div>
  );
}
