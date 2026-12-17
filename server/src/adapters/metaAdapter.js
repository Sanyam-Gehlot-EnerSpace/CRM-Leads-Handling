/**
 * FILE: server/src/adapters/metaAdapter.js
 * PURPOSE (plain English): Translates incoming Meta (Facebook / Instagram) Lead Ads webhook data into our standard lead format.
 * TECHNICAL NOTES: Pure function. Supports both Meta's Graph `entry[0].changes[0].value` envelope and direct `{ field_data: [...] }` payloads.
 */

/**
 * Converts Meta's `field_data` array (`[{ name, values: [...] }]`) into a flat key/value lookup map.
 * What: Flattens Meta's array-of-objects structure into `{ fieldName: firstValue }`.
 * Why: Meta Lead Ads delivers form answers as name/values pairs rather than simple JSON keys.
 * Returns: Plain dictionary object.
 */
function flattenMetaFieldData(fieldData = []) {
  const map = {};
  if (!Array.isArray(fieldData)) return map;
  for (const item of fieldData) {
    if (!item?.name) continue;
    const val = Array.isArray(item.values) ? item.values[0] : item.value;
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      map[String(item.name).toLowerCase()] = String(val).trim();
    }
  }
  return map;
}

/**
 * Adapts a Meta Leadgen webhook payload into the unified lead structure.
 * What: Unwraps optional Graph webhook envelope, extracts field_data answers, and attaches Meta attribution.
 * Why: Allows Meta Lead Ads to feed directly into the lead processing engine.
 * Returns: Unified raw lead input object.
 */
export function adaptMetaPayload(payload = {}) {
  const leadNode = payload?.entry?.[0]?.changes?.[0]?.value || payload?.value || payload;
  const fields = flattenMetaFieldData(leadNode?.field_data);

  const first = fields.first_name || leadNode.first_name || '';
  const last = fields.last_name || leadNode.last_name || '';
  const full_name =
    fields.full_name ||
    fields.name ||
    [first, last].filter(Boolean).join(' ').trim() ||
    leadNode.full_name ||
    '';

  const email = fields.email || fields.work_email || leadNode.email || null;
  const phone = fields.phone_number || fields.phone || leadNode.phone_number || null;

  // Combine any custom question answers into the inquiry message if no explicit message field exists
  const knownKeys = new Set([
    'full_name',
    'name',
    'first_name',
    'last_name',
    'email',
    'work_email',
    'phone_number',
    'phone',
  ]);
  const extraAnswers = Object.entries(fields)
    .filter(([k]) => !knownKeys.has(k))
    .map(([k, v]) => `${k.replaceAll('_', ' ')}: ${v}`);

  const message =
    fields.message ||
    fields.inquiry ||
    (extraAnswers.length > 0 ? extraAnswers.join(' | ') : null) ||
    (leadNode.ad_name ? `Meta Lead Ad: ${leadNode.ad_name}` : null);

  let submitted_at = null;
  if (leadNode.created_time) {
    // Meta sends either Unix epoch seconds (number) or ISO timestamp string
    submitted_at =
      typeof leadNode.created_time === 'number'
        ? new Date(leadNode.created_time * 1000).toISOString()
        : String(leadNode.created_time);
  }

  return {
    full_name,
    email,
    phone,
    message,
    campaign: leadNode.campaign_name || leadNode.adset_name || leadNode.form_id || null,
    utm_source: leadNode.utm_source || 'meta',
    utm_medium: leadNode.utm_medium || 'paid_social',
    utm_campaign: leadNode.utm_campaign || leadNode.campaign_name || null,
    utm_term: leadNode.utm_term || null,
    utm_content: leadNode.utm_content || leadNode.ad_name || null,
    submitted_at,
    raw_payload: payload,
  };
}
