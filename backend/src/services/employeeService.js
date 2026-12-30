import bcrypt from 'bcryptjs';
import { query } from '../config/db.js';
import { HttpError, parseId } from '../utils/http.js';
import { publicUser } from '../utils/serializers.js';
import { isDateString, todayString } from '../utils/dates.js';

const EMPLOYEE_COLUMNS =
  'id, employee_code, full_name, email, role, department, designation, phone, join_date, is_active';

function normalizeEmployeeInput(body, { partial = false } = {}) {
  const fields = {};
  const has = (key) => body[key] !== undefined && body[key] !== null;

  if (!partial || has('full_name')) {
    const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : '';
    if (fullName.length < 2 || fullName.length > 100) {
      throw new HttpError(400, 'Full name must be between 2 and 100 characters.');
    }
    fields.full_name = fullName;
  }

  if (!partial || has('email')) {
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Please provide a valid email address.');
    fields.email = email;
  }

  if (!partial || has('password')) {
    const password = typeof body.password === 'string' ? body.password : '';
    if (partial && password === '') {
    } else if (password.length < 6 || password.length > 72) {
      throw new HttpError(400, 'Password must be between 6 and 72 characters.');
    } else {
      fields.password = password;
    }
  }

  if (!partial || has('department')) {
    const department = typeof body.department === 'string' ? body.department.trim() : '';
    if (!department || department.length > 80) {
      throw new HttpError(400, 'Department is required and must be 80 characters or fewer.');
    }
    fields.department = department;
  }

  if (!partial || has('designation')) {
    const designation = typeof body.designation === 'string' ? body.designation.trim() : '';
    if (!designation || designation.length > 80) {
      throw new HttpError(400, 'Designation is required and must be 80 characters or fewer.');
    }
    fields.designation = designation;
  }

  if (has('phone')) {
    const phone = String(body.phone).trim();
    if (phone.length > 20) throw new HttpError(400, 'Phone number must be 20 characters or fewer.');
    fields.phone = phone || null;
  } else if (!partial) {
    fields.phone = null;
  }

  if (has('join_date')) {
    const joinDate = String(body.join_date);
    if (!isDateString(joinDate)) throw new HttpError(400, 'Join date must be a valid date (YYYY-MM-DD).');
    fields.join_date = joinDate;
  } else if (!partial) {
    fields.join_date = todayString();
  }

  if (!partial) {
    if (has('employee_code') && String(body.employee_code).trim()) {
      const code = String(body.employee_code).trim().toUpperCase();
      if (!/^[A-Z0-9-]{2,20}$/.test(code)) {
        throw new HttpError(400, 'Employee code must be 2-20 characters using letters, numbers or hyphens.');
      }
      fields.employee_code = code;
    }
  }

  if (has('is_active')) {
    fields.is_active = body.is_active === true || body.is_active === 1 || body.is_active === '1' || body.is_active === 'true' ? 1 : 0;
  }

  return fields;
}

async function nextEmployeeCode() {
  const [row] = await query(
    "SELECT MAX(CAST(SUBSTRING(employee_code, 5) AS UNSIGNED)) AS max_num FROM users WHERE employee_code LIKE 'EMP-%'",
  );
  const next = Number(row?.max_num || 0) + 1;
  return `EMP-${String(next).padStart(3, '0')}`;
}

export async function listEmployees(rawQuery) {
  const conditions = ["role = 'employee'"];
  const params = [];
  if (rawQuery.search) {
    const term = `%${String(rawQuery.search).trim()}%`;
    conditions.push('(full_name LIKE ? OR email LIKE ? OR employee_code LIKE ? OR designation LIKE ?)');
    params.push(term, term, term, term);
  }
  if (rawQuery.department) {
    conditions.push('department = ?');
    params.push(String(rawQuery.department));
  }

  const rows = await query(
    `SELECT ${EMPLOYEE_COLUMNS} FROM users WHERE ${conditions.join(' AND ')} ORDER BY full_name ASC`,
    params,
  );
  const departmentRows = await query(
    "SELECT DISTINCT department FROM users WHERE role = 'employee' ORDER BY department ASC",
  );

  return {
    employees: rows.map(publicUser),
    departments: departmentRows.map((row) => row.department),
  };
}

export async function createEmployee(body) {
  const fields = normalizeEmployeeInput(body);

  const existingEmail = await query('SELECT id FROM users WHERE email = ?', [fields.email]);
  if (existingEmail.length) throw new HttpError(409, 'An account with this email already exists.');

  if (!fields.employee_code) fields.employee_code = await nextEmployeeCode();
  const existingCode = await query('SELECT id FROM users WHERE employee_code = ?', [fields.employee_code]);
  if (existingCode.length) throw new HttpError(409, 'An account with this employee code already exists.');

  const passwordHash = await bcrypt.hash(fields.password, 10);
  const result = await query(
    `INSERT INTO users (employee_code, full_name, email, password_hash, role, department, designation, phone, join_date, is_active)
     VALUES (?, ?, ?, ?, 'employee', ?, ?, ?, ?, 1)`,
    [
      fields.employee_code,
      fields.full_name,
      fields.email,
      passwordHash,
      fields.department,
      fields.designation,
      fields.phone,
      fields.join_date,
    ],
  );

  const [row] = await query(`SELECT ${EMPLOYEE_COLUMNS} FROM users WHERE id = ?`, [result.insertId]);
  return publicUser(row);
}

export async function updateEmployee(rawId, body) {
  const id = parseId(rawId);
  if (!id) throw new HttpError(400, 'Invalid employee id.');

  const [existing] = await query(
    `SELECT ${EMPLOYEE_COLUMNS} FROM users WHERE id = ? AND role = 'employee'`,
    [id],
  );
  if (!existing) throw new HttpError(404, 'Employee not found.');

  const fields = normalizeEmployeeInput(body, { partial: true });
  const updates = [];
  const params = [];

  for (const [key, value] of Object.entries(fields)) {
    if (key === 'password') {
      updates.push('password_hash = ?');
      params.push(await bcrypt.hash(value, 10));
    } else {
      updates.push(`${key} = ?`);
      params.push(value);
    }
  }

  if (fields.email && fields.email !== existing.email) {
    const duplicate = await query('SELECT id FROM users WHERE email = ? AND id <> ?', [fields.email, id]);
    if (duplicate.length) throw new HttpError(409, 'An account with this email already exists.');
  }

  if (updates.length) {
    await query(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, [...params, id]);
  }

  const [row] = await query(`SELECT ${EMPLOYEE_COLUMNS} FROM users WHERE id = ?`, [id]);
  return publicUser(row);
}
