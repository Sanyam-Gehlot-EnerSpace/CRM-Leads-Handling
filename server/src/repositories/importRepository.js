/**
 * FILE: server/src/repositories/importRepository.js
 * PURPOSE (plain English): Saves and updates bulk CSV/JSON import job progress and per-row error reports in PostgreSQL.
 * TECHNICAL NOTES: Parameterized SQL queries for `import_jobs` table.
 */

import { query } from '../db/pool.js';

/**
 * Creates a new import job record in `processing` state.
 * What: Inserts an `import_jobs` row with total count and creator user ID.
 * Why: Tracks bulk import runs for auditing and UI progress/error inspection.
 * Returns: Created import job row.
 */
export async function createImportJob({ type, sourceId, createdBy, total }) {
  const res = await query(
    `INSERT INTO import_jobs (type, status, source_id, created_by, total)
     VALUES ($1, 'processing', $2, $3, $4)
     RETURNING *`,
    [type, sourceId || null, createdBy || null, total]
  );
  return res.rows[0];
}

/**
 * Marks an import job complete (or failed) with summary counters and error details.
 * What: Updates `status`, `created`, `merged`, `failed`, `errors`, and `completed_at`.
 * Why: Gives the Import page a clear summary of how many leads were created, merged, or skipped.
 * Returns: Updated import job row.
 */
export async function finishImportJob(id, { status, created, merged, failed, errors }) {
  const res = await query(
    `UPDATE import_jobs
     SET status = $1,
         created = $2,
         merged = $3,
         failed = $4,
         errors = $5::jsonb,
         completed_at = NOW()
     WHERE id = $6
     RETURNING *`,
    [status, created, merged, failed, JSON.stringify(errors || []), id]
  );
  return res.rows[0];
}

/**
 * Lists recent bulk import jobs newest-first.
 * What: Joins `import_jobs` with source name and creator name.
 * Why: Displays import history and past error reports on the Import page.
 * Returns: Array of import job records.
 */
export async function listImportJobs(limit = 20) {
  const res = await query(
    `SELECT j.*, s.name AS source_name, u.name AS created_by_name
     FROM import_jobs j
     LEFT JOIN sources s ON s.id = j.source_id
     LEFT JOIN users u ON u.id = j.created_by
     ORDER BY j.created_at DESC
     LIMIT $1`,
    [limit]
  );
  return res.rows;
}
