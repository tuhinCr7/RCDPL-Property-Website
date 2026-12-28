/**
 * Lead API router mounted at /api/leads.
 * Public intake lives in leads/public.js; staff queries and updates in leads/staff.js;
 * manager assignment and deletion in leads/admin.js.
 */
import express from 'express';
import { MANAGERS, STAFF } from '../utils/crm.js';
import createPublicLeadRoutes from './leads/public.js';
import createStaffLeadRoutes from './leads/staff.js';
import createAdminLeadRoutes from './leads/admin.js';

const router = express.Router();

function fail(res, code, message) {
  return res.status(code).json({ message, error: message });
}

function staffOnly(req, res, next) {
  if (!req.user || !STAFF.includes(req.user.role)) {
    return fail(res, 403, 'Forbidden');
  }
  next();
}

function managersOnly(req, res, next) {
  if (!req.user || !MANAGERS.includes(req.user.role)) {
    return fail(res, 403, 'Forbidden');
  }
  next();
}

router.use('/', createPublicLeadRoutes({ fail }));
router.use('/', createStaffLeadRoutes({ fail, staffOnly }));
router.use('/', createAdminLeadRoutes({ fail, managersOnly }));

export default router;
