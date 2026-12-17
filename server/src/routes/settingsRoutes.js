/**
 * FILE: server/src/routes/settingsRoutes.js
 * PURPOSE (plain English): Exposes `/api/settings` so team admins can view and configure workspace rules like the duplicate-merge window and default country code.
 * TECHNICAL NOTES: Read access for any authenticated user; write access restricted to `admin` and `manager`.
 */

import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/errors.js';
import { getWorkspaceSettings, updateWorkspaceSettings } from '../repositories/settingsRepository.js';
import { updateSettingsSchema } from '../validators/leadValidator.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const settings = await getWorkspaceSettings();
    res.json({ settings });
  })
);

router.patch(
  '/',
  requireRole('admin', 'manager'),
  validate({ body: updateSettingsSchema }),
  asyncHandler(async (req, res) => {
    const settings = await updateWorkspaceSettings(req.body);
    res.json({ settings });
  })
);

export default router;
