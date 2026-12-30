import { countWeekdays, isWeekend, round1, round2 } from './dates.js';

export function summarizeAttendance(rows, { periodStart, periodEnd, joinDate = null, today }) {
  const effectiveStart = joinDate && joinDate > periodStart ? joinDate : periodStart;
  const effectiveEnd = today < periodEnd ? today : periodEnd;
  const workingDays = effectiveStart <= effectiveEnd ? countWeekdays(effectiveStart, effectiveEnd) : 0;

  let presentDays = 0;
  let halfDays = 0;
  let leaveDays = 0;
  let totalMinutes = 0;

  for (const row of rows) {
    const date = row.work_date;
    if (date < effectiveStart || date > effectiveEnd) continue;
    totalMinutes += Number(row.worked_minutes || 0);
    if (isWeekend(date)) continue;
    if (row.status === 'present') presentDays += 1;
    else if (row.status === 'half_day') halfDays += 1;
    else if (row.status === 'on_leave') leaveDays += 1;
  }

  const absentDays = Math.max(0, workingDays - presentDays - halfDays - leaveDays);
  const workedDays = presentDays + halfDays;
  const attendancePercentage =
    workingDays > 0
      ? Math.min(100, round1(((presentDays + 0.5 * halfDays) / workingDays) * 100))
      : 0;

  return {
    working_days: workingDays,
    present_days: presentDays,
    half_days: halfDays,
    leave_days: leaveDays,
    absent_days: absentDays,
    total_minutes: totalMinutes,
    total_hours: round2(totalMinutes / 60),
    avg_hours_per_day: workedDays > 0 ? round2(totalMinutes / 60 / workedDays) : 0,
    attendance_percentage: attendancePercentage,
  };
}
