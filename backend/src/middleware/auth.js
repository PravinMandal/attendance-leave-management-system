import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { query } from '../config/db.js';
import { HttpError } from '../utils/http.js';

export async function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return next(new HttpError(401, 'Authentication required. Please sign in.'));
  }
  try {
    const payload = jwt.verify(header.slice(7), env.jwtSecret);
    const rows = await query(
      `SELECT id, employee_code, full_name, email, role, department, designation, phone, join_date, is_active
       FROM users WHERE id = ?`,
      [payload.id],
    );
    if (!rows.length) return next(new HttpError(401, 'Account no longer exists.'));
    if (!rows[0].is_active) return next(new HttpError(403, 'Your account has been deactivated.'));
    req.user = rows[0];
    return next();
  } catch (error) {
    if (error instanceof HttpError) return next(error);
    return next(new HttpError(401, 'Invalid or expired session. Please sign in again.'));
  }
}

export function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return next(new HttpError(403, 'Admin access required.'));
  }
  return next();
}
