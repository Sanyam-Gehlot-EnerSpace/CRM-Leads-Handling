/**
 * FILE: server/src/routes/captureRoutes.js
 * PURPOSE (plain English): Maps public webhook URLs (`/api/capture/meta`, `/api/capture/google`, `/api/capture/:sourceKey`) to API-key checks and capture handlers.
 * TECHNICAL NOTES: Dedicated `/meta` and `/google` routes are declared before `/:sourceKey` so Express matches them explicitly with their adapters.
 */

import { Router } from 'express';
import { makeCaptureHandler } from '../controllers/captureController.js';
import { requireApiKey } from '../middleware/apiKey.js';
import { asyncHandler } from '../utils/errors.js';

const router = Router();

router.post('/meta', requireApiKey, asyncHandler(makeCaptureHandler('meta')));
router.post('/google', requireApiKey, asyncHandler(makeCaptureHandler('google')));
router.post('/:sourceKey', requireApiKey, asyncHandler(makeCaptureHandler(null)));

export default router;
