import { loginUser } from '../services/authService.js';
import { publicUser } from '../utils/serializers.js';

export async function login(req, res) {
  const { token, user } = await loginUser(req.body || {});
  res.json({ token, user: publicUser(user) });
}

export function me(req, res) {
  res.json({ user: publicUser(req.user) });
}
