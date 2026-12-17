/**
 * FILE: server/src/routes/importRoutes.js
 * PURPOSE (plain English): Maps bulk CSV/JSON upload endpoints (`/api/import/...`) with login, Admin/Manager RBAC checks, and file-size limits.
 * TECHNICAL NOTES: Uses multer memoryStorage capped at `MAX_CSV_UPLOAD_BYTES` (5MB). Requires `IMPORT_RUN` permission (Admin and Manager only).
 */

import { Router } from 'express';
import multer from 'multer';
import { MAX_CSV_UPLOAD_BYTES } from '../config/constants.js';
import { PERMISSIONS } from '../config/permissions.js';
import {
  importCsvController,
  importJsonController,
  listImportJobsController,
  previewCsvController,
} from '../controllers/importController.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { importJsonBodySchema } from '../validators/importValidator.js';

const ALLOWED_CSV_MIMES = new Set(['text/csv', 'application/csv', 'application/vnd.ms-excel', 'text/plain']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_CSV_UPLOAD_BYTES },
  fileFilter: (_req, file, cb) => {
    const lowerName = (file.originalname || '').toLowerCase();
    if (!lowerName.endsWith('.csv') && !ALLOWED_CSV_MIMES.has(file.mimetype)) {
      return cb(
        new AppError('Only .csv files are accepted for spreadsheet import', {
          statusCode: 400,
          code: 'INVALID_FILE_TYPE',
        })
      );
    }
    return cb(null, true);
  },
});

const router = Router();

router.use(authenticate, requirePermission(PERMISSIONS.IMPORT_RUN));

router.get('/jobs', asyncHandler(listImportJobsController));
router.post('/csv/preview', upload.single('file'), asyncHandler(previewCsvController));
router.post('/csv', upload.single('file'), asyncHandler(importCsvController));
router.post('/json', validate({ body: importJsonBodySchema }), asyncHandler(importJsonController));

export default router;
