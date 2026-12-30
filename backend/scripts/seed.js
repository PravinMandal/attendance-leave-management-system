import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { pool, query } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import {
  addDays,
  countWeekdays,
  eachWeekday,
  formatDateTimeLocal,
  isWeekend,
  monthBounds,
  todayString,
} from '../src/utils/dates.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pad = (value) => String(value).padStart(2, '0');

async function ensureSchema() {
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

  for (const statement of statements) {
    await query(statement);
  }
}

async function resetTables() {
  await query('SET FOREIGN_KEY_CHECKS = 0');
  await query('TRUNCATE TABLE leave_requests');
  await query('TRUNCATE TABLE attendance');
  await query('TRUNCATE TABLE users');
  await query('SET FOREIGN_KEY_CHECKS = 1');
}

function shiftMonth(month, delta) {
  const [y, m] = month.split('-').map(Number);
  const date = new Date(y, m - 1 + delta, 1);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

function nextWeekdayOnOrAfter(dateString) {
  let cursor = dateString;
  while (isWeekend(cursor)) cursor = addDays(cursor, 1);
  return cursor;
}

function prevWeekdayOnOrBefore(dateString) {
  let cursor = dateString;
  while (isWeekend(cursor)) cursor = addDays(cursor, -1);
  return cursor;
}

function weekdaysForward(startOffset, count) {
  const dates = [];
  let cursor = nextWeekdayOnOrAfter(addDays(todayString(), startOffset));
  while (dates.length < count) {
    if (!isWeekend(cursor)) dates.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return { start: dates[0], end: dates[dates.length - 1] };
}

function weekdaysBackward(endOffset, count) {
  const dates = [];
  let cursor = prevWeekdayOnOrBefore(addDays(todayString(), -endOffset));
  while (dates.length < count) {
    if (!isWeekend(cursor)) dates.unshift(cursor);
    cursor = addDays(cursor, -1);
  }
  return { start: dates[0], end: dates[dates.length - 1] };
}

function pseudo(employeeIndex, dateString) {
  let hash = 2166136261 ^ (employeeIndex * 7919);
  for (let i = 0; i < dateString.length; i += 1) {
    hash ^= dateString.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash % 100);
}

function dateTimeAt(dateString, minutesFromMidnight) {
  const hours = Math.floor(minutesFromMidnight / 60);
  const minutes = minutesFromMidnight % 60;
  return `${dateString} ${pad(hours)}:${pad(minutes)}:00`;
}

function reviewedAt(dateString) {
  return `${dateString} 11:30:00`;
}

async function main() {
  console.log(`Seeding database "${env.db.name}"...`);
  await ensureSchema();
  await resetTables();

  const today = todayString();
  const now = new Date();

  const adminHash = await bcrypt.hash('Admin@123', 10);
  const employeeHash = await bcrypt.hash('Employee@123', 10);

  const adminResult = await query(
    `INSERT INTO users (employee_code, full_name, email, password_hash, role, department, designation, phone, join_date, is_active)
     VALUES (?, ?, ?, ?, 'admin', 'Management', 'HR Administrator', ?, ?, 1)`,
    ['ADM-001', 'Meera Kapoor', 'admin@attendly.com', adminHash, '+91 98200 10001', addDays(today, -420)],
  );
  const adminId = adminResult.insertId;

  const employeeDefs = [
    {
      code: 'EMP-002',
      name: 'Aarav Sharma',
      email: 'aarav@attendly.com',
      department: 'Engineering',
      designation: 'Frontend Developer',
      phone: '+91 98200 10002',
      joinedDaysAgo: 240,
    },
    {
      code: 'EMP-003',
      name: 'Priya Nair',
      email: 'priya@attendly.com',
      department: 'Engineering',
      designation: 'Backend Developer',
      phone: '+91 98200 10003',
      joinedDaysAgo: 210,
    },
    {
      code: 'EMP-004',
      name: 'Rohan Mehta',
      email: 'rohan@attendly.com',
      department: 'Design',
      designation: 'UI/UX Designer',
      phone: '+91 98200 10004',
      joinedDaysAgo: 175,
    },
    {
      code: 'EMP-005',
      name: 'Sneha Iyer',
      email: 'sneha@attendly.com',
      department: 'Marketing',
      designation: 'Marketing Specialist',
      phone: '+91 98200 10005',
      joinedDaysAgo: 140,
    },
    {
      code: 'EMP-006',
      name: 'Kabir Verma',
      email: 'kabir@attendly.com',
      department: 'Sales',
      designation: 'Account Executive',
      phone: '+91 98200 10006',
      joinedDaysAgo: 110,
    },
  ];

  const employees = [];
  for (const def of employeeDefs) {
    const result = await query(
      `INSERT INTO users (employee_code, full_name, email, password_hash, role, department, designation, phone, join_date, is_active)
       VALUES (?, ?, ?, ?, 'employee', ?, ?, ?, ?, 1)`,
      [def.code, def.name, def.email, employeeHash, def.department, def.designation, def.phone, addDays(today, -def.joinedDaysAgo)],
    );
    employees.push({ ...def, id: result.insertId, join_date: addDays(today, -def.joinedDaysAgo) });
  }

  const [aarav, priya, rohan, sneha, kabir] = employees;

  const pastRohan = weekdaysBackward(8, 2);
  const pastPriya = weekdaysBackward(4, 1);
  const futureSneha = weekdaysForward(6, 2);
  const pendingAarav = weekdaysForward(2, 2);
  const pendingKabir = weekdaysForward(3, 1);
  const pendingPriya = weekdaysForward(9, 1);
  const rejectedKabir = weekdaysBackward(10, 2);

  const leaveSeeds = [
    {
      userId: rohan.id,
      type: 'earned',
      start: pastRohan.start,
      end: pastRohan.end,
      reason: 'Family function out of town.',
      status: 'approved',
      comment: 'Approved. Enjoy the time off.',
    },
    {
      userId: priya.id,
      type: 'sick',
      start: pastPriya.start,
      end: pastPriya.end,
      reason: 'Fever and cold, advised rest by the doctor.',
      status: 'approved',
      comment: 'Approved. Get well soon.',
    },
    {
      userId: sneha.id,
      type: 'earned',
      start: futureSneha.start,
      end: futureSneha.end,
      reason: 'Planned a short trip with family.',
      status: 'approved',
      comment: 'Approved.',
    },
    {
      userId: aarav.id,
      type: 'casual',
      start: pendingAarav.start,
      end: pendingAarav.end,
      reason: 'Personal work at home.',
      status: 'pending',
      comment: null,
    },
    {
      userId: kabir.id,
      type: 'casual',
      start: pendingKabir.start,
      end: pendingKabir.end,
      reason: "Attending a friend's wedding.",
      status: 'pending',
      comment: null,
    },
    {
      userId: priya.id,
      type: 'earned',
      start: pendingPriya.start,
      end: pendingPriya.end,
      reason: 'Extended weekend trip.',
      status: 'pending',
      comment: null,
    },
    {
      userId: kabir.id,
      type: 'sick',
      start: rejectedKabir.start,
      end: rejectedKabir.end,
      reason: 'Not feeling well.',
      status: 'rejected',
      comment: 'Please share a medical certificate and re-apply.',
    },
  ];

  for (const leave of leaveSeeds) {
    const totalDays = countWeekdays(leave.start, leave.end);
    const reviewed = leave.status === 'pending' ? 0 : 1;
    await query(
      `INSERT INTO leave_requests
         (user_id, leave_type, start_date, end_date, total_days, reason, status, admin_comment, reviewed_by, reviewed_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        leave.userId,
        leave.type,
        leave.start,
        leave.end,
        totalDays,
        leave.reason,
        leave.status,
        leave.comment,
        reviewed ? adminId : null,
        reviewed ? reviewedAt(addDays(leave.start, -2)) : null,
        `${addDays(leave.start, -3)} 10:15:00`,
      ],
    );
  }

  const onLeaveKeys = new Set();
  for (const leave of leaveSeeds) {
    if (leave.status !== 'approved') continue;
    for (const day of eachWeekday(leave.start, leave.end)) {
      onLeaveKeys.add(`${leave.userId}|${day}`);
    }
  }

  const currentMonth = today.slice(0, 7);
  const previousMonth = shiftMonth(currentMonth, -1);
  const prevBounds = monthBounds(previousMonth);
  const yesterday = addDays(today, -1);

  let inserted = 0;
  for (let index = 0; index < employees.length; index += 1) {
    const employee = employees[index];
    const ranges = [
      { start: prevBounds.start, end: prevBounds.end },
      { start: `${currentMonth}-01`, end: yesterday },
    ];

    for (const range of ranges) {
      let cursor = range.start;
      while (cursor <= range.end) {
        const date = cursor;
        cursor = addDays(cursor, 1);
        if (isWeekend(date)) continue;
        if (date < employee.join_date) continue;

        const key = `${employee.id}|${date}`;
        if (onLeaveKeys.has(key)) {
          await query(
            "INSERT INTO attendance (user_id, work_date, check_in, check_out, status, notes) VALUES (?, ?, NULL, NULL, 'on_leave', 'Approved leave')",
            [employee.id, date],
          );
          inserted += 1;
          continue;
        }

        const p = pseudo(index + 1, date);
        if (p < 80) {
          const inMinutes = 9 * 60 + (p % 26);
          const outMinutes = 17 * 60 + 30 + ((p * 7) % 55);
          await query(
            "INSERT INTO attendance (user_id, work_date, check_in, check_out, status) VALUES (?, ?, ?, ?, 'present')",
            [employee.id, date, dateTimeAt(date, inMinutes), dateTimeAt(date, outMinutes)],
          );
          inserted += 1;
        } else if (p < 90) {
          const inMinutes = 9 * 60 + (p % 15);
          const outMinutes = inMinutes + 210 + ((p * 3) % 25);
          await query(
            "INSERT INTO attendance (user_id, work_date, check_in, check_out, status) VALUES (?, ?, ?, ?, 'half_day')",
            [employee.id, date, dateTimeAt(date, inMinutes), dateTimeAt(date, outMinutes)],
          );
          inserted += 1;
        }
      }
    }
  }

  if (!isWeekend(today) && now.getHours() >= 10) {
    await query(
      "INSERT INTO attendance (user_id, work_date, check_in, check_out, status) VALUES (?, ?, ?, NULL, 'present')",
      [priya.id, today, `${today} 09:05:00`],
    );
    await query(
      "INSERT INTO attendance (user_id, work_date, check_in, check_out, status) VALUES (?, ?, ?, ?, 'half_day')",
      [sneha.id, today, `${today} 09:12:00`, `${today} 13:02:00`],
    );
    inserted += 2;
  }

  console.log('Seed complete.');
  console.log(`  Users: ${employees.length + 1} (1 admin, ${employees.length} employees)`);
  console.log(`  Attendance records: ${inserted}`);
  console.log(`  Leave requests: ${leaveSeeds.length}`);
  console.log(`  Seeded at: ${formatDateTimeLocal(now)}`);
  console.log('\nDemo credentials:');
  console.log('  Admin    -> admin@attendly.com / Admin@123');
  console.log('  Employee -> aarav@attendly.com / Employee@123  (also priya@, rohan@, sneha@, kabir@)');
}

main()
  .catch((error) => {
    console.error('Seed failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
