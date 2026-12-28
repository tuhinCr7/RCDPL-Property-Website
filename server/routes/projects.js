/**
 * Route map:
 * GET    /api/projects - list public projects.
 * GET    /api/projects/:slug - return one project and its plots/images.
 * POST   /api/projects - create a project with optional cover/gallery uploads (manager only).
 * POST   /api/projects/:slug/plots - create plots for a project (manager only).
 * DELETE /api/projects/:slug - delete a project (manager only).
 * DELETE /api/projects/:slug/plots/:plotId - delete a plot (manager only).
 */
import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import * as dbmod from '../db.js';
import * as authmod from '../middleware/auth.js';
import * as utils from '../utils.js';
import uploadDir from '../uploadDir.js';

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
    if (req.query.featured === 'true') {
      if (cols.includes('is_featured')) where.push('p.is_featured = true');
      else if (cols.includes('featured')) where.push('p.featured = true');
    }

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

    const [plots, projectImages, plotImages] = await Promise.all([
      pool.query('SELECT * FROM plots WHERE project_id = $1 ORDER BY id', [project.id]),
      pool.query('SELECT * FROM project_images WHERE project_id = $1 ORDER BY id', [project.id]),
      pool.query(
        `SELECT pi.* FROM plot_images pi
         JOIN plots pl ON pl.id = pi.plot_id
         WHERE pl.project_id = $1 ORDER BY pi.id`,
        [project.id]
      ),
    ]);
    const imagesByPlot = new Map();
    for (const image of plotImages.rows) {
      const images = imagesByPlot.get(image.plot_id) || [];
      images.push(image);
      imagesByPlot.set(image.plot_id, images);
    }
    res.json({
      ...project,
      images: projectImages.rows,
      plots: plots.rows.map((plot) => ({ ...plot, images: imagesByPlot.get(plot.id) || [] })),
    });
  } catch (err) {
    handleDbError(res, err);
  }
});

/* ---------- MANAGERS ---------- */

// Create project (multipart, optional file field `cover_image`)
router.post(
  '/',
  authenticate,
  managersOnly,
  upload.fields([{ name: 'cover_image', maxCount: 1 }, { name: 'gallery_images', maxCount: 12 }]),
  async (req, res) => {
  try {
    const coverImage = req.files?.cover_image?.[0];
    const galleryImages = req.files?.gallery_images || [];
    const name = (req.body.name || '').trim();
    if (!name) {
      if (coverImage) removeFile('/uploads/' + coverImage.filename);
      galleryImages.forEach((file) => removeFile('/uploads/' + file.filename));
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
    if (coverImage && cols.includes('cover_image')) data.cover_image = '/uploads/' + coverImage.filename;
    if (cols.includes('created_by') && req.user.id) data.created_by = req.user.id;

    const project = await insertRow('projects', data);
    for (const file of galleryImages) {
      await insertRow('project_images', { project_id: project.id, image_path: '/uploads/' + file.filename });
    }
    res.status(201).json(project);
  } catch (err) {
    const uploaded = Object.values(req.files || {}).flat();
    uploaded.forEach((file) => removeFile('/uploads/' + file.filename));
    handleDbError(res, err);
  }
  }
);

// Add a plot to a project
router.post('/:slug/plots', authenticate, managersOnly, upload.array('images', 10), async (req, res) => {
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
    const images = [];
    for (const file of req.files || []) {
      images.push(await insertRow('plot_images', { plot_id: plot.id, image_path: '/uploads/' + file.filename }));
    }
    res.status(201).json({ ...plot, images });
  } catch (err) {
    (req.files || []).forEach((file) => removeFile('/uploads/' + file.filename));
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

    const images = await pool.query(
      `SELECT image_path FROM project_images WHERE project_id = $1
       UNION ALL
       SELECT pi.image_path FROM plot_images pi JOIN plots pl ON pl.id = pi.plot_id WHERE pl.project_id = $1`,
      [project.id]
    );
    await pool.query('DELETE FROM plots WHERE project_id = $1', [project.id]);
    await pool.query('DELETE FROM projects WHERE id = $1', [project.id]);
    removeFile(project.cover_image);
    images.rows.forEach((image) => removeFile(image.image_path));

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

    const images = await pool.query('SELECT image_path FROM plot_images WHERE plot_id = $1', [
      req.params.plotId,
    ]);
    const result = await pool.query('DELETE FROM plots WHERE id = $1 AND project_id = $2', [
      req.params.plotId,
      found.rows[0].id,
    ]);
    if (result.rowCount === 0) return fail(res, 404, 'Plot not found');
    images.rows.forEach((image) => removeFile(image.image_path));

    res.json({ message: 'Plot deleted' });
  } catch (err) {
    handleDbError(res, err);
  }
});

export default router;
