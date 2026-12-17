/**
 * FILE: server/src/services/leadProcessingService.js
 * PURPOSE (plain English): Think of this as the reception desk that cleans every incoming lead's name, email, and phone, checks if we already saw them recently, assigns an owner, and saves everything safely.
 * TECHNICAL NOTES: Runs inside a single database transaction per lead. Emits internal events (`lead.created`, `lead.merged`) via `leadEventBus` for SSE and notifications.
 */

import EventEmitter from 'node:events';
import { AppError } from '../utils/errors.js';
import { withTransaction } from '../db/pool.js';
import { env } from '../config/env.js';
import {
  normalizeEmail,
  normalizeName,
  normalizePhone,
  normalizeSubmittedAt,
} from '../utils/normalizer.js';
import {
  findDuplicateLead,
  findEnrichedLeadById,
  insertLead,
  insertLeadActivity,
  mergeIntoLead,
} from '../repositories/leadRepository.js';
import { getWorkspaceSettings, updateRoundRobinIndex } from '../repositories/settingsRepository.js';
import { listAssignableAgents } from '../repositories/userRepository.js';
import { recalculateLeadScore } from './scoringService.js';

export const leadEventBus = new EventEmitter();

const SAFE_NAME_REGEX = /^[\p{L}\p{N}\s.'-]+$/u;
const SAFE_UTM_REGEX = /^[\p{L}\p{N}\s._\-/:+]*$/u;

/**
 * Validates and normalizes a unified raw lead object before DB persistence.
 * What: Cleans full name, validates email/phone/submitted_at formats, enforces field length caps, and requires name + (email or phone).
 * Why: Rejects unusable or malformed payloads with clear field-level messages before opening a DB transaction.
 * Returns: Clean normalized lead data object.
 */
export function validateAndNormalizeLead(rawInput, defaultCountry = env.defaultCountry) {
  const fullName = normalizeName(rawInput?.full_name);
  const { email, emailNormalized, valid: emailValid } = normalizeEmail(rawInput?.email);
  const { phoneRaw, phoneE164, valid: phoneValid } = normalizePhone(rawInput?.phone, defaultCountry);
  const submitted = normalizeSubmittedAt(rawInput?.submitted_at);

  const validationErrors = [];

  if (!fullName) {
    validationErrors.push({ field: 'full_name', message: 'Lead full name is required' });
  } else if (fullName.length > 160 || !SAFE_NAME_REGEX.test(fullName)) {
    validationErrors.push({
      field: 'full_name',
      message: 'Lead full name must be <= 160 characters and contain valid name characters',
    });
  }
  if (!emailValid || (email && email.length > 255)) {
    validationErrors.push({ field: 'email', message: 'Email address format is invalid' });
  }
  if (!phoneValid) {
    validationErrors.push({
      field: 'phone',
      message: `Phone number could not be parsed as a valid ${defaultCountry} or international E.164 number`,
    });
  }
  if (!emailNormalized && !phoneE164) {
    validationErrors.push({
      field: 'contact',
      message: 'At least one valid email address or phone number is required',
    });
  }
  if (!submitted.valid) {
    validationErrors.push({
      field: 'submitted_at',
      message: submitted.reason || 'Invalid submitted_at date',
    });
  }

  const cleanMessage = rawInput?.message ? String(rawInput.message).trim() : null;
  if (cleanMessage && cleanMessage.length > 4000) {
    validationErrors.push({
      field: 'message',
      message: 'Message cannot exceed 4000 characters',
    });
  }

  const utmFields = [
    ['campaign', rawInput?.campaign, 160],
    ['utm_source', rawInput?.utm_source, 120],
    ['utm_medium', rawInput?.utm_medium, 120],
    ['utm_campaign', rawInput?.utm_campaign, 160],
    ['utm_term', rawInput?.utm_term, 120],
    ['utm_content', rawInput?.utm_content, 160],
  ];

  for (const [field, val, maxLen] of utmFields) {
    if (val === undefined || val === null || String(val).trim() === '') continue;
    const str = String(val).trim();
    if (str.length > maxLen || !SAFE_UTM_REGEX.test(str)) {
      validationErrors.push({
        field,
        message: `${field} must be <= ${maxLen} characters without special script characters`,
      });
    }
  }

  if (validationErrors.length > 0) {
    throw new AppError('Lead validation failed', {
      statusCode: 400,
      code: 'LEAD_VALIDATION_ERROR',
      details: validationErrors,
    });
  }

  return {
    fullName,
    email,
    emailNormalized,
    phoneRaw,
    phoneE164,
    message: cleanMessage,
    campaign: rawInput?.campaign ? String(rawInput.campaign).trim() : null,
    utmSource: rawInput?.utm_source ? String(rawInput.utm_source).trim() : null,
    utmMedium: rawInput?.utm_medium ? String(rawInput.utm_medium).trim() : null,
    utmCampaign: rawInput?.utm_campaign ? String(rawInput.utm_campaign).trim() : null,
    utmTerm: rawInput?.utm_term ? String(rawInput.utm_term).trim() : null,
    utmContent: rawInput?.utm_content ? String(rawInput.utm_content).trim() : null,
    submittedAt: submitted.date,
    rawPayload: rawInput?.raw_payload || {},
  };
}

/**
 * Chooses an assignee for a new lead using source override or round-robin rotation.
 * What: Uses `source.default_assignee_id` if configured; otherwise picks the next active agent and increments `round_robin_index`.
 * Why: Guarantees fair, automatic distribution across the sales team without manual triage.
 * Returns: UUID of the assigned user, or null if no active users exist.
 */
async function assignLeadOwner(client, source, settings) {
  if (source?.default_assignee_id) {
    return source.default_assignee_id;
  }

  const agents = await listAssignableAgents(client);
  if (agents.length === 0) return null;

  const index = settings.round_robin_index % agents.length;
  const chosen = agents[index];
  await updateRoundRobinIndex(client, (index + 1) % agents.length);
  return chosen.id;
}

/**
 * Processes a unified lead payload end-to-end inside a single PostgreSQL transaction.
 * What: Normalizes fields, checks dedup window, merges or inserts + assigns, logs activity, and emits realtime events.
 * Why: Ensures webhooks, forms, and bulk imports share identical data hygiene and audit guarantees.
 * Returns: `{ action: 'created' | 'merged', lead, matchedOn? }`.
 */
export async function processIncomingLead({ rawLead, source, actorId = null, importJobId = null }) {
  // Read settings outside or inside tx: we fetch inside tx with FOR UPDATE so dedup_window + round-robin are atomic
  const outcome = await withTransaction(async (client) => {
    const settings = await getWorkspaceSettings(client, { forUpdate: true });
    const defaultCountry = settings?.default_country || env.defaultCountry;
    const dedupWindowDays = settings?.dedup_window_days || env.dedupWindowDays;

    const normalized = validateAndNormalizeLead(rawLead, defaultCountry);

    const duplicate = await findDuplicateLead(client, {
      emailNormalized: normalized.emailNormalized,
      phoneE164: normalized.phoneE164,
      windowDays: dedupWindowDays,
    });

    if (duplicate) {
      const mergedLead = await mergeIntoLead(client, duplicate.lead, normalized);
      await insertLeadActivity(client, {
        leadId: mergedLead.id,
        type: 'merged',
        meta: {
          matched_on: duplicate.matchedOn,
          source_key: source?.key || null,
          source_name: source?.name || null,
          import_job_id: importJobId,
          raw_payload: normalized.rawPayload,
        },
        actorId,
      });

      await recalculateLeadScore(mergedLead.id, client);
      const enriched = await findEnrichedLeadById(mergedLead.id, client);
      return { action: 'merged', lead: enriched, matchedOn: duplicate.matchedOn };
    }

    const assignedTo = await assignLeadOwner(client, source, settings);
    const slaMinutes = Number(source?.sla_minutes || 15);
    const slaDueAt = new Date(Date.now() + slaMinutes * 60_000);
    const createdLead = await insertLead(client, {
      ...normalized,
      sourceId: source?.id || null,
      assignedTo,
      slaDueAt,
    });

    await insertLeadActivity(client, {
      leadId: createdLead.id,
      type: importJobId ? 'imported' : 'created',
      meta: {
        source_key: source?.key || null,
        source_name: source?.name || null,
        assigned_to: assignedTo,
        import_job_id: importJobId,
      },
      actorId,
    });

    await recalculateLeadScore(createdLead.id, client);
    const enriched = await findEnrichedLeadById(createdLead.id, client);
    return { action: 'created', lead: enriched };
  });

  // Emit after transaction commits so SSE listeners always query committed data
  const eventName = outcome.action === 'merged' ? 'lead.merged' : 'lead.created';
  leadEventBus.emit(eventName, { lead: outcome.lead, action: outcome.action });

  return outcome;
}
