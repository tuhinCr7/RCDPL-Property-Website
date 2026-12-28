/**
 * Route map:
 * GET    /api/plots - search and filter plot inventory.
 */
import { Router } from 'express';
import { pool } from '../db.js';
import { asyncHandler } from '../middleware/asyncHandler.js';

const router = Router();
const firstVal = (v) => (Array.isArray(v) ? v[0] : v);
const toStr = (v) => {
  const raw = firstVal(v);
  return raw === undefined || raw === null ? '' : String(raw).trim();
};
const toNum = (v) => {
  const s = toStr(v);
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};
const escapeLike = (s) => s.replace(/[\\%_]/g, '\\$&');

router.get('/', asyncHandler(async (req, res) => {
  const { location, minPrice, maxPrice, minSize, maxSize, facing,
          corner, possession, status, sort } = req.query;
  const where = [];
  const params = [];
  const add = (sql, val) => {
    params.push(val);
    where.push(sql.replaceAll('?', `$${params.length}`));
  };

  const loc = toStr(location);
  if (loc) add('(pr.location ILIKE ? OR pr.name ILIKE ?)', `%${escapeLike(loc)}%`);

  const minP = toNum(minPrice);
  const maxP = toNum(maxPrice);
  const minS = toNum(minSize);
  const maxS = toNum(maxSize);
  if (minP !== null) add('pl.price >= ?', minP);
  if (maxP !== null) add('pl.price <= ?', maxP);
  if (minS !== null) add('pl.size_sqft >= ?', minS);
  if (maxS !== null) add('pl.size_sqft <= ?', maxS);

  const facingVal = toStr(facing).toLowerCase();
  if (['north', 'south', 'east', 'west'].includes(facingVal)) add('pl.facing = ?', facingVal);
  if (toStr(corner).toLowerCase() === 'true') where.push('pl.is_corner = TRUE');

  const possessionVal = toStr(possession).toLowerCase();
  if (['ready', 'soon', 'under_dev'].includes(possessionVal)) {
    add('pl.possession_status = ?', possessionVal);
  }

  const statusVal = toStr(status).toLowerCase();
  if (['available', 'booked', 'sold'].includes(statusVal)) add('pl.status = ?', statusVal);

  // Whitelisted sort options (never put user input straight into ORDER BY)
  const sortVal = toStr(sort).toLowerCase();
  const orderBy = { latest: 'pl.created_at DESC', price_asc: 'pl.price ASC', price_desc: 'pl.price DESC' }[sortVal]
    || 'pl.created_at DESC';

  const { rows } = await pool.query(
    `SELECT pl.*, pr.name AS project_name, pr.slug AS project_slug, pr.location
     FROM plots pl JOIN projects pr ON pr.id = pl.project_id
     ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
     ORDER BY ${orderBy}`, params);
  res.json(rows);
}));

export default router;