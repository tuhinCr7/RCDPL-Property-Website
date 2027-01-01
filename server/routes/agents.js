/**
 * Route map:
 * GET    /api/admin/agents - list agent accounts (manager only).
 * POST   /api/admin/agents - create an agent account (manager only).
 * GET    /api/admin/agents/:id - read agent details (manager only).
 * PATCH  /api/admin/agents/:id - update agent details or active state (manager only).
 * POST   /api/admin/agents/:id/reset-password - reset an agent password (manager only).
 * GET    /api/admin/assignments - list project-agent assignments (manager only).
 * GET    /api/admin/assignments/project/:projectId - list assignments for one project.
 * POST   /api/admin/assignments - assign an agent to a project.
 * PATCH  /api/admin/assignments/:id/deactivate - deactivate a project assignment.
 * PATCH  /api/admin/assignments/:id/activate - reactivate a project assignment.
 * GET    /api/admin/reports/agents - read agent performance reports.
 */
import express from 'express';
import bcrypt from 'bcryptjs';
import { pool } from '../db.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import {
  LEAD_STATUSES,
  MANAGERS,
  isValidEmail,
  isValidPhone,
  parseOptionalTimestamp,
  parsePositiveInt,
} from '../utils/crm.js';

const router = express.Router();

const RANKING_SQL = `
  WITH review_stats AS (
    SELECT r.agent_id, COUNT(*)::int AS review_count, AVG(r.rating)::numeric AS average_rating
    FROM agent_ratings r
    LEFT JOIN agent_feedback_invitations i ON i.id = r.invitation_id
    WHERE r.customer_id IS NOT NULL OR i.used_at IS NOT NULL
    GROUP BY r.agent_id
  ), lead_stats AS (
    SELECT assigned_agent_id AS agent_id, COUNT(*)::int AS assigned_inquiries,
           COUNT(*) FILTER (WHERE status IN ('contacted', 'interested', 'site_visit_scheduled', 'negotiation', 'booked', 'closed'))::int AS contacted_inquiries,
           COUNT(*) FILTER (WHERE status = 'booked')::int AS converted_inquiries
    FROM leads WHERE assigned_agent_id IS NOT NULL GROUP BY assigned_agent_id
  ), prior AS (
    SELECT COALESCE(AVG(r.rating), 3.0)::numeric AS average_rating
    FROM agent_ratings r
    LEFT JOIN agent_feedback_invitations i ON i.id = r.invitation_id
    WHERE r.customer_id IS NOT NULL OR i.used_at IS NOT NULL
  ), scored AS (
    SELECT u.id, u.username, u.email, u.phone, u.is_active,
           COALESCE(rs.review_count, 0)::int AS review_count,
           ROUND(rs.average_rating, 2) AS average_rating,
           COALESCE(ls.assigned_inquiries, 0)::int AS assigned_inquiries,
           COALESCE(ls.contacted_inquiries, 0)::int AS contacted_inquiries,
           COALESCE(ls.converted_inquiries, 0)::int AS converted_inquiries,
           ROUND(((COALESCE(rs.average_rating, prior.average_rating) * COALESCE(rs.review_count, 0)
             + prior.average_rating * 5) / (COALESCE(rs.review_count, 0) + 5))::numeric, 2) AS bayesian_rating
    FROM users u LEFT JOIN review_stats rs ON rs.agent_id = u.id
    LEFT JOIN lead_stats ls ON ls.agent_id = u.id CROSS JOIN prior
    WHERE u.role = 'agent'
  ), positioned AS (
    SELECT scored.*,
           ROW_NUMBER() OVER (ORDER BY (review_count >= 5) DESC, bayesian_rating DESC,
             review_count DESC, username ASC)::int AS all_position
    FROM scored
  )
  SELECT positioned.*, (review_count >= 5) AS eligible,
         CASE WHEN review_count >= 5 THEN all_position ELSE NULL END AS leaderboard_position,
         CASE WHEN assigned_inquiries > 0 THEN ROUND(contacted_inquiries::numeric / assigned_inquiries * 100, 1) ELSE 0 END AS contact_rate,
         CASE WHEN contacted_inquiries > 0 THEN ROUND(converted_inquiries::numeric / contacted_inquiries * 100, 1) ELSE 0 END AS conversion_rate
  FROM positioned
  ORDER BY (review_count >= 5) DESC, bayesian_rating DESC, review_count DESC, username ASC`;

