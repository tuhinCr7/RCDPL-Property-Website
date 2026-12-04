import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import * as dbmod from '../db.js';
import * as authmod from '../middleware/auth.js';

// Works whether db.js exports the pool as default, as `pool`, or as `query`
const pool = dbmod.default ?? dbmod.pool ?? (dbmod.query ? { query: dbmod.query } : undefined);
if (!pool || typeof pool.query !== 'function') {
  throw new Error('manage.js: could not find the database pool in server/db.js');
}

// Works whether auth.js exports `authenticate` or a default function
const authenticate = authmod.authenticate ?? authmod.default;
if (typeof authenticate !== 'function') {
  throw new Error('manage.js: could not find `authenticate` in server/middleware/auth.js');
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadDir = path.resolve(__dirname, '../uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const MANAGERS = ['content_admin', 'sys_admin'];
const STATUSES = ['available', 'booked', 'sold'];
const PROTECTED = ['id', 'slug', 'created_at', 'updated_at', 'project_id', 'cover_image'];

const router = express.Router();

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) =>
    cb(
      null,
      Date.now() + '-' + Math.round(Math.random() * 1e6) + path.extname(file.originalname).toLowerCase()
    ),
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, /^image\//.test(file.mimetype)),
});

function managersOnly(req, res, next) {
  if (!req.user || !MANAGERS.includes(req.user.role)) {
    return res.status(403).json({ message: 'Forbidden', error: 'Forbidden' });
  }
  next();
}

function fail(res, code, message) {
  return res.status(code).json({ message, error: message });
}

function handleDbError(res, err) {
  console.error(err);
  // 22xxx = bad data, 23xxx = constraint violation
  if (err.code && (String(err.code).startsWith('22') || String(err.code).startsWith('23'))) {
    return fail(res, 400, 'Invalid value: ' + (err.detail || err.message));
  }
  return fail(res, 500, 'Server error');
}

// Updates only the columns that really exist on the row
async function updateRow(table, whereCol, whereVal, body, extra = {}) {
  const found = await pool.query(`SELECT * FROM ${table} WHERE ${whereCol} = $1`, [whereVal]);
  const existing = found.rows[0];
  if (!existing) return null;

  const editable = Object.keys(existing).filter((k) => !PROTECTED.includes(k));
  const data = { ...extra };
  for (const k of editable) {
    if (body[k] !== undefined) data[k] = body[k] === '' ? null : body[k];
  }

  const keys = Object.keys(data);
  if (keys.length === 0) return existing;

  const sets = keys.map((k, i) => `"${k}" = $${i + 1}`).join(', ');
  const values = keys.map((k) => data[k]);
  const result = await pool.query(
    `UPDATE ${table} SET ${sets} WHERE ${whereCol} = $${keys.length + 1} RETURNING *`,
    [...values, whereVal]
  );
  return result.rows[0];
}

function removeFile(publicPath) {
  if (!publicPath || !publicPath.startsWith('/uploads/')) return;
  const file = path.join(uploadDir, path.basename(publicPath));
  fs.unlink(file, () => {});
}

/* ---------- PROJECTS ---------- */

// Raw project row for the edit form
router.get('/projects/:slug/edit-data', authenticate, managersOnly, async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM projects WHERE slug = $1', [req.params.slug]);
    if (!rows[0]) return fail(res, 404, 'Project not found');
    res.json(rows[0]);
  } catch (err) {
    handleDbError(res, err);
  }
});

// Update project (optional new cover_image)
router.put(
  '/projects/:slug',
  authenticate,
  managersOnly,
  upload.single('cover_image'),
  async (req, res) => {
    try {
      const old = await pool.query('SELECT cover_image FROM projects WHERE slug = $1', [
        req.params.slug,
      ]);
      if (!old.rows[0]) {
        if (req.file) removeFile('/uploads/' + req.file.filename);
        return fail(res, 404, 'Project not found');
      }

      const extra = req.file ? { cover_image: '/uploads/' + req.file.filename } : {};
      const updated = await updateRow('projects', 'slug', req.params.slug, req.body, extra);

      if (req.file) removeFile(old.rows[0].cover_image);
      res.json(updated);
    } catch (err) {
      if (req.file) removeFile('/uploads/' + req.file.filename);
      handleDbError(res, err);
    }
  }
);

/* ---------- PLOTS ---------- */

// Raw plot row for the edit form
router.get('/plots/:id', authenticate, managersOnly, async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM plots WHERE id = $1', [req.params.id]);
    if (!rows[0]) return fail(res, 404, 'Plot not found');
    res.json(rows[0]);
  } catch (err) {
    handleDbError(res, err);
  }
});

// Update plot
router.put('/plots/:id', authenticate, managersOnly, async (req, res) => {
  try {
    const updated = await updateRow('plots', 'id', req.params.id, req.body);
    if (!updated) return fail(res, 404, 'Plot not found');
    res.json(updated);
  } catch (err) {
    handleDbError(res, err);
  }
});

// Quick status change
router.patch('/plots/:id/status', authenticate, managersOnly, async (req, res) => {
  try {
    const { status } = req.body;
    if (!STATUSES.includes(status)) {
      return fail(res, 400, 'Status must be one of: ' + STATUSES.join(', '));
    }
    const { rows } = await pool.query(
      'UPDATE plots SET status = $1 WHERE id = $2 RETURNING *',
      [status, req.params.id]
    );
    if (!rows[0]) return fail(res, 404, 'Plot not found');
    res.json(rows[0]);
  } catch (err) {
    handleDbError(res, err);
  }
});

export default router;