import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, apiErrorMessage } from '../../api/client.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import StatCard from '../../components/StatCard.jsx';
import StatusPill from '../../components/StatusPill.jsx';
import EmptyState from '../../components/EmptyState.jsx';
import { LoadingBlock } from '../../components/Loading.jsx';
import LeaveReviewModal from '../../components/LeaveReviewModal.jsx';
import { TREND_COLORS, TrendTooltip } from '../../components/Charts.jsx';
import { formatDateRange, formatDateShort, formatDay, formatMinutes, formatTime } from '../../utils/format.js';

const LEAVE_TYPE_LABELS = {
  casual: 'Casual',
  sick: 'Sick',
  earned: 'Earned',
  unpaid: 'Unpaid',
};

function greetingFor(hour) {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

const TREND_LEGEND = [
  { key: 'present', label: 'Present', color: TREND_COLORS.present },
  { key: 'half_day', label: 'Half day', color: TREND_COLORS.half_day },
  { key: 'on_leave', label: 'On leave', color: TREND_COLORS.on_leave },
  { key: 'absent', label: 'Absent', color: TREND_COLORS.absent },
];

export default function AdminDashboard() {
  const { user } = useAuth();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedLeave, setSelectedLeave] = useState(null);

  const load = useCallback(async () => {
    try {
      const response = await api.get('/admin/dashboard');
      setData(response.data);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load the dashboard.'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const trendData = useMemo(() => {
    const trend = data?.weekly_trend || [];
    return trend.map((day) => ({
      ...day,
      label: formatDay(day.date).slice(0, 3),
      fullLabel: formatDateShort(day.date),
    }));
  }, [data]);

  if (loading) {
    return (
      <div className="card">
        <LoadingBlock label="Loading dashboard..." />
      </div>
    );
  }

  const summary = data?.summary || {
    total_employees: 0,
    present_today: 0,
    half_day_today: 0,
    on_leave_today: 0,
    absent_today: 0,
    pending_leaves: 0,
  };
  const pendingLeaves = data?.pending_leaves || [];
  const todaySnapshot = data?.today_snapshot || [];
  const departments = data?.departments || [];
  const maxDept = Math.max(1, ...departments.map((item) => item.count));
  const firstName = (user?.full_name || 'there').split(' ')[0];

  const dayStatus = (entry) => (entry.attendance ? entry.attendance.status : entry.day_status);
  const dayStatusLabel = (entry) => {
    if (entry.attendance) return undefined;
    if (entry.day_status === 'weekend') return 'Weekend';
    return 'Absent';
  };

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1 className="page-head-title">
            {greetingFor(new Date().getHours())}, {firstName}
          </h1>
          <p className="page-head-sub">Here is what is happening across the team today.</p>
        </div>
      </div>

      <div className="stat-grid">
        <StatCard
          label="Total employees"
          value={summary.total_employees}
          hint={`${departments.length} department${departments.length === 1 ? '' : 's'}`}
        />
        <StatCard
          label="Present today"
          value={summary.present_today}
          hint={`${summary.half_day_today} on half day${summary.absent_today ? ` · ${summary.absent_today} absent` : ''}`}
        />
        <StatCard label="On leave today" value={summary.on_leave_today} hint="Approved leave" />
        <StatCard label="Pending requests" value={summary.pending_leaves} hint="Waiting for review" />
      </div>

      <div className="grid-wide">
        <section className="card card-pad">
          <div className="card-head">
            <div>
              <div className="card-title">Last 7 days</div>
              <div className="card-sub">Daily attendance by status</div>
            </div>
            <div className="flex items-center wrap gap-12" style={{ fontSize: 12, color: 'var(--muted)' }}>
              {TREND_LEGEND.map((item) => (
                <span key={item.key} className="flex items-center gap-6">
                  <span className="chart-tooltip-dot" style={{ background: item.color }} />
                  {item.label}
                </span>
              ))}
            </div>
          </div>
          <div className="chart-box">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trendData} margin={{ top: 8, right: 4, left: -20, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#ececec" />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={{ stroke: '#e4e4e4' }}
                  tick={{ fontSize: 11, fill: '#7a7a7a' }}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#7a7a7a' }}
                  width={40}
                />
                <Tooltip content={<TrendTooltip />} cursor={{ fill: 'rgba(0, 0, 0, 0.04)' }} />
                <Bar dataKey="present" stackId="a" fill={TREND_COLORS.present} maxBarSize={30} />
                <Bar dataKey="half_day" stackId="a" fill={TREND_COLORS.half_day} maxBarSize={30} />
                <Bar dataKey="on_leave" stackId="a" fill={TREND_COLORS.on_leave} maxBarSize={30} />
                <Bar dataKey="absent" stackId="a" fill={TREND_COLORS.absent} maxBarSize={30} radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card card-pad">
          <div className="card-head">
            <div>
              <div className="card-title">Pending leave approvals</div>
              <div className="card-sub">
                {summary.pending_leaves === 0
                  ? 'Nothing waiting for review'
                  : `${summary.pending_leaves} request${summary.pending_leaves === 1 ? '' : 's'} waiting for review`}
              </div>
            </div>
            <Link to="/admin/leaves" className="card-link">
              View all
            </Link>
          </div>

          {pendingLeaves.length ? (
            <div className="request-list">
              {pendingLeaves.map((leave) => (
                <div className="request-item" key={leave.id}>
                  <div className="request-item-main">
                    <div className="request-item-head">
                      <span className="request-item-name">{leave.employee_name}</span>
                      <span className="type-tag">{LEAVE_TYPE_LABELS[leave.leave_type]} leave</span>
                    </div>
                    <div className="request-item-meta">
                      {formatDateRange(leave.start_date, leave.end_date)} · {leave.total_days} day
                      {leave.total_days === 1 ? '' : 's'}
                    </div>
                    <div className="request-item-reason">{leave.reason}</div>
                  </div>
                  <div className="request-actions">
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelectedLeave(leave)}>
                      Review
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="All caught up" text="New leave requests will appear here for review." />
          )}
        </section>
      </div>

      <div className="grid-wide">
        <section className="card" style={{ overflow: 'hidden' }}>
          <div className="card-head" style={{ padding: '20px 20px 0', marginBottom: 14 }}>
            <div>
              <div className="card-title">Today&apos;s attendance</div>
              <div className="card-sub">{formatDateShort(data?.today || new Date().toISOString().slice(0, 10), true)}</div>
            </div>
            <Link to="/admin/attendance" className="card-link">
              Open log
            </Link>
          </div>
          {todaySnapshot.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Department</th>
                    <th>Check in</th>
                    <th>Check out</th>
                    <th>Hours</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {todaySnapshot.map((entry) => (
                    <tr key={entry.employee.id}>
                      <td>
                        <div className="cell-strong">{entry.employee.full_name}</div>
                        <div className="cell-muted">{entry.employee.employee_code}</div>
                      </td>
                      <td className="cell-muted">{entry.employee.department}</td>
                      <td className="tabular">{entry.attendance ? formatTime(entry.attendance.check_in) : '—'}</td>
                      <td className="tabular">{entry.attendance ? formatTime(entry.attendance.check_out) : '—'}</td>
                      <td className="tabular">
                        {entry.attendance && entry.attendance.worked_minutes !== null
                          ? formatMinutes(entry.attendance.worked_minutes)
                          : '—'}
                      </td>
                      <td>
                        <StatusPill status={dayStatus(entry)} label={dayStatusLabel(entry)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title="No employees yet" text="Add employees to start tracking attendance." />
          )}
        </section>

        <section className="card card-pad">
          <div className="card-head">
            <div>
              <div className="card-title">Departments</div>
              <div className="card-sub">Employees per team</div>
            </div>
          </div>
          {departments.length ? (
            <div className="dept-list">
              {departments.map((dept) => (
                <div className="dept-row" key={dept.department}>
                  <div className="dept-row-head">
                    <span>{dept.department}</span>
                    <span className="count">{dept.count}</span>
                  </div>
                  <div className="dept-bar">
                    <span style={{ width: `${Math.round((dept.count / maxDept) * 100)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="No departments yet" text="Departments appear once employees are added." />
          )}
        </section>
      </div>

      <LeaveReviewModal
        leave={selectedLeave}
        open={Boolean(selectedLeave)}
        onClose={() => setSelectedLeave(null)}
        onDone={() => {
          setSelectedLeave(null);
          load();
        }}
      />
    </div>
  );
}
