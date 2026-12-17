/**
 * FILE: server/src/controllers/captureController.js
 * PURPOSE (plain English): Receives live lead submissions from websites, Meta/Google ads, chatbots, or QR forms, translates them with the right adapter, and hands them to the processing engine.
 * TECHNICAL NOTES: Expects `req.source` to be attached by `requireApiKey` middleware.
 */

import { adaptLeadPayload } from '../adapters/index.js';
import { processIncomingLead } from '../services/leadProcessingService.js';

/**
 * Handles POST /api/capture/:sourceKey (plus dedicated /meta and /google endpoints).
 * What: Selects adapter (or explicit adapterOverride for /meta and /google), normalizes payload, and processes lead.
 * Why: Single clean HTTP entry point for every external webhook or embedded form.
 * Returns: HTTP 201 on new lead or HTTP 200 on duplicate merge, with `{ action, lead }`.
 */
export function makeCaptureHandler(adapterOverride = null) {
  return async (req, res) => {
    const rawLead = adaptLeadPayload(req.source, req.body, adapterOverride);
    const result = await processIncomingLead({
      rawLead,
      source: req.source,
    });

    const status = result.action === 'created' ? 201 : 200;
    res.status(status).json(result);
  };
}
