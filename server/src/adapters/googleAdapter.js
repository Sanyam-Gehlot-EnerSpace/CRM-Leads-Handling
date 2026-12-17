/**
 * FILE: server/src/adapters/googleAdapter.js
 * PURPOSE (plain English): Translates Google Ads Lead Form Extension webhook payloads into our platform's unified lead format.
 * TECHNICAL NOTES: Pure function. Maps Google's `user_column_data` array (`column_id` / `string_value`) and campaign metadata.
 */

/**
 * Converts Google's `user_column_data` array into a normalized column lookup map.
 * What: Indexes `column_id` (uppercase) to its `string_value`.
 * Why: Google Ads Lead Forms deliver fields as `[{ column_id: 'EMAIL', string_value: '...' }]`.
 * Returns: Plain dictionary object keyed by uppercase column_id.
 */
function flattenGoogleColumns(columns = []) {
  const map = {};
  if (!Array.isArray(columns)) return map;
  for (const col of columns) {
    if (!col?.column_id) continue;
    const val = col.string_value;
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      map[String(col.column_id).toUpperCase()] = String(val).trim();
    }
  }
  return map;
}

/**
 * Adapts a Google Ads Lead Form webhook payload into the unified lead structure.
 * What: Extracts name, email, phone, custom question notes, and Google campaign attribution.
 * Why: Enables zero-code ingestion from Google Ads lead form extensions.
 * Returns: Unified raw lead input object.
 */
export function adaptGooglePayload(payload = {}) {
  const cols = flattenGoogleColumns(payload.user_column_data);

  const full_name =
    cols.FULL_NAME ||
    [cols.FIRST_NAME, cols.LAST_NAME].filter(Boolean).join(' ').trim() ||
    payload.full_name ||
    '';

  const email = cols.EMAIL || cols.WORK_EMAIL || payload.email || null;
  const phone = cols.PHONE_NUMBER || cols.WORK_PHONE || payload.phone || null;

  const standardKeys = new Set([
    'FULL_NAME',
    'FIRST_NAME',
    'LAST_NAME',
    'EMAIL',
    'WORK_EMAIL',
    'PHONE_NUMBER',
    'WORK_PHONE',
  ]);

  const extra = Object.entries(cols)
    .filter(([k]) => !standardKeys.has(k))
    .map(([k, v]) => `${k.toLowerCase().replaceAll('_', ' ')}: ${v}`);

  const message =
    cols.COMMENTS ||
    cols.MESSAGE ||
    (extra.length > 0 ? extra.join(' | ') : null) ||
    (payload.campaign_name ? `Google Lead Form (${payload.campaign_name})` : null);

  return {
    full_name,
    email,
    phone,
    message,
    campaign: payload.campaign_name || (payload.campaign_id ? `Campaign ${payload.campaign_id}` : null),
    utm_source: payload.utm_source || 'google',
    utm_medium: payload.utm_medium || 'cpc',
    utm_campaign: payload.utm_campaign || payload.campaign_name || null,
    utm_term: payload.utm_term || null,
    utm_content: payload.utm_content || (payload.form_id ? `form_${payload.form_id}` : null),
    submitted_at: payload.submitted_at || null,
    raw_payload: payload,
  };
}
