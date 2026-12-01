import { Router } from 'express';
import { pool } from '../db.js';
import { asyncHandler } from '../middleware/asyncHandler.js';

const router = Router();
const isNum = (v) => v !== undefined && v !== '' && !isNaN(v);

router.get('/', asyncHandler(async (req, res) => {
  const { location, minPrice, maxPrice, minSize, maxSize, facing,
          corner, possession, status, sort } = req.query;
  const where = [];
  const params = [];
  const add = (sql, val) => { params.push(val); where.push(sql.replace('?', `$${params.length}`)); };

  if (location) add('pr.location ILIKE ?', `%${location}%`);
  if (isNum(minPrice)) add('pl.price >= ?', minPrice);
  if (isNum(maxPrice)) add('pl.price <= ?', maxPrice);
  if (isNum(minSize)) add('pl.size_sqft >= ?', minSize);
  if (isNum(maxSize)) add('pl.size_sqft <= ?', maxSize);
  if (['north', 'south', 'east', 'west'].includes(facing)) add('pl.facing = ?', facing);
  if (corner === 'true') where.push('pl.is_corner = TRUE');
  if (['ready', 'soon', 'under_dev'].includes(possession)) add('pl.possession_status = ?', possession);
  if (['available', 'booked', 'sold'].includes(status)) add('pl.status = ?', status);

  // Whitelisted sort options (never put user input straight into ORDER BY)
  const orderBy = { latest: 'pl.created_at DESC', price_asc: 'pl.price ASC', price_desc: 'pl.price DESC' }[sort]
    || 'pl.created_at DESC';

  const { rows } = await pool.query(
    `SELECT pl.*, pr.name AS project_name, pr.slug AS project_slug, pr.location
     FROM plots pl JOIN projects pr ON pr.id = pl.project_id
     ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
     ORDER BY ${orderBy}`, params);
  res.json(rows);
}));

export default router;