// Every route under /api/admin requires an authenticated manager/admin.
router.use(authenticate, requireRole(...MANAGERS));

/* ---------- AGENTS CRUD ---------- */

router.get('/agents', asyncHandler(async (req, res) => {
  const q = String(req.query.q || '').trim();
  const activeParam = String(req.query.active || '').trim().toLowerCase();
  const where = ["u.role = 'agent'"];
  const params = [];

  if (activeParam === 'true' || activeParam === 'false') {
    params.push(activeParam === 'true');
    where.push(`u.is_active = $${params.length}`);
  }
  if (q) {
    params.push(`%${q.replace(/[\\%_]/g, '\\$&')}%`);
    where.push(`(u.username ILIKE $${params.length} OR u.email ILIKE $${params.length} OR COALESCE(u.phone, '') ILIKE $${params.length})`);
  }

  const { rows } = await pool.query(
    `SELECT
       u.id, u.username, u.email, u.phone, u.role, u.is_active, u.created_at, u.updated_at,
       (SELECT COUNT(*)::int FROM project_agents pa WHERE pa.agent_id = u.id AND pa.status = 'active') AS assigned_projects_count,
       (SELECT COALESCE(ARRAY_AGG(p.name ORDER BY p.name), ARRAY[]::text[])
        FROM project_agents pa JOIN projects p ON p.id = pa.project_id
        WHERE pa.agent_id = u.id AND pa.status = 'active') AS assigned_project_names,
       (SELECT COUNT(*)::int FROM leads l WHERE l.assigned_agent_id = u.id) AS total_clients,
       (SELECT COUNT(*)::int FROM leads l WHERE l.assigned_agent_id = u.id AND l.status = 'booked') AS booked_clients,
       (SELECT COUNT(*)::int FROM client_activities ca
        WHERE ca.agent_id = u.id AND ca.followup_status = 'pending') AS pending_followups
     FROM users u
     WHERE ${where.join(' AND ')}
     ORDER BY u.created_at DESC`,
    params
  );
  res.json(rows);
}));

router.post('/agents', asyncHandler(async (req, res) => {
  const name = String(req.body?.username || req.body?.name || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const phone = String(req.body?.phone || '').trim();
  const password = String(req.body?.password || '');

  if (!name || name.length > 50) return res.status(400).json({ message: 'Agent name is required (max 50 characters)' });
  if (!isValidEmail(email)) return res.status(400).json({ message: 'Please enter a valid email address' });
  if (phone && !isValidPhone(phone)) return res.status(400).json({ message: 'Please enter a valid phone number' });
  if (password.length < 8) return res.status(400).json({ message: 'Initial password must be at least 8 characters' });

  const hash = await bcrypt.hash(password, 10);
  try {
    const { rows } = await pool.query(
      `INSERT INTO users (username, email, phone, password_hash, role, is_active)
       VALUES ($1, $2, $3, $4, 'agent', TRUE)
       RETURNING id, username, email, phone, role, is_active, created_at, updated_at`,
      [name, email, phone || null, hash]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ message: 'An account with that name or email already exists' });
    throw err;
  }
}));

