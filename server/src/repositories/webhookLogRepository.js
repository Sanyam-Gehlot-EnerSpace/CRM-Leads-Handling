/**
 * FILE: server/src/repositories/webhookLogRepository.js
 * PURPOSE (plain English): Stores sanitized webhook capture attempts, computes per-source health success rates, and retries failed deliveries safely.
 * TECHNICAL NOTES: Redacts secrets/passwords/tokens before persisting JSONB `sanitized_payload` and uses `processIncomingLead` on retries.
 */

import { adaptLeadPayload } from '../adapters/index.js';
import { query } from '../db/pool.js';
import { findSourceById } from './sourceRepository.js';
import { processIncomingLead } from '../services/leadProcessingService.js';
import { AppError } from '../utils/errors.js';

const SENSITIVE_KEYS = new Set([
  'password',
  'pass',
  'secret',
  'token',
  'apikey',
  'api_key',
  'authorization',
  'auth',
  'ssn',
  'credit_card',
]);

/**
 * Recursively strips sensitive credentials from webhook request payloads before storage.
 * What: Deep-clones JSON objects/arrays while replacing matching sensitive keys with `'[REDACTED]'`.
 * Why: Allows admins to debug payload formatting issues safely without storing API secrets or passwords.
 * Returns: Sanitized JSON-serializable object.
 */
export function sanitizeWebhookPayload(value) {
  if (value === null || value === undefined) return {};
  if (Array.isArray(value)) return value.slice(0, 25).map(sanitizeWebhookPayload);
  if (typeof value !== 'object') return value;

  const out = {};
  for (const [key, val] of Object.entries(value)) {
    const normalizedKey = String(key).toLowerCase();
    if (SENSITIVE_KEYS.has(normalizedKey)) {
      out[key] = '[REDACTED]';
    } else if (typeof val === 'object' && val !== null) {
      out[key] = sanitizeWebhookPayload(val);
    } else {
      out[key] = val;
    }
  }
  return out;
}

/**
 * Writes one inbound webhook delivery log entry into PostgreSQL.
 * What: Persists source ID/key, status (`success`|`failed`), HTTP code, payload size, error reason, and redacted payload.
 * Why: Fuels the Integrations Health & Delivery Logs dashboard on SourcesPage.
 * Returns: Inserted `webhook_logs` row.
 */
export async function insertWebhookLog({
  sourceId = null,
  sourceKey = 'unknown',
  status = 'success',
  httpStatus = 201,
  payloadSize = 0,
  errorReason = null,
  sanitizedPayload = {},
  leadId = null,
}) {
  const res = await query(
    `INSERT INTO webhook_logs
       (source_id, source_key, status, http_status, payload_size, error_reason, sanitized_payload, lead_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)
     RETURNING *`,
    [
      sourceId,
      sourceKey,
      status,
      httpStatus,
      payloadSize,
      errorReason,
      JSON.stringify(sanitizeWebhookPayload(sanitizedPayload)),
      leadId,
    ]
  );
  return res.rows[0];
}

/**
 * Lists paginated webhook delivery logs filterable by `sourceId` and `status`.
 * What: Queries `webhook_logs` joined with source display name and lead name.
 * Why: Lets Managers and Admins inspect recent webhook traffic and spot errors quickly.
 * Returns: `{ logs, total }`.
 */
export async function listWebhookLogs({ sourceId = '', status = '', page = 1, limit = 25 } = {}) {
  const offset = (page - 1) * limit;
  const conds = [];
  const params = [];

  if (sourceId) {
    params.push(sourceId);
    conds.push(`w.source_id = $${params.length}`);
  }
  if (status) {
    params.push(status);
    conds.push(`w.status = $${params.length}`);
  }

  const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const listParams = [...params, limit, offset];

  const [countRes, rowsRes] = await Promise.all([
    query(`SELECT COUNT(*)::int AS total FROM webhook_logs w ${whereSql}`, params),
    query(
      `SELECT w.*,
              s.name AS source_name,
              l.full_name AS lead_name
       FROM webhook_logs w
       LEFT JOIN sources s ON s.id = w.source_id
       LEFT JOIN leads l ON l.id = w.lead_id
       ${whereSql}
       ORDER BY w.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      listParams
    ),
  ]);

  return {
    logs: rowsRes.rows,
    total: countRes.rows[0]?.total || 0,
  };
}

/**
 * Computes per-source capture health stats over the last 7 days.
 * What: Aggregates success count, failure count, success rate %, and last event timestamp per source.
 * Why: Displays green/amber/red health indicators directly on connected channel cards.
 * Returns: Array of source health objects.
 */
export async function getSourceWebhookHealth() {
  const res = await query(
    `SELECT s.id AS source_id,
            s.name AS source_name,
            s.key AS source_key,
            s.type AS source_type,
            COUNT(w.id) FILTER (WHERE w.status = 'success' AND w.created_at >= NOW() - INTERVAL '7 days')::int AS success_7d,
            COUNT(w.id) FILTER (WHERE w.status = 'failed' AND w.created_at >= NOW() - INTERVAL '7 days')::int AS failed_7d,
            MAX(w.created_at) AS last_event_at
     FROM sources s
     LEFT JOIN webhook_logs w ON w.source_id = s.id
     GROUP BY s.id
     ORDER BY s.name ASC`
  );

  return res.rows.map((r) => {
    const total = r.success_7d + r.failed_7d;
    const successRate = total > 0 ? Number(((r.success_7d / total) * 100).toFixed(1)) : 100;
    return {
      ...r,
      total7d: total,
      successRate,
    };
  });
}

/**
 * Retries ingestion of a previously logged webhook payload by log UUID.
 * What: Loads logged payload + active source, runs `adaptLeadPayload` & `processIncomingLead`, and marks log retried/succeeded.
 * Why: Lets ops recover failed webhook payloads with one click without asking external vendors to resend.
 * Returns: `{ log, result }`.
 */
export async function retryWebhookLogById(logId) {
  const logRes = await query(`SELECT * FROM webhook_logs WHERE id = $1`, [logId]);
  const existing = logRes.rows[0];
  if (!existing) {
    throw new AppError('Webhook log not found', { statusCode: 404, code: 'NOT_FOUND' });
  }
  if (!existing.source_id) {
    throw new AppError('Source for this webhook log no longer exists', {
      statusCode: 400,
      code: 'SOURCE_NOT_FOUND',
    });
  }

  const source = await findSourceById(existing.source_id);
  if (!source) {
    throw new AppError('Source not found', { statusCode: 404, code: 'SOURCE_NOT_FOUND' });
  }

  const rawLead = adaptLeadPayload(source, existing.sanitized_payload || {});
  const result = await processIncomingLead({ rawLead, source });

  const updatedRes = await query(
    `UPDATE webhook_logs
     SET status = 'success',
         http_status = $1,
         error_reason = NULL,
         lead_id = $2,
         retried_at = NOW()
     WHERE id = $3
     RETURNING *`,
    [result.action === 'created' ? 201 : 200, result.lead.id, logId]
  );

  return { log: updatedRes.rows[0], result };
}
