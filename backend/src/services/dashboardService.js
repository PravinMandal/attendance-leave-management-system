import { query } from '../config/db.js';
import { serializeAttendance, serializeLeave } from '../utils/serializers.js';
import { addDays, eachDay, isWeekend, todayString } from '../utils/dates.js';

export async function getDashboard() {
  const today = todayString();
  const employees = await query(
    `SELECT id, employee_code, full_name, email, department, designation, join_date
     FROM users WHERE role = 'employee' AND is_active = 1 ORDER BY full_name ASC`,
  );

  const todayRows = await query(
    `SELECT a.id, a.user_id, a.work_date, a.check_in, a.check_out, a.status, a.notes,
            CASE
              WHEN a.check_in IS NOT NULL AND a.check_out IS NOT NULL
              THEN TIMESTAMPDIFF(MINUTE, a.check_in, a.check_out)
              ELSE NULL
            END AS worked_minutes
     FROM attendance a
     JOIN users u ON u.id = a.user_id
     WHERE a.work_date = ? AND u.role = 'employee' AND u.is_active = 1`,
    [today],
  );
  const rowByUser = new Map(todayRows.map((row) => [row.user_id, row]));

  const presentToday = todayRows.filter((row) => row.status === 'present').length;
  const halfDayToday = todayRows.filter((row) => row.status === 'half_day').length;
  const onLeaveToday = todayRows.filter((row) => row.status === 'on_leave').length;
  const weekend = isWeekend(today);
  const eligibleToday = employees.filter((employee) => employee.join_date <= today).length;
  const absentToday = weekend ? 0 : Math.max(0, eligibleToday - presentToday - halfDayToday - onLeaveToday);

  const todaySnapshot = employees
    .filter((employee) => employee.join_date <= today)
    .map((employee) => {
      const row = rowByUser.get(employee.id);
      return {
        employee,
        attendance: row ? serializeAttendance(row) : null,
        day_status: row ? row.status : weekend ? 'weekend' : 'absent',
      };
    });

  const [{ total: pendingLeaves }] = await query(
    "SELECT COUNT(*) AS total FROM leave_requests WHERE status = 'pending'",
  );

  const pendingRows = await query(
    `SELECT l.id, l.user_id, l.leave_type, l.start_date, l.end_date, l.total_days, l.reason,
            l.status, l.admin_comment, l.reviewed_by, l.reviewed_at, l.created_at,
            u.full_name AS employee_name, u.employee_code, u.email AS employee_email,
            u.department, u.designation
     FROM leave_requests l
     JOIN users u ON u.id = l.user_id
     WHERE l.status = 'pending'
     ORDER BY l.created_at ASC, l.id ASC
     LIMIT 5`,
  );

  const trendStart = addDays(today, -6);
  const trendRows = await query(
    `SELECT a.work_date, a.status, COUNT(*) AS total
     FROM attendance a
     JOIN users u ON u.id = a.user_id
     WHERE a.work_date BETWEEN ? AND ? AND u.role = 'employee' AND u.is_active = 1
     GROUP BY a.work_date, a.status`,
    [trendStart, today],
  );
  const trendIndex = new Map();
  for (const row of trendRows) {
    const entry = trendIndex.get(row.work_date) || { present: 0, half_day: 0, on_leave: 0 };
    entry[row.status] = Number(row.total);
    trendIndex.set(row.work_date, entry);
  }
  const weeklyTrend = eachDay(trendStart, today).map((day) => {
    const entry = trendIndex.get(day) || { present: 0, half_day: 0, on_leave: 0 };
    const eligible = employees.filter((employee) => employee.join_date <= day).length;
    const working = !isWeekend(day);
    return {
      date: day,
      present: entry.present,
      half_day: entry.half_day,
      on_leave: entry.on_leave,
      absent: working ? Math.max(0, eligible - entry.present - entry.half_day - entry.on_leave) : 0,
      is_working_day: working,
    };
  });

  const departmentMap = new Map();
  for (const employee of employees) {
    departmentMap.set(employee.department, (departmentMap.get(employee.department) || 0) + 1);
  }
  const departments = [...departmentMap.entries()]
    .map(([department, count]) => ({ department, count }))
    .sort((a, b) => b.count - a.count);

  return {
    today,
    summary: {
      total_employees: employees.length,
      present_today: presentToday,
      half_day_today: halfDayToday,
      on_leave_today: onLeaveToday,
      absent_today: absentToday,
      pending_leaves: Number(pendingLeaves),
    },
    pending_leaves: pendingRows.map(serializeLeave),
    today_snapshot: todaySnapshot,
    weekly_trend: weeklyTrend,
    departments,
  };
}