router.get('/agents/:id', asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) return res.status(404).json({ message: 'Agent not found' });

  const agentRes = await pool.query(
    `SELECT id, username, email, phone, role, is_active, created_at, updated_at
     FROM users WHERE id = $1 AND role = 'agent'`,
    [id]
  );
  const agent = agentRes.rows[0];
  if (!agent) return res.status(404).json({ message: 'Agent not found' });

  const [projectsRes, clientsRes, activitiesRes, followupsRes, statusHistoryRes] = await Promise.all([
    pool.query(
      `SELECT pa.id, pa.project_id, pa.status, pa.assigned_at, pa.updated_at,
              p.name, p.slug, p.location, p.cover_image, p.development_status,
              u.username AS assigned_by_name,
              (SELECT COUNT(*)::int FROM leads l WHERE l.project_id = p.id AND l.assigned_agent_id = $1) AS agent_clients_count
       FROM project_agents pa
       JOIN projects p ON p.id = pa.project_id
       LEFT JOIN users u ON u.id = pa.assigned_by
       WHERE pa.agent_id = $1
       ORDER BY (pa.status = 'active') DESC, pa.assigned_at DESC`,
      [id]
    ),
    pool.query(
      `SELECT l.id, l.name, l.email, l.phone, l.status, l.created_at, l.assigned_at, l.updated_at,
              p.name AS project_name, p.slug AS project_slug, pl.plot_number,
              (SELECT MAX(ca.created_at) FROM client_activities ca WHERE ca.inquiry_id = l.id) AS last_contact_at,
              (SELECT MIN(ca.next_followup) FROM client_activities ca WHERE ca.inquiry_id = l.id AND ca.followup_status = 'pending') AS next_followup
       FROM leads l
       LEFT JOIN projects p ON p.id = l.project_id
       LEFT JOIN plots pl ON pl.id = l.plot_id
       WHERE l.assigned_agent_id = $1
       ORDER BY l.updated_at DESC`,
      [id]
    ),
    pool.query(
      `SELECT ca.*, l.name AS client_name, p.name AS project_name
       FROM client_activities ca
       JOIN leads l ON l.id = ca.inquiry_id
       LEFT JOIN projects p ON p.id = l.project_id
       WHERE ca.agent_id = $1
       ORDER BY ca.created_at DESC
       LIMIT 100`,
      [id]
    ),
    pool.query(
      `SELECT ca.*, l.name AS client_name, l.phone AS client_phone, p.name AS project_name
       FROM client_activities ca
       JOIN leads l ON l.id = ca.inquiry_id
       LEFT JOIN projects p ON p.id = l.project_id
       WHERE ca.agent_id = $1 AND ca.next_followup IS NOT NULL
       ORDER BY (ca.followup_status = 'pending') DESC, ca.next_followup ASC
       LIMIT 100`,
      [id]
    ),
    pool.query(
      `SELECT h.*, l.name AS client_name, u.username AS updated_by_name
       FROM lead_status_history h
       JOIN leads l ON l.id = h.inquiry_id
       LEFT JOIN users u ON u.id = h.updated_by
       WHERE h.updated_by = $1 OR l.assigned_agent_id = $1
       ORDER BY h.created_at DESC
       LIMIT 100`,
      [id]
    ),
  ]);

  res.json({
    agent,
    projects: projectsRes.rows,
    clients: clientsRes.rows,
    activities: activitiesRes.rows,
    followups: followupsRes.rows,
    status_history: statusHistoryRes.rows,
  });
}));

router.patch('/agents/:id', asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) return res.status(404).json({ message: 'Agent not found' });

  const sets = [];
  const values = [];

  if (req.body?.username !== undefined || req.body?.name !== undefined) {
    const name = String(req.body.username ?? req.body.name).trim();
    if (!name || name.length > 50) return res.status(400).json({ message: 'Agent name must be 1–50 characters' });
    values.push(name);
    sets.push(`username = $${values.length}`);
  }
  if (req.body?.email !== undefined) {
    const email = String(req.body.email).trim().toLowerCase();
    if (!isValidEmail(email)) return res.status(400).json({ message: 'Please enter a valid email address' });
    values.push(email);
    sets.push(`email = $${values.length}`);
  }
  if (req.body?.phone !== undefined) {
    const phone = String(req.body.phone || '').trim();
    if (phone && !isValidPhone(phone)) return res.status(400).json({ message: 'Please enter a valid phone number' });
    values.push(phone || null);
    sets.push(`phone = $${values.length}`);
  }
  if (req.body?.is_active !== undefined) {
    if (typeof req.body.is_active !== 'boolean') {
      return res.status(400).json({ message: 'is_active must be a boolean' });
    }
    values.push(req.body.is_active);
    sets.push(`is_active = $${values.length}`);
  }
  if (!sets.length) return res.status(400).json({ message: 'Nothing to update' });

  values.push(id);
  try {
    const { rows } = await pool.query(
      `UPDATE users SET ${sets.join(', ')}, updated_at = NOW()
       WHERE id = $${values.length} AND role = 'agent'
       RETURNING id, username, email, phone, role, is_active, created_at, updated_at`,
      values
    );
    if (!rows[0]) return res.status(404).json({ message: 'Agent not found' });
    res.json(rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ message: 'An account with that name or email already exists' });
    throw err;
  }
}));

