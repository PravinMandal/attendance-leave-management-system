import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  CalendarCheck,
  CalendarOff,
  CheckCircle2,
  Clock3,
  Hourglass,
  Info,
  LogIn,
  LogOut,
  Plus,
  Sparkles,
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
import { LoadingBlock, Spinner } from '../../components/Loading.jsx';
import {
  currentMonthISO,
  formatDateLong,
  formatDateRange,
  formatDateShort,
  formatDay,
  formatHours,
  formatMinutes,
  formatTime,
  monthLabel,
  parseLocalDateTime,
  todayLong,
} from '../../utils/format.js';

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

function formatElapsed(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${hours}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
}

function HoursTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const item = payload[0].payload;
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-title">{item.label}</div>
      <div className="chart-tooltip-row">
        <span className="chart-tooltip-dot" style={{ background: '#0f8a63' }} />
        <span>{formatMinutes(item.minutes)} logged</span>
      </div>
    </div>
  );
}

export default function EmployeeDashboard() {
  const { user } = useAuth();
  const toast = useToast();
  const [today, setToday] = useState(null);
  const [monthData, setMonthData] = useState(null);
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState('');
  const [now, setNow] = useState(() => new Date());

  const month = currentMonthISO();

  const loadMonth = useCallback(async () => {
    const response = await api.get(`/attendance/me?month=${month}`);
    setMonthData(response.data);
  }, [month]);

  const loadAll = useCallback(async () => {
    try {
      const [todayRes, monthRes, leavesRes] = await Promise.all([
        api.get('/attendance/today'),
        api.get(`/attendance/me?month=${month}`),
        api.get('/leaves/me'),
      ]);
      setToday(todayRes.data);
      setMonthData(monthRes.data);
      setLeaves(leavesRes.data.leaves);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load your dashboard.'));
    } finally {
      setLoading(false);
    }
  }, [month, toast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const record = today?.record || null;
  const isOnLeave = record?.status === 'on_leave' && !record?.check_in;
  const isCheckedIn = Boolean(record?.check_in && !record?.check_out);
  const isDone = Boolean(record?.check_out);

  const handleCheckIn = async () => {
    if (action) return;
    setAction('check-in');
    try {
      const response = await api.post('/attendance/check-in');
      setToday((current) => ({ ...current, record: response.data.record }));
      toast.success('Checked in successfully. Have a great day!');
      loadMonth().catch(() => {});
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to check in right now.'));
    } finally {
      setAction('');
    }
  };

  const handleCheckOut = async () => {
    if (action) return;
    setAction('check-out');
    try {
      const response = await api.post('/attendance/check-out');
      setToday((current) => ({ ...current, record: response.data.record }));
      toast.success(`Checked out — ${formatMinutes(response.data.record.worked_minutes)} logged today.`);
      loadMonth().catch(() => {});
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to check out right now.'));
    } finally {
      setAction('');
    }
  };

  const summary = monthData?.summary || {
    working_days: 0,
    present_days: 0,
    half_days: 0,
    leave_days: 0,
    absent_days: 0,
    total_minutes: 0,
    total_hours: 0,
    avg_hours_per_day: 0,
    attendance_percentage: 0,
  };

  const counts = useMemo(() => {
    const base = { pending: 0, approved: 0, rejected: 0, cancelled: 0 };
    for (const leave of leaves) base[leave.status] = (base[leave.status] || 0) + 1;
    return base;
  }, [leaves]);

  const chartData = useMemo(() => {
    const records = monthData?.records || [];
    return records
      .filter((item) => item.worked_minutes !== null && item.worked_minutes > 0)
      .slice()
      .sort((a, b) => a.work_date.localeCompare(b.work_date))
      .map((item) => ({
        day: Number(item.work_date.slice(8, 10)),
        label: formatDateShort(item.work_date, true),
        hours: Math.round((item.worked_minutes / 60) * 10) / 10,
        minutes: item.worked_minutes,
      }));
  }, [monthData]);

  const recentRecords = (monthData?.records || []).slice(0, 6);
  const recentLeaves = leaves.slice(0, 3);

  const liveElapsedMs = isCheckedIn ? now.getTime() - (parseLocalDateTime(record.check_in)?.getTime() || now.getTime()) : 0;
  const liveMinutes = Math.max(0, Math.floor(liveElapsedMs / 60000));
  const attendancePct = summary.attendance_percentage;
  const ringColor = attendancePct >= 90 ? '#0f8a63' : attendancePct >= 75 ? '#d39224' : '#c04949';

  if (loading) {
    return (
      <div className="card">
        <LoadingBlock label="Preparing your dashboard..." />
      </div>
    );
  }

  const firstName = (user?.full_name || 'there').split(' ')[0];
  const dayNumber = record?.work_date?.slice(8, 10) || '';
  const dayMonth = record?.work_date ? formatDateShort(record.work_date).split(' ')[1] : '';

  return (
    <div className="stack">
      <div className="greeting">
        <div>
          <div className="greeting-eyebrow">
            <Sparkles size={14} /> {todayLong()}
          </div>
          <h1 className="greeting-title">
            {greetingFor(now.getHours())}, <em>{firstName}</em>
          </h1>
          <p className="greeting-sub">Here&apos;s your workday at a glance. Remember to check out before you leave.</p>
        </div>
        <Link to="/leaves" className="btn btn-ghost">
          <Plus size={16} /> Apply for leave
        </Link>
      </div>

      <div className="dash-top">
        <section className="punch-card">
          <div className="punch-top">
            <span className="punch-label">
              <span className="live-dot" /> Today&apos;s punch card
            </span>
            <span className="punch-clock">
              <Clock3 size={14} />
              {now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </span>
          </div>

          <div className="punch-main">
            <div style={{ minWidth: 0 }}>
              {isOnLeave ? (
                <>
                  <div className="punch-status-title">You&apos;re on approved leave today</div>
                  <p className="punch-status-text">Enjoy your time off. Check-in will be available again on your next working day.</p>
                </>
              ) : isDone ? (
                <>
                  <div className="punch-status-title">Shift complete — nicely done</div>
                  <div className="punch-timer">{formatMinutes(record.worked_minutes)}</div>
                  <p className="punch-status-text">
                    You checked in at {formatTime(record.check_in)} and checked out at {formatTime(record.check_out)}.
                    {record.status === 'half_day' ? ' This day is recorded as a half day.' : ''}
                  </p>
                </>
              ) : isCheckedIn ? (
                <>
                  <div className="punch-status-title">You&apos;re on the clock</div>
                  <div className="punch-timer" data-testid="live-timer">{formatElapsed(liveElapsedMs)}</div>
                  <p className="punch-status-text">
                    Checked in at {formatTime(record.check_in)}. Your working hours are being tracked live.
                  </p>
                </>
              ) : (
                <>
                  <div className="punch-status-title">Ready to start your day?</div>
                  <p className="punch-status-text">
                    Check in now and we&apos;ll start counting your working hours. Four hours or more counts as a full day.
                  </p>
                </>
              )}
            </div>

            <div className="punch-cta">
              {isOnLeave ? (
                <span className="punch-done">
                  <CalendarOff size={17} /> On approved leave
                </span>
              ) : isDone ? (
                <span className="punch-done">
                  <CheckCircle2 size={17} /> Day complete
                </span>
              ) : isCheckedIn ? (
                <button type="button" className="btn btn-lime" onClick={handleCheckOut} disabled={action === 'check-out'}>
                  {action === 'check-out' ? <Spinner /> : <LogOut size={18} />}
                  {action === 'check-out' ? 'Checking out...' : 'Check out'}
                </button>
              ) : (
                <button type="button" className="btn btn-lime" onClick={handleCheckIn} disabled={action === 'check-in'}>
                  {action === 'check-in' ? <Spinner /> : <LogIn size={18} />}
                  {action === 'check-in' ? 'Checking in...' : 'Check in'}
                </button>
              )}
            </div>
          </div>

          <div className="punch-stats">
            <div>
              <div className="punch-stat-label">Check in</div>
              <div className="punch-stat-value">{formatTime(record?.check_in)}</div>
            </div>
            <div>
              <div className="punch-stat-label">Check out</div>
              <div className="punch-stat-value">{formatTime(record?.check_out)}</div>
            </div>
            <div>
              <div className="punch-stat-label">Hours today</div>
              <div className="punch-stat-value">
                {isDone ? formatMinutes(record.worked_minutes) : isCheckedIn ? formatElapsed(liveElapsedMs) : '0h 00m'}
              </div>
            </div>
          </div>
        </section>

        <section className="card card-pad ring-card">
          <div className="card-head" style={{ marginBottom: 10 }}>
            <div>
              <div className="card-title">This month</div>
              <div className="card-sub">{monthLabel(month)}</div>
            </div>
            <Link to="/attendance" className="card-link">
              Details <ArrowRight size={13} />
            </Link>
          </div>
          <div className="ring-body">
            <div
              className="attendance-ring"
              style={{ '--pct': attendancePct, '--ring-color': ringColor }}
              role="img"
              aria-label={`Attendance ${attendancePct} percent`}
            >
              <div className="attendance-ring-inner">
                <span className="attendance-ring-value">{attendancePct}%</span>
                <span className="attendance-ring-label">Attendance</span>
              </div>
            </div>
            <div className="ring-legend">
              <div className="ring-legend-row">
                <span className="dot" style={{ background: '#0f8a63' }} /> Present <span className="count">{summary.present_days}</span>
              </div>
              <div className="ring-legend-row">
                <span className="dot" style={{ background: '#e0a13a' }} /> Half day <span className="count">{summary.half_days}</span>
              </div>
              <div className="ring-legend-row">
                <span className="dot" style={{ background: '#5578d4' }} /> On leave <span className="count">{summary.leave_days}</span>
              </div>
              <div className="ring-legend-row">
                <span className="dot" style={{ background: '#e39a95' }} /> Absent <span className="count">{summary.absent_days}</span>
              </div>
            </div>
          </div>
          <div className="ring-note">
            <Info size={14} /> Based on {summary.working_days} working day{summary.working_days === 1 ? '' : 's'} elapsed this month.
          </div>
        </section>
      </div>

      <div className="stat-grid">
        <StatCard
          icon={Clock3}
          tone="green"
          label="Hours logged"
          value={formatHours(summary.total_minutes)}
          hint={`Avg ${summary.avg_hours_per_day} hrs / worked day`}
        />
        <StatCard
          icon={CalendarCheck}
          tone="blue"
          label="Present days"
          value={summary.present_days}
          hint={`${summary.half_days} half day${summary.half_days === 1 ? '' : 's'} · ${summary.working_days} working days`}
        />
        <StatCard
          icon={CalendarOff}
          tone="amber"
          label="Leave days"
          value={summary.leave_days}
          hint={`${counts.approved} approved request${counts.approved === 1 ? '' : 's'} total`}
        />
        <StatCard
          icon={Hourglass}
          tone="violet"
          label="Pending requests"
          value={counts.pending}
          hint="Awaiting admin review"
        />
      </div>

      <div className="grid-wide">
        <section className="card card-pad">
          <div className="card-head">
            <div>
              <div className="card-title">Daily hours</div>
              <div className="card-sub">Time logged each day in {monthLabel(month)}</div>
            </div>
            <span className="stat-icon tone-lime" style={{ width: 36, height: 36, borderRadius: 10 }}>
              <BarChart3 size={18} />
            </span>
          </div>
          {chartData.length ? (
            <div className="chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 4, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="hoursGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#16a377" />
                      <stop offset="100%" stopColor="#0b6f50" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="#eeece5" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="day"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: '#71807a' }}
                    interval="preserveStartEnd"
                    minTickGap={8}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: '#71807a' }}
                    tickFormatter={(value) => `${value}h`}
                    width={44}
                  />
                  <Tooltip content={<HoursTooltip />} cursor={{ fill: 'rgba(15, 138, 99, 0.06)' }} />
                  <Bar dataKey="hours" fill="url(#hoursGradient)" radius={[6, 6, 0, 0]} maxBarSize={24} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              icon={BarChart3}
              title="No hours logged yet"
              text="Check in and out to see your daily working hours appear here."
            />
          )}
        </section>

        <section className="card card-pad">
          <div className="card-head">
            <div>
              <div className="card-title">Recent attendance</div>
              <div className="card-sub">Your latest check-ins this month</div>
            </div>
            <Link to="/attendance" className="card-link">
              View all <ArrowRight size={13} />
            </Link>
          </div>
          {recentRecords.length ? (
            <div className="activity-list">
              {recentRecords.map((item) => (
                <div className="activity-row" key={item.id}>
                  <div className="activity-date">
                    <span className="activity-date-day">{item.work_date.slice(8, 10)}</span>
                    <span className="activity-date-mon">{formatDay(item.work_date).slice(0, 3)}</span>
                  </div>
                  <div className="activity-main">
                    <div className="activity-title">
                      {item.status === 'on_leave'
                        ? 'Approved leave'
                        : `${formatTime(item.check_in)} → ${formatTime(item.check_out)}`}
                    </div>
                    <div className="activity-sub">
                      {item.status === 'on_leave'
                        ? formatDateShort(item.work_date, true)
                        : item.worked_minutes !== null
                          ? `${formatMinutes(item.worked_minutes)} worked`
                          : 'Currently checked in'}
                    </div>
                  </div>
                  <StatusPill status={item.status} />
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={CalendarCheck}
              title="Nothing here yet"
              text="Your attendance for this month will appear once you check in."
            />
          )}
        </section>
      </div>

      <section className="card card-pad">
        <div className="card-head">
          <div>
            <div className="card-title">Recent leave requests</div>
            <div className="card-sub">Track the status of your latest applications</div>
          </div>
          <Link to="/leaves" className="card-link">
            View all <ArrowRight size={13} />
          </Link>
        </div>
        {recentLeaves.length ? (
          <div className="request-list">
            {recentLeaves.map((leave) => (
              <div className="request-item" key={leave.id}>
                <Avatar name={user?.full_name || ''} size={36} />
                <div className="request-item-main">
                  <div className="request-item-head">
                    <span className={`type-tag type-${leave.leave_type}`}>{LEAVE_TYPE_LABELS[leave.leave_type]} leave</span>
                    <span className="request-item-name">{formatDateRange(leave.start_date, leave.end_date)}</span>
                    <span className="muted small">
                      · {leave.total_days} day{leave.total_days === 1 ? '' : 's'}
                    </span>
                  </div>
                  <div className="request-item-reason">{leave.reason}</div>
                  {leave.admin_comment ? (
                    <div className="request-item-meta">Admin note: {leave.admin_comment}</div>
                  ) : null}
                </div>
                <StatusPill status={leave.status} />
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={CalendarOff}
            title="No leave requests yet"
            text="Need a day off? Apply for leave and your admin will review it."
            action={
              <Link to="/leaves" className="btn btn-primary btn-sm">
                <Plus size={15} /> Apply for leave
              </Link>
            }
          />
        )}
      </section>
    </div>
  );
}
