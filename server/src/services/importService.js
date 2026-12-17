/**
 * FILE: server/src/services/importService.js
 * PURPOSE (plain English): Handles bulk lead uploads from CSV spreadsheets and JSON files, previews columns, and records detailed per-row success/error summaries.
 * TECHNICAL NOTES: Uses `csv-parse` in streaming/async mode over uploaded buffers and runs each row through `processIncomingLead`.
 */

import { Readable } from 'node:stream';
import { parse } from 'csv-parse';
import { AppError } from '../utils/errors.js';
import { adaptCsvRow, suggestCsvMapping } from '../adapters/csvAdapter.js';
import { MAX_IMPORT_ROWS } from '../validators/importValidator.js';
import {
  createImportJob,
  finishImportJob,
  listImportJobs,
} from '../repositories/importRepository.js';
import { findSourceById, findSourceByKey, listSources } from '../repositories/sourceRepository.js';
import { leadEventBus, processIncomingLead } from './leadProcessingService.js';

/**
 * Parses a CSV buffer into an array of row objects keyed by header names.
 * What: Streams the uploaded CSV bytes through `csv-parse` with `columns: true`.
 * Why: Handles quoted commas, newlines inside cells, and BOM headers reliably.
 * Returns: `{ headers, rows }`.
 */
export async function parseCsvBuffer(buffer) {
  if (!buffer || buffer.length === 0) {
    throw new AppError('Uploaded CSV file is empty', {
      statusCode: 400,
      code: 'EMPTY_CSV',
    });
  }

  const rows = [];
  let headers = [];

  const FORBIDDEN_CSV_HEADERS = new Set(['__proto__', 'constructor', 'prototype']);

  const parser = Readable.from(buffer).pipe(
    parse({
      columns: (headerRow) => {
        headers = headerRow
          .map((h) => String(h).trim())
          .map((h) => (FORBIDDEN_CSV_HEADERS.has(h.toLowerCase()) ? `col_${h}` : h));
        return headers;
      },
      bom: true,
      skip_empty_lines: true,
      trim: true,
      relax_column_count: true,
    })
  );

  for await (const record of parser) {
    rows.push(record);
  }

  return { headers, rows };
}

/**
 * Previews CSV headers, suggested column mapping, and first 5 rows before importing.
 * What: Parses CSV buffer and returns header suggestions without modifying the database.
 * Why: Lets the Import UI show a mapping confirmation table before running the job.
 * Returns: `{ headers, suggestedMapping, previewRows, totalRows }`.
 */
export async function previewCsvImport(buffer) {
  const { headers, rows } = await parseCsvBuffer(buffer);
  return {
    headers,
    suggestedMapping: suggestCsvMapping(headers),
    previewRows: rows.slice(0, 5),
    totalRows: rows.length,
  };
}

/**
 * Resolves which source record to attribute bulk-imported leads to.
 * What: Uses explicit sourceId if provided, otherwise falls back to `website-form` or first active source.
 * Why: Bulk CSV/JSON imports still benefit from consistent source attribution.
 * Returns: Source object or null.
 */
async function resolveImportSource(sourceId) {
  if (sourceId) {
    const found = await findSourceById(sourceId);
    if (!found) {
      throw new AppError('Selected import source not found', {
        statusCode: 404,
        code: 'SOURCE_NOT_FOUND',
      });
    }
    return found;
  }

  const fallback = await findSourceByKey('website-form');
  if (fallback) return fallback;

  const all = await listSources();
  return all[0] || null;
}

/**
 * Executes a bulk import job (CSV or JSON rows) through the lead processing engine.
 * What: Creates an `import_jobs` row, processes each record individually (isolating row failures), and records counts + errors.
 * Why: One bad row in row 42 must not discard 49 valid leads in a 50-row CSV upload.
 * Returns: Completed import job summary.
 */
async function executeBulkRows({ type, rows, columnMapping, sourceId, actorId }) {
  const source = await resolveImportSource(sourceId);
  const job = await createImportJob({
    type,
    sourceId: source?.id || null,
    createdBy: actorId,
    total: rows.length,
  });

  let created = 0;
  let merged = 0;
  let failed = 0;
  const errors = [];

  for (let i = 0; i < rows.length; i += 1) {
    const rowNumber = i + 1;
    const rawRow = rows[i];

    try {
      const unified = adaptCsvRow(rawRow, columnMapping);
      const outcome = await processIncomingLead({
        rawLead: unified,
        source,
        actorId,
        importJobId: job.id,
      });

      if (outcome.action === 'merged') {
        merged += 1;
      } else {
        created += 1;
      }
    } catch (err) {
      failed += 1;
      errors.push({
        row: rowNumber,
        message: err.message || 'Row failed validation',
        details: err.details || null,
        data: rawRow,
      });
    }
  }

  const completed = await finishImportJob(job.id, {
    status: 'completed',
    created,
    merged,
    failed,
    errors,
  });

  leadEventBus.emit('import.completed', { job: completed, actorId });

  return completed;
}

/**
 * Imports leads from an uploaded CSV file buffer.
 * What: Parses CSV rows and runs `executeBulkRows`.
 * Why: Powers `POST /api/import/csv`.
 * Returns: Completed import job record.
 */
export async function importCsvLeads({ buffer, columnMapping, sourceId, actorId }) {
  const { rows } = await parseCsvBuffer(buffer);
  if (rows.length === 0) {
    throw new AppError('CSV contains headers but zero data rows', {
      statusCode: 400,
      code: 'EMPTY_CSV',
    });
  }
  if (rows.length > MAX_IMPORT_ROWS) {
    throw new AppError(`CSV exceeds maximum allowed ${MAX_IMPORT_ROWS} rows per import`, {
      statusCode: 400,
      code: 'IMPORT_LIMIT_EXCEEDED',
    });
  }

  return executeBulkRows({
    type: 'csv',
    rows,
    columnMapping,
    sourceId,
    actorId,
  });
}

/**
 * Imports leads from an uploaded JSON array of lead objects.
 * What: Validates array shape and runs `executeBulkRows`.
 * Why: Powers `POST /api/import/json`.
 * Returns: Completed import job record.
 */
export async function importJsonLeads({ leads, columnMapping, sourceId, actorId }) {
  if (!Array.isArray(leads) || leads.length === 0) {
    throw new AppError('Provide a non-empty array of leads to import', {
      statusCode: 400,
      code: 'EMPTY_JSON_IMPORT',
    });
  }

  return executeBulkRows({
    type: 'json',
    rows: leads,
    columnMapping,
    sourceId,
    actorId,
  });
}

/**
 * Fetches recent import jobs for history display.
 * What: Delegates to importRepository.listImportJobs().
 * Why: Used on the Import page to show previous uploads and error reports.
 * Returns: Array of import job records.
 */
export async function getRecentImportJobs() {
  return listImportJobs();
}
