import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.DB_NAME = 'attendance_test';
process.env.JWT_SECRET = 'test-jwt-secret';

const { createApp } = await import('../src/app.js');
const { pool, query } = await import('../src/config/db.js');
const {
  addDays,
  countWeekdays,
  eachWeekday,
  formatDateLocal,
  formatDateTimeLocal,
  isWeekend,
  round1,
  todayString,
} = await import('../src/utils/dates.js');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = createApp();

let adminId;
let emp1Id;
let emp2Id;
let adminToken;
let emp1Token;
let emp2Token;

const adminHash = await bcrypt.hash('Admin@123', 4);
const employeeHash = await bcrypt.hash('Employee@123', 4);

function weekdaysForward(startOffset, count) {
  const dates = [];
  let cursor = addDays(todayString(), startOffset);
  while (isWeekend(cursor)) cursor = addDays(cursor, 1);
  while (dates.length < count) {
    if (!isWeekend(cursor)) dates.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return { start: dates[0], end: dates[dates.length - 1] };
}

function weekdaysBackward(endOffset, count) {
  const dates = [];
  let cursor = addDays(todayString(), -endOffset);
  while (isWeekend(cursor)) cursor = addDays(cursor, -1);
  while (dates.length < count) {
    if (!isWeekend(cursor)) dates.unshift(cursor);
    cursor = addDays(cursor, -1);
  }
  return { start: dates[0], end: dates[dates.length - 1] };
}

async function login(email, password) {
  const response = await request(app).post('/api/auth/login').send({ email, password });
  return response;
}

async function applyLeave(token, overrides = {}) {
  const range = weekdaysForward(3, 2);
  const payload = {
    leave_type: 'casual',
    start_date: range.start,
    end_date: range.end,
    reason: 'Testing leave application flow.',
    ...overrides,
  };
  return request(app).post('/api/leaves').set('Authorization', `Bearer ${token}`).send(payload);
}

async function seedBaseline() {
  await query('SET FOREIGN_KEY_CHECKS = 0');
  await query('TRUNCATE TABLE leave_requests');
  await query('TRUNCATE TABLE attendance');
  await query('TRUNCATE TABLE users');
  await query('SET FOREIGN_KEY_CHECKS = 1');

  const admin = await query(
    `INSERT INTO users (employee_code, full_name, email, password_hash, role, department, designation, join_date, is_active)
     VALUES ('ADM-001', 'Admin User', 'admin@test.com', ?, 'admin', 'Management', 'HR Administrator', '2024-01-01', 1)`,
    [adminHash],
  );
  const emp1 = await query(
    `INSERT INTO users (employee_code, full_name, email, password_hash, role, department, designation, join_date, is_active)
     VALUES ('EMP-002', 'Aarav Sharma', 'aarav@test.com', ?, 'employee', 'Engineering', 'Frontend Developer', '2025-01-15', 1)`,
    [employeeHash],
  );
  const emp2 = await query(
    `INSERT INTO users (employee_code, full_name, email, password_hash, role, department, designation, join_date, is_active)
     VALUES ('EMP-003', 'Priya Nair', 'priya@test.com', ?, 'employee', 'Design', 'UI/UX Designer', '2025-01-15', 1)`,
    [employeeHash],
  );
  adminId = admin.insertId;
  emp1Id = emp1.insertId;
  emp2Id = emp2.insertId;

  adminToken = (await login('admin@test.com', 'Admin@123')).body.token;
  emp1Token = (await login('aarav@test.com', 'Employee@123')).body.token;
  emp2Token = (await login('priya@test.com', 'Employee@123')).body.token;
}

before(async () => {
  const schemaPath = path.resolve(__dirname, '../../database/schema.sql');
  const raw = await fs.readFile(schemaPath, 'utf8');
  const cleaned = raw
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');
  const statements = cleaned
    .split(';')
    .map((statement) => statement.trim())
    .filter((statement) => statement && !/^CREATE DATABASE/i.test(statement) && !/^USE\s/i.test(statement));

  await query('SET FOREIGN_KEY_CHECKS = 0');
  await query('DROP TABLE IF EXISTS leave_requests');
  await query('DROP TABLE IF EXISTS attendance');
  await query('DROP TABLE IF EXISTS users');
  await query('SET FOREIGN_KEY_CHECKS = 1');
  for (const statement of statements) await query(statement);
});

beforeEach(async () => {
  await seedBaseline();
});

after(async () => {
  await pool.end();
});

test('health check responds with database connected', async () => {
  const response = await request(app).get('/api/health');
  assert.equal(response.status, 200);
  assert.equal(response.body.status, 'ok');
  assert.equal(response.body.database, 'connected');
});

test('auth: login rejects invalid credentials and unknown email', async () => {
  const wrong = await login('aarav@test.com', 'wrong-password');
  assert.equal(wrong.status, 401);
  assert.match(wrong.body.message, /Invalid email or password/i);

  const unknown = await login('nobody@test.com', 'Employee@123');
  assert.equal(unknown.status, 401);
});

test('auth: login returns token and safe user payload', async () => {
  const response = await login('aarav@test.com', 'Employee@123');
  assert.equal(response.status, 200);
  assert.ok(response.body.token);
  assert.equal(response.body.user.role, 'employee');
  assert.equal(response.body.user.full_name, 'Aarav Sharma');
  assert.equal(response.body.user.password_hash, undefined);
  assert.equal(response.body.user.is_active, true);

  const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${response.body.token}`);
  assert.equal(me.status, 200);
  assert.equal(me.body.user.email, 'aarav@test.com');
});

test('auth: protected routes reject missing token and employee cannot access admin routes', async () => {
  const noToken = await request(app).get('/api/attendance/today');
  assert.equal(noToken.status, 401);

  const forbidden = await request(app).get('/api/admin/dashboard').set('Authorization', `Bearer ${emp1Token}`);
  assert.equal(forbidden.status, 403);
  assert.match(forbidden.body.message, /Admin access required/i);

  const adminOk = await request(app).get('/api/admin/dashboard').set('Authorization', `Bearer ${adminToken}`);
  assert.equal(adminOk.status, 200);
});

test('unknown routes return 404 JSON', async () => {
  const response = await request(app).get('/api/does-not-exist');
  assert.equal(response.status, 404);
  assert.match(response.body.message, /Route not found/i);
});

test('attendance: checkout before check-in is rejected', async () => {
  const response = await request(app)
    .post('/api/attendance/check-out')
    .set('Authorization', `Bearer ${emp1Token}`);
  assert.equal(response.status, 400);
  assert.match(response.body.message, /not checked in/i);
});

test('attendance: check-in, duplicate block, checkout and today view', async () => {
  const before = await request(app).get('/api/attendance/today').set('Authorization', `Bearer ${emp1Token}`);
  assert.equal(before.status, 200);
  assert.equal(before.body.record, null);

  const checkIn = await request(app).post('/api/attendance/check-in').set('Authorization', `Bearer ${emp1Token}`);
  assert.equal(checkIn.status, 201);
  assert.equal(checkIn.body.record.status, 'present');
  assert.ok(checkIn.body.record.check_in);
  assert.equal(checkIn.body.record.check_out, null);
  assert.equal(checkIn.body.record.worked_minutes, null);

  const duplicate = await request(app).post('/api/attendance/check-in').set('Authorization', `Bearer ${emp1Token}`);
  assert.equal(duplicate.status, 409);

  const checkOut = await request(app).post('/api/attendance/check-out').set('Authorization', `Bearer ${emp1Token}`);
  assert.equal(checkOut.status, 200);
  assert.ok(checkOut.body.record.check_out);
  assert.ok(checkOut.body.record.worked_minutes >= 0);
  assert.equal(checkOut.body.record.status, 'half_day');

  const secondCheckout = await request(app).post('/api/attendance/check-out').set('Authorization', `Bearer ${emp1Token}`);
  assert.equal(secondCheckout.status, 400);

  const today = await request(app).get('/api/attendance/today').set('Authorization', `Bearer ${emp1Token}`);
  assert.equal(today.status, 200);
  assert.ok(today.body.record.check_in);
  assert.ok(today.body.record.check_out);
});

test('attendance: full day checkout after 8 hours is marked present and counted in summary', async () => {
  const checkIn = await request(app).post('/api/attendance/check-in').set('Authorization', `Bearer ${emp1Token}`);
  assert.equal(checkIn.status, 201);

  const eightHoursAgo = new Date(Date.now() - 8 * 60 * 60 * 1000);
  await query('UPDATE attendance SET check_in = ? WHERE id = ?', [
    formatDateTimeLocal(eightHoursAgo),
    checkIn.body.record.id,
  ]);

  const checkOut = await request(app).post('/api/attendance/check-out').set('Authorization', `Bearer ${emp1Token}`);
  assert.equal(checkOut.status, 200);
  assert.equal(checkOut.body.record.status, 'present');
  assert.ok(checkOut.body.record.worked_minutes >= 479);
  assert.ok(checkOut.body.record.worked_minutes <= 481);

  const today = todayString();
  const month = today.slice(0, 7);
  const mine = await request(app)
    .get(`/api/attendance/me?month=${month}`)
    .set('Authorization', `Bearer ${emp1Token}`);
  assert.equal(mine.status, 200);
  assert.equal(mine.body.records.length, 1);

  const { summary } = mine.body;
  const todayIsWorking = !isWeekend(today);
  const expectedWorkingDays = countWeekdays(`${month}-01`, today);
  assert.equal(summary.working_days, expectedWorkingDays);
  assert.equal(summary.present_days, todayIsWorking ? 1 : 0);
  assert.equal(summary.half_days, 0);
  assert.equal(summary.total_hours, 8);
  assert.equal(summary.avg_hours_per_day, 8);
  assert.equal(
    summary.attendance_percentage,
    todayIsWorking && expectedWorkingDays > 0 ? round1((1 / expectedWorkingDays) * 100) : 0,
  );
});

test('leaves: validation rejects bad dates, weekend-only ranges and short reasons', async () => {
  const yesterday = addDays(todayString(), -1);
  const past = await applyLeave(emp1Token, { start_date: yesterday, end_date: yesterday, reason: 'Past date request' });
  assert.equal(past.status, 400);
  assert.match(past.body.message, /today or a future date/i);

  const range = weekdaysForward(4, 2);
  const reversed = await applyLeave(emp1Token, { start_date: range.end, end_date: range.start });
  assert.equal(reversed.status, 400);
  assert.match(reversed.body.message, /end date must be on or after/i);

  let saturday = addDays(todayString(), 1);
  while (new Date(`${saturday}T00:00:00`).getDay() !== 6) saturday = addDays(saturday, 1);
  const sunday = addDays(saturday, 1);
  const weekend = await applyLeave(emp1Token, { start_date: saturday, end_date: sunday, reason: 'Weekend only leave' });
  assert.equal(weekend.status, 400);
  assert.match(weekend.body.message, /no working days/i);

  const shortReason = await applyLeave(emp1Token, { reason: 'x' });
  assert.equal(shortReason.status, 400);

  const badType = await applyLeave(emp1Token, { leave_type: 'vacation' });
  assert.equal(badType.status, 400);

  const badDate = await applyLeave(emp1Token, { start_date: '2026-02-30', end_date: '2026-03-02' });
  assert.equal(badDate.status, 400);
});

test('leaves: apply, overlap block, list, cancel and double-processing guard', async () => {
  const range = weekdaysForward(3, 3);
  const applied = await applyLeave(emp1Token, {
    leave_type: 'casual',
    start_date: range.start,
    end_date: range.end,
    reason: 'Family event out of town.',
  });
  assert.equal(applied.status, 201);
  assert.equal(applied.body.leave.status, 'pending');
  assert.equal(applied.body.leave.total_days, countWeekdays(range.start, range.end));

  const overlap = await applyLeave(emp1Token, {
    start_date: range.start,
    end_date: range.start,
    reason: 'Overlapping request should fail.',
  });
  assert.equal(overlap.status, 409);
  assert.match(overlap.body.message, /overlaps/i);

  const list = await request(app).get('/api/leaves/me').set('Authorization', `Bearer ${emp1Token}`);
  assert.equal(list.status, 200);
  assert.equal(list.body.leaves.length, 1);
  assert.equal(list.body.counts.pending, 1);

  const otherEmployeeCancel = await request(app)
    .patch(`/api/leaves/${applied.body.leave.id}/cancel`)
    .set('Authorization', `Bearer ${emp2Token}`);
  assert.equal(otherEmployeeCancel.status, 404);

  const cancelled = await request(app)
    .patch(`/api/leaves/${applied.body.leave.id}/cancel`)
    .set('Authorization', `Bearer ${emp1Token}`);
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.body.leave.status, 'cancelled');

  const approveCancelled = await request(app)
    .patch(`/api/leaves/${applied.body.leave.id}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'approved' });
  assert.equal(approveCancelled.status, 409);
});

