/**
 * FILE: server/src/adapters/chatbotAdapter.js
 * PURPOSE (plain English): Translates WhatsApp Business or website chatbot conversation messages into standard lead records.
 * TECHNICAL NOTES: Pure function. Supports WhatsApp Cloud API webhook objects (`contacts`, `messages`) as well as flat chatbot payloads.
 */

/**
 * Adapts a Chatbot or WhatsApp webhook payload into the unified lead structure.
 * What: Extracts visitor name, phone/wa_id, email (if shared), and the chat message summary.
 * Why: Captures conversational inquiries from bots alongside traditional web forms.
 * Returns: Unified raw lead input object.
 */
export function adaptChatbotPayload(payload = {}) {
  const waValue = payload?.entry?.[0]?.changes?.[0]?.value || payload;
  const contact = waValue?.contacts?.[0] || payload?.contact || {};
  const msgObj = waValue?.messages?.[0] || {};

  const full_name =
    contact?.profile?.name ||
    contact?.name ||
    payload?.visitor?.name ||
    payload?.full_name ||
    payload?.name ||
    'WhatsApp Visitor';

  const phone =
    contact?.wa_id ||
    contact?.phone ||
    msgObj?.from ||
    payload?.phone ||
    payload?.from ||
    null;

  const email = payload?.email || payload?.visitor?.email || contact?.email || null;
  const message =
    msgObj?.text?.body ||
    payload?.message ||
    payload?.text ||
    payload?.transcript ||
    null;

  let submitted_at = payload?.submitted_at || null;
  if (!submitted_at && msgObj?.timestamp) {
    const epoch = Number(msgObj.timestamp);
    if (Number.isFinite(epoch)) {
      submitted_at = new Date(epoch * 1000).toISOString();
    }
  }

  return {
    full_name: String(full_name).trim(),
    email,
    phone,
    message,
    campaign: payload?.campaign || payload?.bot_flow || 'Chatbot Inquiry',
    utm_source: payload?.utm_source || (waValue?.messaging_product === 'whatsapp' ? 'whatsapp' : 'chatbot'),
    utm_medium: payload?.utm_medium || 'chat',
    utm_campaign: payload?.utm_campaign || payload?.bot_flow || null,
    utm_term: null,
    utm_content: null,
    submitted_at,
    raw_payload: payload,
  };
}
