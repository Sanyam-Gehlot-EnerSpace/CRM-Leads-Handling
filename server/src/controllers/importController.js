/**
 * FILE: server/src/controllers/importController.js
 * PURPOSE (plain English): Handles CSV spreadsheet uploads, column-mapping previews, JSON bulk imports, and listing past import job summaries.
 * TECHNICAL NOTES: Uses multer memoryStorage upload buffer (`req.file.buffer`).
 */

import { AppError } from '../utils/errors.js';
import {
  getRecentImportJobs,
  importCsvLeads,
  importJsonLeads,
  previewCsvImport,
} from '../services/importService.js';

/**
 * Safely parses an optional JSON string `columnMapping` field from multipart form-data.
 * What: Converts `req.body.columnMapping` JSON text into an object, or returns null.
 * Why: Multipart file uploads send metadata fields as strings.
 * Returns: Column mapping object or null.
 */
function parseMappingField(rawMapping) {
  if (!rawMapping) return null;
  if (typeof rawMapping === 'object') return rawMapping;
  try {
    return JSON.parse(rawMapping);
  } catch {
    throw new AppError('columnMapping must be valid JSON', {
      statusCode: 400,
      code: 'INVALID_MAPPING_JSON',
    });
  }
}

/**
 * Handles POST /api/import/csv/preview.
 * What: Parses uploaded CSV headers and sample rows without inserting into the DB.
 * Why: Allows the UI to show a preview and auto-suggested column mapping.
 * Returns: HTTP 200 `{ headers, suggestedMapping, previewRows, totalRows }`.
 */
export async function previewCsvController(req, res) {
  if (!req.file?.buffer) {
    throw new AppError('CSV file is required (field name: file)', {
      statusCode: 400,
      code: 'FILE_REQUIRED',
    });
  }
  const preview = await previewCsvImport(req.file.buffer);
  res.json(preview);
}

/**
 * Handles POST /api/import/csv.
 * What: Runs bulk CSV import using optional custom column mapping and source attribution.
 * Why: Imports up to thousands of leads with per-row error reporting and deduplication.
 * Returns: HTTP 201 `{ job }`.
 */
export async function importCsvController(req, res) {
  if (!req.file?.buffer) {
    throw new AppError('CSV file is required (field name: file)', {
      statusCode: 400,
      code: 'FILE_REQUIRED',
    });
  }
  const columnMapping = parseMappingField(req.body?.columnMapping);
  const sourceId = req.body?.sourceId || null;

  const job = await importCsvLeads({
    buffer: req.file.buffer,
    columnMapping,
    sourceId,
    actorId: req.user?.id || null,
  });

  res.status(201).json({ job });
}

/**
 * Handles POST /api/import/json.
 * What: Imports an array of lead objects sent in JSON body (`{ leads, sourceId, columnMapping }` or `[...]`).
 * Why: Supports programmatic batch uploads alongside CSV files.
 * Returns: HTTP 201 `{ job }`.
 */
export async function importJsonController(req, res) {
  const leads = Array.isArray(req.body) ? req.body : req.body?.leads;
  const sourceId = Array.isArray(req.body) ? null : req.body?.sourceId || null;
  const columnMapping = Array.isArray(req.body) ? null : req.body?.columnMapping || null;

  const job = await importJsonLeads({
    leads,
    columnMapping,
    sourceId,
    actorId: req.user?.id || null,
  });

  res.status(201).json({ job });
}

/**
 * Handles GET /api/import/jobs.
 * What: Returns recent import jobs with counts and error details.
 * Why: Shows import audit history in the Import page.
 * Returns: HTTP 200 `{ jobs }`.
 */
export async function listImportJobsController(_req, res) {
  const jobs = await getRecentImportJobs();
  res.json({ jobs });
}
