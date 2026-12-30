import { query } from '../config/db.js';
import { HttpError } from '../utils/http.js';
import { summarizeAttendance } from '../utils/summary.js';
import {
  countWeekdays,
  eachDay,
  isWeekend,
  monthBounds,
  round1,
  round2,
  todayString,
} from '../utils/dates.js';

export async function buildMonthlyReport({ month, employeeId = null, department = null }) {
  const bounds = monthBounds(month);
  if (!bounds) throw new HttpError(400, 'Invalid month. Use the YYYY-MM format.');

  const today = todayString();
  const conditions = ["u.role = 'employee'", 'u.is_active = 1'];
  const employeeParams = [];
  if (employeeId) {
    conditions.push('u.id = ?');
    employeeParams.push(employeeId);
  }
  if (department) {
    conditions.push('u.department = ?');
    employeeParams.push(department);
  }

  const employees = await query(
    `SELECT u.id, u.employee_code, u.full_name, u.email, u.department, u.designation, u.join_date
     FROM users u
     WHERE ${conditions.join(' AND ')}
     ORDER BY u.full_name ASC`,
    employeeParams,
  );

  let rows = [];
  if (employees.length) {
    const placeholders = employees.map(() => '?').join(', ');
    rows = await query(
      `SELECT a.user_id, a.work_date, a.status,
              CASE
                WHEN a.check_in IS NOT NULL AND a.check_out IS NOT NULL
                THEN TIMESTAMPDIFF(MINUTE, a.check_in, a.check_out)
                ELSE NULL
              END AS worked_minutes
       FROM attendance a
       WHERE a.work_date BETWEEN ? AND ? AND a.user_id IN (${placeholders})
       ORDER BY a.work_date ASC`,
      [bounds.start, bounds.end, ...employees.map((employee) => employee.id)],
    );
  }

  const rowsByUser = new Map(employees.map((employee) => [employee.id, []]));
  for (const row of rows) {
    rowsByUser.get(row.user_id)?.push({
      ...row,
      worked_minutes: row.worked_minutes === null ? null : Number(row.worked_minutes),
    });
  }

  const reportEmployees = employees.map((employee) => {
    const summary = summarizeAttendance(rowsByUser.get(employee.id), {
      periodStart: bounds.start,
      periodEnd: bounds.end,
      joinDate: employee.join_date,
      today,
    });
    return {
      employee: {
        id: employee.id,
        employee_code: employee.employee_code,
        full_name: employee.full_name,
        email: employee.email,
        department: employee.department,
        designation: employee.designation,
        join_date: employee.join_date,
      },
      ...summary,
    };
  });

  const periodEnd = today < bounds.end ? today : bounds.end;
  const dailyTrend = [];
  if (bounds.start <= periodEnd) {
    const statusByUserDay = new Map();
    for (const row of rows) statusByUserDay.set(`${row.user_id}|${row.work_date}`, row.status);

    for (const day of eachDay(bounds.start, periodEnd)) {
      const working = !isWeekend(day);
      let eligible = 0;
      let present = 0;
      let halfDay = 0;
      let onLeave = 0;

      for (const employee of employees) {
        if (employee.join_date > day) continue;
        eligible += 1;
        const status = statusByUserDay.get(`${employee.id}|${day}`);
        if (status === 'present') present += 1;
        else if (status === 'half_day') halfDay += 1;
        else if (status === 'on_leave') onLeave += 1;
      }

      dailyTrend.push({
        date: day,
        present,
        half_day: halfDay,
        on_leave: onLeave,
        absent: working ? Math.max(0, eligible - present - halfDay - onLeave) : 0,
        is_working_day: working,
      });
    }
  }

  const totals = {
    present_days: 0,
    half_days: 0,
    leave_days: 0,
    absent_days: 0,
    total_minutes: 0,
    total_hours: 0,
    avg_attendance_percentage: 0,
  };
  for (const row of reportEmployees) {
    totals.present_days += row.present_days;
    totals.half_days += row.half_days;
    totals.leave_days += row.leave_days;
    totals.absent_days += row.absent_days;
    totals.total_minutes += row.total_minutes;
  }
  totals.total_hours = round2(totals.total_minutes / 60);
  const withWorkingDays = reportEmployees.filter((row) => row.working_days > 0);
  totals.avg_attendance_percentage = withWorkingDays.length
    ? round1(
        withWorkingDays.reduce((sum, row) => sum + row.attendance_percentage, 0) /
          withWorkingDays.length,
      )
    : 0;

  return {
    month,
    from: bounds.start,
    to: bounds.end,
    period_end: periodEnd,
    today,
    generated_at: new Date().toISOString(),
    working_days: bounds.start <= periodEnd ? countWeekdays(bounds.start, periodEnd) : 0,
    employees: reportEmployees,
    daily_trend: dailyTrend,
    totals,
  };
}

function csvCell(value) {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function reportToCsv(report) {
  const headers = [
    'Employee Code',
    'Employee Name',
    'Email',
    'Department',
    'Designation',
    'Join Date',
    'Working Days',
    'Present Days',
    'Half Days',
    'Leave Days',
    'Absent Days',
    'Total Hours',
    'Avg Hours/Day',
    'Attendance %',
  ];
  const lines = [headers.map(csvCell).join(',')];

  for (const row of report.employees) {
    lines.push(
      [
        row.employee.employee_code,
        row.employee.full_name,
        row.employee.email,
        row.employee.department,
        row.employee.designation,
        row.employee.join_date,
        row.working_days,
        row.present_days,
        row.half_days,
        row.leave_days,
        row.absent_days,
        row.total_hours,
        row.avg_hours_per_day,
        row.attendance_percentage,
      ]
        .map(csvCell)
        .join(','),
    );
  }

  lines.push(
    [
      'TOTAL',
      `${report.employees.length} employees`,
      '',
      '',
      '',
      '',
      '',
      report.totals.present_days,
      report.totals.half_days,
      report.totals.leave_days,
      report.totals.absent_days,
      report.totals.total_hours,
      '',
      report.totals.avg_attendance_percentage,
    ]
      .map(csvCell)
      .join(','),
  );

  return `${lines.join('\r\n')}\r\n`;
}