test('leaves: admin approve marks weekdays as on_leave and blocks repeat decisions', async () => {
  const range = weekdaysForward(5, 2);
  const applied = await applyLeave(emp1Token, {
    leave_type: 'earned',
    start_date: range.start,
    end_date: range.end,
    reason: 'Planned vacation with family.',
  });
  assert.equal(applied.status, 201);
  const leaveId = applied.body.leave.id;

  const employeeAttempt = await request(app)
    .patch(`/api/leaves/${leaveId}/status`)
    .set('Authorization', `Bearer ${emp1Token}`)
    .send({ status: 'approved' });
  assert.equal(employeeAttempt.status, 403);

  const invalidStatus = await request(app)
    .patch(`/api/leaves/${leaveId}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'pending' });
  assert.equal(invalidStatus.status, 400);

  const approved = await request(app)
    .patch(`/api/leaves/${leaveId}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'approved', admin_comment: 'Approved, enjoy!' });
  assert.equal(approved.status, 200);
  assert.equal(approved.body.leave.status, 'approved');
  assert.equal(approved.body.leave.admin_comment, 'Approved, enjoy!');
  assert.equal(approved.body.leave.reviewed_by, adminId);
  assert.ok(approved.body.leave.reviewed_at);
  assert.equal(approved.body.leave.reviewer_name, 'Admin User');

  const rows = await query(
    'SELECT work_date, status, check_in FROM attendance WHERE user_id = ? AND work_date BETWEEN ? AND ? ORDER BY work_date',
    [emp1Id, range.start, range.end],
  );
  const expectedDays = eachWeekday(range.start, range.end);
  assert.equal(rows.length, expectedDays.length);
  for (const row of rows) {
    assert.equal(row.status, 'on_leave');
    assert.equal(row.check_in, null);
  }

  const again = await request(app)
    .patch(`/api/leaves/${leaveId}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'rejected' });
  assert.equal(again.status, 409);

  const newOverlap = await applyLeave(emp1Token, {
    start_date: range.start,
    end_date: range.end,
    reason: 'Approved leave should also block overlap.',
  });
  assert.equal(newOverlap.status, 409);
});

test('leaves: admin rejection stores comment and does not mark attendance', async () => {
  const range = weekdaysForward(6, 1);
  const applied = await applyLeave(emp1Token, {
    leave_type: 'sick',
    start_date: range.start,
    end_date: range.end,
    reason: 'Not feeling well today.',
  });
  assert.equal(applied.status, 201);

  const rejected = await request(app)
    .patch(`/api/leaves/${applied.body.leave.id}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'rejected', admin_comment: 'Please attach a medical certificate.' });
  assert.equal(rejected.status, 200);
  assert.equal(rejected.body.leave.status, 'rejected');
  assert.equal(rejected.body.leave.admin_comment, 'Please attach a medical certificate.');

  const rows = await query(
    'SELECT id FROM attendance WHERE user_id = ? AND work_date BETWEEN ? AND ?',
    [emp1Id, range.start, range.end],
  );
  assert.equal(rows.length, 0);
});

