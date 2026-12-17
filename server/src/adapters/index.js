/**
 * FILE: server/src/adapters/index.js
 * PURPOSE (plain English): Picks the right channel translator (Meta, Google, WhatsApp, QR, or generic web form) for an incoming lead.
 * TECHNICAL NOTES: Dispatches by explicit adapterOverride, source.field_mapping.adapter, or source.type.
 */

import { adaptGenericPayload } from './genericAdapter.js';
import { adaptMetaPayload } from './metaAdapter.js';
import { adaptGooglePayload } from './googleAdapter.js';
import { adaptChatbotPayload } from './chatbotAdapter.js';
import { adaptQrPayload } from './qrAdapter.js';

/**
 * Translates a raw external payload into the platform's unified lead shape.
 * What: Selects the matching adapter function based on source type or explicit override.
 * Why: Keeps channel-specific parsing isolated from database and deduplication logic.
 * Returns: Unified raw lead input object.
 */
export function adaptLeadPayload(source, payload, adapterOverride = null) {
  const mode = (
    adapterOverride ||
    source?.field_mapping?.adapter ||
    source?.type ||
    'generic'
  ).toLowerCase();

  switch (mode) {
    case 'meta':
      return adaptMetaPayload(payload);
    case 'google':
      return adaptGooglePayload(payload);
    case 'chatbot':
    case 'whatsapp':
      return adaptChatbotPayload(payload);
    case 'qr':
      return adaptQrPayload(payload, source?.field_mapping || {});
    default:
      return adaptGenericPayload(payload, source?.field_mapping || {});
  }
}
