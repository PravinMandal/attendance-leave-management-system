import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Download,
  Info,
  Percent,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, apiErrorMessage } from '../../api/client.js';
import { useToast } from '../../context/ToastContext.jsx';
import Avatar from '../../components/Avatar.jsx';
import EmptyState from '../../components/EmptyState.jsx';
import { LoadingBlock, Spinner } from '../../components/Loading.jsx';
import { TREND_COLORS, TrendTooltip } from '../../components/Charts.jsx';
import {
  currentMonthISO,
  formatDateShort,
  formatDay,
  formatMinutes,
  monthLabel,
} from '../../utils/format.js';

function pctColor(pct) {
  if (pct >= 90) return '#0f8a63';
  if (pct >= 75) return '#d39224';
  return '#c04949';
}

export default function Reports() {
  const toast = useToast();
  const [month, setMonth] = useState(currentMonthISO());
  const [employeeFilter, setEmployeeFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .get('/admin/employees')
      .then((response) => {
        if (cancelled) return;
        setEmployees(response.data.employees);
        setDepartments(response.data.departments);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const loadReport = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ month });
    if (employeeFilter) params.set('employee_id', employeeFilter);
    if (departmentFilter) params.set('department', departmentFilter);
    try {
      const response = await api.get(`/admin/reports/monthly?${params.toString()}`);
      setReport(response.data);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load the monthly report.'));
    } finally {
      setLoading(false);
    }
  }, [month, employeeFilter, departmentFilter, toast]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const trendData = useMemo(() => {
    return (report?.daily_trend || []).map((item) => ({
      ...item,
      day: item.date.slice(8),
      fullLabel: `${formatDay(item.date)}, ${formatDateShort(item.date, true)}`,
    }));
  }, [report]);

  const exportCsv = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const params = new URLSearchParams({ month });
      if (employeeFilter) params.set('employee_id', employeeFilter);
      if (departmentFilter) params.set('department', departmentFilter);
      const response = await api.get(`/admin/reports/monthly/export?${params.toString()}`, {
        responseType: 'blob',
      });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = `attendance-report-${month}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success(`Attendance report for ${monthLabel(month)} exported as CSV.`);
    } catch (error) {
      toast.error('Unable to export the report right now.');
    } finally {
      setExporting(false);
    }
  };

  const totals = report?.totals;

  return (
    <div className="stack">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-head-title">Monthly reports</h1>
          <p className="page-head-sub">Attendance percentages, working hours and day-wise trends — ready to export.</p>
        </div>
        <button type="button" className="btn btn-dark" onClick={exportCsv} disabled={exporting || loading || !report}>
          {exporting ? <Spinner light /> : <Download size={16} />}
          {exporting ? 'Exporting...' : 'Export CSV'}
        </button>
      </div>

      <section className="card card-pad">
        <div className="filter-bar">
          <div className="field">
            <label htmlFor="report-month">Month</label>
            <input
              id="report-month"
              type="month"
              className="input"
              value={month}
              onChange={(event) => {
                if (event.target.value) setMonth(event.target.value);
              }}
            />
          </div>
          <div className="field" style={{ minWidth: 190 }}>
            <label htmlFor="report-employee">Employee</label>
            <select
              id="report-employee"
              className="select"
              value={employeeFilter}
              onChange={(event) => setEmployeeFilter(event.target.value)}
            >
              <option value="">All employees</option>
              {employees.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {employee.full_name} ({employee.employee_code})
                </option>
              ))}
            </select>
          </div>
          <div className="field" style={{ minWidth: 180 }}>
            <label htmlFor="report-department">Department</label>
            <select
              id="report-department"
              className="select"
              value={departmentFilter}
              onChange={(event) => setDepartmentFilter(event.target.value)}
            >
              <option value="">All departments</option>
              {departments.map((department) => (
                <option key={department} value={department}>
                  {department}
                </option>
              ))}
            </select>
          </div>
          {report ? (
            <div className="muted small" style={{ paddingBottom: 11 }}>
              <Info size={13} style={{ verticalAlign: '-2px', marginRight: 4 }} />
              Calculated up to {formatDateShort(report.period_end, true)} · {monthLabel(report.month)}
            </div>
          ) : null}
        </div>
      </section>

      {loading && !report ? (
        <div className="card">
          <LoadingBlock label="Building your report..." />
        </div>
      ) : report ? (
        <>
          <div className="strip-grid">
            <div className="strip-item">
              <div className="strip-label">
                <CalendarDays size={13} /> Working days
              </div>
              <div className="strip-value">{report.working_days}</div>
              <div className="muted small" style={{ marginTop: 2 }}>
                Mon–Fri elapsed in {monthLabel(month)}
              </div>
            </div>
            <div className="strip-item">
              <div className="strip-label">
                <Percent size={13} /> Avg attendance
              </div>
              <div className="strip-value">{totals.avg_attendance_percentage}%</div>
              <div className="muted small" style={{ marginTop: 2 }}>
                Across {report.employees.length} employee{report.employees.length === 1 ? '' : 's'}
              </div>
            </div>
            <div className="strip-item">
              <div className="strip-label">
                <CheckCircle2 size={13} /> Present days
              </div>
              <div className="strip-value">{totals.present_days}</div>
              <div className="muted small" style={{ marginTop: 2 }}>
                {totals.half_days} half day{totals.half_days === 1 ? '' : 's'} · {totals.leave_days} on leave
              </div>
            </div>
            <div className="strip-item">
              <div className="strip-label">
                <Clock3 size={13} /> Total hours
              </div>
              <div className="strip-value">{formatMinutes(Math.round(totals.total_hours * 60))}</div>
              <div className="muted small" style={{ marginTop: 2 }}>
                {totals.absent_days} absent day{totals.absent_days === 1 ? '' : 's'} team-wide
              </div>
            </div>
          </div>

          <section className="card card-pad">
            <div className="card-head">
              <div>
                <div className="card-title">Daily attendance trend</div>
                <div className="card-sub">How the team was distributed each day of {monthLabel(month)}</div>
              </div>
              <span className="stat-icon tone-lime" style={{ width: 36, height: 36, borderRadius: 10 }}>
                <BarChart3 size={18} />
              </span>
            </div>
            {trendData.length ? (
              <>
                <div className="chart-box" style={{ height: 244 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={trendData} margin={{ top: 8, right: 4, left: -20, bottom: 0 }} barCategoryGap="22%">
                      <CartesianGrid vertical={false} stroke="#eeece5" strokeDasharray="3 3" />
                      <XAxis
                        dataKey="day"
                        tickLine={false}
                        axisLine={false}
                        tick={{ fontSize: 10.5, fill: '#71807a' }}
                        interval="preserveStartEnd"
                        minTickGap={6}
                      />
                      <YAxis
                        tickLine={false}
                        axisLine={false}
                        tick={{ fontSize: 11, fill: '#71807a' }}
                        allowDecimals={false}
                        width={38}
                      />
                      <Tooltip content={<TrendTooltip />} cursor={{ fill: 'rgba(15, 138, 99, 0.05)' }} />
                      <Bar dataKey="present" stackId="a" fill={TREND_COLORS.present} />
                      <Bar dataKey="half_day" stackId="a" fill={TREND_COLORS.half_day} />
                      <Bar dataKey="on_leave" stackId="a" fill={TREND_COLORS.on_leave} />
                      <Bar dataKey="absent" stackId="a" fill={TREND_COLORS.absent} radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex wrap gap-16" style={{ marginTop: 12, fontSize: 11.5, color: 'var(--muted)' }}>
                  {[
                    ['Present', TREND_COLORS.present],
                    ['Half day', TREND_COLORS.half_day],
                    ['On leave', TREND_COLORS.on_leave],
                    ['Absent', TREND_COLORS.absent],
                  ].map(([label, color]) => (
                    <span key={label} className="flex items-center gap-6">
                      <span style={{ width: 8, height: 8, borderRadius: 3, background: color, display: 'inline-block' }} />
                      {label}
                    </span>
                  ))}
                </div>
              </>
            ) : (
              <EmptyState
                icon={BarChart3}
                title="No trend data for this month"
                text="This month has not started yet. Pick the current or a past month to see the trend."
              />
            )}
          </section>

          <section className="card" style={{ overflow: 'hidden' }}>
            <div className="card-head" style={{ padding: '20px 24px 0', marginBottom: 14 }}>
              <div>
                <div className="card-title">Employee summary — {monthLabel(month)}</div>
                <div className="card-sub">
                  Attendance % = (present days + 0.5 × half days) ÷ working days × 100
                </div>
              </div>
              <span className="muted small flex items-center gap-6">
                <Users size={14} /> {report.employees.length} employee{report.employees.length === 1 ? '' : 's'}
              </span>
            </div>

            {report.employees.length ? (
              <div className="table-wrap">
                <table className="table" style={{ minWidth: 980 }}>
                  <thead>
                    <tr>
                      <th>Employee</th>
                      <th>Working days</th>
                      <th>Present</th>
                      <th>Half</th>
                      <th>Leave</th>
                      <th>Absent</th>
                      <th>Total hours</th>
                      <th>Avg / day</th>
                      <th>Attendance %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.employees.map((row) => (
                      <tr key={row.employee.id}>
                        <td>
                          <div className="emp-cell">
                            <Avatar name={row.employee.full_name} size={36} />
                            <div>
                              <div className="emp-cell-name">{row.employee.full_name}</div>
                              <div className="emp-cell-sub">
                                {row.employee.employee_code} · {row.employee.department}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="tabular">{row.working_days}</td>
                        <td className="tabular cell-strong" style={{ color: 'var(--primary-strong)' }}>
                          {row.present_days}
                        </td>
                        <td className="tabular">{row.half_days}</td>
                        <td className="tabular">{row.leave_days}</td>
                        <td className="tabular">{row.absent_days}</td>
                        <td className="tabular cell-strong">
                          {row.total_minutes > 0 ? formatMinutes(row.total_minutes) : '—'}
                        </td>
                        <td className="tabular">{row.avg_hours_per_day > 0 ? `${row.avg_hours_per_day}h` : '—'}</td>
                        <td>
                          <div className="progress-cell" title={`${row.attendance_percentage}% attendance`}>
                            <div className="progress">
                              <div
                                className="progress-fill"
                                style={{ width: `${Math.min(100, row.attendance_percentage)}%`, background: pctColor(row.attendance_percentage) }}
                              />
                            </div>
                            <span className="progress-value">{row.attendance_percentage}%</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td className="cell-strong">Team total</td>
                      <td className="cell-muted">—</td>
                      <td className="tabular cell-strong">{totals.present_days}</td>
                      <td className="tabular cell-strong">{totals.half_days}</td>
                      <td className="tabular cell-strong">{totals.leave_days}</td>
                      <td className="tabular cell-strong">{totals.absent_days}</td>
                      <td className="tabular cell-strong">{formatMinutes(Math.round(totals.total_hours * 60))}</td>
                      <td className="cell-muted">—</td>
                      <td className="cell-strong tabular">{totals.avg_attendance_percentage}% avg</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            ) : (
              <EmptyState
                icon={Users}
                title="No employees match these filters"
                text="Try another department or choose All employees to see the full team."
              />
            )}
          </section>
        </>
      ) : (
        <div className="card">
          <EmptyState icon={BarChart3} title="Report unavailable" text="Pick a month to generate the attendance report." />
        </div>
      )}
    </div>
  );
}
