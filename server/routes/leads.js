import express from 'express';
import jwt from 'jsonwebtoken';
import { pool } from '../db.js';
import { authenticate } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import {
  LEAD_STATUSES,
  MANAGERS,
  STAFF,
  isValidEmail,
  isValidPhone,
  parsePositiveInt,
} from '../utils/crm.js';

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
    const r = await pool.query('SELECT id FROM users WHERE id = $1 AND is_active = TRUE', [id]);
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

/* ---------- STAFF: list leads with agent assignment info ---------- */
router.get('/', authenticate, staffOnly, asyncHandler(async (req, res) => {
  const params = [];
  const where = [];

  if (req.query.status && LEAD_STATUSES.includes(req.query.status)) {
    params.push(req.query.status);
    where.push(`l.status = $${params.length}`);
  }
  const projectFilter = req.query.project_id ? parsePositiveInt(req.query.project_id) : null;
  if (projectFilter) {
    params.push(projectFilter);
    where.push(`l.project_id = $${params.length}`);
  }
  if (req.query.assigned === 'unassigned') {
    where.push('l.assigned_agent_id IS NULL');
  } else if (req.query.assigned === 'assigned') {
    where.push('l.assigned_agent_id IS NOT NULL');
  } else if (req.query.assigned) {
    const agentFilter = parsePositiveInt(req.query.assigned);
    if (agentFilter) {
      params.push(agentFilter);
      where.push(`l.assigned_agent_id = $${params.length}`);
    }
  }

  const { rows } = await pool.query(
    `SELECT l.*,
            p.name AS project_name, p.slug AS project_slug,
            pl.plot_number,
            ag.username AS assigned_agent_name, ag.email AS assigned_agent_email,
            ag.phone AS assigned_agent_phone, ag.is_active AS assigned_agent_active,
            ab.username AS assigned_by_name,
            (SELECT MAX(ca.created_at) FROM client_activities ca WHERE ca.inquiry_id = l.id) AS last_contact_at,
            (SELECT MIN(ca.next_followup) FROM client_activities ca
             WHERE ca.inquiry_id = l.id AND ca.followup_status = 'pending') AS next_followup
     FROM leads l
     LEFT JOIN projects p ON p.id = l.project_id
     LEFT JOIN plots pl ON pl.id = l.plot_id
     LEFT JOIN users ag ON ag.id = l.assigned_agent_id
     LEFT JOIN users ab ON ab.id = l.assigned_by
     ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
     ORDER BY l.created_at DESC
     LIMIT 500`,
    params
  );
  res.json(rows);
}));

/* ---------- STAFF: eligible active agents assigned to a lead's project ---------- */
router.get('/:id/eligible-agents', authenticate, staffOnly, asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) return fail(res, 404, 'Lead not found');

  const lead = await pool.query('SELECT id, project_id FROM leads WHERE id = $1', [id]);
  if (!lead.rows[0]) return fail(res, 404, 'Lead not found');
  if (!lead.rows[0].project_id) return res.json([]);

  const { rows } = await pool.query(
    `SELECT u.id, u.username, u.email, u.phone,
            (SELECT COUNT(*)::int FROM leads l WHERE l.assigned_agent_id = u.id) AS total_clients
     FROM project_agents pa
     JOIN users u ON u.id = pa.agent_id
     WHERE pa.project_id = $1 AND pa.status = 'active'
       AND u.role = 'agent' AND u.is_active = TRUE
     ORDER BY total_clients ASC, u.username ASC`,
    [lead.rows[0].project_id]
  );
  res.json(rows);
}));

/* ---------- STAFF: full status, assignment & activity history for one inquiry ---------- */
router.get('/:id/history', authenticate, staffOnly, asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) return fail(res, 404, 'Lead not found');

  const leadRes = await pool.query(
    `SELECT l.*, p.name AS project_name, p.slug AS project_slug, pl.plot_number,
            ag.username AS assigned_agent_name, ag.email AS assigned_agent_email
     FROM leads l
     LEFT JOIN projects p ON p.id = l.project_id
     LEFT JOIN plots pl ON pl.id = l.plot_id
     LEFT JOIN users ag ON ag.id = l.assigned_agent_id
     WHERE l.id = $1`,
    [id]
  );
  if (!leadRes.rows[0]) return fail(res, 404, 'Lead not found');

  const [statusHistory, assignments, activities] = await Promise.all([
    pool.query(
      `SELECT h.*, u.username AS updated_by_name, u.role AS updated_by_role
       FROM lead_status_history h
       LEFT JOIN users u ON u.id = h.updated_by
       WHERE h.inquiry_id = $1
       ORDER BY h.created_at DESC`,
      [id]
    ),
    pool.query(
      `SELECT la.*, a.username AS agent_name, prev.username AS previous_agent_name,
              ab.username AS assigned_by_name
       FROM lead_assignments la
       LEFT JOIN users a ON a.id = la.agent_id
       LEFT JOIN users prev ON prev.id = la.previous_agent_id
       LEFT JOIN users ab ON ab.id = la.assigned_by
       WHERE la.inquiry_id = $1
       ORDER BY la.assigned_at DESC`,
      [id]
    ),
    pool.query(
      `SELECT ca.*, u.username AS agent_name
       FROM client_activities ca
       LEFT JOIN users u ON u.id = ca.agent_id
       WHERE ca.inquiry_id = $1
       ORDER BY ca.created_at DESC`,
      [id]
    ),
  ]);

  res.json({
    lead: leadRes.rows[0],
    status_history: statusHistory.rows,
    assignments: assignments.rows,
    activities: activities.rows,
  });
}));

