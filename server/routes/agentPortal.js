/**
 * Route map:
 * GET    /api/agent/dashboard - read dashboard totals for the signed-in agent.
 * GET    /api/agent/projects - list projects assigned to the agent.
 * GET    /api/agent/clients - list the agent's assigned leads/clients.
 * GET    /api/agent/clients/:id - read one assigned client and its history.
 * PATCH  /api/agent/clients/:id/status - update an assigned lead status.
 * PATCH  /api/agent/clients/:id/notes - update an assigned lead's notes.
 * POST   /api/agent/clients/:id/activities - record a client interaction.
 * GET    /api/agent/activities - list the agent's client activities.
 * GET    /api/agent/followups - list the agent's follow-ups.
 * PATCH  /api/agent/followups/:activityId - update a follow-up.
 */
import express from 'express';
import { pool } from '../db.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import {
  ACTIVITY_TYPES,
  LEAD_STATUSES,
  parseOptionalTimestamp,
  parsePositiveInt,
} from '../utils/crm.js';

const router = express.Router();

// Every route strictly requires an active authenticated user with role = 'agent'.
// All queries scope strictly to req.user.id — never trusting any client-supplied agent_id.
router.use(authenticate, requireRole('agent'));

/* ---------- DASHBOARD ---------- */
router.get('/dashboard', asyncHandler(async (req, res) => {
  const agentId = req.user.id;
  const [statsRes, upcomingRes, recentRes] = await Promise.all([
    pool.query(
      `SELECT
         (SELECT COUNT(*)::int FROM project_agents pa WHERE pa.agent_id = $1 AND pa.status = 'active') AS assigned_projects,
         (SELECT COUNT(*)::int FROM leads l WHERE l.assigned_agent_id = $1) AS total_clients,
         (SELECT COUNT(*)::int FROM leads l WHERE l.assigned_agent_id = $1 AND l.status IN ('new', 'assigned')) AS new_inquiries,
         (SELECT COUNT(*)::int FROM leads l WHERE l.assigned_agent_id = $1 AND l.status = 'contacted') AS contacted_clients,
         (SELECT COUNT(*)::int FROM client_activities ca
          JOIN leads l ON l.id = ca.inquiry_id
          WHERE ca.agent_id = $1 AND l.assigned_agent_id = $1
            AND ca.followup_status = 'pending'
            AND ca.next_followup <= date_trunc('day', NOW()) + interval '1 day' - interval '1 millisecond') AS followups_due,
         (SELECT COUNT(*)::int FROM client_activities ca
          JOIN leads l ON l.id = ca.inquiry_id
          WHERE ca.agent_id = $1 AND l.assigned_agent_id = $1
            AND ca.followup_status = 'pending' AND ca.next_followup < NOW()) AS overdue_followups,
         (SELECT COUNT(*)::int FROM leads l WHERE l.assigned_agent_id = $1 AND l.status = 'booked') AS successful_bookings`,
      [agentId]
    ),
    pool.query(
      `SELECT ca.id, ca.inquiry_id, ca.activity_type, ca.description, ca.next_followup, ca.followup_status,
              l.name AS client_name, l.phone AS client_phone, p.name AS project_name
       FROM client_activities ca
       JOIN leads l ON l.id = ca.inquiry_id
       LEFT JOIN projects p ON p.id = l.project_id
       WHERE ca.agent_id = $1 AND l.assigned_agent_id = $1
         AND ca.followup_status = 'pending'
       ORDER BY ca.next_followup ASC
       LIMIT 6`,
      [agentId]
    ),
    pool.query(
      `SELECT ca.id, ca.inquiry_id, ca.activity_type, ca.description, ca.created_at,
              l.name AS client_name, p.name AS project_name
       FROM client_activities ca
       JOIN leads l ON l.id = ca.inquiry_id
       LEFT JOIN projects p ON p.id = l.project_id
       WHERE ca.agent_id = $1 AND l.assigned_agent_id = $1
       ORDER BY ca.created_at DESC
       LIMIT 6`,
      [agentId]
    ),
  ]);

  res.json({
    stats: statsRes.rows[0],
    upcoming_followups: upcomingRes.rows,
    recent_activities: recentRes.rows,
  });
}));

