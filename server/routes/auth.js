/**
 * Route map:
 * POST   /api/auth/register - create a customer account.
 * POST   /api/auth/login - verify credentials and issue a JWT.
 * GET    /api/auth/me - return the signed-in user profile.
 * PATCH  /api/auth/me - update profile fields or password.
 */
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from '../db.js';
import { authenticate } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { isValidPhone } from '../utils/crm.js';

const router = Router();

const publicUser = (u) => ({
  id: u.id,
  username: u.username,
  email: u.email,
  phone: u.phone || null,
  role: u.role,
  is_active: u.is_active !== false,
});

const sign = (u) =>
  jwt.sign({ id: u.id, role: u.role, username: u.username }, process.env.JWT_SECRET, { expiresIn: '1d' });

// Public registration ALWAYS creates a customer. A role sent by the client is ignored.
router.post('/register', asyncHandler(async (req, res) => {
  const { username, email, phone, password } = req.body;
  if (!username || !email || !password)
    return res.status(400).json({ message: 'Username, email and password are required' });
  if (password.length < 8)
    return res.status(400).json({ message: 'Password must be at least 8 characters' });

  const cleanPhone = phone ? String(phone).trim() : null;
  if (cleanPhone && !isValidPhone(cleanPhone))
    return res.status(400).json({ message: 'Please enter a valid phone number' });

  const hash = await bcrypt.hash(password, 10);
  try {
    const { rows } = await pool.query(
      `INSERT INTO users (username, email, phone, password_hash, role, is_active)
       VALUES ($1,$2,$3,$4,'customer',TRUE) RETURNING *`,
      [String(username).trim(), String(email).trim().toLowerCase(), cleanPhone, hash]
    );
    res.status(201).json({ token: sign(rows[0]), user: publicUser(rows[0]) });
  } catch (e) {
    if (e.code === '23505')
      return res.status(409).json({ message: 'Username or email already exists' });
    throw e;
  }
}));

router.post('/login', asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password)
    return res.status(400).json({ message: 'Email and password are required' });

  const { rows } = await pool.query('SELECT * FROM users WHERE email=$1', [String(email).trim().toLowerCase()]);
  const user = rows[0];
  if (!user || !(await bcrypt.compare(password, user.password_hash)))
    return res.status(401).json({ message: 'Invalid email or password' });
  if (user.is_active === false)
    return res.status(403).json({ message: 'Your account has been deactivated. Contact an administrator.' });

  res.json({ token: sign(user), user: publicUser(user) });
}));

router.get('/me', authenticate, asyncHandler(async (req, res) => {
  const { rows } = await pool.query('SELECT id, username, email, phone, role, is_active, created_at FROM users WHERE id=$1', [req.user.id]);
  if (!rows[0]) return res.status(404).json({ message: 'User not found' });
  res.json({ ...publicUser(rows[0]), created_at: rows[0].created_at });
}));

// Self-service profile update (never modifies role or is_active)
router.patch('/me', authenticate, asyncHandler(async (req, res) => {
  const { username, phone, current_password, new_password } = req.body || {};
  const sets = [];
  const values = [];

  if (username !== undefined) {
    const cleanName = String(username).trim();
    if (!cleanName || cleanName.length > 50) {
      return res.status(400).json({ message: 'Name must be between 1 and 50 characters' });
    }
    values.push(cleanName);
    sets.push(`username = $${values.length}`);
  }
  if (phone !== undefined) {
    const cleanPhone = String(phone).trim();
    if (cleanPhone && !isValidPhone(cleanPhone)) {
      return res.status(400).json({ message: 'Please enter a valid phone number' });
    }
    values.push(cleanPhone || null);
    sets.push(`phone = $${values.length}`);
  }
  if (new_password !== undefined && new_password !== '') {
    if (!current_password) {
      return res.status(400).json({ message: 'Current password is required to change your password' });
    }
    if (String(new_password).length < 8) {
      return res.status(400).json({ message: 'New password must be at least 8 characters' });
    }
    const existing = await pool.query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
    if (!existing.rows[0] || !(await bcrypt.compare(String(current_password), existing.rows[0].password_hash))) {
      return res.status(400).json({ message: 'Current password is incorrect' });
    }
    const hash = await bcrypt.hash(String(new_password), 10);
    values.push(hash);
    sets.push(`password_hash = $${values.length}`);
  }
  if (!sets.length) return res.status(400).json({ message: 'Nothing to update' });

  values.push(req.user.id);
  try {
    const { rows } = await pool.query(
      `UPDATE users SET ${sets.join(', ')}, updated_at = NOW() WHERE id = $${values.length}
       RETURNING id, username, email, phone, role, is_active, created_at`,
      values
    );
    res.json({ ...publicUser(rows[0]), created_at: rows[0].created_at });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ message: 'That name is already taken' });
    throw e;
  }
}));

export default router;
