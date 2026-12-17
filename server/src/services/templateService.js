/**
 * FILE: server/src/services/templateService.js
 * PURPOSE (plain English): Manages reusable email/WhatsApp/SMS message templates, safely interpolates lead/agent variables, and logs outreach events via an extensible provider stub.
 * TECHNICAL NOTES: Sending outreach sets `first_contacted_at` if null, appends `lead_activities`, and recalculates the lead's 0–100 score. Provider interface is ready for real SMTP/WhatsApp API keys.
 */

import { randomUUID } from 'crypto';
import { PERMISSIONS, hasPermission } from '../config/permissions.js';
import { query } from '../db/pool.js';
import { findEnrichedLeadById, insertLeadActivity } from '../repositories/leadRepository.js';
import { AppError } from '../utils/errors.js';
import { recalculateLeadScore } from './scoringService.js';

/**
 * Replaces supported `{{variable}}` placeholders using lead and agent context.
 * What: Interpolates `{{name}}`, `{{first_name}}`, `{{email}}`, `{{phone}}`, `{{source}}`, `{{campaign}}`, and `{{agent}}`.
 * Why: Prevents raw `{{name}}` tokens from ever leaking into sent outreach previews.
 * Returns: Rendered string.
 */
export function renderTemplateVariables(text, { lead, agent }) {
  if (!text) return '';
  const fullName = lead?.full_name || 'there';
  const firstName = fullName.split(/\s+/)[0] || fullName;
  const vars = {
    name: fullName,
    first_name: firstName,
    email: lead?.email || '',
    phone: lead?.phone_e164 || lead?.phone_raw || '',
    source: lead?.source_name || 'our website',
    campaign: lead?.campaign || 'our latest offer',
    agent: agent?.name || 'our team',
  };

  return text.replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (_match, rawKey) => {
    const key = String(rawKey).toLowerCase();
    return vars[key] !== undefined ? vars[key] : '';
  });
}

/**
 * Stub outbound delivery provider interface ready for SMTP/WhatsApp/Twilio adapters.
 * What: Simulates outbound message dispatch cleanly without external API keys in dev/test.
 * Why: Provides end-to-end outreach workflow + activity audit without brittle external dependencies.
 * Returns: Delivery receipt `{ delivered, provider, externalId, channel, recipient, sentAt }`.
 */
export async function dispatchOutreachStub({ channel, recipient, subject, body }) {
  return {
    delivered: true,
    provider: `stub-${channel}`,
    externalId: `msg_${randomUUID().slice(0, 12)}`,
    channel,
    recipient,
    subject: subject || null,
    preview: body.slice(0, 240),
    sentAt: new Date().toISOString(),
  };
}

/**
 * Lists all message templates ordered by channel and name.
 * What: Queries `message_templates` joined with creator name.
 * Why: Populates template pickers in `LeadDrawer` and the Templates library.
 * Returns: `{ templates }`.
 */
export async function listMessageTemplates() {
  const res = await query(
    `SELECT mt.*, u.name AS creator_name
     FROM message_templates mt
     LEFT JOIN users u ON u.id = mt.created_by
     ORDER BY mt.channel ASC, LOWER(mt.name) ASC`
  );
  return { templates: res.rows };
}

/**
 * Creates a reusable message template (Managers/Admins only).
 * What: Inserts row into `message_templates`.
 * Why: Standardizes high-converting first-response scripts across the sales team.
 * Returns: `{ template }`.
 */
