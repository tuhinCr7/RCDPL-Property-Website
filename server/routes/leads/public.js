/**
 * Public inquiry intake route mounted under /api/leads.
 * POST /api/leads validates and saves an inquiry, optionally linking a signed-in user.
 * GET/POST /api/leads/feedback/:token serve one-time reviews and token-authorized customer messages.
 */
import express from 'express';
import jwt from 'jsonwebtoken';
import { pool } from '../../db.js';
import { isValidEmail, isValidPhone } from '../../utils/crm.js';
import { authenticate, optionalAuthenticate } from '../../middleware/auth.js';
import { asyncHandler } from '../../middleware/asyncHandler.js';
import { decryptFeedbackToken, hashFeedbackToken } from '../../utils/feedbackTokens.js';

export default function createPublicLeadRoutes({ fail }) {
  const router = express.Router();

  router.get('/feedback/:token', asyncHandler(async (req, res) => {
    const token = String(req.params.token || '');
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return fail(res, 404, 'This feedback link is invalid.');
    const { rows } = await pool.query(
      `SELECT i.agent_id, i.expires_at, i.used_at, i.revoked_at,
              l.assigned_agent_id, l.status, a.username AS agent_name, a.email AS agent_email, a.phone AS agent_phone,
              p.name AS project_name, p.location AS project_location, pl.plot_number,
              r.id AS rating_id, r.rating, r.review, r.professionalism, r.responsiveness,
              r.communication_quality, r.problem_resolution, r.recommend, r.created_at AS review_created_at
       FROM agent_feedback_invitations i
       JOIN leads l ON l.id = i.inquiry_id
       JOIN users a ON a.id = i.agent_id AND a.role = 'agent'
       LEFT JOIN projects p ON p.id = l.project_id
       LEFT JOIN plots pl ON pl.id = l.plot_id
       LEFT JOIN agent_ratings r ON r.inquiry_id = i.inquiry_id AND r.agent_id = i.agent_id
       WHERE i.token_hash = $1`,
      [hashFeedbackToken(token)]
    );
    const invite = rows[0];
    if (!invite || invite.revoked_at || invite.assigned_agent_id !== invite.agent_id || invite.status !== 'closed') {
      return fail(res, 404, 'This feedback link is invalid.');
    }
    if (new Date(invite.expires_at).getTime() <= Date.now()) {
      return res.status(410).json({ code: 'expired', message: 'This feedback link has expired. Please contact the agent for a new link.' });
    }
    const { rows: messages } = await pool.query(
      `SELECT m.id, m.sender_role, m.message, m.created_at, u.username AS sender_name
       FROM inquiry_messages m LEFT JOIN users u ON u.id = m.sender_user_id
       WHERE m.inquiry_id = (SELECT inquiry_id FROM agent_feedback_invitations WHERE token_hash = $1)
       ORDER BY m.created_at ASC`,
      [hashFeedbackToken(token)]
    );
    res.json({
      agent: { name: invite.agent_name, email: invite.agent_email, phone: invite.agent_phone },
      inquiry: { project_name: invite.project_name, project_location: invite.project_location, plot_number: invite.plot_number },
      expires_at: invite.expires_at,
      already_submitted: Boolean(invite.used_at || invite.rating_id),
      existing_review: invite.rating_id ? { rating: invite.rating, review: invite.review, professionalism: invite.professionalism,
        responsiveness: invite.responsiveness, communication_quality: invite.communication_quality,
        problem_resolution: invite.problem_resolution, recommend: invite.recommend, created_at: invite.review_created_at } : null,
      messages: messages.map((message) => ({ ...message, sender_name: message.sender_role === 'agent' ? invite.agent_name : 'You' })),
    });
  }));

  router.post('/feedback/:token', optionalAuthenticate, asyncHandler(async (req, res) => {
    const token = String(req.params.token || '');
    const criteria = ['professionalism', 'responsiveness', 'communication_quality', 'problem_resolution'];
    const review = req.body?.review === undefined ? '' : req.body.review;
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return fail(res, 404, 'This feedback link is invalid.');
    if (criteria.some((key) => !Number.isInteger(req.body?.[key]) || req.body[key] < 1 || req.body[key] > 5)) return fail(res, 400, 'Rate all four parts of your agent experience from 1 to 5 stars.');
    if (typeof review !== 'string' || review.trim().length > 1000) return fail(res, 400, 'Review must be 1000 characters or fewer.');
    if (req.body?.recommend !== undefined && typeof req.body.recommend !== 'boolean' && req.body.recommend !== null) return fail(res, 400, 'Recommendation must be yes, no, or omitted.');

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        `SELECT i.id, i.inquiry_id, i.agent_id, i.expires_at, i.used_at, i.revoked_at,
                l.assigned_agent_id, l.user_id, l.status
         FROM agent_feedback_invitations i JOIN leads l ON l.id = i.inquiry_id
         WHERE i.token_hash = $1 FOR UPDATE OF i`,
        [hashFeedbackToken(token)]
      );
      const invite = rows[0];
      if (!invite || invite.revoked_at || invite.assigned_agent_id !== invite.agent_id) {
        await client.query('ROLLBACK');
        return fail(res, 404, 'This feedback link is invalid.');
      }
      if (invite.status !== 'closed') {
        await client.query('ROLLBACK');
        return fail(res, 409, 'This inquiry must be resolved before you can submit an evaluation.');
      }
      if (invite.used_at) {
        await client.query('ROLLBACK');
        return res.status(409).json({ code: 'already_submitted', message: 'Feedback has already been submitted for this inquiry.' });
      }
      if (new Date(invite.expires_at).getTime() <= Date.now()) {
        await client.query('ROLLBACK');
        return res.status(410).json({ code: 'expired', message: 'This feedback link has expired. Please contact the agent for a new link.' });
      }
      if (req.user?.role === 'agent' && Number(req.user.id) === invite.agent_id) {
        await client.query('ROLLBACK');
        return fail(res, 403, 'Agents cannot submit reviews for their own inquiries.');
      }

      const criterionScores = criteria.map((key) => req.body[key]);
      const rating = Math.round(criterionScores.reduce((sum, score) => sum + score, 0) / criteria.length * 10) / 10;

      const customerId = req.user?.role === 'customer' && Number(req.user.id) === invite.user_id
        ? Number(req.user.id)
        : null;
      const inserted = await client.query(
        `INSERT INTO agent_ratings
           (inquiry_id, customer_id, agent_id, invitation_id, rating, review, professionalism, responsiveness, communication_quality, problem_resolution, recommend)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING id, rating, review, professionalism, responsiveness, communication_quality, problem_resolution, recommend, created_at`,
        [invite.inquiry_id, customerId, invite.agent_id, invite.id, rating, review.trim(), req.body.professionalism,
          req.body.responsiveness, req.body.communication_quality, req.body.problem_resolution, req.body.recommend ?? null]
      );
      await client.query('UPDATE agent_feedback_invitations SET used_at = NOW() WHERE id = $1', [invite.id]);
      await client.query('COMMIT');
      res.status(201).json({ message: 'Thank you for sharing your feedback.', review: inserted.rows[0] });
    } catch (error) {
      await client.query('ROLLBACK');
      if (error.code === '23505') return res.status(409).json({ code: 'already_submitted', message: 'Feedback has already been submitted for this inquiry.' });
      throw error;
    } finally {
      client.release();
    }
  }));

  router.post('/feedback/:token/messages', optionalAuthenticate, asyncHandler(async (req, res) => {
    const token = String(req.params.token || '');
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return fail(res, 404, 'This feedback link is invalid.');
    if (!message || message.length > 2000) return fail(res, 400, 'Message is required (max 2000 characters).');

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        `SELECT i.id, i.inquiry_id, i.agent_id, i.expires_at, i.revoked_at,
                l.assigned_agent_id, l.user_id, l.status
         FROM agent_feedback_invitations i JOIN leads l ON l.id = i.inquiry_id
         WHERE i.token_hash = $1 FOR UPDATE OF i, l`,
        [hashFeedbackToken(token)]
      );
      const invite = rows[0];
      if (!invite || invite.revoked_at || invite.assigned_agent_id !== invite.agent_id) {
        await client.query('ROLLBACK');
        return fail(res, 404, 'This feedback link is invalid.');
      }
      if (invite.status !== 'closed') {
        await client.query('ROLLBACK');
        return res.status(410).json({ code: 'unavailable', message: 'This conversation link is no longer available.' });
      }
      if (new Date(invite.expires_at).getTime() <= Date.now()) {
        await client.query('ROLLBACK');
        return res.status(410).json({ code: 'expired', message: 'This conversation link has expired. Contact the agent for a new link.' });
      }
      if (req.user?.role === 'agent' && Number(req.user.id) === invite.agent_id) {
        await client.query('ROLLBACK');
        return fail(res, 403, 'Agents cannot reply as the customer.');
      }
      const customerId = req.user?.role === 'customer' && Number(req.user.id) === invite.user_id
        ? Number(req.user.id)
        : null;
      const { rows: inserted } = await client.query(
        `INSERT INTO inquiry_messages (inquiry_id, agent_id, sender_role, sender_user_id, message)
         VALUES ($1, $2, 'customer', $3, $4) RETURNING id, sender_role, message, created_at`,
        [invite.inquiry_id, invite.agent_id, customerId, message]
      );
      await client.query('COMMIT');
      res.status(201).json({ ...inserted[0], sender_name: 'You' });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }));

  // Customers can review only agents attached to their own inquiries.
  router.get('/mine', authenticate, asyncHandler(async (req, res) => {
    if (req.user.role !== 'customer') return fail(res, 403, 'Only customers can view their inquiries');
    const { rows } = await pool.query(
      `SELECT l.id, l.status, l.created_at, p.name AS project_name,
              u.id AS agent_id, u.username AS agent_name, r.rating, r.review, r.professionalism, r.responsiveness,
              r.communication_quality, r.problem_resolution, r.recommend, r.updated_at AS rated_at,
              f.message AS agent_feedback, f.created_at AS feedback_at,
              invitation.token_ciphertext AS feedback_token_ciphertext,
              (SELECT COALESCE(json_agg(json_build_object(
                 'id', m.id, 'sender_role', m.sender_role,
                 'sender_name', CASE WHEN m.sender_role = 'customer' THEN 'You' ELSE COALESCE(sender.username, 'Agent') END,
                 'message', m.message, 'created_at', m.created_at
               ) ORDER BY m.created_at), '[]'::json)
               FROM inquiry_messages m LEFT JOIN users sender ON sender.id = m.sender_user_id
               WHERE m.inquiry_id = l.id AND m.agent_id = l.assigned_agent_id) AS messages
       FROM leads l
       LEFT JOIN projects p ON p.id = l.project_id
       LEFT JOIN users u ON u.id = l.assigned_agent_id AND u.role = 'agent'
       LEFT JOIN agent_ratings r ON r.inquiry_id = l.id AND r.customer_id = l.user_id
       LEFT JOIN LATERAL (
         SELECT af.message, af.created_at FROM agent_feedback af
         WHERE af.inquiry_id = l.id AND af.agent_id = l.assigned_agent_id
         ORDER BY af.created_at DESC LIMIT 1
       ) f ON TRUE
       LEFT JOIN LATERAL (
         SELECT invite.token_ciphertext FROM agent_feedback_invitations invite
         WHERE invite.inquiry_id = l.id AND invite.agent_id = l.assigned_agent_id
           AND invite.revoked_at IS NULL AND invite.expires_at > NOW() AND invite.token_ciphertext IS NOT NULL
         ORDER BY invite.issued_at DESC LIMIT 1
       ) invitation ON TRUE
       WHERE l.user_id = $1
       ORDER BY l.created_at DESC`,
      [req.user.id]
    );
    res.json(rows.map(({ feedback_token_ciphertext, ...item }) => {
      const token = decryptFeedbackToken(feedback_token_ciphertext);
      return { ...item, feedback_path: token ? `/feedback/${token}` : null };
    }));
  }));

  router.get('/mine/:id', authenticate, asyncHandler(async (req, res) => {
    if (req.user.role !== 'customer') return fail(res, 403, 'Only customers can view their inquiries');
    const inquiryId = Number(req.params.id);
    if (!Number.isInteger(inquiryId) || inquiryId < 1) return fail(res, 404, 'Inquiry not found');
    const { rows } = await pool.query(
      `SELECT l.id, l.status, l.message AS inquiry_message, l.created_at, l.updated_at, l.project_id, l.plot_id,
              p.name AS project_name, p.location AS project_location, pl.plot_number, pl.size_sqft,
              a.id AS agent_id, a.username AS agent_name, a.email AS agent_email, a.phone AS agent_phone,
              r.id AS rating_id, r.rating, r.review, r.professionalism, r.responsiveness,
              r.communication_quality, r.problem_resolution, r.recommend, r.created_at AS rated_at,
              (SELECT h.note FROM lead_status_history h WHERE h.inquiry_id = l.id AND h.new_status = 'closed' AND h.note <> 'Customer confirmed resolution' ORDER BY h.created_at DESC LIMIT 1) AS resolution_summary,
              (SELECT h.created_at FROM lead_status_history h WHERE h.inquiry_id = l.id AND h.new_status = 'closed' AND h.note <> 'Customer confirmed resolution' ORDER BY h.created_at DESC LIMIT 1) AS resolved_at,
              (SELECT COALESCE(json_agg(json_build_object('id', m.id, 'sender_role', m.sender_role,
                 'sender_name', CASE WHEN m.sender_role = 'customer' THEN 'You' ELSE COALESCE(sender.username, 'Agent') END,
                 'message', m.message, 'created_at', m.created_at) ORDER BY m.created_at), '[]'::json)
               FROM inquiry_messages m LEFT JOIN users sender ON sender.id = m.sender_user_id
               WHERE m.inquiry_id = l.id AND m.agent_id = l.assigned_agent_id) AS messages,
              (SELECT COALESCE(json_agg(json_build_object('id', af.id, 'message', af.message, 'created_at', af.created_at) ORDER BY af.created_at), '[]'::json)
               FROM agent_feedback af WHERE af.inquiry_id = l.id AND af.agent_id = l.assigned_agent_id) AS agent_updates,
              (SELECT COALESCE(json_agg(event ORDER BY event->>'at'), '[]'::json) FROM (
                 SELECT json_build_object('type','submitted','title','Inquiry submitted','detail','Your inquiry was received.','at',l.created_at) AS event
                 UNION ALL
                 SELECT json_build_object('type','status','title',CASE WHEN h.note='Customer confirmed resolution' THEN 'Resolution confirmed' WHEN h.note='Customer requested inquiry reopening' THEN 'Inquiry reopened' WHEN h.new_status = 'closed' THEN 'Inquiry resolved' ELSE 'Status updated' END,
                   'detail',NULLIF(h.note,''),'at',h.created_at) FROM lead_status_history h WHERE h.inquiry_id = l.id
                 UNION ALL
                 SELECT json_build_object('type','assigned','title','Agent assigned','detail',COALESCE(u.username,'Representative'),'at',la.assigned_at)
                   FROM lead_assignments la LEFT JOIN users u ON u.id = la.agent_id WHERE la.inquiry_id = l.id
                 UNION ALL
                 SELECT json_build_object('type','message','title',CASE WHEN m.sender_role='customer' THEN 'You sent a message' ELSE 'Agent replied' END,
                   'detail',m.message,'at',m.created_at) FROM inquiry_messages m WHERE m.inquiry_id=l.id AND m.agent_id=l.assigned_agent_id
                 UNION ALL
                 SELECT json_build_object('type','update','title','Agent shared an inquiry update','detail',af.message,'at',af.created_at)
                   FROM agent_feedback af WHERE af.inquiry_id=l.id AND af.agent_id=l.assigned_agent_id
              ) timeline) AS timeline
       FROM leads l LEFT JOIN projects p ON p.id=l.project_id LEFT JOIN plots pl ON pl.id=l.plot_id
       LEFT JOIN users a ON a.id=l.assigned_agent_id AND a.role='agent'
       LEFT JOIN agent_ratings r ON r.inquiry_id=l.id AND r.customer_id=l.user_id
       WHERE l.id=$1 AND l.user_id=$2`, [inquiryId, req.user.id]
    );
    if (!rows[0]) return fail(res, 404, 'Inquiry not found');
    const result = rows[0];
    if (result.status === 'closed') {
      const { rows: confirmation } = await pool.query(
        `SELECT EXISTS (SELECT 1 FROM lead_status_history WHERE inquiry_id=$1 AND updated_by=$2 AND note='Customer confirmed resolution' AND created_at >= COALESCE((SELECT MAX(created_at) FROM lead_status_history WHERE inquiry_id=$1 AND new_status='closed' AND note <> 'Customer confirmed resolution'), '-infinity'::timestamptz)) AS confirmed`,
        [inquiryId, req.user.id]
      );
      result.resolution_confirmed = Boolean(confirmation[0]?.confirmed);
    }
    res.json(result);
  }));

  router.post('/mine/:id/resolution', authenticate, asyncHandler(async (req, res) => {
    if (req.user.role !== 'customer') return fail(res, 403, 'Only customers can update inquiry resolution');
    const inquiryId = Number(req.params.id);
    const action = req.body?.action;
    if (!Number.isInteger(inquiryId) || inquiryId < 1) return fail(res, 404, 'Inquiry not found');
    if (!['confirm', 'reopen'].includes(action)) return fail(res, 400, 'Choose confirm or reopen.');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query('SELECT id,status,assigned_agent_id FROM leads WHERE id=$1 AND user_id=$2 FOR UPDATE', [inquiryId, req.user.id]);
      const lead = rows[0];
      if (!lead) { await client.query('ROLLBACK'); return fail(res, 404, 'Inquiry not found'); }
      if (lead.status !== 'closed') { await client.query('ROLLBACK'); return fail(res, 409, 'Only resolved inquiries can be confirmed or reopened.'); }
      if (action === 'confirm') {
        await client.query(`INSERT INTO lead_status_history (inquiry_id,previous_status,new_status,updated_by,note) SELECT $1,'closed','closed',$2,'Customer confirmed resolution' WHERE NOT EXISTS (SELECT 1 FROM lead_status_history WHERE inquiry_id=$1 AND updated_by=$2 AND note='Customer confirmed resolution' AND created_at >= COALESCE((SELECT MAX(created_at) FROM lead_status_history WHERE inquiry_id=$1 AND new_status='closed' AND note <> 'Customer confirmed resolution'), '-infinity'::timestamptz))`, [inquiryId, req.user.id]);
      } else {
        await client.query("UPDATE leads SET status='contacted', updated_at=NOW() WHERE id=$1", [inquiryId]);
        await client.query("INSERT INTO lead_status_history (inquiry_id,previous_status,new_status,updated_by,note) VALUES ($1,'closed','contacted',$2,'Customer requested inquiry reopening')", [inquiryId, req.user.id]);
        await client.query('UPDATE agent_feedback_invitations SET revoked_at=NOW() WHERE inquiry_id=$1 AND used_at IS NULL AND revoked_at IS NULL', [inquiryId]);
      }
      await client.query('COMMIT');
      res.json({ status: action === 'reopen' ? 'contacted' : 'closed', resolution_confirmed: action === 'confirm' });
    } catch (error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); }
  }));

  router.post('/mine/:id/evaluation', authenticate, asyncHandler(async (req, res) => {
    if (req.user.role !== 'customer') return fail(res, 403, 'Only customers can rate agents');
    const inquiryId = Number(req.params.id);
    const fields = ['professionalism','responsiveness','communication_quality','problem_resolution'];
    if (!Number.isInteger(inquiryId) || inquiryId < 1) return fail(res, 404, 'Inquiry not found');
    if (fields.some((field) => !Number.isInteger(req.body?.[field]) || req.body[field] < 1 || req.body[field] > 5)) return fail(res, 400, 'Rate all four parts of your agent experience from 1 to 5 stars.');
    const review = req.body?.review === undefined ? '' : req.body.review;
    if (typeof review !== 'string' || review.trim().length > 1000) return fail(res, 400, 'Review must be 1000 characters or fewer.');
    const scores = fields.map((field) => req.body[field]);
    const overall = Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length * 10) / 10;
    const recommend = req.body?.recommend ?? null;
    if (recommend !== null && typeof recommend !== 'boolean') return fail(res, 400, 'Recommendation must be yes, no, or omitted.');
    const { rows } = await pool.query(
      `INSERT INTO agent_ratings (inquiry_id,customer_id,agent_id,rating,review,professionalism,responsiveness,communication_quality,problem_resolution,recommend)
       SELECT l.id,l.user_id,l.assigned_agent_id,$3,$4,$5,$6,$7,$8,$9 FROM leads l
       WHERE l.id=$1 AND l.user_id=$2 AND l.status='closed' AND l.assigned_agent_id IS NOT NULL
       ON CONFLICT (inquiry_id) DO NOTHING
       RETURNING id,rating,review,professionalism,responsiveness,communication_quality,problem_resolution,recommend,created_at`,
      [inquiryId, req.user.id, overall, review.trim(), ...scores, recommend]
    );
    if (!rows[0]) {
      const found = await pool.query('SELECT status FROM leads WHERE id=$1 AND user_id=$2', [inquiryId, req.user.id]);
      if (!found.rows[0]) return fail(res, 404, 'Inquiry not found');
      if (found.rows[0].status !== 'closed') return fail(res, 409, 'Resolve this inquiry before submitting an evaluation.');
      return res.status(409).json({ code:'already_submitted', message:'You have already evaluated the agent for this inquiry.' });
    }
    res.status(201).json({ message:'Thank you for your feedback.', review:rows[0] });
  }));

  router.post('/:id/messages', authenticate, asyncHandler(async (req, res) => {
    if (req.user.role !== 'customer') return fail(res, 403, 'Only customers can message their assigned agent');
    const inquiryId = Number(req.params.id);
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (!Number.isInteger(inquiryId) || inquiryId <= 0) return fail(res, 404, 'Inquiry not found');
    if (!message || message.length > 2000) return fail(res, 400, 'Message is required (max 2000 characters).');
    const { rows } = await pool.query(
      `INSERT INTO inquiry_messages (inquiry_id, agent_id, sender_role, sender_user_id, message)
       SELECT l.id, l.assigned_agent_id, 'customer', l.user_id, $3
       FROM leads l JOIN users a ON a.id = l.assigned_agent_id AND a.role = 'agent' AND a.is_active = TRUE
       WHERE l.id = $1 AND l.user_id = $2
       RETURNING id, sender_role, message, created_at`,
      [inquiryId, req.user.id, message]
    );
    if (!rows[0]) return fail(res, 404, 'No active agent is assigned to this inquiry yet');
    res.status(201).json({ ...rows[0], sender_name: 'You' });
  }));

  router.post('/:id/rating', authenticate, asyncHandler(async (req, res) => {
    if (req.user.role !== 'customer') return fail(res, 403, 'Only customers can rate agents');
    return res.status(410).json({ message: 'Please use the one-time feedback link shared by your agent.' });
  }));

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
        if (userId !== null && plotId !== null) {
          // Serialize submissions for this account and plot so concurrent requests
          // cannot create duplicate inquiries.
          await client.query(
            'SELECT pg_advisory_xact_lock(hashtext($1))',
            [`plot-inquiry:${userId}:${plotId}`]
          );
          const existing = await client.query(
            'SELECT 1 FROM leads WHERE user_id = $1 AND plot_id = $2 LIMIT 1',
            [userId, plotId]
          );
          if (existing.rows[0]) {
            await client.query('ROLLBACK');
            return res.status(409).json({
              code: 'inquiry_exists',
              message: 'You have already sent an inquiry for this plot.',
            });
          }
        }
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
