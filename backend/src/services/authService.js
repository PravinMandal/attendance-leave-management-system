import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query } from '../config/db.js';
import { env } from '../config/env.js';
import { HttpError } from '../utils/http.js';

export async function loginUser({ email: rawEmail, password: rawPassword }) {
  const email = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
  const password = typeof rawPassword === 'string' ? rawPassword : '';

  if (!email || !password) throw new HttpError(400, 'Email and password are required.');

  const [user] = await query('SELECT * FROM users WHERE email = ?', [email]);
  const passwordOk = user ? await bcrypt.compare(password, user.password_hash) : false;
  if (!user || !passwordOk) throw new HttpError(401, 'Invalid email or password.');
  if (!user.is_active) throw new HttpError(403, 'Your account has been deactivated. Contact an administrator.');

  const token = jwt.sign({ id: user.id, role: user.role }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });

  return { token, user };
}
