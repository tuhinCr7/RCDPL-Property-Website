/**
 * Public inquiry intake route mounted under /api/leads.
 * POST /api/leads validates and saves an inquiry, optionally linking a signed-in user.
 */
import express from 'express';
import jwt from 'jsonwebtoken';
import { pool } from '../../db.js';
import { isValidEmail, isValidPhone } from '../../utils/crm.js';

export default function createPublicLeadRoutes({ fail }) {
  const router = express.Router();

  // Keep a short per-IP window for the public inquiry form to reduce spam.
  const WINDOW_MS = 10 * 60 * 1000;
  const MAX_PER_WINDOW = 10;
  const hits = new Map();
  const recent = (ip) => {
    const now = Date.now();
    const list = (hits.get(ip) || []).filter((time) => now - time < WINDOW_MS);
    hits.set(ip, list);
    return list;
  };
  setInterval(() => {
    for (const ip of hits.keys()) if (recent(ip).length === 0) hits.delete(ip);
  }, WINDOW_MS).unref();

  // Link a submission to an active account when the visitor sent a valid bearer token.
  async function optionalUserId(req) {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) return null;
    try {
      const payload = jwt.verify(header.slice(7), process.env.JWT_SECRET);
      const id = Number(payload.id ?? payload.userId ?? payload.sub);
      if (!Number.isInteger(id)) return null;
      const result = await pool.query('SELECT id FROM users WHERE id = $1 AND is_active = TRUE', [id]);
      return result.rows[0] ? result.rows[0].id : null;
    } catch {
      return null;
    }
  }

  const toInt = (value) => {
    if (value === undefined || value === null || value === '') return null;
    const number = Number(value);
    return Number.isInteger(number) ? number : NaN;
  };

  /* ---------- PUBLIC: submit an inquiry (always unassigned / manual assignment) ---------- */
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
      if (email && !isValidEmail(email)) return fail(res, 400, 'Please enter a valid email address');
      if (phone && !isValidPhone(phone)) return fail(res, 400, 'Please enter a valid phone number');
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

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const { rows } = await client.query(
          `INSERT INTO leads (project_id, plot_id, user_id, name, email, phone, message, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'new')
           RETURNING id`,
          [projectId, plotId, userId, name, email || null, phone || null, message]
        );
        await client.query(
          `INSERT INTO lead_status_history (inquiry_id, previous_status, new_status, updated_by, note)
           VALUES ($1, NULL, 'new', $2, 'Customer inquiry submitted')`,
          [rows[0].id, userId]
        );
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }

      recent(req.ip).push(Date.now());
      res.status(201).json({ message: 'Thank you! We will contact you soon.' });
    } catch (err) {
      console.error(err);
      fail(res, 500, 'Server error');
    }
  });
  return router;
}