/* ---------- MY PROJECTS (read-only) ---------- */
router.get('/projects', asyncHandler(async (req, res) => {
  const agentId = req.user.id;
  const { rows: projects } = await pool.query(
    `SELECT p.id, p.name, p.slug, p.location, p.description, p.total_area_acres,
            p.development_status, p.cover_image, pa.assigned_at,
            (SELECT COUNT(*)::int FROM leads l WHERE l.project_id = p.id AND l.assigned_agent_id = $1) AS assigned_clients_count
     FROM project_agents pa
     JOIN projects p ON p.id = pa.project_id
     WHERE pa.agent_id = $1 AND pa.status = 'active'
     ORDER BY pa.assigned_at DESC`,
    [agentId]
  );

  if (!projects.length) return res.json([]);

  const projectIds = projects.map((p) => p.id);
  const { rows: plots } = await pool.query(
    `SELECT id, project_id, plot_number, block, size_sqft, price, facing, is_corner, status, possession_status
     FROM plots
     WHERE project_id = ANY($1::int[])
     ORDER BY project_id, plot_number`,
    [projectIds]
  );

  const plotsByProject = new Map();
  for (const plot of plots) {
    const list = plotsByProject.get(plot.project_id) || [];
    list.push(plot);
    plotsByProject.set(plot.project_id, list);
  }

  res.json(
    projects.map((p) => ({
      ...p,
      plots: plotsByProject.get(p.id) || [],
    }))
  );
}));

/* ---------- MY CLIENTS (assigned inquiries only) ---------- */
router.get('/clients', asyncHandler(async (req, res) => {
  const agentId = req.user.id;
  const params = [agentId];
  const where = ['l.assigned_agent_id = $1'];

  const statusFilter = String(req.query.status || '').trim();
  if (statusFilter && LEAD_STATUSES.includes(statusFilter)) {
    params.push(statusFilter);
    where.push(`l.status = $${params.length}`);
  }
  const projectFilter = req.query.projectId ? parsePositiveInt(req.query.projectId) : null;
  if (projectFilter) {
    params.push(projectFilter);
    where.push(`l.project_id = $${params.length}`);
  }
  const q = String(req.query.q || '').trim();
  if (q) {
    params.push(`%${q.replace(/[\\%_]/g, '\\$&')}%`);
    where.push(
      `(l.name ILIKE $${params.length} OR COALESCE(l.phone, '') ILIKE $${params.length}
        OR COALESCE(l.email, '') ILIKE $${params.length} OR COALESCE(p.name, '') ILIKE $${params.length})`
    );
  }

  const orderBy = {
    latest: 'l.created_at DESC',
    updated: 'l.updated_at DESC',
    followup_asc: 'next_followup ASC NULLS LAST, l.created_at DESC',
    name_asc: 'l.name ASC',
    status: 'l.status ASC, l.updated_at DESC',
  }[String(req.query.sort || 'latest')] || 'l.created_at DESC';

  const { rows } = await pool.query(
    `SELECT l.id, l.name, l.email, l.phone, l.message, l.status, l.notes,
            l.project_id, l.plot_id, l.created_at, l.assigned_at, l.updated_at,
            p.name AS project_name, p.slug AS project_slug, p.location AS project_location,
            pl.plot_number, pl.size_sqft, pl.price AS plot_price,
            (SELECT MAX(ca.created_at) FROM client_activities ca WHERE ca.inquiry_id = l.id AND ca.agent_id = $1) AS last_contact_at,
            (SELECT MIN(ca.next_followup) FROM client_activities ca
             WHERE ca.inquiry_id = l.id AND ca.agent_id = $1 AND ca.followup_status = 'pending') AS next_followup
     FROM leads l
     LEFT JOIN projects p ON p.id = l.project_id
     LEFT JOIN plots pl ON pl.id = l.plot_id
     WHERE ${where.join(' AND ')}
     ORDER BY ${orderBy}`,
    params
  );

  res.json(rows);
}));