test('leaves: approving leave for today blocks check-in (weekdays only)', async () => {
  if (isWeekend(todayString())) return;
  const today = todayString();
  const applied = await applyLeave(emp1Token, {
    leave_type: 'casual',
    start_date: today,
    end_date: today,
    reason: 'Personal errand today.',
  });
  assert.equal(applied.status, 201);

  const approved = await request(app)
    .patch(`/api/leaves/${applied.body.leave.id}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'approved' });
  assert.equal(approved.status, 200);

  const checkIn = await request(app).post('/api/attendance/check-in').set('Authorization', `Bearer ${emp1Token}`);
  assert.equal(checkIn.status, 409);
  assert.match(checkIn.body.message, /approved leave/i);

  const todayRecord = await request(app).get('/api/attendance/today').set('Authorization', `Bearer ${emp1Token}`);
  assert.equal(todayRecord.body.record.status, 'on_leave');

  const mine = await request(app)
    .get(`/api/attendance/me?month=${today.slice(0, 7)}`)
    .set('Authorization', `Bearer ${emp1Token}`);
  assert.equal(mine.body.summary.leave_days, 1);
  assert.equal(mine.body.summary.present_days, 0);
  assert.equal(mine.body.summary.attendance_percentage, 0);
});

test('leaves: admin list supports status, type, employee and date filters', async () => {
  const first = weekdaysForward(3, 2);
  const second = weekdaysForward(9, 1);
  const a = await applyLeave(emp1Token, {
    leave_type: 'casual',
    start_date: first.start,
    end_date: first.end,
    reason: 'Casual leave for personal work.',
  });
  const b = await applyLeave(emp2Token, {
    leave_type: 'sick',
    start_date: second.start,
    end_date: second.end,
    reason: 'Doctor appointment and rest.',
  });
  assert.equal(a.status, 201);
  assert.equal(b.status, 201);

  await request(app)
    .patch(`/api/leaves/${a.body.leave.id}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'approved' });

  const all = await request(app).get('/api/leaves').set('Authorization', `Bearer ${adminToken}`);
  assert.equal(all.status, 200);
  assert.equal(all.body.leaves.length, 2);
  assert.equal(all.body.counts.pending, 1);
  assert.equal(all.body.counts.approved, 1);
  assert.equal(all.body.leaves[0].status, 'pending');

  const pending = await request(app).get('/api/leaves?status=pending').set('Authorization', `Bearer ${adminToken}`);
  assert.equal(pending.body.leaves.length, 1);
  assert.equal(pending.body.leaves[0].user_id, emp2Id);
  assert.equal(pending.body.leaves[0].employee.full_name, 'Priya Nair');

  const byEmployee = await request(app)
    .get(`/api/leaves?employee_id=${emp1Id}`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(byEmployee.body.leaves.length, 1);

  const byType = await request(app).get('/api/leaves?leave_type=sick').set('Authorization', `Bearer ${adminToken}`);
  assert.equal(byType.body.leaves.length, 1);

  const byDate = await request(app)
    .get(`/api/leaves?from=${first.start}&to=${first.start}`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(byDate.body.leaves.length, 1);
  assert.equal(byDate.body.leaves[0].id, a.body.leave.id);
});

test('admin employees: create, duplicate email, list/search, deactivate and reactivate', async () => {
  const created = await request(app)
    .post('/api/admin/employees')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      full_name: 'Neha Gupta',
      email: 'neha@test.com',
      password: 'Welcome@123',
      department: 'Marketing',
      designation: 'Content Strategist',
      phone: '+91 90000 00000',
      join_date: todayString(),
    });
  assert.equal(created.status, 201);
  assert.equal(created.body.employee.employee_code, 'EMP-004');
  assert.equal(created.body.employee.role, 'employee');

  const duplicate = await request(app)
    .post('/api/admin/employees')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      full_name: 'Duplicate User',
      email: 'neha@test.com',
      password: 'Welcome@123',
      department: 'Marketing',
      designation: 'Designer',
    });
  assert.equal(duplicate.status, 409);

  const badEmail = await request(app)
    .post('/api/admin/employees')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ full_name: 'Bad Email', email: 'not-an-email', password: 'Welcome@123', department: 'X', designation: 'Y' });
  assert.equal(badEmail.status, 400);

  const list = await request(app).get('/api/admin/employees?search=neha').set('Authorization', `Bearer ${adminToken}`);
  assert.equal(list.status, 200);
  assert.equal(list.body.employees.length, 1);

  const newLogin = await login('neha@test.com', 'Welcome@123');
  assert.equal(newLogin.status, 200);

  const deactivated = await request(app)
    .patch(`/api/admin/employees/${created.body.employee.id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ is_active: false });
  assert.equal(deactivated.status, 200);
  assert.equal(deactivated.body.employee.is_active, false);

  const blockedLogin = await login('neha@test.com', 'Welcome@123');
  assert.equal(blockedLogin.status, 403);

  const blockedToken = await request(app)
    .get('/api/auth/me')
    .set('Authorization', `Bearer ${newLogin.body.token}`);
  assert.equal(blockedToken.status, 403);

  const reactivated = await request(app)
    .patch(`/api/admin/employees/${created.body.employee.id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ is_active: true, designation: 'Senior Content Strategist' });
  assert.equal(reactivated.status, 200);
  assert.equal(reactivated.body.employee.is_active, true);
  assert.equal(reactivated.body.employee.designation, 'Senior Content Strategist');
});

