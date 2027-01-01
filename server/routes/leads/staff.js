/**
 * Staff lead operations mounted under /api/leads.
 * GET /api/leads lists leads; GET /:id/eligible-agents and /:id/history load lead context;
 * PATCH /:id updates lead status or notes.
 */
import express from 'express';
import { pool } from '../../db.js';
import { authenticate } from '../../middleware/auth.js';
import { asyncHandler } from '../../middleware/asyncHandler.js';
import { LEAD_STATUSES, parsePositiveInt } from '../../utils/crm.js';

export default function createStaffLeadRoutes({ fail, staffOnly }) {
  const router = express.Router();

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

  /* ---------- STAFF: all active agents available for manual inquiry assignment ---------- */
  router.get('/:id/eligible-agents', authenticate, staffOnly, asyncHandler(async (req, res) => {
    const id = parsePositiveInt(req.params.id);
    if (!id) return fail(res, 404, 'Lead not found');

    const lead = await pool.query('SELECT id FROM leads WHERE id = $1', [id]);
    if (!lead.rows[0]) return fail(res, 404, 'Lead not found');

    const { rows } = await pool.query(
      `SELECT u.id, u.username, u.email, u.phone,
              (SELECT COUNT(*)::int FROM leads l WHERE l.assigned_agent_id = u.id) AS total_clients,
              EXISTS (SELECT 1 FROM project_agents pa
                      WHERE pa.project_id = (SELECT project_id FROM leads WHERE id = $1)
                        AND pa.agent_id = u.id AND pa.status = 'active') AS assigned_to_project
       FROM users u
       WHERE u.role = 'agent' AND u.is_active = TRUE
       ORDER BY total_clients ASC, u.username ASC`,
      [id]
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
  return router;
}
