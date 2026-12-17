/**
 * FILE: server/src/services/leadService.js
 * PURPOSE (plain English): Handles searching leads, viewing a lead's full history, moving leads between pipeline stages, assigning owners, deleting leads, adding notes, and exporting CSV reports with strict role-based row-level checks.
 * TECHNICAL NOTES: Enforces `LEADS_READ_ALL` vs `LEADS_READ_OWN` and `LEADS_ASSIGN` permissions inside service operations to prevent IDOR and unauthorized reassignment.
 */

import { AppError } from '../utils/errors.js';
import { PERMISSIONS, hasPermission } from '../config/permissions.js';
import { withTransaction } from '../db/pool.js';
import { normalizeEmail, normalizeName, normalizePhone } from '../utils/normalizer.js';
import { sanitizeCsvCell } from '../utils/csv.js';
import { getWorkspaceSettings } from '../repositories/settingsRepository.js';
import {
  deleteLeadRow,
  exportLeadsList,
  findEnrichedLeadById,
  getLeadHistory,
  insertLeadActivity,
  insertLeadNote,
  listAuditLogs,
  listLeads,
  updateLeadFields,
} from '../repositories/leadRepository.js';
import { leadEventBus } from './leadProcessingService.js';
import { recalculateLeadScore } from './scoringService.js';

/**
 * Resolves effective query filters scoped to the caller's role permissions.
 * What: Forces `assignee = actor.id` when the caller lacks `leads:read_all`.
 * Why: Prevents Sales Staff (`agent`) from reading or exporting other reps' leads by forging query parameters.
 * Returns: Scoped filter object.
 */
function scopeFiltersForActor(filters, actor) {
  if (actor && !hasPermission(actor.role, PERMISSIONS.LEADS_READ_ALL)) {
    return { ...filters, assignee: actor.id };
  }
  return filters;
}

/**
 * Verifies the caller is allowed to view or mutate a specific lead record.
 * What: Throws 403 FORBIDDEN when a Sales Staff user accesses a lead not assigned to them.
 * Why: Prevents Insecure Direct Object Reference (IDOR) across `/api/leads/:id` endpoints.
 * Returns: void.
 */
