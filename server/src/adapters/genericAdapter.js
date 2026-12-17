/**
 * FILE: server/src/adapters/genericAdapter.js
 * PURPOSE (plain English): Translates standard website contact form or custom webhook data into the platform's unified lead format.
 * TECHNICAL NOTES: Pure function. Supports common field aliases (`name`/`full_name`, `phone`/`mobile`, `message`/`inquiry`) as well as custom `field_mapping` overrides from a source record.
 */

/**
 * Picks the first non-empty string value from a list of candidate keys in a flat object.
 * What: Checks keys in order (including nested custom mapping key if provided).
 * Why: Different website forms name fields slightly differently (e.g., `fullName` vs `full_name` vs `name`).
 * Returns: Trimmed string or undefined.
 */
function pickField(payload, keys) {
  for (const key of keys) {
    if (!key) continue;
    const value = payload?.[key];
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      return String(value).trim();
    }
  }
  return undefined;
}

/**
 * Parses generic webhook / HTML form payloads into the unified lead structure.
 * What: Extracts name, email, phone, message, campaign, and UTM attribution parameters.
 * Why: Normalizes arbitrary web forms into one predictable object for the processing engine.
 * Returns: Unified raw lead input object.
 */
export function adaptGenericPayload(payload = {}, fieldMapping = {}) {
  const mappedName = pickField(payload, [
    fieldMapping.full_name,
    fieldMapping.name,
    'full_name',
    'fullName',
    'name',
  ]);

  const firstName = pickField(payload, [fieldMapping.first_name, 'first_name', 'firstName']);
  const lastName = pickField(payload, [fieldMapping.last_name, 'last_name', 'lastName']);
  const combinedName = [firstName, lastName].filter(Boolean).join(' ').trim();

  const full_name = mappedName || combinedName || '';

  const email = pickField(payload, [fieldMapping.email, 'email', 'email_address', 'emailAddress']);
  const phone = pickField(payload, [
    fieldMapping.phone,
    'phone',
    'phone_number',
    'phoneNumber',
    'mobile',
    'tel',
  ]);
  const message = pickField(payload, [
    fieldMapping.message,
    'message',
    'inquiry',
    'notes',
    'comment',
    'comments',
    'subject',
  ]);

  const campaign = pickField(payload, [fieldMapping.campaign, 'campaign', 'campaign_name', 'utm_campaign']);
  const utm_source = pickField(payload, ['utm_source', 'utmSource']);
  const utm_medium = pickField(payload, ['utm_medium', 'utmMedium']);
  const utm_campaign = pickField(payload, ['utm_campaign', 'utmCampaign']);
  const utm_term = pickField(payload, ['utm_term', 'utmTerm']);
  const utm_content = pickField(payload, ['utm_content', 'utmContent']);
  const submitted_at = pickField(payload, ['submitted_at', 'submittedAt', 'created_at', 'timestamp']);

  return {
    full_name,
    email: email || null,
    phone: phone || null,
    message: message || null,
    campaign: campaign || null,
    utm_source: utm_source || null,
    utm_medium: utm_medium || null,
    utm_campaign: utm_campaign || null,
    utm_term: utm_term || null,
    utm_content: utm_content || null,
    submitted_at: submitted_at || null,
    raw_payload: payload,
  };
}