router.post('/agents/:id/reset-password', asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) return res.status(404).json({ message: 'Agent not found' });
  const password = String(req.body?.password || '');
  if (password.length < 8) return res.status(400).json({ message: 'Password must be at least 8 characters' });

  const hash = await bcrypt.hash(password, 10);
  const { rows } = await pool.query(
    `UPDATE users SET password_hash = $1, updated_at = NOW()
     WHERE id = $2 AND role = 'agent'
     RETURNING id, username`,
    [hash, id]
  );
  if (!rows[0]) return res.status(404).json({ message: 'Agent not found' });
  res.json({ message: `Password reset for ${rows[0].username}` });
}));

/* ---------- PROJECT <-> AGENT ASSIGNMENTS ---------- */

router.get('/assignments', asyncHandler(async (req, res) => {
  const [projectsRes, assignmentsRes] = await Promise.all([
    pool.query(
      `SELECT p.id, p.name, p.slug, p.location, p.development_status, p.cover_image,
              (SELECT COUNT(*)::int FROM leads l WHERE l.project_id = p.id) AS total_inquiries,
              (SELECT COUNT(*)::int FROM leads l WHERE l.project_id = p.id AND l.assigned_agent_id IS NULL) AS unassigned_inquiries,
              (SELECT COUNT(*)::int FROM project_agents pa WHERE pa.project_id = p.id AND pa.status = 'active') AS active_agents_count
       FROM projects p
       ORDER BY p.name ASC`
    ),
    pool.query(
      `SELECT pa.id, pa.project_id, pa.agent_id, pa.status, pa.assigned_at, pa.updated_at,
              u.username AS agent_name, u.email AS agent_email, u.phone AS agent_phone, u.is_active AS agent_is_active,
              ab.username AS assigned_by_name,
              (SELECT COUNT(*)::int FROM leads l WHERE l.project_id = pa.project_id AND l.assigned_agent_id = pa.agent_id) AS managed_clients
       FROM project_agents pa
       JOIN users u ON u.id = pa.agent_id
       LEFT JOIN users ab ON ab.id = pa.assigned_by
       ORDER BY (pa.status = 'active') DESC, pa.assigned_at DESC`
    ),
  ]);

  const byProject = new Map();
  for (const row of assignmentsRes.rows) {
    const list = byProject.get(row.project_id) || [];
    list.push(row);
    byProject.set(row.project_id, list);
  }

  res.json(
    projectsRes.rows.map((project) => ({
      ...project,
      assignments: byProject.get(project.id) || [],
    }))
  );
}));

router.get('/assignments/project/:projectId', asyncHandler(async (req, res) => {
  const projectId = parsePositiveInt(req.params.projectId);
  if (!projectId) return res.status(404).json({ message: 'Project not found' });

  const projRes = await pool.query(
    'SELECT id, name, slug, location, development_status, cover_image FROM projects WHERE id = $1',
    [projectId]
  );
  if (!projRes.rows[0]) return res.status(404).json({ message: 'Project not found' });

  const [assignmentsRes, inquiriesRes] = await Promise.all([
    pool.query(
      `SELECT pa.id, pa.project_id, pa.agent_id, pa.status, pa.assigned_at, pa.updated_at,
              u.username AS agent_name, u.email AS agent_email, u.phone AS agent_phone, u.is_active AS agent_is_active,
              ab.username AS assigned_by_name,
              (SELECT COUNT(*)::int FROM leads l WHERE l.project_id = $1 AND l.assigned_agent_id = pa.agent_id) AS managed_clients
       FROM project_agents pa
       JOIN users u ON u.id = pa.agent_id
       LEFT JOIN users ab ON ab.id = pa.assigned_by
       WHERE pa.project_id = $1
       ORDER BY (pa.status = 'active') DESC, pa.assigned_at DESC`,
      [projectId]
    ),
    pool.query(
      `SELECT l.id, l.name, l.phone, l.email, l.status, l.created_at, l.assigned_agent_id,
              pl.plot_number, u.username AS assigned_agent_name
       FROM leads l
       LEFT JOIN plots pl ON pl.id = l.plot_id
       LEFT JOIN users u ON u.id = l.assigned_agent_id
       WHERE l.project_id = $1
       ORDER BY l.created_at DESC`,
      [projectId]
    ),
  ]);

  res.json({
    project: projRes.rows[0],
    assignments: assignmentsRes.rows,
    inquiries: inquiriesRes.rows,
  });
}));

