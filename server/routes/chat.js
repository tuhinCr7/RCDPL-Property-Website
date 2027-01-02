import { Router } from 'express';
import { pool } from '../db.js';
import { optionalAuthenticate } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { isValidEmail, isValidPhone } from '../utils/crm.js';
import { createChatReply } from '../services/chatbotService.js';

const router = Router();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const rateWindowMs = 60_000;
const rateLimit = 20;
const requestTimes = new Map();
setInterval(() => {
  const now = Date.now();
  for (const [ip, entries] of requestTimes) {
    const active = entries.filter((stamp) => now - stamp < rateWindowMs);
    if (active.length) requestTimes.set(ip, active);
    else requestTimes.delete(ip);
  }
}, rateWindowMs).unref();

function fail(res, status, message, code) {
  return res.status(status).json({ message, ...(code ? { code } : {}) });
}

function checkRate(req, res, next) {
  const now = Date.now();
  const current = (requestTimes.get(req.ip) || []).filter((stamp) => now - stamp < rateWindowMs);
  if (current.length >= rateLimit) return fail(res, 429, 'Chat limit reached. Please wait a minute and try again.');
  current.push(now);
  requestTimes.set(req.ip, current);
  next();
}

async function getIdentity(req, body) {
  const sessionId = String(body?.sessionId || '');
  if (!UUID_RE.test(sessionId)) return { error: 'A valid chat session is required.' };
  const rawId = req.user?.id ?? req.user?.userId ?? req.user?.sub;
  const parsedId = Number(rawId);
  let userId = Number.isInteger(parsedId) && parsedId > 0 ? parsedId : null;
  if (userId) {
    const { rows } = await pool.query('SELECT id FROM users WHERE id = $1 AND is_active = TRUE', [userId]);
    userId = rows[0]?.id ?? null;
  }
  return { sessionId, userId };
}

async function getOwnedConversation(client, { conversationId, sessionId, userId, lock = false }) {
  const values = [conversationId, sessionId];
  const result = await client.query(
    `SELECT id, user_id, inquiry_id FROM chat_conversations
     WHERE id = $1 AND session_id = $2${lock ? ' FOR UPDATE' : ''}`,
    values
  );
  const conversation = result.rows[0];
  if (!conversation) return null;
  if (conversation.user_id && userId && Number(conversation.user_id) !== userId) return null;
  if (!conversation.user_id && userId) {
    await client.query('UPDATE chat_conversations SET user_id = $1 WHERE id = $2', [userId, conversation.id]);
    conversation.user_id = userId;
  }
  return conversation;
}

router.post('/message', optionalAuthenticate, checkRate, asyncHandler(async (req, res) => {
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  const identity = await getIdentity(req, req.body);
  if (identity.error) return fail(res, 400, identity.error);
  if (!message || message.length > 1500) return fail(res, 400, 'Message must be between 1 and 1500 characters.');
  const rawConversationId = req.body?.conversationId;
  const conversationId = rawConversationId ? Number(rawConversationId) : null;
  if (rawConversationId && (!Number.isSafeInteger(conversationId) || conversationId < 1)) {
    return fail(res, 400, 'Invalid conversation.');
  }

  const client = await pool.connect();
  let id;
  try {
    await client.query('BEGIN');
    let conversation = conversationId
      ? await getOwnedConversation(client, { conversationId, ...identity, lock: true })
      : null;
    if (conversationId && !conversation) {
      await client.query('ROLLBACK');
      return fail(res, 404, 'Conversation not found.');
    }
    if (!conversation) {
      const created = await client.query(
        'INSERT INTO chat_conversations (user_id, session_id) VALUES ($1, $2) RETURNING id',
        [identity.userId, identity.sessionId]
      );
      conversation = { id: created.rows[0].id };
    }
    id = conversation.id;
    await client.query('INSERT INTO chat_messages (conversation_id, sender, message) VALUES ($1, \'user\', $2)', [id, message]);
    await client.query('UPDATE chat_conversations SET updated_at = NOW() WHERE id = $1', [id]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  const { rows: history } = await pool.query(
    `SELECT sender, message FROM chat_messages WHERE conversation_id = $1
     ORDER BY created_at DESC, id DESC LIMIT 11`, [id]
  );
  history.reverse();
  let answer;
  try {
    answer = await createChatReply({ message, history });
  } catch (error) {
    console.error('Chatbot property lookup failed:', error.message);
    answer = {
      message: /[\u0980-\u09ff]/.test(message)
        ? 'দুঃখিত, সম্পত্তির তথ্য এখন পাওয়া যাচ্ছে না। কিছুক্ষণ পর আবার চেষ্টা করুন।'
        : 'I can’t reach the current property listings right now. Please try again shortly.',
      propertyCards: [], showLeadForm: false,
    };
  }
  const stored = await pool.query(
    `INSERT INTO chat_messages (conversation_id, sender, message, metadata)
     VALUES ($1, 'assistant', $2, $3::jsonb) RETURNING id, created_at`,
    [id, answer.message, JSON.stringify({ propertyCards: answer.propertyCards, showLeadForm: answer.showLeadForm })]
  );
  res.json({ conversationId: String(id), ...answer, createdAt: stored.rows[0].created_at });
}));

router.get('/history/:conversationId', optionalAuthenticate, asyncHandler(async (req, res) => {
  const identity = await getIdentity(req, req.query);
  const id = Number(req.params.conversationId);
  if (identity.error) return fail(res, 400, identity.error);
  if (!Number.isSafeInteger(id) || id < 1) return fail(res, 404, 'Conversation not found.');
  const conversation = await getOwnedConversation(pool, { conversationId: id, ...identity });
  if (!conversation) return fail(res, 404, 'Conversation not found.');
  const { rows } = await pool.query(
    `SELECT id, sender, message, metadata, created_at FROM chat_messages
     WHERE conversation_id = $1 ORDER BY created_at, id LIMIT 100`, [id]
  );
  res.json({ conversationId: String(id), messages: rows.map((row) => ({
    id: String(row.id), sender: row.sender, message: row.message,
    propertyCards: row.metadata?.propertyCards || [], showLeadForm: Boolean(row.metadata?.showLeadForm),
    createdAt: row.created_at,
  })), inquiryId: conversation.inquiry_id });
}));

router.post('/clear', optionalAuthenticate, asyncHandler(async (req, res) => {
  const identity = await getIdentity(req, req.body);
  if (identity.error) return fail(res, 400, identity.error);
  const id = req.body?.conversationId ? Number(req.body.conversationId) : null;
  if (id !== null && (!Number.isSafeInteger(id) || id < 1)) return fail(res, 400, 'Invalid conversation.');
  if (id) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const conversation = await getOwnedConversation(client, { conversationId: id, ...identity, lock: true });
      if (!conversation) { await client.query('ROLLBACK'); return fail(res, 404, 'Conversation not found.'); }
      if (!conversation.inquiry_id) await client.query('DELETE FROM chat_conversations WHERE id = $1', [id]);
      await client.query('COMMIT');
    } catch (error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); }
  }
  res.json({ cleared: true });
}));

