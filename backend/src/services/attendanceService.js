import { query } from '../config/db.js';
import { HttpError, parseId } from '../utils/http.js';
import { serializeAttendance } from '../utils/serializers.js';
import { summarizeAttendance } from '../utils/summary.js';
import { HALF_DAY_MINUTES, ATTENDANCE_STATUSES, MAX_PAGE_SIZE } from '../utils/constants.js';
import {
  currentMonthString,
  formatDateTimeLocal,
  isDateString,
  isWeekend,
  monthBounds,
  todayString,
} from '../utils/dates.js';

const ATTENDANCE_COLUMNS = `
  a.id, a.user_id, a.work_date, a.check_in, a.check_out, a.status, a.notes,
  CASE
    WHEN a.check_in IS NOT NULL AND a.check_out IS NOT NULL
    THEN TIMESTAMPDIFF(MINUTE, a.check_in, a.check_out)
    ELSE NULL
  END AS worked_minutes
`;

async function findRecordById(id) {
  const [row] = await query(`SELECT ${ATTENDANCE_COLUMNS} FROM attendance a WHERE a.id = ?`, [id]);
  return row ? serializeAttendance(row) : null;
}

export async function getTodayAttendance(userId) {
  const today = todayString();
  const [row] = await query(
    `SELECT ${ATTENDANCE_COLUMNS} FROM attendance a WHERE a.user_id = ? AND a.work_date = ?`,
    [userId, today],
  );
  return {
    date: today,
    now: formatDateTimeLocal(),
    is_working_day: !isWeekend(today),
    record: row ? serializeAttendance(row) : null,
  };
}

export async function checkIn(userId) {
  const today = todayString();
  const now = formatDateTimeLocal();

  const [open] = await query(
    `SELECT id, work_date FROM attendance
     WHERE user_id = ? AND check_in IS NOT NULL AND check_out IS NULL
     ORDER BY check_in DESC LIMIT 1`,
    [userId],
  );
  if (open) {
    throw new HttpError(409, 'You already have an open session. Please check out before checking in again.');
  }

  const [existing] = await query(
    'SELECT id, check_in, status FROM attendance WHERE user_id = ? AND work_date = ?',
    [userId, today],
  );

  let recordId;
  if (existing) {
    if (existing.check_in) throw new HttpError(409, 'You have already checked in today.');
    if (existing.status === 'on_leave') {
      throw new HttpError(409, 'You are on approved leave today, so check-in is disabled.');
    }
    await query("UPDATE attendance SET check_in = ?, status = 'present' WHERE id = ?", [now, existing.id]);
    recordId = existing.id;
  } else {
    const result = await query(
      "INSERT INTO attendance (user_id, work_date, check_in, status) VALUES (?, ?, ?, 'present')",
      [userId, today, now],
    );
    recordId = result.insertId;
  }

  return findRecordById(recordId);
}

export async function checkOut(userId) {
  const [open] = await query(
    `SELECT id, check_in FROM attendance
     WHERE user_id = ? AND check_in IS NOT NULL AND check_out IS NULL
     ORDER BY check_in DESC LIMIT 1`,
    [userId],
  );
  if (!open) throw new HttpError(400, 'You have not checked in yet. Please check in first.');

  const nowDate = new Date();
  const now = formatDateTimeLocal(nowDate);
  const checkInDate = new Date(open.check_in.replace(' ', 'T'));
  const minutes = Math.max(0, Math.floor((nowDate.getTime() - checkInDate.getTime()) / 60000));
  const status = minutes < HALF_DAY_MINUTES ? 'half_day' : 'present';

  await query('UPDATE attendance SET check_out = ?, status = ? WHERE id = ?', [now, status, open.id]);

  return findRecordById(open.id);
}

export async function getMonthlyAttendance(user, rawMonth) {
  const month = typeof rawMonth === 'string' && rawMonth ? rawMonth : currentMonthString();
  const bounds = monthBounds(month);
  if (!bounds) throw new HttpError(400, 'Invalid month. Use the YYYY-MM format.');

  const rows = await query(
    `SELECT ${ATTENDANCE_COLUMNS}
     FROM attendance a
     WHERE a.user_id = ? AND a.work_date BETWEEN ? AND ?
     ORDER BY a.work_date DESC`,
    [user.id, bounds.start, bounds.end],
  );
  const records = rows.map(serializeAttendance);
  const summary = summarizeAttendance(records, {
    periodStart: bounds.start,
    periodEnd: bounds.end,
    joinDate: user.join_date,
    today: todayString(),
  });

  return { month, from: bounds.start, to: bounds.end, today: todayString(), records, summary };
}

export async function listAttendance(rawQuery) {
  const today = todayString();
  const defaultFrom = `${today.slice(0, 7)}-01`;

  const from = rawQuery.from ? String(rawQuery.from) : defaultFrom;
  const to = rawQuery.to ? String(rawQuery.to) : today;
  if (!isDateString(from) || !isDateString(to)) {
    throw new HttpError(400, 'Invalid date filter. Use the YYYY-MM-DD format.');
  }
  if (from > to) throw new HttpError(400, 'The start date must be on or before the end date.');

  let employeeId = null;
  if (rawQuery.employee_id) {
    employeeId = parseId(rawQuery.employee_id);
    if (!employeeId) throw new HttpError(400, 'Invalid employee filter.');
  }

  let status = null;
  if (rawQuery.status) {
    status = String(rawQuery.status);
    if (!ATTENDANCE_STATUSES.includes(status)) throw new HttpError(400, 'Invalid attendance status filter.');
  }

  const page = Math.max(1, Number.parseInt(rawQuery.page, 10) || 1);
  const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, Number.parseInt(rawQuery.limit, 10) || 10));
  const offset = (page - 1) * limit;

  const conditions = ['a.work_date BETWEEN ? AND ?'];
  const params = [from, to];
  if (employeeId) {
    conditions.push('a.user_id = ?');
    params.push(employeeId);
  }
  if (status) {
    conditions.push('a.status = ?');
    params.push(status);
  }
  const where = conditions.join(' AND ');

  const [{ total }] = await query(
    `SELECT COUNT(*) AS total FROM attendance a WHERE ${where}`,
    params,
  );

  const rows = await query(
    `SELECT ${ATTENDANCE_COLUMNS},
            u.employee_code, u.full_name, u.department, u.designation
     FROM attendance a
     JOIN users u ON u.id = a.user_id
     WHERE ${where}
     ORDER BY a.work_date DESC, u.full_name ASC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );

  const records = rows.map((row) => ({
    ...serializeAttendance(row),
    employee: {
      id: row.user_id,
      employee_code: row.employee_code,
      full_name: row.full_name,
      department: row.department,
      designation: row.designation,
    },
  }));

  return {
    records,
    pagination: {
      page,
      limit,
      total: Number(total),
      total_pages: Math.max(1, Math.ceil(Number(total) / limit)),
    },
    filters: { from, to, employee_id: employeeId, status },
  };
}