router.post('/assignments', asyncHandler(async (req, res) => {
  const projectId = parsePositiveInt(req.body?.project_id);
  const rawAgentIds = Array.isArray(req.body?.agent_ids)
    ? req.body.agent_ids
    : req.body?.agent_id !== undefined
      ? [req.body.agent_id]
      : [];
  const agentIds = [...new Set(rawAgentIds.map(parsePositiveInt).filter(Boolean))];

  if (!projectId) return res.status(400).json({ message: 'Please select a valid project' });
  if (!agentIds.length) return res.status(400).json({ message: 'Please select at least one active agent' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const proj = await client.query('SELECT id FROM projects WHERE id = $1', [projectId]);
    if (!proj.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Project not found' });
    }

    const validAgents = await client.query(
      `SELECT id FROM users WHERE id = ANY($1::int[]) AND role = 'agent' AND is_active = TRUE`,
      [agentIds]
    );
    if (validAgents.rows.length !== agentIds.length) {
      await client.query('ROLLBACK');
      return res.status(400).json({ message: 'All selected users must be active agents' });
    }

    const created = [];
    const skipped = [];
    for (const agentId of agentIds) {
      const existing = await client.query(
        `SELECT id FROM project_agents WHERE project_id = $1 AND agent_id = $2 AND status = 'active'`,
        [projectId, agentId]
      );
      if (existing.rows[0]) {
        skipped.push(agentId);
        continue;
      }
      const inserted = await client.query(
        `INSERT INTO project_agents (project_id, agent_id, assigned_by, status)
         VALUES ($1, $2, $3, 'active')
         RETURNING *`,
        [projectId, agentId, req.user.id]
      );
      created.push(inserted.rows[0]);
    }

    await client.query('COMMIT');
    res.status(201).json({
      message: created.length
        ? `Assigned ${created.length} agent${created.length === 1 ? '' : 's'} to the project.`
        : 'Selected agents are already assigned to this project.',
      created,
      skipped,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}));

router.patch('/assignments/:id/deactivate', asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) return res.status(404).json({ message: 'Assignment not found' });

  const { rows } = await pool.query(
    `UPDATE project_agents SET status = 'inactive', updated_at = NOW()
     WHERE id = $1 RETURNING *`,
    [id]
  );
  if (!rows[0]) return res.status(404).json({ message: 'Assignment not found' });
  res.json(rows[0]);
}));

router.patch('/assignments/:id/activate', asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) return res.status(404).json({ message: 'Assignment not found' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const found = await client.query(
      `SELECT pa.*, u.is_active AS agent_is_active
       FROM project_agents pa JOIN users u ON u.id = pa.agent_id
       WHERE pa.id = $1`,
      [id]
    );
    const assignment = found.rows[0];
    if (!assignment) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Assignment not found' });
    }
    if (!assignment.agent_is_active) {
      await client.query('ROLLBACK');
      return res.status(400).json({ message: 'Cannot activate assignment for a deactivated agent' });
    }
    const duplicate = await client.query(
      `SELECT 1 FROM project_agents WHERE project_id = $1 AND agent_id = $2 AND status = 'active' AND id <> $3`,
      [assignment.project_id, assignment.agent_id, id]
    );
    if (duplicate.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(409).json({ message: 'This agent already has an active assignment for this project' });
    }
    const updated = await client.query(
      `UPDATE project_agents SET status = 'active', assigned_by = $1, assigned_at = NOW(), updated_at = NOW()
       WHERE id = $2 RETURNING *`,
      [req.user.id, id]
    );
    await client.query('COMMIT');
    res.json(updated.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}));

/* ---------- PERFORMANCE REPORTS ---------- */

router.get('/agent-rankings', asyncHandler(async (req, res) => {
  const { rows } = await pool.query(RANKING_SQL);
  res.json(rows);
}));

