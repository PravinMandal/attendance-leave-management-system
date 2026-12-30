import { query, withTransaction } from '../config/db.js';
import { HttpError, parseId } from '../utils/http.js';
import { serializeLeave } from '../utils/serializers.js';
import { LEAVE_TYPES, LEAVE_STATUSES } from '../utils/constants.js';
import {
  countWeekdays,
  eachWeekday,
  formatDateTimeLocal,
  isDateString,
  todayString,
} from '../utils/dates.js';

const LEAVE_COLUMNS = `
  l.id, l.user_id, l.leave_type, l.start_date, l.end_date, l.total_days, l.reason,
  l.status, l.admin_comment, l.reviewed_by, l.reviewed_at, l.created_at
`;

const LEAVE_WITH_EMPLOYEE = `
  SELECT ${LEAVE_COLUMNS},
         u.full_name AS employee_name, u.employee_code, u.email AS employee_email,
         u.department, u.designation, r.full_name AS reviewer_name
  FROM leave_requests l
  JOIN users u ON u.id = l.user_id
  LEFT JOIN users r ON r.id = l.reviewed_by
`;

async function findLeaveForEmployee(id, userId) {
  const [row] = await query(
    `SELECT ${LEAVE_COLUMNS} FROM leave_requests l WHERE l.id = ? AND l.user_id = ?`,
    [id, userId],
  );
  return row ? serializeLeave(row) : null;
}

async function findLeaveWithEmployee(id) {
  const [row] = await query(`${LEAVE_WITH_EMPLOYEE} WHERE l.id = ?`, [id]);
  return row ? serializeLeave(row) : null;
}

async function countLeavesByStatus() {
  const countRows = await query('SELECT status, COUNT(*) AS total FROM leave_requests GROUP BY status');
  const counts = { pending: 0, approved: 0, rejected: 0, cancelled: 0 };
  for (const row of countRows) counts[row.status] = Number(row.total);
  return counts;
}

export async function applyLeave(userId, body) {
  const leaveType = String(body.leave_type || '').trim().toLowerCase();
  const startDate = String(body.start_date || '');
  const endDate = String(body.end_date || '');
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';

  if (!LEAVE_TYPES.includes(leaveType)) {
    throw new HttpError(400, 'Please select a valid leave type (casual, sick, earned or unpaid).');
  }
  if (!isDateString(startDate) || !isDateString(endDate)) {
    throw new HttpError(400, 'Please provide valid start and end dates (YYYY-MM-DD).');
  }
  if (startDate > endDate) throw new HttpError(400, 'The end date must be on or after the start date.');

  const today = todayString();
  if (startDate < today) throw new HttpError(400, 'Leave can only be applied for today or a future date.');

  const totalDays = countWeekdays(startDate, endDate);
  if (totalDays === 0) {
    throw new HttpError(400, 'The selected range contains no working days (Mon-Fri).');
  }
  if (reason.length < 5) throw new HttpError(400, 'Please provide a reason of at least 5 characters.');
  if (reason.length > 500) throw new HttpError(400, 'Reason must be 500 characters or fewer.');

  const overlapping = await query(
    `SELECT id, start_date, end_date, status FROM leave_requests
     WHERE user_id = ? AND status IN ('pending', 'approved')
       AND start_date <= ? AND end_date >= ?
     LIMIT 1`,
    [userId, endDate, startDate],
  );
  if (overlapping.length) {
    throw new HttpError(
      409,
      `You already have a ${overlapping[0].status} leave request (${overlapping[0].start_date} to ${overlapping[0].end_date}) that overlaps these dates.`,
    );
  }

  const result = await query(
    `INSERT INTO leave_requests (user_id, leave_type, start_date, end_date, total_days, reason, status)
     VALUES (?, ?, ?, ?, ?, ?, 'pending')`,
    [userId, leaveType, startDate, endDate, totalDays, reason],
  );

  return findLeaveForEmployee(result.insertId, userId);
}

export async function getLeavesForEmployee(userId) {
  const rows = await query(
    `${LEAVE_WITH_EMPLOYEE} WHERE l.user_id = ? ORDER BY l.created_at DESC, l.id DESC`,
    [userId],
  );
  const leaves = rows.map(serializeLeave);
  const counts = { pending: 0, approved: 0, rejected: 0, cancelled: 0 };
  for (const leave of leaves) counts[leave.status] += 1;
  return { leaves, counts };
}

