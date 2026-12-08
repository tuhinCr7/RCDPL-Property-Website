import express from 'express';
import jwt from 'jsonwebtoken';
import * as dbmod from '../db.js';
import * as authmod from '../middleware/auth.js';

const pool = dbmod.default ?? dbmod.pool ?? (dbmod.query ? { query: dbmod.query } : undefined);
if (!pool || typeof pool.query !== 'function') {
  throw new Error('leads.js: could not find the database pool in server/db.js');
}
const authenticate = authmod.authenticate ?? authmod.default;
if (typeof authenticate !== 'function') {
  throw new Error('leads.js: could not find `authenticate` in server/middleware/auth.js');
}

const STAFF = ['sales', 'content_admin', 'sys_admin'];
const MANAGERS = ['content_admin', 'sys_admin'];
const STATUSES = ['new', 'contacted', 'closed'];

const router = express.Router();

function fail(res, code, message) {
  return res.status(code).json({ message, error: message });
}

function staffOnly(req, res, next) {
  if (!req.user || !STAFF.includes(req.user.role)) return fail(res, 403, 'Forbidden');
  next();
}

function managersOnly(req, res, next) {
  if (!req.user || !MANAGERS.includes(req.user.role)) return fail(res, 403, 'Forbidden');
  next();
}

/* ---- simple spam protection: max 10 successful inquiries per IP per 10 minutes ---- */
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 10;
const hits = new Map();

function recent(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  hits.set(ip, list);
  return list;
}
setInterval(() => {
  for (const ip of hits.keys()) if (recent(ip).length === 0) hits.delete(ip);
}, WINDOW_MS).unref();

/* ---- if the visitor is logged in, link the lead to their account ---- */
async function optionalUserId(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  try {
    const payload = jwt.verify(header.slice(7), process.env.JWT_SECRET);
    const id = Number(payload.id ?? payload.userId ?? payload.sub);
    if (!Number.isInteger(id)) return null;
    const r = await pool.query('SELECT id FROM users WHERE id = $1', [id]);
    return r.rows[0] ? r.rows[0].id : null;
  } catch {
    return null;
  }
}

const toInt = (v) => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isInteger(n) ? n : NaN;
};

/* ---------- PUBLIC: submit an inquiry ---------- */
router.post('/', async (req, res) => {
  try {
    const b = req.body || {};

    // Honeypot: real people never fill this hidden field
    if (b.website) return res.status(201).json({ message: 'Thank you! We will contact you soon.' });

    if (recent(req.ip).length >= MAX_PER_WINDOW) {
      return fail(res, 429, 'Too many inquiries. Please try again in a few minutes.');
    }

    const name = String(b.name || '').trim();
    const email = String(b.email || '').trim();
    const phone = String(b.phone || '').trim();
    const message = String(b.message || '').trim();

    if (!name) return fail(res, 400, 'Please enter your name');
    if (name.length > 100) return fail(res, 400, 'Name is too long');
    if (!email && !phone) return fail(res, 400, 'Please enter a phone number or an email');
    if (email && (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      return fail(res, 400, 'Please enter a valid email address');
    }
    if (phone && !/^[0-9+\-()\s]{6,20}$/.test(phone)) {
      return fail(res, 400, 'Please enter a valid phone number');
    }
    if (message.length > 2000) return fail(res, 400, 'Message is too long (max 2000 characters)');

    let projectId = toInt(b.project_id);
    const plotId = toInt(b.plot_id);
    if (Number.isNaN(projectId) || Number.isNaN(plotId)) return fail(res, 400, 'Invalid project or plot');

    if (plotId !== null) {
      const plot = await pool.query('SELECT id, project_id FROM plots WHERE id = $1', [plotId]);
      if (!plot.rows[0]) return fail(res, 400, 'Plot not found');
      if (projectId !== null && plot.rows[0].project_id !== projectId) {
        return fail(res, 400, 'Plot does not belong to this project');
      }
      projectId = plot.rows[0].project_id;
    }
    if (projectId !== null) {
      const proj = await pool.query('SELECT id FROM projects WHERE id = $1', [projectId]);
      if (!proj.rows[0]) return fail(res, 400, 'Project not found');
    }

    const userId = await optionalUserId(req);

    await pool.query(
      `INSERT INTO leads (project_id, plot_id, user_id, name, email, phone, message)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [projectId, plotId, userId, name, email || null, phone || null, message]
    );

    recent(req.ip).push(Date.now());
    res.status(201).json({ message: 'Thank you! We will contact you soon.' });
  } catch (err) {
    console.error(err);
    fail(res, 500, 'Server error');
  }
});

/* ---------- STAFF: list leads ---------- */
router.get('/', authenticate, staffOnly, async (req, res) => {
  try {
    const params = [];
    let where = '';
    if (req.query.status && STATUSES.includes(req.query.status)) {
      params.push(req.query.status);
      where = 'WHERE l.status = $1';
    }
    const { rows } = await pool.query(
      `SELECT l.*, p.name AS project_name, p.slug AS project_slug, pl.plot_number
       FROM leads l
       LEFT JOIN projects p ON p.id = l.project_id
       LEFT JOIN plots pl ON pl.id = l.plot_id
       ${where}
       ORDER BY l.created_at DESC
       LIMIT 500`,
      params
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    fail(res, 500, 'Server error');
  }
});

/* ---------- STAFF: change status / notes ---------- */
router.patch('/:id', authenticate, staffOnly, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return fail(res, 404, 'Lead not found');

    const sets = [];
    const values = [];

    if (req.body.status !== undefined) {
      if (!STATUSES.includes(req.body.status)) {
        return fail(res, 400, 'Status must be one of: ' + STATUSES.join(', '));
      }
      values.push(req.body.status);
      sets.push(`status = $${values.length}`);
    }
    if (req.body.notes !== undefined) {
      const notes = String(req.body.notes);
      if (notes.length > 2000) return fail(res, 400, 'Notes are too long');
      values.push(notes);
      sets.push(`notes = $${values.length}`);
    }
    if (sets.length === 0) return fail(res, 400, 'Nothing to update');

    values.push(id);
    const { rows } = await pool.query(
      `UPDATE leads SET ${sets.join(', ')}, updated_at = NOW()
       WHERE id = $${values.length} RETURNING *`,
      values
    );
    if (!rows[0]) return fail(res, 404, 'Lead not found');
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    fail(res, 500, 'Server error');
  }
});

/* ---------- MANAGERS: delete ---------- */
router.delete('/:id', authenticate, managersOnly, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return fail(res, 404, 'Lead not found');
    const result = await pool.query('DELETE FROM leads WHERE id = $1', [id]);
    if (result.rowCount === 0) return fail(res, 404, 'Lead not found');
    res.json({ message: 'Lead deleted' });
  } catch (err) {
    console.error(err);
    fail(res, 500, 'Server error');
  }
});

export default router;