export async function createMessageTemplate({ name, channel, subject = null, body }, actor) {
  const res = await query(
    `INSERT INTO message_templates (name, channel, subject, body, created_by)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [name.trim(), channel, subject ? subject.trim() : null, body.trim(), actor.id]
  );
  return { template: res.rows[0] };
}

/**
 * Updates an existing message template.
 * What: Applies partial updates to `message_templates` and returns updated row.
 * Why: Lets Managers/Admins refine copy without recreating links.
 * Returns: `{ template }`.
 */
export async function updateMessageTemplate(id, patch) {
  const fields = [];
  const params = [];
  for (const key of ['name', 'channel', 'subject', 'body']) {
    if (patch[key] !== undefined) {
      params.push(patch[key]);
      fields.push(`${key} = $${params.length}`);
    }
  }
  if (fields.length === 0) {
    throw new AppError('No template fields to update', { statusCode: 400, code: 'VALIDATION_ERROR' });
  }
  params.push(id);
  const res = await query(
    `UPDATE message_templates SET ${fields.join(', ')} WHERE id = $${params.length} RETURNING *`,
    params
  );
  if (!res.rows[0]) {
    throw new AppError('Template not found', { statusCode: 404, code: 'TEMPLATE_NOT_FOUND' });
  }
  return { template: res.rows[0] };
}

/**
 * Deletes a message template by UUID.
 * What: Removes row from `message_templates`.
 * Why: Prunes outdated scripts.
 * Returns: `{ deleted: true, id }`.
 */
export async function deleteMessageTemplate(id) {
  const res = await query(`DELETE FROM message_templates WHERE id = $1 RETURNING id`, [id]);
  if (!res.rows[0]) {
    throw new AppError('Template not found', { statusCode: 404, code: 'TEMPLATE_NOT_FOUND' });
  }
  return { deleted: true, id };
}

/**
 * Sends personalized outreach to a lead, records first contact / SLA fulfillment, and logs activity.
 * What: Checks lead access, renders variables from template or custom body, invokes stub provider, sets `first_contacted_at`, and recalculates score.
 * Why: Gives sales reps one-click personalized Email/WhatsApp/SMS follow-ups directly inside `LeadDrawer`.
 * Returns: `{ delivery, lead, activity }`.
 */
export async function sendLeadOutreach(leadId, { template_id, channel, subject, body }, actor) {
  const lead = await findEnrichedLeadById(leadId);
  if (!lead) {
    throw new AppError('Lead not found', { statusCode: 404, code: 'LEAD_NOT_FOUND' });
  }
  if (!hasPermission(actor.role, PERMISSIONS.LEADS_READ_ALL) && lead.assigned_to !== actor.id) {
    throw new AppError('You can only send outreach to leads assigned to you', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  let template = null;
  if (template_id) {
    const tRes = await query(`SELECT * FROM message_templates WHERE id = $1`, [template_id]);
    template = tRes.rows[0];
    if (!template) {
      throw new AppError('Message template not found', {
        statusCode: 404,
        code: 'TEMPLATE_NOT_FOUND',
      });
    }
  }

  const finalChannel = channel || template?.channel || 'email';
  const rawSubject = subject !== undefined ? subject : template?.subject || '';
  const rawBody = body || template?.body || '';

  if (!rawBody.trim()) {
    throw new AppError('Outreach message body cannot be empty', {
      statusCode: 400,
      code: 'VALIDATION_ERROR',
    });
  }

  const recipient = finalChannel === 'email' ? lead.email : lead.phone_e164 || lead.phone_raw;
  if (!recipient) {
    throw new AppError(
      `Lead is missing a valid ${finalChannel === 'email' ? 'email address' : 'phone number'}`,
      { statusCode: 400, code: 'MISSING_CONTACT' }
    );
  }

  const renderedSubject = renderTemplateVariables(rawSubject, { lead, agent: actor });
  const renderedBody = renderTemplateVariables(rawBody, { lead, agent: actor });

  const delivery = await dispatchOutreachStub({
    channel: finalChannel,
    recipient,
    subject: renderedSubject,
    body: renderedBody,
  });

  // Mark initial contact & SLA compliance if this is the first response
  await query(
    `UPDATE leads
     SET first_contacted_at = COALESCE(first_contacted_at, NOW()),
         status = CASE WHEN status = 'new' THEN 'contacted' ELSE status END
     WHERE id = $1`,
    [leadId]
  );

  const activity = await insertLeadActivity(null, {
    leadId,
    type: 'outreach_sent',
    meta: {
      channel: finalChannel,
      recipient,
      templateName: template?.name || 'Custom message',
      subject: renderedSubject || null,
      preview: delivery.preview,
      externalId: delivery.externalId,
    },
    actorId: actor.id,
  });

  await recalculateLeadScore(leadId);
  const updatedLead = await findEnrichedLeadById(leadId);

  return { delivery, lead: updatedLead, activity };
}