export async function cancelLeave(userId, rawId) {
  const id = parseId(rawId);
  if (!id) throw new HttpError(400, 'Invalid leave request id.');

  const [leave] = await query(
    'SELECT id, status FROM leave_requests WHERE id = ? AND user_id = ?',
    [id, userId],
  );
  if (!leave) throw new HttpError(404, 'Leave request not found.');
  if (leave.status !== 'pending') {
    throw new HttpError(409, `Only pending requests can be cancelled. This request is ${leave.status}.`);
  }

  await query("UPDATE leave_requests SET status = 'cancelled' WHERE id = ?", [id]);
  return findLeaveForEmployee(id, userId);
}

export async function listLeaves(rawQuery) {
  const conditions = [];
  const params = [];

  if (rawQuery.status) {
    const status = String(rawQuery.status);
    if (!LEAVE_STATUSES.includes(status)) throw new HttpError(400, 'Invalid leave status filter.');
    conditions.push('l.status = ?');
    params.push(status);
  }
  if (rawQuery.leave_type) {
    const leaveType = String(rawQuery.leave_type);
    if (!LEAVE_TYPES.includes(leaveType)) throw new HttpError(400, 'Invalid leave type filter.');
    conditions.push('l.leave_type = ?');
    params.push(leaveType);
  }
  if (rawQuery.employee_id) {
    const employeeId = parseId(rawQuery.employee_id);
    if (!employeeId) throw new HttpError(400, 'Invalid employee filter.');
    conditions.push('l.user_id = ?');
    params.push(employeeId);
  }

  const from = rawQuery.from ? String(rawQuery.from) : '';
  const to = rawQuery.to ? String(rawQuery.to) : '';
  if (from && !isDateString(from)) throw new HttpError(400, 'Invalid "from" date. Use YYYY-MM-DD.');
  if (to && !isDateString(to)) throw new HttpError(400, 'Invalid "to" date. Use YYYY-MM-DD.');
  if (from && to && from > to) throw new HttpError(400, 'The start date must be on or before the end date.');
  if (from) {
    conditions.push('l.end_date >= ?');
    params.push(from);
  }
  if (to) {
    conditions.push('l.start_date <= ?');
    params.push(to);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await query(
    `${LEAVE_WITH_EMPLOYEE} ${where}
     ORDER BY FIELD(l.status, 'pending', 'approved', 'rejected', 'cancelled'), l.created_at DESC, l.id DESC`,
    params,
  );

  return { leaves: rows.map(serializeLeave), counts: await countLeavesByStatus() };
}

export async function reviewLeave(adminId, rawId, body) {
  const id = parseId(rawId);
  if (!id) throw new HttpError(400, 'Invalid leave request id.');

  const status = String(body.status || '').toLowerCase();
  if (!['approved', 'rejected'].includes(status)) {
    throw new HttpError(400, 'Status must be either "approved" or "rejected".');
  }
  const rawComment = body.admin_comment;
  const comment = typeof rawComment === 'string' && rawComment.trim() ? rawComment.trim() : null;
  if (comment && comment.length > 500) throw new HttpError(400, 'Comment must be 500 characters or fewer.');

  await withTransaction(async (connection) => {
    const [rows] = await connection.query('SELECT * FROM leave_requests WHERE id = ? FOR UPDATE', [id]);
    if (!rows.length) throw new HttpError(404, 'Leave request not found.');
    const leave = rows[0];
    if (leave.status !== 'pending') {
      throw new HttpError(409, `This leave request has already been ${leave.status}.`);
    }

    await connection.query(
      `UPDATE leave_requests
       SET status = ?, admin_comment = ?, reviewed_by = ?, reviewed_at = ?
       WHERE id = ?`,
      [status, comment, adminId, formatDateTimeLocal(), id],
    );

    if (status === 'approved') {
      for (const day of eachWeekday(leave.start_date, leave.end_date)) {
        await connection.query(
          "INSERT IGNORE INTO attendance (user_id, work_date, status, notes) VALUES (?, ?, 'on_leave', 'Approved leave')",
          [leave.user_id, day],
        );
      }
    }
  });

  return findLeaveWithEmployee(id);
}