/* ---------- SINGLE CLIENT DETAIL (ownership enforced) ---------- */
router.get('/clients/:id', asyncHandler(async (req, res) => {
  const agentId = req.user.id;
  const id = parsePositiveInt(req.params.id);
  if (!id) return res.status(404).json({ message: 'Client not found' });

  const clientRes = await pool.query(
    `SELECT l.id, l.name, l.email, l.phone, l.message, l.status, l.notes,
            l.project_id, l.plot_id, l.created_at, l.assigned_at, l.updated_at,
            p.name AS project_name, p.slug AS project_slug, p.location AS project_location,
            pl.plot_number, pl.size_sqft, pl.price AS plot_price, pl.facing AS plot_facing
     FROM leads l
     LEFT JOIN projects p ON p.id = l.project_id
     LEFT JOIN plots pl ON pl.id = l.plot_id
     WHERE l.id = $1 AND l.assigned_agent_id = $2`,
    [id, agentId]
  );
  if (!clientRes.rows[0]) return res.status(404).json({ message: 'Client not found' });

  const [historyRes, activitiesRes] = await Promise.all([
    pool.query(
      `SELECT h.*, u.username AS updated_by_name, u.role AS updated_by_role
       FROM lead_status_history h
       LEFT JOIN users u ON u.id = h.updated_by
       WHERE h.inquiry_id = $1
       ORDER BY h.created_at DESC`,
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
    client: clientRes.rows[0],
    status_history: historyRes.rows,
    activities: activitiesRes.rows,
  });
}));

/* ---------- UPDATE CLIENT STATUS (transactional + history) ---------- */
router.patch('/clients/:id/status', asyncHandler(async (req, res) => {
  const agentId = req.user.id;
  const id = parsePositiveInt(req.params.id);
  if (!id) return res.status(404).json({ message: 'Client not found' });

  const nextStatus = String(req.body?.status || '').trim();
  if (!LEAD_STATUSES.includes(nextStatus)) {
    return res.status(400).json({ message: 'Invalid status' });
  }
  const note = String(req.body?.note || '').trim().slice(0, 500);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const found = await client.query(
      'SELECT id, status FROM leads WHERE id = $1 AND assigned_agent_id = $2 FOR UPDATE',
      [id, agentId]
    );
    if (!found.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Client not found' });
    }
    const previousStatus = found.rows[0].status;

    const updated = await client.query(
      'UPDATE leads SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
      [nextStatus, id]
    );

    if (previousStatus !== nextStatus) {
      await client.query(
        `INSERT INTO lead_status_history (inquiry_id, previous_status, new_status, updated_by, note)
         VALUES ($1, $2, $3, $4, $5)`,
        [id, previousStatus, nextStatus, agentId, note]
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

/* ---------- UPDATE CLIENT NOTES (ownership enforced) ---------- */
router.patch('/clients/:id/notes', asyncHandler(async (req, res) => {
  const agentId = req.user.id;
  const id = parsePositiveInt(req.params.id);
  if (!id) return res.status(404).json({ message: 'Client not found' });

  const notes = String(req.body?.notes ?? '');
  if (notes.length > 2000) return res.status(400).json({ message: 'Notes are too long (max 2000 characters)' });

  const { rows } = await pool.query(
    `UPDATE leads SET notes = $1, updated_at = NOW()
     WHERE id = $2 AND assigned_agent_id = $3
     RETURNING id, notes, updated_at`,
    [notes, id, agentId]
  );
  if (!rows[0]) return res.status(404).json({ message: 'Client not found' });
  res.json(rows[0]);
}));

/* ---------- RECORD CLIENT ACTIVITY / SCHEDULE FOLLOW-UP ---------- */
router.post('/clients/:id/activities', asyncHandler(async (req, res) => {
  const agentId = req.user.id;
  const id = parsePositiveInt(req.params.id);
  if (!id) return res.status(404).json({ message: 'Client not found' });

  const activityType = String(req.body?.activity_type || '').trim();
  if (!ACTIVITY_TYPES.includes(activityType)) {
    return res.status(400).json({ message: 'Invalid activity type' });
  }
  const description = String(req.body?.description || '').trim();
  if (!description || description.length > 2000) {
    return res.status(400).json({ message: 'Description is required (max 2000 characters)' });
  }
  const nextFollowup = parseOptionalTimestamp(req.body?.next_followup);
  if (Number.isNaN(nextFollowup)) {
    return res.status(400).json({ message: 'Invalid follow-up date/time' });
  }

  const ownership = await pool.query(
    'SELECT id FROM leads WHERE id = $1 AND assigned_agent_id = $2',
    [id, agentId]
  );
  if (!ownership.rows[0]) return res.status(404).json({ message: 'Client not found' });

  const { rows } = await pool.query(
    `INSERT INTO client_activities
       (inquiry_id, agent_id, activity_type, description, next_followup, followup_status)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [id, agentId, activityType, description, nextFollowup, nextFollowup ? 'pending' : null]
  );
  res.status(201).json(rows[0]);
}));

/* ---------- MY ACTIVITY HISTORY ---------- */
router.get('/activities', asyncHandler(async (req, res) => {
  const agentId = req.user.id;
  const typeFilter = String(req.query.type || '').trim();
  const params = [agentId];
  const where = ['ca.agent_id = $1', 'l.assigned_agent_id = $1'];

  if (typeFilter && ACTIVITY_TYPES.includes(typeFilter)) {
    params.push(typeFilter);
    where.push(`ca.activity_type = $${params.length}`);
  }

  const { rows } = await pool.query(
    `SELECT ca.*, l.name AS client_name, l.status AS client_status,
            p.name AS project_name, pl.plot_number
     FROM client_activities ca
     JOIN leads l ON l.id = ca.inquiry_id
     LEFT JOIN projects p ON p.id = l.project_id
     LEFT JOIN plots pl ON pl.id = l.plot_id
     WHERE ${where.join(' AND ')}
     ORDER BY ca.created_at DESC
     LIMIT 300`,
    params
  );
  res.json(rows);
}));

/* ---------- FOLLOW-UPS ---------- */
router.get('/followups', asyncHandler(async (req, res) => {
  const agentId = req.user.id;
  const bucket = String(req.query.bucket || 'all').trim().toLowerCase();
  const where = ['ca.agent_id = $1', 'l.assigned_agent_id = $1', 'ca.next_followup IS NOT NULL'];

  if (bucket === 'today') {
    where.push(
      "ca.followup_status = 'pending' AND ca.next_followup >= date_trunc('day', NOW()) AND ca.next_followup < date_trunc('day', NOW()) + interval '1 day'"
    );
  } else if (bucket === 'upcoming') {
    where.push("ca.followup_status = 'pending' AND ca.next_followup >= date_trunc('day', NOW()) + interval '1 day'");
  } else if (bucket === 'overdue') {
    where.push("ca.followup_status = 'pending' AND ca.next_followup < date_trunc('day', NOW())");
  } else if (bucket === 'completed') {
    where.push("ca.followup_status = 'completed'");
  }

  const { rows } = await pool.query(
    `SELECT ca.*, l.name AS client_name, l.phone AS client_phone, l.email AS client_email,
            l.status AS client_status, p.name AS project_name, pl.plot_number
     FROM client_activities ca
     JOIN leads l ON l.id = ca.inquiry_id
     LEFT JOIN projects p ON p.id = l.project_id
     LEFT JOIN plots pl ON pl.id = l.plot_id
     WHERE ${where.join(' AND ')}
     ORDER BY (ca.followup_status = 'pending') DESC, ca.next_followup ASC`,
    [agentId]
  );

  res.json(rows);
}));

router.patch('/followups/:activityId', asyncHandler(async (req, res) => {
  const agentId = req.user.id;
  const activityId = parsePositiveInt(req.params.activityId);
  if (!activityId) return res.status(404).json({ message: 'Follow-up not found' });

  const sets = [];
  const values = [];

  if (req.body?.description !== undefined) {
    const description = String(req.body.description || '').trim();
    if (!description || description.length > 2000) {
      return res.status(400).json({ message: 'Description is required (max 2000 characters)' });
    }
    values.push(description);
    sets.push(`description = $${values.length}`);
  }
  if (req.body?.next_followup !== undefined) {
    const ts = parseOptionalTimestamp(req.body.next_followup);
    if (!ts || Number.isNaN(ts)) {
      return res.status(400).json({ message: 'Please provide a valid follow-up date/time' });
    }
    values.push(ts);
    sets.push(`next_followup = $${values.length}`);
  }
  if (req.body?.followup_status !== undefined) {
    const status = String(req.body.followup_status);
    if (!['pending', 'completed'].includes(status)) {
      return res.status(400).json({ message: 'Invalid follow-up status' });
    }
    values.push(status);
    sets.push(`followup_status = $${values.length}`);
    sets.push(status === 'completed' ? 'completed_at = NOW()' : 'completed_at = NULL');
  }
  if (!sets.length) return res.status(400).json({ message: 'Nothing to update' });

  values.push(activityId, agentId);
  const { rows } = await pool.query(
    `UPDATE client_activities ca
     SET ${sets.join(', ')}, updated_at = NOW()
     FROM leads l
     WHERE ca.id = $${values.length - 1}
       AND ca.inquiry_id = l.id
       AND ca.agent_id = $${values.length}
       AND l.assigned_agent_id = $${values.length}
       AND ca.next_followup IS NOT NULL
     RETURNING ca.*`,
    values
  );
  if (!rows[0]) return res.status(404).json({ message: 'Follow-up not found' });
  res.json(rows[0]);
}));

export default router;