router.post('/create-inquiry', optionalAuthenticate, checkRate, asyncHandler(async (req, res) => {
  const identity = await getIdentity(req, req.body);
  if (identity.error) return fail(res, 400, identity.error);
  const conversationId = Number(req.body?.conversationId);
  const name = String(req.body?.name || '').trim();
  const phone = String(req.body?.phone || '').trim();
  const email = String(req.body?.email || '').trim();
  const projectId = req.body?.projectId ? Number(req.body.projectId) : null;
  const plotId = req.body?.plotId ? Number(req.body.plotId) : null;
  if (!Number.isSafeInteger(conversationId) || conversationId < 1) return fail(res, 400, 'Conversation not found.');
  if (!name || name.length > 100) return fail(res, 400, 'Please enter your name (up to 100 characters).');
  if (!phone || !isValidPhone(phone)) return fail(res, 400, 'Please enter a valid phone number.');
  if (email && !isValidEmail(email)) return fail(res, 400, 'Please enter a valid email address.');
  if (projectId !== null && (!Number.isSafeInteger(projectId) || projectId < 1)) return fail(res, 400, 'Invalid project.');
  if (plotId !== null && (!Number.isSafeInteger(plotId) || plotId < 1)) return fail(res, 400, 'Invalid plot.');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const conversation = await getOwnedConversation(client, { conversationId, ...identity, lock: true });
    if (!conversation) { await client.query('ROLLBACK'); return fail(res, 404, 'Conversation not found.'); }
    if (conversation.inquiry_id) {
      await client.query('ROLLBACK');
      return fail(res, 409, 'This conversation already has a sales inquiry.', 'inquiry_exists');
    }
    let finalProjectId = projectId;
    if (plotId !== null) {
      const plot = await client.query('SELECT id, project_id FROM plots WHERE id = $1', [plotId]);
      if (!plot.rows[0]) { await client.query('ROLLBACK'); return fail(res, 400, 'Plot not found.'); }
      if (finalProjectId !== null && finalProjectId !== plot.rows[0].project_id) {
        await client.query('ROLLBACK');
        return fail(res, 400, 'Plot does not belong to this project.');
      }
      finalProjectId = plot.rows[0].project_id;
    }
    if (finalProjectId !== null) {
      const project = await client.query('SELECT id FROM projects WHERE id = $1', [finalProjectId]);
      if (!project.rows[0]) { await client.query('ROLLBACK'); return fail(res, 400, 'Project not found.'); }
    }
    if (identity.userId && plotId !== null) {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`plot-inquiry:${identity.userId}:${plotId}`]);
      const existing = await client.query('SELECT id FROM leads WHERE user_id = $1 AND plot_id = $2 LIMIT 1', [identity.userId, plotId]);
      if (existing.rows[0]) {
        await client.query('ROLLBACK');
        return fail(res, 409, 'You have already sent an inquiry for this plot.', 'inquiry_exists');
      }
    }
    const { rows: chatMessages } = await client.query(
      `SELECT sender, message FROM chat_messages WHERE conversation_id = $1
       ORDER BY created_at, id`, [conversationId]
    );
    const transcript = chatMessages.slice(-20).map((entry) => `${entry.sender === 'user' ? 'Visitor' : 'Assistant'}: ${entry.message}`).join('\n').slice(0, 12000);
    const lead = await client.query(
      `INSERT INTO leads (project_id, plot_id, user_id, name, email, phone, message, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'new') RETURNING id`,
      [finalProjectId, plotId, identity.userId, name, email || null, phone, `Chatbot callback request. Conversation ${conversationId}.\n\nChat transcript:\n${transcript}`]
    );
    await client.query(
      `INSERT INTO lead_status_history (inquiry_id, previous_status, new_status, updated_by, note)
       VALUES ($1, NULL, 'new', $2, 'Customer callback requested through AI property assistant')`,
      [lead.rows[0].id, identity.userId]
    );
    await client.query('UPDATE chat_conversations SET inquiry_id = $1, updated_at = NOW() WHERE id = $2', [lead.rows[0].id, conversationId]);
    await client.query('COMMIT');
    res.status(201).json({ inquiryId: lead.rows[0].id, message: 'Thank you. Your request has been sent to the RCPDL sales team.' });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}));

export default router;
