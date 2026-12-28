/**
 * Route map:
 * GET    /api/projects/:slug/edit-data - load project edit form data (manager only).
 * PUT    /api/projects/:slug - update project fields and gallery (manager only).
 * GET    /api/plots/:id - load plot edit data (manager only).
 * PUT    /api/plots/:id - update plot fields and images (manager only).
 * PATCH  /api/plots/:id/status - change plot availability (manager only).
 */
import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import * as dbmod from '../db.js';
import * as authmod from '../middleware/auth.js';
import uploadDir from '../uploadDir.js';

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
    const images = await pool.query('SELECT * FROM project_images WHERE project_id = $1 ORDER BY id', [rows[0].id]);
    res.json({ ...rows[0], images: images.rows });
  } catch (err) {
    handleDbError(res, err);
  }
});

// Update project (optional new cover_image)
router.put(
  '/projects/:slug',
  authenticate,
  managersOnly,
  upload.fields([{ name: 'cover_image', maxCount: 1 }, { name: 'gallery_images', maxCount: 12 }]),
  async (req, res) => {
    try {
      const coverImage = req.files?.cover_image?.[0];
      const galleryImages = req.files?.gallery_images || [];
      const old = await pool.query('SELECT cover_image FROM projects WHERE slug = $1', [
        req.params.slug,
      ]);
      if (!old.rows[0]) {
        if (coverImage) removeFile('/uploads/' + coverImage.filename);
        galleryImages.forEach((file) => removeFile('/uploads/' + file.filename));
        return fail(res, 404, 'Project not found');
      }

      const extra = coverImage ? { cover_image: '/uploads/' + coverImage.filename } : {};
      const updated = await updateRow('projects', 'slug', req.params.slug, req.body, extra);

      if (coverImage) removeFile(old.rows[0].cover_image);
      for (const file of galleryImages) {
        await pool.query('INSERT INTO project_images (project_id, image_path) VALUES ($1, $2)', [
          updated.id,
          '/uploads/' + file.filename,
        ]);
      }
      res.json(updated);
    } catch (err) {
      Object.values(req.files || {}).flat().forEach((file) => removeFile('/uploads/' + file.filename));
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
    const images = await pool.query('SELECT * FROM plot_images WHERE plot_id = $1 ORDER BY id', [req.params.id]);
    res.json({ ...rows[0], images: images.rows });
  } catch (err) {
    handleDbError(res, err);
  }
});

// Update plot
router.put('/plots/:id', authenticate, managersOnly, upload.array('images', 10), async (req, res) => {
  try {
    const updated = await updateRow('plots', 'id', req.params.id, req.body);
    if (!updated) return fail(res, 404, 'Plot not found');
    const images = [];
    for (const file of req.files || []) {
      const { rows } = await pool.query(
        'INSERT INTO plot_images (plot_id, image_path) VALUES ($1, $2) RETURNING *',
        [updated.id, '/uploads/' + file.filename]
      );
      images.push(rows[0]);
    }
    res.json({ ...updated, images });
  } catch (err) {
    (req.files || []).forEach((file) => removeFile('/uploads/' + file.filename));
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