function assertLeadAccess(lead, actor) {
  if (!actor) return;
  if (hasPermission(actor.role, PERMISSIONS.LEADS_READ_ALL)) return;
  if (lead.assigned_to !== actor.id) {
    throw new AppError('You can only access leads assigned to you', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }
}

/**
 * Lists leads with pagination metadata, scoped to the caller's role.
 * What: Applies row-level scope, queries filtered leads, and computes `totalPages`.
 * Why: Drives the paginated Leads table and Kanban columns securely.
 * Returns: `{ leads, pagination: { page, limit, total, totalPages } }`.
 */
export async function getLeadsPage(filters, actor) {
  const page = Number(filters.page || 1);
  const limit = Number(filters.limit || 20);
  const scoped = scopeFiltersForActor(filters, actor);
  const { leads, total } = await listLeads({ ...scoped, page, limit });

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
 * What: Fetches enriched lead row, verifies ownership access, and loads notes + activities.
 * Why: Populates the Lead Detail Drawer while blocking unauthorized cross-agent reads.
 * Returns: `{ lead, notes, activities }`.
 */
export async function getLeadDetail(id, actor) {
  const lead = await findEnrichedLeadById(id);
  if (!lead) {
    throw new AppError('Lead not found', { statusCode: 404, code: 'LEAD_NOT_FOUND' });
  }
  assertLeadAccess(lead, actor);
  const { notes, activities } = await getLeadHistory(id);
  return { lead, notes, activities };
}

/**
 * Updates a lead's status, assignee, or contact details inside a transaction.
 * What: Enforces ownership and `LEADS_ASSIGN`, normalizes edited contact fields, records activities, and emits `lead.updated`.
 * Why: Ensures every pipeline move or manual edit is authorized, audited, and broadcast live.
 * Returns: Updated enriched lead object.
 */
export async function updateLeadById(id, patch, actor) {
  const actorId = actor?.id || null;
  const { previousAssignee, updatedLead } = await withTransaction(async (client) => {
    const existing = await findEnrichedLeadById(id, client);
    if (!existing) {
      throw new AppError('Lead not found', { statusCode: 404, code: 'LEAD_NOT_FOUND' });
    }

    assertLeadAccess(existing, actor);

    if (
      patch.assigned_to !== undefined &&
      actor &&
      !hasPermission(actor.role, PERMISSIONS.LEADS_ASSIGN)
    ) {
      throw new AppError('You do not have permission to assign or reassign leads', {
        statusCode: 403,
        code: 'FORBIDDEN',
      });
    }

    const dbPatch = {};

    if (patch.status !== undefined) {
      dbPatch.status = patch.status;
      if (
        !existing.first_contacted_at &&
        ['contacted', 'qualified', 'converted'].includes(patch.status)
      ) {
        const now = new Date();
        dbPatch.first_contacted_at = now;
        if (existing.sla_due_at && now.getTime() > new Date(existing.sla_due_at).getTime()) {
          dbPatch.sla_breached = true;
        }
      }
    }
    if (patch.assigned_to !== undefined) dbPatch.assigned_to = patch.assigned_to;
    if (patch.message !== undefined) dbPatch.message = patch.message;
    if (patch.campaign !== undefined) dbPatch.campaign = patch.campaign;
    if (patch.follow_up_at !== undefined) dbPatch.follow_up_at = patch.follow_up_at;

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

    await recalculateLeadScore(id, client);
    const refreshed = await findEnrichedLeadById(id, client);
    return { previousAssignee: existing.assigned_to, updatedLead: refreshed };
  });

  leadEventBus.emit('lead.updated', {
    lead: updatedLead,
    action: 'updated',
    previousAssignee,
    actorId,
    statusChanged: patch.status !== undefined,
    reassigned: patch.assigned_to !== undefined && patch.assigned_to !== previousAssignee,
  });
  return updatedLead;
}

/**
 * Deletes a lead permanently inside a transaction (Admin & Manager only).
 * What: Removes the lead row and emits `lead.deleted`.
 * Why: Supports cleanup of spam or test submissions by authorized managers/admins.
 * Returns: `{ deletedId }`.
 */
export async function removeLeadById(id) {
  const deleted = await withTransaction(async (client) => {
    const row = await deleteLeadRow(client, id);
    if (!row) {
      throw new AppError('Lead not found', { statusCode: 404, code: 'LEAD_NOT_FOUND' });
    }
    return row;
  });

  leadEventBus.emit('lead.deleted', { leadId: deleted.id, assigned_to: deleted.assigned_to });
  return { deletedId: deleted.id };
}

/**
 * Applies a bulk status and/or assignee update across multiple lead IDs atomically.
 * What: Updates each target lead in one transaction and emits `lead.updated` events.
 * Why: Lets authorized managers/admins select rows in the Leads table and assign or advance them together.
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
      results.push({ lead: enriched, previousAssignee: existing.assigned_to });
    }
    return results;
  });

  for (const item of updatedLeads) {
    leadEventBus.emit('lead.updated', {
      lead: item.lead,
      action: 'updated',
      previousAssignee: item.previousAssignee,
      actorId,
      statusChanged: status !== undefined,
      reassigned: assigned_to !== undefined && assigned_to !== item.previousAssignee,
    });
  }

  return { updatedCount: updatedLeads.length, leads: updatedLeads.map((i) => i.lead) };
}

/**
 * Adds a team note to a lead and logs a `note_added` activity entry.
 * What: Verifies ownership access, inserts note, and writes activity inside a transaction.
 * Why: Keeps team comments and audit trail synchronized while blocking IDOR writes.
 * Returns: Newly created note object.
 */
export async function addNoteToLead(leadId, body, actor) {
  const authorId = actor?.id || null;
  return withTransaction(async (client) => {
    const existing = await findEnrichedLeadById(leadId, client);
    if (!existing) {
      throw new AppError('Lead not found', { statusCode: 404, code: 'LEAD_NOT_FOUND' });
    }

    assertLeadAccess(existing, actor);

    const note = await insertLeadNote(client, { leadId, authorId, body });
    if (!existing.first_contacted_at) {
      const now = new Date();
      await updateLeadFields(client, leadId, {
        first_contacted_at: now,
        sla_breached:
          existing.sla_due_at && now.getTime() > new Date(existing.sla_due_at).getTime(),
      });
    }
    await insertLeadActivity(client, {
      leadId,
      type: 'note_added',
      meta: { note_id: note.id, preview: body.slice(0, 80) },
      actorId: authorId,
    });
    await recalculateLeadScore(leadId, client);
    return note;
  });
}

/**
 * Builds a complete CSV export string honoring current search, filter criteria, and role scope.
 * What: Queries matching leads (scoped to own leads for Sales Staff) and formats RFC-4180 CSV.
 * Why: Powers the Export CSV button securely per role.
 * Returns: UTF-8 CSV string.
 */
export async function generateLeadsCsvExport(filters, actor) {
  const scoped = scopeFiltersForActor(filters, actor);
  const rows = await exportLeadsList(scoped);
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
        .map(sanitizeCsvCell)
        .join(',')
    );
  }

  return lines.join('\r\n');
}

/**
 * Lists paginated workspace audit log entries (Admin only).
 * What: Queries `lead_activities` with pagination metadata.
 * Why: Supports Admin compliance and operational auditing.
 * Returns: `{ logs, pagination }`.
 */
export async function getAuditLogsPage({
  page = 1,
  limit = 30,
  type = '',
  actorId = '',
  from = '',
  to = '',
} = {}) {
  const { logs, total } = await listAuditLogs({ page, limit, type, actorId, from, to });
  return {
    logs,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

/**
 * Generates a formula-safe CSV export of filtered audit log events (Admin only).
 * What: Fetches up to 2,000 filtered audit log entries and serializes them via `sanitizeCsvCell`.
 * Why: Supports compliance exports matching on-screen Audit Logs filters.
 * Returns: UTF-8 CSV string.
 */
export async function generateAuditLogsCsv({
  type = '',
  actorId = '',
  from = '',
  to = '',
} = {}) {
  const { logs } = await listAuditLogs({
    page: 1,
    limit: 2000,
    type,
    actorId,
    from,
    to,
  });

  const headers = ['Event ID', 'Timestamp', 'Type', 'Actor', 'Role', 'Lead Name', 'Lead Email', 'Metadata'];
  const lines = [headers.join(',')];
  for (const row of logs) {
    lines.push(
      [
        row.id,
        row.created_at,
        row.type,
        row.actor_name || 'System / Webhook',
        row.actor_role || '',
        row.lead_name || '',
        row.lead_email || '',
        row.meta ? JSON.stringify(row.meta) : '',
      ]
        .map(sanitizeCsvCell)
        .join(',')
    );
  }
  return lines.join('\r\n');
}