test('reports: monthly report computes working days, attendance % and totals', async () => {
  const month = '2025-06';
  const start = `${month}-01`;
  const end = `${month}-30`;
  const weekdays = eachWeekday('2025-06-01', '2025-06-30');
  assert.equal(weekdays.length, 21);

  const presentDays = weekdays.slice(0, 10);
  const halfDays = weekdays.slice(10, 12);
  const leaveDays = weekdays.slice(12, 13);

  for (const day of presentDays) {
    await query(
      "INSERT INTO attendance (user_id, work_date, check_in, check_out, status) VALUES (?, ?, ?, ?, 'present')",
      [emp1Id, day, `${day} 09:00:00`, `${day} 17:00:00`],
    );
  }
  for (const day of halfDays) {
    await query(
      "INSERT INTO attendance (user_id, work_date, check_in, check_out, status) VALUES (?, ?, ?, ?, 'half_day')",
      [emp1Id, day, `${day} 09:00:00`, `${day} 13:00:00`],
    );
  }
  for (const day of leaveDays) {
    await query(
      "INSERT INTO attendance (user_id, work_date, check_in, check_out, status) VALUES (?, ?, NULL, NULL, 'on_leave')",
      [emp1Id, day],
    );
  }

  const report = await request(app)
    .get(`/api/admin/reports/monthly?month=${month}`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(report.status, 200);
  assert.equal(report.body.month, month);
  assert.equal(report.body.working_days, 21);
  assert.equal(report.body.employees.length, 2);
  assert.equal(report.body.daily_trend.length, 30);

  const aarav = report.body.employees.find((row) => row.employee.id === emp1Id);
  assert.equal(aarav.working_days, 21);
  assert.equal(aarav.present_days, 10);
  assert.equal(aarav.half_days, 2);
  assert.equal(aarav.leave_days, 1);
  assert.equal(aarav.absent_days, 8);
  assert.equal(aarav.total_hours, 88);
  assert.equal(aarav.avg_hours_per_day, 7.33);
  assert.equal(aarav.attendance_percentage, 52.4);

  const priya = report.body.employees.find((row) => row.employee.id === emp2Id);
  assert.equal(priya.present_days, 0);
  assert.equal(priya.absent_days, 21);
  assert.equal(priya.attendance_percentage, 0);

  assert.equal(report.body.totals.present_days, 10);
  assert.equal(report.body.totals.total_hours, 88);
  assert.equal(report.body.totals.avg_attendance_percentage, 26.2);

  const filtered = await request(app)
    .get(`/api/admin/reports/monthly?month=${month}&employee_id=${emp1Id}`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(filtered.status, 200);
  assert.equal(filtered.body.employees.length, 1);
  assert.equal(filtered.body.employees[0].employee.id, emp1Id);

  const byDepartment = await request(app)
    .get(`/api/admin/reports/monthly?month=${month}&department=Design`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(byDepartment.body.employees.length, 1);
  assert.equal(byDepartment.body.employees[0].employee.id, emp2Id);

  const invalid = await request(app)
    .get('/api/admin/reports/monthly?month=2025-13')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(invalid.status, 400);

  const employeeForbidden = await request(app)
    .get(`/api/admin/reports/monthly?month=${month}`)
    .set('Authorization', `Bearer ${emp1Token}`);
  assert.equal(employeeForbidden.status, 403);

  const june2 = report.body.daily_trend.find((day) => day.date === '2025-06-02');
  assert.equal(june2.present, 1);
  assert.equal(june2.absent, 1);
  assert.equal(june2.is_working_day, true);
});

test('reports: monthly CSV export returns attachment with summary rows', async () => {
  const month = '2025-06';
  await query(
    "INSERT INTO attendance (user_id, work_date, check_in, check_out, status) VALUES (?, '2025-06-02', '2025-06-02 09:00:00', '2025-06-02 17:00:00', 'present')",
    [emp1Id],
  );

  const response = await request(app)
    .get(`/api/admin/reports/monthly/export?month=${month}`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(response.status, 200);
  assert.match(response.headers['content-type'], /text\/csv/);
  assert.match(response.headers['content-disposition'], /attachment; filename="attendance-report-2025-06\.csv"/);
  assert.match(response.text, /"Employee Code","Employee Name"/);
  assert.match(response.text, /"Aarav Sharma"/);
  assert.match(response.text, /"Priya Nair"/);
  assert.match(response.text, /"TOTAL"/);
  assert.match(response.text, /"EMP-002"/);
});

test('admin attendance log: date-wise, employee and status filters with pagination', async () => {
  const days = ['2025-06-02', '2025-06-03', '2025-06-04', '2025-06-05'];
  await query(
    "INSERT INTO attendance (user_id, work_date, check_in, check_out, status) VALUES (?, ?, ?, ?, 'present'), (?, ?, ?, ?, 'half_day')",
    [emp1Id, days[0], `${days[0]} 09:00:00`, `${days[0]} 17:00:00`, emp1Id, days[1], `${days[1]} 09:00:00`, `${days[1]} 13:00:00`],
  );
  await query(
    "INSERT INTO attendance (user_id, work_date, check_in, check_out, status) VALUES (?, ?, ?, ?, 'present')",
    [emp2Id, days[0], `${days[0]} 09:10:00`, `${days[0]} 18:00:00`],
  );

  const range = await request(app)
    .get(`/api/attendance?from=${days[0]}&to=${days[1]}`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(range.status, 200);
  assert.equal(range.body.pagination.total, 3);
  assert.equal(range.body.records.length, 3);
  assert.ok(range.body.records.every((record) => record.work_date >= days[0] && record.work_date <= days[1]));

  const singleDay = await request(app)
    .get(`/api/attendance?from=${days[2]}&to=${days[3]}`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(singleDay.body.pagination.total, 0);

  const byEmployee = await request(app)
    .get(`/api/attendance?from=${days[0]}&to=${days[0]}&employee_id=${emp2Id}`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(byEmployee.body.pagination.total, 1);
  assert.equal(byEmployee.body.records[0].employee.full_name, 'Priya Nair');

  const byStatus = await request(app)
    .get(`/api/attendance?from=${days[0]}&to=${days[1]}&status=half_day`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(byStatus.body.pagination.total, 1);
  assert.equal(byStatus.body.records[0].worked_minutes, 240);

  const page1 = await request(app)
    .get(`/api/attendance?from=${days[0]}&to=${days[1]}&limit=2&page=1`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(page1.body.records.length, 2);
  assert.equal(page1.body.pagination.total_pages, 2);
  const page2 = await request(app)
    .get(`/api/attendance?from=${days[0]}&to=${days[1]}&limit=2&page=2`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(page2.body.records.length, 1);

  const badRange = await request(app)
    .get(`/api/attendance?from=${days[3]}&to=${days[0]}`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(badRange.status, 400);

  const badDate = await request(app)
    .get('/api/attendance?from=oops&to=2025-06-02')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(badDate.status, 400);

  const employeeForbidden = await request(app)
    .get('/api/attendance')
    .set('Authorization', `Bearer ${emp1Token}`);
  assert.equal(employeeForbidden.status, 403);
});

test('admin dashboard: summary counters, pending queue, snapshot and trend', async () => {
  const applied = await applyLeave(emp1Token, {
    start_date: weekdaysForward(4, 1).start,
    end_date: weekdaysForward(4, 1).end,
    reason: 'Dashboard pending leave test.',
  });
  assert.equal(applied.status, 201);

  await request(app).post('/api/attendance/check-in').set('Authorization', `Bearer ${emp2Token}`);

  const dashboard = await request(app).get('/api/admin/dashboard').set('Authorization', `Bearer ${adminToken}`);
  assert.equal(dashboard.status, 200);
  assert.equal(dashboard.body.summary.total_employees, 2);
  assert.equal(dashboard.body.summary.pending_leaves, 1);
  assert.equal(dashboard.body.pending_leaves.length, 1);
  assert.equal(dashboard.body.pending_leaves[0].employee.full_name, 'Aarav Sharma');
  assert.equal(dashboard.body.weekly_trend.length, 7);
  assert.ok(Array.isArray(dashboard.body.departments));
  assert.equal(dashboard.body.departments.length, 2);

  const today = todayString();
  assert.equal(dashboard.body.today, today);
  const workingDay = !isWeekend(today);
  assert.equal(dashboard.body.summary.present_today, 1);
  assert.equal(dashboard.body.summary.on_leave_today, 0);
  assert.equal(dashboard.body.summary.absent_today, workingDay ? 1 : 0);

  const snapshot = dashboard.body.today_snapshot;
  const priya = snapshot.find((row) => row.employee.id === emp2Id);
  assert.equal(priya.day_status, 'present');
  assert.ok(priya.attendance.check_in);
  const aarav = snapshot.find((row) => row.employee.id === emp1Id);
  assert.equal(aarav.day_status, workingDay ? 'absent' : 'weekend');
});

test('error handling: malformed JSON returns 400', async () => {
  const response = await request(app)
    .post('/api/auth/login')
    .set('Content-Type', 'application/json')
    .send('{"email": ');
  assert.equal(response.status, 400);
  assert.match(response.body.message, /Invalid JSON body/i);
});