router.get('/performance', asyncHandler(async (req, res) => {
  const [metricsRes, rankingsRes, distributionRes, trendsRes] = await Promise.all([
    pool.query(
      `SELECT (SELECT COUNT(*)::int FROM users WHERE role = 'agent') AS total_agents,
              (SELECT COUNT(*)::int FROM agent_ratings r LEFT JOIN agent_feedback_invitations i ON i.id = r.invitation_id
               WHERE r.customer_id IS NOT NULL OR i.used_at IS NOT NULL) AS total_reviews,
              (SELECT COALESCE(ROUND(AVG(r.rating)::numeric, 2), 0) FROM agent_ratings r
               LEFT JOIN agent_feedback_invitations i ON i.id = r.invitation_id
               WHERE r.customer_id IS NOT NULL OR i.used_at IS NOT NULL) AS average_rating,
              (SELECT COUNT(*)::int FROM leads WHERE status IN ('contacted', 'interested', 'site_visit_scheduled', 'negotiation', 'booked', 'closed')) AS contacted_inquiries`
    ),
    pool.query(RANKING_SQL),
    pool.query(
      `SELECT stars.rating, COUNT(r.id) FILTER (WHERE r.customer_id IS NOT NULL OR i.used_at IS NOT NULL)::int AS review_count
       FROM generate_series(1, 5) AS stars(rating)
       LEFT JOIN agent_ratings r ON ROUND(r.rating)::int = stars.rating
       LEFT JOIN agent_feedback_invitations i ON i.id = r.invitation_id
       GROUP BY stars.rating ORDER BY stars.rating`
    ),
    pool.query(
      `WITH months AS (
         SELECT generate_series(date_trunc('month', NOW()) - INTERVAL '11 months', date_trunc('month', NOW()), INTERVAL '1 month') AS month
       ), review_months AS (
         SELECT date_trunc('month', r.created_at) AS month, COUNT(*)::int AS review_count,
                ROUND(AVG(r.rating)::numeric, 2) AS average_rating
         FROM agent_ratings r LEFT JOIN agent_feedback_invitations i ON i.id = r.invitation_id
         WHERE (r.customer_id IS NOT NULL OR i.used_at IS NOT NULL)
           AND r.created_at >= date_trunc('month', NOW()) - INTERVAL '11 months'
         GROUP BY date_trunc('month', r.created_at)
       )
       SELECT to_char(months.month, 'YYYY-MM') AS month,
              COALESCE(review_months.review_count, 0)::int AS review_count,
              COALESCE(review_months.average_rating, 0) AS average_rating
       FROM months LEFT JOIN review_months USING (month) ORDER BY months.month`
    ),
  ]);
  res.json({ ...metricsRes.rows[0], rankings: rankingsRes.rows, rating_distribution: distributionRes.rows, monthly_trends: trendsRes.rows });
}));

