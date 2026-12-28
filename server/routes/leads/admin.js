/**
 * Manager lead operations mounted under /api/leads.
 * POST /:id/assign assigns or unassigns a lead; DELETE /:id removes a lead.
 */
import express from 'express';
import { pool } from '../../db.js';
import { authenticate } from '../../middleware/auth.js';
import { asyncHandler } from '../../middleware/asyncHandler.js';
import { parsePositiveInt } from '../../utils/crm.js';

export default function createAdminLeadRoutes({ fail, managersOnly }) {
  const router = express.Router();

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

  /* ---------- MANAGERS: delete ---------- */
  router.delete('/:id', authenticate, managersOnly, asyncHandler(async (req, res) => {
    const id = parsePositiveInt(req.params.id);
    if (!id) return fail(res, 404, 'Lead not found');
    const result = await pool.query('DELETE FROM leads WHERE id = $1', [id]);
    if (result.rowCount === 0) return fail(res, 404, 'Lead not found');
    res.json({ message: 'Lead deleted' });
  }));

  return router;
}
