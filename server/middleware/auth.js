import jwt from 'jsonwebtoken';
import { pool } from '../db.js';

export const MANAGERS = ['content_admin', 'sys_admin', 'super_admin'];

export async function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'Please log in first' });
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ message: 'Session expired, please log in again' });
  }
  try {
    const id = Number(payload.id ?? payload.userId ?? payload.sub);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(401).json({ message: 'Session expired, please log in again' });
    }
    const { rows } = await pool.query(
      'SELECT id, username, email, phone, role, is_active FROM users WHERE id = $1',
      [id]
    );
    const user = rows[0];
    if (!user) return res.status(401).json({ message: 'Account not found, please log in again' });
    if (user.is_active === false) {
      return res.status(403).json({ message: 'Your account has been deactivated. Contact an administrator.' });
    }
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export function optionalAuthenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next();
  try { req.user = jwt.verify(token, process.env.JWT_SECRET); } catch { /* Treat invalid public tokens as anonymous. */ }
  next();
}

// Role-based access control (FR-17)
export const requireRole = (...roles) => (req, res, next) =>
  req.user && roles.includes(req.user.role)
    ? next()
    : res.status(403).json({ message: 'You do not have permission to do this' });
