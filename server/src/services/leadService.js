/**
 * FILE: server/src/services/leadService.js
 * PURPOSE (plain English): Handles searching leads, viewing a lead's full history, moving leads between pipeline stages, assigning owners, adding notes, and exporting CSV reports.
 * TECHNICAL NOTES: Coordinates transactions, normalization on contact edits, audit logging (`lead_activities`), and realtime SSE broadcasts via `leadEventBus`.
 */

import { AppError } from '../utils/errors.js';
import { withTransaction } from '../db/pool.js';
import { normalizeEmail, normalizeName, normalizePhone } from '../utils/normalizer.js';
import { getWorkspaceSettings } from '../repositories/settingsRepository.js';
import {
  exportLeadsList,
  findEnrichedLeadById,
  getLeadHistory,
  insertLeadActivity,
  insertLeadNote,
  listLeads,
  updateLeadFields,
} from '../repositories/leadRepository.js';
import { leadEventBus } from './leadProcessingService.js';

/**
 * Lists leads with pagination metadata.
 * What: Queries filtered leads and computes `totalPages`.
 * Why: Drives the paginated Leads table and Kanban columns.
 * Returns: `{ leads, pagination: { page, limit, total, totalPages } }`.
 */
export async function getLeadsPage(filters) {
  const page = Number(filters.page || 1);
  const limit = Number(filters.limit || 20);
  const { leads, total } = await listLeads({ ...filters, page, limit });

  return {
    leads,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

/**
 * Retrieves a single lead along with its notes and chronological activity timeline.
 * What: Fetches enriched lead row + notes + activities in parallel.
 * Why: Populates the Lead Detail Drawer when a user clicks any lead row or card.
 * Returns: `{ lead, notes, activities }`.
 */
export async function getLeadDetail(id) {
  const lead = await findEnrichedLeadById(id);
  if (!lead) {
    throw new AppError('Lead not found', { statusCode: 404, code: 'LEAD_NOT_FOUND' });
  }
  const { notes, activities } = await getLeadHistory(id);
  return { lead, notes, activities };
}

/**
 * Updates a lead's status, assignee, or contact details inside a transaction.
 * What: Normalizes any edited contact fields, records `status_changed` / `assigned` / `updated` activities, and emits `lead.updated`.
 * Why: Ensures every pipeline move or manual edit is audited and broadcast live to connected dashboards.
 * Returns: Updated enriched lead object.
 */
export async function updateLeadById(id, patch, actorId) {
  const updatedLead = await withTransaction(async (client) => {
    const existing = await findEnrichedLeadById(id, client);
    if (!existing) {
      throw new AppError('Lead not found', { statusCode: 404, code: 'LEAD_NOT_FOUND' });
    }

    const dbPatch = {};

    if (patch.status !== undefined) dbPatch.status = patch.status;
    if (patch.assigned_to !== undefined) dbPatch.assigned_to = patch.assigned_to;
    if (patch.message !== undefined) dbPatch.message = patch.message;
    if (patch.campaign !== undefined) dbPatch.campaign = patch.campaign;

    if (patch.full_name !== undefined) {
      dbPatch.full_name = normalizeName(patch.full_name);
    }

    if (patch.email !== undefined) {
      const { email, emailNormalized, valid } = normalizeEmail(patch.email);
      if (!valid) {
        throw new AppError('Invalid email address', {
          statusCode: 400,
          code: 'VALIDATION_ERROR',
        });
      }
      dbPatch.email = email;
      dbPatch.email_normalized = emailNormalized;
    }

    if (patch.phone !== undefined) {
      const settings = await getWorkspaceSettings(client);
      const { phoneRaw, phoneE164, valid } = normalizePhone(
        patch.phone,
        settings?.default_country || 'US'
      );
      if (!valid) {
        throw new AppError('Invalid phone number format', {
          statusCode: 400,
          code: 'VALIDATION_ERROR',
        });
      }
      dbPatch.phone_raw = phoneRaw;
      dbPatch.phone_e164 = phoneE164;
    }

    await updateLeadFields(client, id, dbPatch);

    if (patch.status !== undefined && patch.status !== existing.status) {
      await insertLeadActivity(client, {
        leadId: id,
        type: 'status_changed',
        meta: { from: existing.status, to: patch.status },
        actorId,
      });
    }

    if (patch.assigned_to !== undefined && patch.assigned_to !== existing.assigned_to) {
      await insertLeadActivity(client, {
        leadId: id,
        type: 'assigned',
        meta: { from: existing.assigned_to, to: patch.assigned_to },
        actorId,
      });
    }

    const otherEdited = ['full_name', 'email', 'phone', 'message', 'campaign'].some(
      (key) => patch[key] !== undefined
    );
    if (otherEdited) {
      await insertLeadActivity(client, {
        leadId: id,
        type: 'updated',
        meta: { fields: Object.keys(patch) },
        actorId,
      });
    }

    return findEnrichedLeadById(id, client);
  });

  leadEventBus.emit('lead.updated', { lead: updatedLead, action: 'updated' });
  return updatedLead;
}

/**
 * Applies a bulk status and/or assignee update across multiple lead IDs atomically.
 * What: Updates each target lead in one transaction and emits `lead.updated` events.
 * Why: Lets reps select rows in the Leads table and assign or advance them together.
 * Returns: `{ updatedCount, leads }`.
 */
export async function bulkUpdateLeads({ leadIds, status, assigned_to }, actorId) {
  const updatedLeads = await withTransaction(async (client) => {
    const results = [];
    for (const leadId of leadIds) {
      const existing = await findEnrichedLeadById(leadId, client);
      if (!existing) continue;

      const patch = {};
      if (status !== undefined) patch.status = status;
      if (assigned_to !== undefined) patch.assigned_to = assigned_to;

      await updateLeadFields(client, leadId, patch);

      if (status !== undefined && status !== existing.status) {
        await insertLeadActivity(client, {
          leadId,
          type: 'status_changed',
          meta: { from: existing.status, to: status, bulk: true },
          actorId,
        });
      }
      if (assigned_to !== undefined && assigned_to !== existing.assigned_to) {
        await insertLeadActivity(client, {
          leadId,
          type: 'assigned',
          meta: { from: existing.assigned_to, to: assigned_to, bulk: true },
          actorId,
        });
      }

      const enriched = await findEnrichedLeadById(leadId, client);
      results.push(enriched);
    }
    return results;
  });

  for (const lead of updatedLeads) {
    leadEventBus.emit('lead.updated', { lead, action: 'updated' });
  }

  return { updatedCount: updatedLeads.length, leads: updatedLeads };
}

/**
 * Adds a team note to a lead and logs a `note_added` activity entry.
 * What: Inserts note and activity inside a transaction.
 * Why: Keeps team comments and audit trail synchronized.
 * Returns: Newly created note object.
 */
export async function addNoteToLead(leadId, body, authorId) {
  return withTransaction(async (client) => {
    const existing = await findEnrichedLeadById(leadId, client);
    if (!existing) {
      throw new AppError('Lead not found', { statusCode: 404, code: 'LEAD_NOT_FOUND' });
    }

    const note = await insertLeadNote(client, { leadId, authorId, body });
    await insertLeadActivity(client, {
      leadId,
      type: 'note_added',
      meta: { note_id: note.id, preview: body.slice(0, 80) },
      actorId: authorId,
    });
    return note;
  });
}

/**
 * Escapes one CSV field value safely (handling commas, quotes, newlines, and formula prefixes).
 * What: Neutralizes Excel formula injection (`=`, `+`, `-`, `@`) and wraps strings containing special chars in quotes.
 * Why: Prevents broken columns or spreadsheet formula exploits in exported CSVs.
 * Returns: CSV-safe cell string.
 */
function escapeCsvCell(value) {
  if (value === null || value === undefined) return '';
  let str = value instanceof Date ? value.toISOString() : String(value);
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

/**
 * Builds a complete CSV export string honoring current search and filter criteria.
 * What: Queries matching leads and formats header + data rows as RFC-4180 CSV.
 * Why: Powers the Export CSV button on the Leads workspace.
 * Returns: UTF-8 CSV string.
 */
export async function generateLeadsCsvExport(filters) {
  const rows = await exportLeadsList(filters);
  const headers = [
    'ID',
    'Full Name',
    'Email',
    'Phone',
    'Status',
    'Source',
    'Campaign',
    'UTM Source',
    'UTM Medium',
    'UTM Campaign',
    'Assigned To',
    'Merged Count',
    'Inquiry Message',
    'Submitted At',
    'Created At',
  ];

  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.id,
        r.full_name,
        r.email,
        r.phone_e164,
        r.status,
        r.source_name,
        r.campaign,
        r.utm_source,
        r.utm_medium,
        r.utm_campaign,
        r.assignee_name,
        r.merged_count,
        r.message,
        r.submitted_at,
        r.created_at,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  return lines.join('\r\n');
}
