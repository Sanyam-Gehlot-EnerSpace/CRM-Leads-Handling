/**
 * FILE: server/src/controllers/captureController.js
 * PURPOSE (plain English): Receives live lead submissions from websites, Meta/Google ads, chatbots, or QR forms, translates them with the right adapter, and hands them to the processing engine.
 * TECHNICAL NOTES: Expects `req.source` to be attached by `requireApiKey` middleware.
 */

import { adaptLeadPayload } from '../adapters/index.js';
import { insertWebhookLog } from '../repositories/webhookLogRepository.js';
import { processIncomingLead } from '../services/leadProcessingService.js';

/**
 * Handles POST /api/capture/:sourceKey (plus dedicated /meta and /google endpoints).
 * What: Selects adapter (or explicit adapterOverride for /meta and /google), normalizes payload, processes lead, and logs redacted webhook health.
 * Why: Single clean HTTP entry point for every external webhook or embedded form.
 * Returns: HTTP 201 on new lead or HTTP 200 on duplicate merge, with `{ action, lead }`.
 */
export function makeCaptureHandler(adapterOverride = null) {
  return async (req, res) => {
    const payloadStr = JSON.stringify(req.body || {});
    const payloadSize = Buffer.byteLength(payloadStr, 'utf8');

    try {
      const rawLead = adaptLeadPayload(req.source, req.body, adapterOverride);
      const result = await processIncomingLead({
        rawLead,
        source: req.source,
      });

      const status = result.action === 'created' ? 201 : 200;
      await insertWebhookLog({
        sourceId: req.source?.id || null,
        sourceKey: req.source?.key || req.params?.sourceKey || 'unknown',
        status: 'success',
        httpStatus: status,
        payloadSize,
        sanitizedPayload: req.body || {},
        leadId: result.lead?.id || null,
      }).catch(() => {});

      res.status(status).json(result);
    } catch (err) {
      await insertWebhookLog({
        sourceId: req.source?.id || null,
        sourceKey: req.source?.key || req.params?.sourceKey || 'unknown',
        status: 'failed',
        httpStatus: err.statusCode || 500,
        payloadSize,
        errorReason: err.message || 'Webhook ingestion failed',
        sanitizedPayload: req.body || {},
      }).catch(() => {});

      throw err;
    }
  };
}
