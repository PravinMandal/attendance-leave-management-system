import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  CalendarOff,
  CheckCircle2,
  Clock3,
  Inbox,
  UserCheck,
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
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import Avatar from '../../components/Avatar.jsx';
import StatCard from '../../components/StatCard.jsx';
import StatusPill from '../../components/StatusPill.jsx';
import EmptyState from '../../components/EmptyState.jsx';
import { LoadingBlock } from '../../components/Loading.jsx';
import LeaveReviewModal from '../../components/LeaveReviewModal.jsx';
import { TREND_COLORS, TrendTooltip } from '../../components/Charts.jsx';
import {
  formatDateRange,
  formatDateShort,
  formatDay,
  formatMinutes,
  formatTime,
  todayLong,
} from '../../utils/format.js';

const TYPE_LABELS = { casual: 'Casual', sick: 'Sick', earned: 'Earned', unpaid: 'Unpaid' };

function greetingFor(hour) {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function AdminDashboard() {
  const { user } = useAuth();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reviewLeave, setReviewLeave] = useState(null);

  const loadDashboard = useCallback(async () => {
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
    loadDashboard();
  }, [loadDashboard]);

  const trendData = useMemo(() => {
    const trend = data?.weekly_trend || [];
    return trend.map((item) => ({
      ...item,
      day: `${formatDay(item.date)} ${item.date.slice(8, 10)}`,
      fullLabel: formatDateShort(item.date, true),
    }));
  }, [data]);

  if (loading) {
    return (
      <div className="card">
        <LoadingBlock label="Loading overview..." />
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
  const snapshot = data?.today_snapshot || [];
  const departments = data?.departments || [];
  const maxDept = Math.max(1, ...departments.map((item) => item.count));
  const firstName = (user?.full_name || 'there').split(' ')[0];

  return (
    <div className="stack">
      <div className="greeting">
        <div>
          <div className="greeting-eyebrow">
            <Clock3 size={14} /> {todayLong()}
          </div>
          <h1 className="greeting-title">
            {greetingFor(new Date().getHours())}, <em>{firstName}</em>
          </h1>
          <p className="greeting-sub">Here&apos;s what&apos;s happening across the team today.</p>
        </div>
        <Link to="/admin/reports" className="btn btn-dark">
          <BarChart3 size={16} /> Monthly report
        </Link>
      </div>

      <div className="stat-grid">
        <StatCard
          icon={Users}
          tone="green"
          label="Total employees"
          value={summary.total_employees}
          hint={`Across ${departments.length} department${departments.length === 1 ? '' : 's'}`}
        />
        <StatCard
          icon={UserCheck}
          tone="blue"
          label="Present today"
          value={summary.present_today}
          hint={`${summary.half_day_today} half day${summary.half_day_today === 1 ? '' : 's'} · ${summary.absent_today} absent`}
        />
        <StatCard
          icon={CalendarOff}
          tone="amber"
          label="On leave today"
          value={summary.on_leave_today}
          hint="Approved leaves for today"
        />
        <StatCard
          icon={Inbox}
          tone="violet"
          label="Pending requests"
          value={summary.pending_leaves}
          hint="Waiting for your review"
        />
      </div>

      <div className="grid-wide">
        <section className="card card-pad">
          <div className="card-head">
            <div>
              <div className="card-title">Pending leave approvals</div>
              <div className="card-sub">Oldest requests first — approve or reject with a note</div>
            </div>
            <Link to="/admin/leaves" className="card-link">
              All requests <ArrowRight size={13} />
            </Link>
          </div>
          {pendingLeaves.length ? (
            <div className="request-list">
              {pendingLeaves.map((leave) => (
                <div className="request-item" key={leave.id}>
                  <Avatar name={leave.employee.full_name} size={38} />
                  <div className="request-item-main">
                    <div className="request-item-head">
                      <span className="request-item-name">{leave.employee.full_name}</span>
                      <span className={`type-tag type-${leave.leave_type}`}>{TYPE_LABELS[leave.leave_type]} leave</span>
                    </div>
                    <div className="request-item-meta">
                      {formatDateRange(leave.start_date, leave.end_date)} · {leave.total_days} day
                      {leave.total_days === 1 ? '' : 's'} · {leave.employee.department}
                    </div>
                    <div className="request-item-reason">{leave.reason}</div>
                  </div>
                  <div className="request-actions">
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setReviewLeave(leave)}>
                      Review
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={CheckCircle2}
              title="All caught up"
              text="There are no pending leave requests right now."
            />
          )}
        </section>

        <section className="card card-pad">
          <div className="card-head">
            <div>
              <div className="card-title">Last 7 days</div>
              <div className="card-sub">Team attendance snapshot by day</div>
            </div>
          </div>
          <div className="chart-box" style={{ height: 205 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trendData} margin={{ top: 8, right: 4, left: -20, bottom: 0 }} barCategoryGap="28%">
                <CartesianGrid vertical={false} stroke="#eeece5" strokeDasharray="3 3" />
                <XAxis
                  dataKey="day"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 10.5, fill: '#71807a' }}
                  interval={0}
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
                <Bar dataKey="absent" stackId="a" fill={TREND_COLORS.absent} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="flex wrap gap-12" style={{ marginTop: 12, fontSize: 11.5, color: 'var(--muted)' }}>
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
        </section>
      </div>

      <div className="grid-wide">
        <section className="card" style={{ overflow: 'hidden' }}>
          <div className="card-head" style={{ padding: '20px 24px 0', marginBottom: 14 }}>
            <div>
              <div className="card-title">Today&apos;s attendance</div>
              <div className="card-sub">Who has checked in, who is on leave and who hasn&apos;t started yet</div>
            </div>
            <Link to="/admin/attendance" className="card-link">
              Full log <ArrowRight size={13} />
            </Link>
          </div>
          {snapshot.length ? (
            <div className="table-wrap">
              <table className="table table-compact">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Check in</th>
                    <th>Check out</th>
                    <th>Hours</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshot.map((row) => (
                    <tr key={row.employee.id}>
                      <td>
                        <div className="emp-cell">
                          <Avatar name={row.employee.full_name} size={34} />
                          <div>
                            <div className="emp-cell-name">{row.employee.full_name}</div>
                            <div className="emp-cell-sub">{row.employee.department}</div>
                          </div>
                        </div>
                      </td>
                      <td className="tabular">{formatTime(row.attendance?.check_in)}</td>
                      <td className="tabular">{formatTime(row.attendance?.check_out)}</td>
                      <td className="tabular cell-strong">
                        {row.attendance?.worked_minutes !== null && row.attendance?.worked_minutes !== undefined
                          ? formatMinutes(row.attendance.worked_minutes)
                          : row.attendance?.check_in
                            ? 'In progress'
                            : '—'}
                      </td>
                      <td>
                        <StatusPill status={row.day_status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState icon={Users} title="No active employees" text="Add employees to see today's attendance snapshot." />
          )}
        </section>

        <section className="card card-pad">
          <div className="card-head">
            <div>
              <div className="card-title">Departments</div>
              <div className="card-sub">Active team members per department</div>
            </div>
          </div>
          {departments.length ? (
            <div className="dept-list">
              {departments.map((item) => (
                <div key={item.department}>
                  <div className="dept-row-head">
                    <span>{item.department}</span>
                    <span className="muted">
                      {item.count} member{item.count === 1 ? '' : 's'}
                    </span>
                  </div>
                  <div className="dept-bar">
                    <span style={{ width: `${Math.round((item.count / maxDept) * 100)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState icon={Users} title="No departments yet" text="Departments appear once employees are added." />
          )}
          <div className="ring-note" style={{ marginTop: 20 }}>
            <BarChart3 size={14} /> Attendance data refreshes every time you open this page.
          </div>
        </section>
      </div>

      <LeaveReviewModal
        leave={reviewLeave}
        open={Boolean(reviewLeave)}
        onClose={() => setReviewLeave(null)}
        onDone={() => loadDashboard()}
      />
    </div>
  );
}
