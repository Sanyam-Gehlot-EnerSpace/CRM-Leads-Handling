/**
 * FILE: server/src/services/notificationService.js
 * PURPOSE (plain English): Provides a clean hook to notify sales reps (via log/webhook/email adapters) whenever a brand-new lead arrives.
 * TECHNICAL NOTES: Interface + structured logger implementation for MVP; external SMTP/Slack/WhatsApp providers can plug into `notifyLeadCreated`.
 */

import { logger } from '../utils/logger.js';
import { leadEventBus } from './leadProcessingService.js';

/**
 * Dispatches a notification summary for a newly captured lead.
 * What: Logs lead ID, source, and assigned rep via Pino.
 * Why: Decouples notification delivery from the core transaction and supports future email/webhook channels.
 * Returns: Promise resolving to `{ delivered: true, channel: 'console' }`.
 */
export async function notifyLeadCreated({ lead }) {
  if (!lead) return { delivered: false };

  logger.info(
    {
      event: 'notification.lead_created',
      leadId: lead.id,
      fullName: lead.full_name,
      source: lead.source_name || lead.source_key,
      assignedTo: lead.assignee_name || lead.assigned_to || 'unassigned',
    },
    'New lead notification dispatched'
  );

  return { delivered: true, channel: 'console' };
}

// Automatically trigger console notification on new lead creation
leadEventBus.on('lead.created', (payload) => {
  notifyLeadCreated(payload).catch((err) => {
    logger.warn({ err }, 'Lead notification dispatch failed');
  });
});
