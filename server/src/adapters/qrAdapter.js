/**
 * FILE: server/src/adapters/qrAdapter.js
 * PURPOSE (plain English): Translates event booth or offline QR-code form submissions into standard leads with offline campaign attribution.
 * TECHNICAL NOTES: Pure function. Defaults `utm_medium` to `qr` and captures `qr_code_id` / `event_name` into campaign context.
 */

import { adaptGenericPayload } from './genericAdapter.js';

/**
 * Adapts a QR-code landing form payload into the unified lead structure.
 * What: Reuses generic extraction and enriches campaign/UTM metadata with QR event tags.
 * Why: Tracks offline flyers, booths, and QR scans cleanly alongside digital ads.
 * Returns: Unified raw lead input object.
 */
export function adaptQrPayload(payload = {}, fieldMapping = {}) {
  const base = adaptGenericPayload(payload, fieldMapping);
  const eventCampaign = payload.event_name || payload.booth || payload.qr_code_id;

  return {
    ...base,
    campaign: base.campaign || eventCampaign || 'QR Code Scan',
    utm_source: base.utm_source || 'qr',
    utm_medium: base.utm_medium || 'offline_qr',
    utm_campaign: base.utm_campaign || eventCampaign || null,
    utm_content: base.utm_content || payload.qr_code_id || null,
  };
}
