import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from '../db.js';
import { authenticate } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/asyncHandler.js';

const router = Router();

const publicUser = (u) => ({ id: u.id, username: u.username, email: u.email, role: u.role });
const sign = (u) =>
  jwt.sign({ id: u.id, role: u.role, username: u.username }, process.env.JWT_SECRET, { expiresIn: '1d' });

// Public registration ALWAYS creates a customer. A role sent by the client is ignored.
router.post('/register', asyncHandler(async (req, res) => {
  const { username, email, phone, password } = req.body;
  if (!username || !email || !password)
    return res.status(400).json({ message: 'Username, email and password are required' });
  if (password.length < 8)
    return res.status(400).json({ message: 'Password must be at least 8 characters' });

  const hash = await bcrypt.hash(password, 10);
  try {
    const { rows } = await pool.query(
      `INSERT INTO users (username, email, phone, password_hash, role)
       VALUES ($1,$2,$3,$4,'customer') RETURNING *`,
      [username.trim(), email.trim().toLowerCase(), phone || null, hash]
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

  const { rows } = await pool.query('SELECT * FROM users WHERE email=$1', [email.trim().toLowerCase()]);
  const user = rows[0];
  if (!user || !(await bcrypt.compare(password, user.password_hash)))
    return res.status(401).json({ message: 'Invalid email or password' });

  res.json({ token: sign(user), user: publicUser(user) });
}));

router.get('/me', authenticate, asyncHandler(async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM users WHERE id=$1', [req.user.id]);
  if (!rows[0]) return res.status(404).json({ message: 'User not found' });
  res.json(publicUser(rows[0]));
}));

export default router;