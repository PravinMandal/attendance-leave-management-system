import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CalendarRange, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { api, apiErrorMessage } from '../../api/client.js';
import { useToast } from '../../context/ToastContext.jsx';
import Avatar from '../../components/Avatar.jsx';
import StatusPill from '../../components/StatusPill.jsx';
import EmptyState from '../../components/EmptyState.jsx';
import { LoadingBlock, Spinner } from '../../components/Loading.jsx';
import { currentMonthISO, formatDateShort, formatDay, formatMinutes, formatTime, todayISO } from '../../utils/format.js';

function defaultFilters() {
  return {
    from: `${currentMonthISO()}-01`,
    to: todayISO(),
    employee_id: '',
    status: '',
  };
}

export default function AttendanceLog() {
  const toast = useToast();
  const [filters, setFilters] = useState(defaultFilters);
  const [page, setPage] = useState(1);
  const [employees, setEmployees] = useState([]);
  const [records, setRecords] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, total_pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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

  const loadRecords = useCallback(async () => {
    if (filters.from && filters.to && filters.from > filters.to) {
      setError('The start date must be on or before the end date.');
      setLoading(false);
      return;
    }
    setError('');
    setLoading(true);
    const params = new URLSearchParams();
    params.set('from', filters.from);
    params.set('to', filters.to);
    params.set('page', String(page));
    params.set('limit', '10');
    if (filters.employee_id) params.set('employee_id', filters.employee_id);
    if (filters.status) params.set('status', filters.status);
    try {
      const response = await api.get(`/attendance?${params.toString()}`);
      setRecords(response.data.records);
      setPagination(response.data.pagination);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Unable to load attendance records.'));
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, [filters, page, toast]);

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  const updateFilter = (key, value) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  };

  const resetFilters = () => {
    setFilters(defaultFilters());
    setPage(1);
  };

  const isDefault =
    filters.from === `${currentMonthISO()}-01` &&
    filters.to === todayISO() &&
    !filters.employee_id &&
    !filters.status;

  const fromIndex = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const toIndex = Math.min(pagination.total, pagination.page * pagination.limit);

  return (
    <div className="stack">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-head-title">Attendance log</h1>
          <p className="page-head-sub">Filter every check-in by date range, employee and status.</p>
        </div>
      </div>

      <section className="card" style={{ overflow: 'hidden' }}>
        <div className="card-pad" style={{ paddingBottom: 18 }}>
          <div className="filter-bar">
            <div className="field">
              <label htmlFor="log-from">From date</label>
              <input
                id="log-from"
                type="date"
                className="input"
                value={filters.from}
                max={filters.to || undefined}
                onChange={(event) => updateFilter('from', event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="log-to">To date</label>
              <input
                id="log-to"
                type="date"
                className="input"
                value={filters.to}
                min={filters.from || undefined}
                onChange={(event) => updateFilter('to', event.target.value)}
              />
            </div>
            <div className="field" style={{ minWidth: 190 }}>
              <label htmlFor="log-employee">Employee</label>
              <select
                id="log-employee"
                className="select"
                value={filters.employee_id}
                onChange={(event) => updateFilter('employee_id', event.target.value)}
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
              <label htmlFor="log-status">Status</label>
              <select
                id="log-status"
                className="select"
                value={filters.status}
                onChange={(event) => updateFilter('status', event.target.value)}
              >
                <option value="">All statuses</option>
                <option value="present">Present</option>
                <option value="half_day">Half Day</option>
                <option value="on_leave">On Leave</option>
              </select>
            </div>
            {!isDefault ? (
              <button type="button" className="btn btn-ghost btn-sm" style={{ marginBottom: 1 }} onClick={resetFilters}>
                <RotateCcw size={14} /> Reset
              </button>
            ) : null}
          </div>

          {error ? (
            <div className="form-error" role="alert" style={{ marginTop: 14 }}>
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{error}</span>
            </div>
          ) : null}
        </div>

        {loading ? (
          <LoadingBlock label="Loading attendance records..." />
        ) : records.length ? (
          <>
            <div className="table-wrap">
              <table className="table" style={{ minWidth: 760 }}>
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Date</th>
                    <th>Check in</th>
                    <th>Check out</th>
                    <th>Working hours</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((record) => (
                    <tr key={record.id}>
                      <td>
                        <div className="emp-cell">
                          <Avatar name={record.employee.full_name} size={36} />
                          <div>
                            <div className="emp-cell-name">{record.employee.full_name}</div>
                            <div className="emp-cell-sub">
                              {record.employee.employee_code} · {record.employee.department}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="cell-strong" style={{ whiteSpace: 'nowrap' }}>
                          {formatDateShort(record.work_date, true)}
                        </div>
                        <div className="cell-muted">{formatDay(record.work_date)}</div>
                      </td>
                      <td className="tabular">{formatTime(record.check_in)}</td>
                      <td className="tabular">{formatTime(record.check_out)}</td>
                      <td className="cell-strong tabular">
                        {record.worked_minutes !== null && record.worked_minutes !== undefined
                          ? formatMinutes(record.worked_minutes)
                          : '—'}
                      </td>
                      <td>
                        <StatusPill status={record.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pagination">
              <span className="pagination-info">
                Showing <strong>{fromIndex}</strong>–<strong>{toIndex}</strong> of <strong>{pagination.total}</strong>{' '}
                record{pagination.total === 1 ? '' : 's'}
              </span>
              <div className="pagination-controls">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  disabled={pagination.page <= 1}
                >
                  <ChevronLeft size={15} /> Previous
                </button>
                <span className="btn btn-ghost btn-sm" style={{ pointerEvents: 'none' }}>
                  Page {pagination.page} of {pagination.total_pages}
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setPage((current) => Math.min(pagination.total_pages, current + 1))}
                  disabled={pagination.page >= pagination.total_pages}
                >
                  Next <ChevronRight size={15} />
                </button>
              </div>
            </div>
          </>
        ) : error ? null : (
          <EmptyState
            icon={CalendarRange}
            title="No attendance records found"
            text="No check-ins match the selected date range and filters. Try widening the dates."
            action={
              !isDefault ? (
                <button type="button" className="btn btn-ghost btn-sm" onClick={resetFilters}>
                  <RotateCcw size={14} /> Reset filters
                </button>
              ) : null
            }
          />
        )}
      </section>

      {loading && records.length ? (
        <div className="muted small flex items-center gap-8">
          <Spinner /> Refreshing records...
        </div>
      ) : null}
    </div>
  );
}
