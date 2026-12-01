import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { pool } from '../db.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { slugify } from '../utils.js';

const router = Router();
const MANAGERS = ['content_admin', 'sys_admin'];

fs.mkdirSync('uploads', { recursive: true });
const upload = multer({
  storage: multer.diskStorage({
    destination: 'uploads/',
    filename: (req, file, cb) =>
      cb(null, Date.now() + '-' + Math.round(Math.random() * 1e6) + path.extname(file.originalname)),
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) =>
    file.mimetype.startsWith('image/') ? cb(null, true) : cb(new Error('Only image files are allowed')),
});

// List projects (?featured=true for homepage)
router.get('/', asyncHandler(async (req, res) => {
  const featured = req.query.featured === 'true';
  const { rows } = await pool.query(`
    SELECT p.*, COUNT(pl.id) FILTER (WHERE pl.status='available')::int AS available_plots
    FROM projects p LEFT JOIN plots pl ON pl.project_id = p.id
    ${featured ? 'WHERE p.is_featured' : ''}
    GROUP BY p.id ORDER BY p.created_at DESC
    ${featured ? 'LIMIT 3' : ''}`);
  res.json(rows);
}));

// Project detail + plot inventory
router.get('/:slug', asyncHandler(async (req, res) => {
  const proj = await pool.query('SELECT * FROM projects WHERE slug=$1', [req.params.slug]);
  if (!proj.rows[0]) return res.status(404).json({ message: 'Project not found' });
  const plots = await pool.query(
    'SELECT * FROM plots WHERE project_id=$1 ORDER BY block, plot_number', [proj.rows[0].id]);
  res.json({ ...proj.rows[0], plots: plots.rows });
}));

// Add project (managers only)
router.post('/', authenticate, requireRole(...MANAGERS), upload.single('cover_image'),
  asyncHandler(async (req, res) => {
    const { name, location, developer_name, description, total_area_acres,
            development_status, is_featured } = req.body;
    if (!name || !location || !total_area_acres)
      return res.status(400).json({ message: 'Name, location and total area are required' });

    const cover = req.file ? `/uploads/${req.file.filename}` : null;
    try {
      const { rows } = await pool.query(
        `INSERT INTO projects (name, slug, location, developer_name, description,
           total_area_acres, development_status, cover_image, is_featured)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
        [name, slugify(name), location, developer_name || 'RCPDL', description || '',
         total_area_acres, development_status || 'ongoing', cover, is_featured === 'true']
      );
      res.status(201).json(rows[0]);
    } catch (e) {
      if (e.code === '23505')
        return res.status(409).json({ message: 'A project with this name already exists' });
      throw e;
    }
  }));

// Add plot to a project (managers only)
router.post('/:slug/plots', authenticate, requireRole(...MANAGERS), asyncHandler(async (req, res) => {
  const proj = await pool.query('SELECT id FROM projects WHERE slug=$1', [req.params.slug]);
  if (!proj.rows[0]) return res.status(404).json({ message: 'Project not found' });

  const { plot_number, block, size_sqft, price, facing, is_corner,
          road_width_ft, possession_status, status } = req.body;
  if (!plot_number || !size_sqft || !price || !facing)
    return res.status(400).json({ message: 'Plot number, size, price and facing are required' });

  try {
    const { rows } = await pool.query(
      `INSERT INTO plots (project_id, plot_number, block, size_sqft, price, facing,
         is_corner, road_width_ft, possession_status, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [proj.rows[0].id, plot_number, block || '', size_sqft, price, facing,
       is_corner === true || is_corner === 'true', road_width_ft || 30,
       possession_status || 'ready', status || 'available']
    );
    res.status(201).json(rows[0]);
  } catch (e) {
    if (e.code === '23505')
      return res.status(409).json({ message: 'This plot number already exists in the project' });
    throw e;
  }
}));

export default router;