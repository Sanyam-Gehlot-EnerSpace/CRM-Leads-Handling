/**
 * FILE: server/src/routes/importRoutes.js
 * PURPOSE (plain English): Maps bulk CSV/JSON upload endpoints (`/api/import/...`) with login checks and file-size limits.
 * TECHNICAL NOTES: Uses multer memoryStorage capped at `MAX_CSV_UPLOAD_BYTES` (5MB). Requires authenticated JWT user.
 */

import { Router } from 'express';
import multer from 'multer';
import { MAX_CSV_UPLOAD_BYTES } from '../config/constants.js';
import {
  importCsvController,
  importJsonController,
  listImportJobsController,
  previewCsvController,
} from '../controllers/importController.js';
import { authenticate } from '../middleware/auth.js';
import { asyncHandler } from '../utils/errors.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_CSV_UPLOAD_BYTES },
});

const router = Router();

router.use(authenticate);

router.get('/jobs', asyncHandler(listImportJobsController));
router.post('/csv/preview', upload.single('file'), asyncHandler(previewCsvController));
router.post('/csv', upload.single('file'), asyncHandler(importCsvController));
router.post('/json', asyncHandler(importJsonController));

export default router;
