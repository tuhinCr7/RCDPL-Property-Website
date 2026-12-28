/**
 * Route map:
 * GET    /api/site-settings/homepage - read homepage settings.
 * PUT    /api/site-settings/homepage - save homepage settings (manager only).
 * POST   /api/site-settings/upload-image - upload a homepage image (manager only).
 * DELETE /api/site-settings/image - delete a homepage image (manager only).
 */
import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { pool } from '../db.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { MANAGERS } from '../utils/crm.js';
import uploadDir from '../uploadDir.js';

const router = express.Router();
const SETTINGS_KEY = 'homepage_content';

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) =>
    cb(
      null,
      `site-${Date.now()}-${Math.round(Math.random() * 1e6)}${path.extname(file.originalname).toLowerCase()}`,
    ),
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, /^image\//.test(file.mimetype)),
});

const isSafeUrl = (value) => {
  if (typeof value !== 'string') return true;
  const trimmed = value.trim();
  if (!trimmed) return true;
  return /^(https?:\/\/|\/|#)/i.test(trimmed);
};

function sanitizeValue(node, depth = 0) {
  if (depth > 6) return null;
  if (typeof node === 'string') return node.slice(0, 4000);
  if (typeof node === 'number' || typeof node === 'boolean' || node === null) return node;
  if (Array.isArray(node)) {
    return node.slice(0, 20).map((item) => sanitizeValue(item, depth + 1));
  }
  if (typeof node === 'object') {
    const out = {};
    for (const [key, val] of Object.entries(node).slice(0, 60)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
      if ((key.endsWith('Url') || key.endsWith('Link') || key.endsWith('Image') || key === 'image') && !isSafeUrl(val)) {
        continue;
      }
      out[key] = sanitizeValue(val, depth + 1);
    }
    return out;
  }
  return null;
}

/* ---------- PUBLIC: read current homepage & footer settings ---------- */
router.get('/homepage', asyncHandler(async (req, res) => {
  const { rows } = await pool.query(
    'SELECT value, updated_at FROM site_settings WHERE key = $1',
    [SETTINGS_KEY],
  );
  res.json({
    settings: rows[0]?.value || {},
    updated_at: rows[0]?.updated_at || null,
  });
}));

/* ---------- MANAGERS: save homepage & footer settings ---------- */
router.put('/homepage', authenticate, requireRole(...MANAGERS), asyncHandler(async (req, res) => {
  const incoming = req.body?.settings;
  if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
    return res.status(400).json({ message: 'Invalid settings payload' });
  }
  const clean = sanitizeValue(incoming);
  const { rows } = await pool.query(
    `INSERT INTO site_settings (key, value, updated_by, updated_at)
     VALUES ($1, $2::jsonb, $3, NOW())
     ON CONFLICT (key) DO UPDATE
       SET value = EXCLUDED.value,
           updated_by = EXCLUDED.updated_by,
           updated_at = NOW()
     RETURNING value, updated_at`,
    [SETTINGS_KEY, JSON.stringify(clean), req.user.id],
  );
  res.json({
    message: 'Homepage & footer content saved successfully.',
    settings: rows[0].value,
    updated_at: rows[0].updated_at,
  });
}));

/* ---------- MANAGERS: upload homepage/about/banner image ---------- */
router.post(
  '/upload-image',
  authenticate,
  requireRole(...MANAGERS),
  upload.single('image'),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ message: 'Please select a valid image file (max 5 MB)' });
    }
    res.status(201).json({ url: `/uploads/${req.file.filename}` });
  }),
);

/* ---------- MANAGERS: delete unused uploaded site image ---------- */
router.delete('/image', authenticate, requireRole(...MANAGERS), asyncHandler(async (req, res) => {
  const url = String(req.body?.url || '').trim();
  if (!url.startsWith('/uploads/site-')) {
    return res.status(400).json({ message: 'Only custom site images can be removed here' });
  }
  const target = path.join(uploadDir, path.basename(url));
  fs.unlink(target, () => {});
  res.json({ message: 'Image removed' });
}));

export default router;