/* ---------- MANAGERS: manually assign or reassign an inquiry to an eligible agent ---------- */
router.post('/:id/assign', authenticate, managersOnly, asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) return fail(res, 404, 'Lead not found');

  const rawAgentId = req.body?.agent_id;
  const unassign = rawAgentId === null || rawAgentId === '' || rawAgentId === undefined;
  const agentId = unassign ? null : parsePositiveInt(rawAgentId);
  if (!unassign && !agentId) return fail(res, 400, 'Please select a valid agent');
  const notes = String(req.body?.notes || '').trim().slice(0, 500);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const leadRes = await client.query('SELECT * FROM leads WHERE id = $1 FOR UPDATE', [id]);
    const lead = leadRes.rows[0];
    if (!lead) {
      await client.query('ROLLBACK');
      return fail(res, 404, 'Lead not found');
    }

    if (!unassign) {
      if (!lead.project_id) {
        await client.query('ROLLBACK');
        return fail(res, 400, 'Inquiries without a project cannot be assigned to an agent');
      }
      const eligible = await client.query(
        `SELECT u.id, u.username
         FROM project_agents pa
         JOIN users u ON u.id = pa.agent_id
         WHERE pa.project_id = $1 AND pa.agent_id = $2
           AND pa.status = 'active' AND u.role = 'agent' AND u.is_active = TRUE`,
        [lead.project_id, agentId]
      );
      if (!eligible.rows[0]) {
        await client.query('ROLLBACK');
        return fail(res, 400, 'Only active agents assigned to this project can receive this inquiry');
      }
    }

    const previousAgentId = lead.assigned_agent_id;
    const nextStatus = !unassign && lead.status === 'new' ? 'assigned' : lead.status;

    const updated = await client.query(
      `UPDATE leads
       SET assigned_agent_id = $1,
           assigned_by = $2,
           assigned_at = $3,
           status = $4,
           updated_at = NOW()
       WHERE id = $5
       RETURNING *`,
      [agentId, unassign ? null : req.user.id, unassign ? null : new Date().toISOString(), nextStatus, id]
    );

    await client.query(
      `INSERT INTO lead_assignments (inquiry_id, agent_id, previous_agent_id, assigned_by, notes)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, agentId, previousAgentId, req.user.id, notes || (unassign ? 'Unassigned by admin' : 'Manually assigned by admin')]
    );

    if (nextStatus !== lead.status) {
      await client.query(
        `INSERT INTO lead_status_history (inquiry_id, previous_status, new_status, updated_by, note)
         VALUES ($1, $2, $3, $4, $5)`,
        [id, lead.status, nextStatus, req.user.id, notes || 'Assigned to agent']
      );
    }

    await client.query('COMMIT');
    res.json(updated.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}));

/* ---------- STAFF: change status / notes ---------- */
router.patch('/:id', authenticate, staffOnly, asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) return fail(res, 404, 'Lead not found');

  const sets = [];
  const values = [];
  const statusNote = String(req.body?.note || '').trim().slice(0, 500);
  let nextStatus = null;

  if (req.body.status !== undefined) {
    if (!LEAD_STATUSES.includes(req.body.status)) {
      return fail(res, 400, 'Status must be one of: ' + LEAD_STATUSES.join(', '));
    }
    nextStatus = req.body.status;
    values.push(nextStatus);
    sets.push(`status = $${values.length}`);
  }
  if (req.body.notes !== undefined) {
    const notes = String(req.body.notes);
    if (notes.length > 2000) return fail(res, 400, 'Notes are too long');
    values.push(notes);
    sets.push(`notes = $${values.length}`);
  }
  if (sets.length === 0) return fail(res, 400, 'Nothing to update');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query('SELECT status FROM leads WHERE id = $1 FOR UPDATE', [id]);
    if (!existing.rows[0]) {
      await client.query('ROLLBACK');
      return fail(res, 404, 'Lead not found');
    }
    const previousStatus = existing.rows[0].status;

    values.push(id);
    const { rows } = await client.query(
      `UPDATE leads SET ${sets.join(', ')}, updated_at = NOW()
       WHERE id = $${values.length} RETURNING *`,
      values
    );

    if (nextStatus !== null && nextStatus !== previousStatus) {
      await client.query(
        `INSERT INTO lead_status_history (inquiry_id, previous_status, new_status, updated_by, note)
         VALUES ($1, $2, $3, $4, $5)`,
        [id, previousStatus, nextStatus, req.user.id, statusNote]
      );
    }

    await client.query('COMMIT');
    res.json(rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}));

/* ---------- MANAGERS: delete ---------- */
router.delete('/:id', authenticate, managersOnly, asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) return fail(res, 404, 'Lead not found');
  const result = await pool.query('DELETE FROM leads WHERE id = $1', [id]);
  if (result.rowCount === 0) return fail(res, 404, 'Lead not found');
  res.json({ message: 'Lead deleted' });
}));

export default router;
