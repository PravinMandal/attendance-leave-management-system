import { useEffect, useState } from 'react';
import { CalendarCheck, CalendarDays, Clock3, Percent } from 'lucide-react';
import { api, apiErrorMessage } from '../../api/client.js';
import { useToast } from '../../context/ToastContext.jsx';
import StatusPill from '../../components/StatusPill.jsx';
import EmptyState from '../../components/EmptyState.jsx';
import { LoadingBlock } from '../../components/Loading.jsx';
import {
  currentMonthISO,
  formatDay,
  formatDateShort,
  formatMinutes,
  formatTime,
  monthLabel,
} from '../../utils/format.js';

export default function MyAttendance() {
  const toast = useToast();
  const [month, setMonth] = useState(currentMonthISO());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .get(`/attendance/me?month=${month}`)
      .then((response) => {
        if (!cancelled) setData(response.data);
      })
      .catch((error) => {
        if (!cancelled) toast.error(apiErrorMessage(error, 'Unable to load your attendance.'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [month, toast]);

  const summary = data?.summary;
  const records = data?.records || [];

  return (
    <div className="stack">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-head-title">My attendance</h1>
          <p className="page-head-sub">A day-by-day record of your check-ins, working hours and leave.</p>
        </div>
        <div className="field" style={{ minWidth: 190 }}>
          <label htmlFor="attendance-month">Select month</label>
          <input
            id="attendance-month"
            type="month"
            className="input"
            value={month}
            max={currentMonthISO()}
            onChange={(event) => {
              if (event.target.value) setMonth(event.target.value);
            }}
          />
        </div>
      </div>

      <div className="strip-grid">
        <div className="strip-item">
          <div className="strip-label">
            <Percent size={13} /> Attendance
          </div>
          <div className="strip-value">{summary ? `${summary.attendance_percentage}%` : '—'}</div>
          <div className="muted small" style={{ marginTop: 2 }}>
            {summary ? `${summary.working_days} working days elapsed` : ' '}
          </div>
        </div>
        <div className="strip-item">
          <div className="strip-label">
            <CalendarCheck size={13} /> Present days
          </div>
          <div className="strip-value">{summary ? summary.present_days : '—'}</div>
          <div className="muted small" style={{ marginTop: 2 }}>
            {summary ? `${summary.half_days} half day${summary.half_days === 1 ? '' : 's'} · ${summary.leave_days} on leave` : ' '}
          </div>
        </div>
        <div className="strip-item">
          <div className="strip-label">
            <Clock3 size={13} /> Total hours
          </div>
          <div className="strip-value">{summary ? formatMinutes(summary.total_minutes) : '—'}</div>
          <div className="muted small" style={{ marginTop: 2 }}>
            {summary ? `Avg ${summary.avg_hours_per_day} hrs / worked day` : ' '}
          </div>
        </div>
        <div className="strip-item">
          <div className="strip-label">
            <CalendarDays size={13} /> Absent days
          </div>
          <div className="strip-value">{summary ? summary.absent_days : '—'}</div>
          <div className="muted small" style={{ marginTop: 2 }}>
            Working days without attendance
          </div>
        </div>
      </div>

      <section className="card" style={{ overflow: 'hidden' }}>
        <div className="card-head" style={{ padding: '20px 24px 0', marginBottom: 14 }}>
          <div>
            <div className="card-title">Attendance record — {monthLabel(month)}</div>
            <div className="card-sub">Working hours are calculated automatically from check-in and check-out times.</div>
          </div>
        </div>

        {loading ? (
          <LoadingBlock label="Loading attendance..." />
        ) : records.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Check in</th>
                  <th>Check out</th>
                  <th>Working hours</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {records.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div className="cell-strong">{formatDateShort(item.work_date, true)}</div>
                      <div className="cell-muted">{formatDay(item.work_date)}</div>
                    </td>
                    <td className="tabular">{formatTime(item.check_in)}</td>
                    <td className="tabular">{formatTime(item.check_out)}</td>
                    <td className="cell-strong tabular">
                      {item.worked_minutes !== null && item.worked_minutes !== undefined
                        ? formatMinutes(item.worked_minutes)
                        : '—'}
                    </td>
                    <td>
                      <StatusPill status={item.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={CalendarCheck}
            title={`No attendance records for ${monthLabel(month)}`}
            text="Once you check in on a working day, your record will show up here."
          />
        )}
      </section>

      <div className="muted small" style={{ display: 'flex', gap: 8, alignItems: 'flex-start', padding: '0 4px' }}>
        <span>*</span>
        <span>
          A day with 4 or more hours logged is marked <strong>Present</strong>; under 4 hours is marked{' '}
          <strong>Half Day</strong>. Attendance % = (present days + 0.5 × half days) ÷ working days (Mon–Fri) × 100.
        </span>
      </div>
    </div>
  );
}
