/**
 * FILE: server/src/routes/settingsRoutes.js
 * PURPOSE (plain English): Exposes `/api/settings` so team members can read workspace rules and Admins can update deduplication and system config.
 * TECHNICAL NOTES: Read access requires `SETTINGS_READ`; write access requires `SETTINGS_MANAGE` (Admin only).
 */

import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/errors.js';
import { getWorkspaceSettings, updateWorkspaceSettings } from '../repositories/settingsRepository.js';
import { updateSettingsSchema } from '../validators/leadValidator.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  requirePermission(PERMISSIONS.SETTINGS_READ),
  asyncHandler(async (_req, res) => {
    const settings = await getWorkspaceSettings();
    res.json({ settings });
  })
);

router.patch(
  '/',
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  validate({ body: updateSettingsSchema }),
  asyncHandler(async (req, res) => {
    const settings = await updateWorkspaceSettings(req.body);
    res.json({ settings });
  })
);

export default router;