router.get('/performance/agents/:id', asyncHandler(async (req, res) => {
  const agentId = parsePositiveInt(req.params.id);
  if (!agentId) return res.status(404).json({ message: 'Agent not found' });
  const [rankingsRes, reviewsRes, distributionRes, inquiriesRes, monthlyRes] = await Promise.all([
    pool.query(`${RANKING_SQL.replace(/;$/, '')} `),
    pool.query(
      `SELECT r.id, r.rating, r.review, r.professionalism, r.responsiveness,
              r.communication_quality, r.problem_resolution, r.recommend, r.created_at, COALESCE(l.name, 'Customer') AS customer_name,
              p.name AS project_name, pl.plot_number
       FROM agent_ratings r LEFT JOIN agent_feedback_invitations i ON i.id = r.invitation_id
       JOIN leads l ON l.id = r.inquiry_id LEFT JOIN projects p ON p.id = l.project_id
       LEFT JOIN plots pl ON pl.id = l.plot_id
       WHERE r.agent_id = $1 AND (r.customer_id IS NOT NULL OR i.used_at IS NOT NULL) ORDER BY r.created_at DESC`,
      [agentId]
    ),
    pool.query(
      `SELECT stars.rating, COUNT(r.id) FILTER (WHERE r.customer_id IS NOT NULL OR i.used_at IS NOT NULL)::int AS review_count
       FROM generate_series(1, 5) AS stars(rating)
       LEFT JOIN agent_ratings r ON r.agent_id = $1 AND ROUND(r.rating)::int = stars.rating
       LEFT JOIN agent_feedback_invitations i ON i.id = r.invitation_id
       GROUP BY stars.rating ORDER BY stars.rating`,
      [agentId]
    ),
    pool.query(
      `SELECT l.id, l.name AS customer_name, l.status, l.created_at, p.name AS project_name, pl.plot_number,
              EXISTS (SELECT 1 FROM lead_status_history h WHERE h.inquiry_id = l.id AND h.new_status = 'contacted') AS was_contacted
       FROM leads l LEFT JOIN projects p ON p.id = l.project_id LEFT JOIN plots pl ON pl.id = l.plot_id
       WHERE l.assigned_agent_id = $1 ORDER BY l.created_at DESC`,
      [agentId]
    ),
    pool.query(
      `WITH months AS (
         SELECT generate_series(date_trunc('month', NOW()) - INTERVAL '11 months', date_trunc('month', NOW()), INTERVAL '1 month') AS month
       ), lead_months AS (
         SELECT date_trunc('month', created_at) AS month, COUNT(*)::int AS assigned_inquiries,
                COUNT(*) FILTER (WHERE status IN ('contacted', 'interested', 'site_visit_scheduled', 'negotiation', 'booked', 'closed'))::int AS contacted_inquiries,
                COUNT(*) FILTER (WHERE status = 'booked')::int AS converted_inquiries
         FROM leads WHERE assigned_agent_id = $1
           AND created_at >= date_trunc('month', NOW()) - INTERVAL '11 months'
         GROUP BY date_trunc('month', created_at)
       ), review_months AS (
         SELECT date_trunc('month', r.created_at) AS month, COUNT(*)::int AS review_count,
                ROUND(AVG(r.rating)::numeric, 2) AS average_rating
         FROM agent_ratings r LEFT JOIN agent_feedback_invitations i ON i.id = r.invitation_id
         WHERE r.agent_id = $1 AND (r.customer_id IS NOT NULL OR i.used_at IS NOT NULL)
           AND r.created_at >= date_trunc('month', NOW()) - INTERVAL '11 months'
         GROUP BY date_trunc('month', r.created_at)
       )
       SELECT to_char(months.month, 'YYYY-MM') AS month,
              COALESCE(l.assigned_inquiries, 0)::int AS assigned_inquiries,
              COALESCE(l.contacted_inquiries, 0)::int AS contacted_inquiries,
              COALESCE(l.converted_inquiries, 0)::int AS converted_inquiries,
              COALESCE(r.review_count, 0)::int AS review_count,
              COALESCE(r.average_rating, 0) AS average_rating
       FROM months LEFT JOIN lead_months l USING (month) LEFT JOIN review_months r USING (month)
       ORDER BY months.month`,
      [agentId]
    ),
  ]);
  const agent = rankingsRes.rows.find((row) => row.id === agentId);
  if (!agent) return res.status(404).json({ message: 'Agent not found' });
  res.json({ agent, reviews: reviewsRes.rows, rating_distribution: distributionRes.rows, inquiries: inquiriesRes.rows, monthly_history: monthlyRes.rows });
}));

