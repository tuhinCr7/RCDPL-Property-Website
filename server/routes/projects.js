import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import * as dbmod from '../db.js';
import * as authmod from '../middleware/auth.js';
import * as utils from '../utils.js';

const pool = dbmod.default ?? dbmod.pool ?? (dbmod.query ? { query: dbmod.query } : undefined);
if (!pool || typeof pool.query !== 'function') {
  throw new Error('projects.js: could not find the database pool in server/db.js');
}
const authenticate = authmod.authenticate ?? authmod.default;
if (typeof authenticate !== 'function') {
  throw new Error('projects.js: could not find `authenticate` in server/middleware/auth.js');
}

const slugify =
  utils.slugify ??
  utils.default ??
  ((s) =>
    String(s)
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, ''));

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadDir = path.resolve(__dirname, '../uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const MANAGERS = ['content_admin', 'sys_admin'];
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
  if (err.code && (String(err.code).startsWith('22') || String(err.code).startsWith('23'))) {
    return fail(res, 400, 'Invalid value: ' + (err.detail || err.message));
  }
  return fail(res, 500, 'Server error');
}

function removeFile(publicPath) {
  if (!publicPath || !publicPath.startsWith('/uploads/')) return;
  fs.unlink(path.join(uploadDir, path.basename(publicPath)), () => {});
}

async function getColumns(table) {
  const { rows } = await pool.query(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1`,
    [table]
  );
  return rows.map((r) => r.column_name);
}

async function insertRow(table, data) {
  const keys = Object.keys(data);
  const cols = keys.map((k) => `"${k}"`).join(', ');
  const params = keys.map((_, i) => `$${i + 1}`).join(', ');
  const { rows } = await pool.query(
    `INSERT INTO ${table} (${cols}) VALUES (${params}) RETURNING *`,
    keys.map((k) => data[k])
  );
  return rows[0];
}

/* ---------- PUBLIC ---------- */

// List projects (with plot counts)
router.get('/', async (req, res) => {
  try {
    const cols = await getColumns('projects');
    const where = [];
    if (req.query.featured === 'true' && cols.includes('featured')) where.push('p.featured = true');

    const sql = `
      SELECT p.*,
        (SELECT COUNT(*) FROM plots WHERE project_id = p.id)::int AS total_plots,
        (SELECT COUNT(*) FROM plots WHERE project_id = p.id AND status = 'available')::int AS available_plots
      FROM projects p
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY p.id DESC`;
    const { rows } = await pool.query(sql);
    res.json(rows);
  } catch (err) {
    handleDbError(res, err);
  }
});

// One project with its plots
router.get('/:slug', async (req, res) => {
  try {
    const found = await pool.query('SELECT * FROM projects WHERE slug = $1', [req.params.slug]);
    const project = found.rows[0];
    if (!project) return fail(res, 404, 'Project not found');

    const plots = await pool.query('SELECT * FROM plots WHERE project_id = $1 ORDER BY id', [project.id]);
    res.json({ ...project, plots: plots.rows });
  } catch (err) {
    handleDbError(res, err);
  }
});

/* ---------- MANAGERS ---------- */

// Create project (multipart, optional file field `cover_image`)
router.post('/', authenticate, managersOnly, upload.single('cover_image'), async (req, res) => {
  try {
    const name = (req.body.name || '').trim();
    if (!name) {
      if (req.file) removeFile('/uploads/' + req.file.filename);
      return fail(res, 400, 'Project name is required');
    }

    // Unique slug
    const base = slugify(name) || 'project';
    let slug = base;
    let n = 1;
    while ((await pool.query('SELECT 1 FROM projects WHERE slug = $1', [slug])).rows.length) {
      n += 1;
      slug = `${base}-${n}`;
    }

    const cols = await getColumns('projects');
    const skip = ['id', 'slug', 'cover_image', 'created_at', 'updated_at', 'created_by'];
    const data = {};
    for (const c of cols) {
      if (skip.includes(c)) continue;
      if (req.body[c] !== undefined) data[c] = req.body[c] === '' ? null : req.body[c];
    }
    data.slug = slug;
    if (req.file && cols.includes('cover_image')) data.cover_image = '/uploads/' + req.file.filename;
    if (cols.includes('created_by') && req.user.id) data.created_by = req.user.id;

    const project = await insertRow('projects', data);
    res.status(201).json(project);
  } catch (err) {
    if (req.file) removeFile('/uploads/' + req.file.filename);
    handleDbError(res, err);
  }
});

// Add a plot to a project
router.post('/:slug/plots', authenticate, managersOnly, async (req, res) => {
  try {
    const found = await pool.query('SELECT id FROM projects WHERE slug = $1', [req.params.slug]);
    if (!found.rows[0]) return fail(res, 404, 'Project not found');

    const cols = await getColumns('plots');
    const skip = ['id', 'project_id', 'created_at', 'updated_at'];
    const data = {};
    for (const c of cols) {
      if (skip.includes(c)) continue;
      if (req.body[c] !== undefined) data[c] = req.body[c] === '' ? null : req.body[c];
    }
    data.project_id = found.rows[0].id;

    const plot = await insertRow('plots', data);
    res.status(201).json(plot);
  } catch (err) {
    handleDbError(res, err);
  }
});

// Delete a project (and its plots)
router.delete('/:slug', authenticate, managersOnly, async (req, res) => {
  try {
    const found = await pool.query('SELECT id, cover_image FROM projects WHERE slug = $1', [
      req.params.slug,
    ]);
    const project = found.rows[0];
    if (!project) return fail(res, 404, 'Project not found');

    await pool.query('DELETE FROM plots WHERE project_id = $1', [project.id]);
    await pool.query('DELETE FROM projects WHERE id = $1', [project.id]);
    removeFile(project.cover_image);

    res.json({ message: 'Project deleted' });
  } catch (err) {
    handleDbError(res, err);
  }
});

// Delete one plot
router.delete('/:slug/plots/:plotId', authenticate, managersOnly, async (req, res) => {
  try {
    const found = await pool.query('SELECT id FROM projects WHERE slug = $1', [req.params.slug]);
    if (!found.rows[0]) return fail(res, 404, 'Project not found');

    const result = await pool.query('DELETE FROM plots WHERE id = $1 AND project_id = $2', [
      req.params.plotId,
      found.rows[0].id,
    ]);
    if (result.rowCount === 0) return fail(res, 404, 'Plot not found');

    res.json({ message: 'Plot deleted' });
  } catch (err) {
    handleDbError(res, err);
  }
});

export default router;