router.get('/reports/agents', asyncHandler(async (req, res) => {
  const agentId = req.query.agentId ? parsePositiveInt(req.query.agentId) : null;
  const projectId = req.query.projectId ? parsePositiveInt(req.query.projectId) : null;
  const statusFilter = String(req.query.status || '').trim();
  const fromTs = parseOptionalTimestamp(req.query.from);
  const toRaw = req.query.to ? `${String(req.query.to).slice(0, 10)}T23:59:59.999Z` : null;
  const toTs = parseOptionalTimestamp(toRaw);

  if (statusFilter && !LEAD_STATUSES.includes(statusFilter)) {
    return res.status(400).json({ message: 'Invalid status filter' });
  }
  if (Number.isNaN(fromTs) || Number.isNaN(toTs)) {
    return res.status(400).json({ message: 'Invalid date range' });
  }

  const agentWhere = ["u.role = 'agent'"];
  const params = [];
  if (agentId) {
    params.push(agentId);
    agentWhere.push(`u.id = $${params.length}`);
  }

  const leadConds = ['l.assigned_agent_id = u.id'];
  const actConds = ['ca.agent_id = u.id'];
  if (projectId) {
    params.push(projectId);
    leadConds.push(`l.project_id = $${params.length}`);
    actConds.push(`l2.project_id = $${params.length}`);
  }
  if (statusFilter) {
    params.push(statusFilter);
    leadConds.push(`l.status = $${params.length}`);
    actConds.push(`l2.status = $${params.length}`);
  }
  if (fromTs) {
    params.push(fromTs);
    leadConds.push(`l.created_at >= $${params.length}`);
    actConds.push(`ca.created_at >= $${params.length}`);
  }
  if (toTs) {
    params.push(toTs);
    leadConds.push(`l.created_at <= $${params.length}`);
    actConds.push(`ca.created_at <= $${params.length}`);
  }

  const leadJoinWhere = leadConds.join(' AND ');
  const actWhere = actConds.join(' AND ');

  const { rows } = await pool.query(
    `SELECT
       u.id, u.username, u.email, u.phone, u.is_active,
       (SELECT COUNT(*)::int FROM project_agents pa WHERE pa.agent_id = u.id AND pa.status = 'active') AS assigned_projects,
       (SELECT COUNT(*)::int FROM leads l WHERE ${leadJoinWhere}) AS total_clients,
       (SELECT COUNT(*)::int FROM leads l WHERE ${leadJoinWhere} AND l.status = 'new') AS new_count,
       (SELECT COUNT(*)::int FROM leads l WHERE ${leadJoinWhere} AND l.status = 'assigned') AS assigned_count,
       (SELECT COUNT(*)::int FROM leads l WHERE ${leadJoinWhere} AND l.status = 'contacted') AS contacted_count,
       (SELECT COUNT(*)::int FROM leads l WHERE ${leadJoinWhere} AND l.status = 'interested') AS interested_count,
       (SELECT COUNT(*)::int FROM leads l WHERE ${leadJoinWhere} AND l.status = 'site_visit_scheduled') AS site_visits_count,
       (SELECT COUNT(*)::int FROM leads l WHERE ${leadJoinWhere} AND l.status = 'negotiation') AS negotiation_count,
       (SELECT COUNT(*)::int FROM leads l WHERE ${leadJoinWhere} AND l.status = 'booked') AS booked_count,
       (SELECT COUNT(*)::int FROM leads l WHERE ${leadJoinWhere} AND l.status = 'closed') AS closed_count,
       (SELECT COUNT(*)::int FROM client_activities ca JOIN leads l2 ON l2.id = ca.inquiry_id
        WHERE ${actWhere} AND ca.followup_status = 'pending') AS pending_followups,
       (SELECT COUNT(*)::int FROM client_activities ca JOIN leads l2 ON l2.id = ca.inquiry_id
        WHERE ${actWhere} AND ca.followup_status = 'pending' AND ca.next_followup < NOW()) AS overdue_followups,
       (SELECT COUNT(*)::int FROM client_activities ca JOIN leads l2 ON l2.id = ca.inquiry_id
        WHERE ${actWhere} AND ca.followup_status = 'completed') AS completed_followups,
       (SELECT COUNT(*)::int FROM client_activities ca JOIN leads l2 ON l2.id = ca.inquiry_id
        WHERE ${actWhere}) AS total_activities
     FROM users u
     WHERE ${agentWhere.join(' AND ')}
     ORDER BY total_clients DESC, booked_count DESC, u.username ASC`,
    params
  );

  const totals = rows.reduce(
    (acc, r) => ({
      total_clients: acc.total_clients + r.total_clients,
      new_count: acc.new_count + r.new_count,
      assigned_count: acc.assigned_count + r.assigned_count,
      contacted_count: acc.contacted_count + r.contacted_count,
      interested_count: acc.interested_count + r.interested_count,
      site_visits_count: acc.site_visits_count + r.site_visits_count,
      negotiation_count: acc.negotiation_count + r.negotiation_count,
      booked_count: acc.booked_count + r.booked_count,
      closed_count: acc.closed_count + r.closed_count,
      pending_followups: acc.pending_followups + r.pending_followups,
      overdue_followups: acc.overdue_followups + r.overdue_followups,
      completed_followups: acc.completed_followups + r.completed_followups,
    }),
    {
      total_clients: 0,
      new_count: 0,
      assigned_count: 0,
      contacted_count: 0,
      interested_count: 0,
      site_visits_count: 0,
      negotiation_count: 0,
      booked_count: 0,
      closed_count: 0,
      pending_followups: 0,
      overdue_followups: 0,
      completed_followups: 0,
    }
  );

  res.json({ agents: rows, totals });
}));

export default router;
