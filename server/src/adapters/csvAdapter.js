/**
 * FILE: server/src/adapters/csvAdapter.js
 * PURPOSE (plain English): Maps columns from uploaded spreadsheets (CSV) or JSON arrays into our unified lead fields, and suggests smart column matches automatically.
 * TECHNICAL NOTES: Pure functions used both for the `/api/import/csv/preview` mapping helper and actual row-by-row ingestion.
 */

const HEADER_SYNONYMS = {
  full_name: ['full_name', 'full name', 'fullname', 'name', 'contact name', 'lead name', 'customer'],
  email: ['email', 'email address', 'e-mail', 'work email'],
  phone: ['phone', 'phone number', 'mobile', 'tel', 'telephone', 'whatsapp'],
  message: ['message', 'inquiry', 'notes', 'comment', 'comments', 'subject', 'details'],
  campaign: ['campaign', 'campaign name', 'ad campaign'],
  utm_source: ['utm_source', 'source'],
  utm_medium: ['utm_medium', 'medium'],
  utm_campaign: ['utm_campaign'],
  submitted_at: ['submitted_at', 'created_at', 'date', 'timestamp'],
};

/**
 * Suggests a mapping between unified lead fields and detected CSV headers.
 * What: Compares CSV column headers (case-insensitively) against known synonyms.
 * Why: Saves users manual work in the Import page's column-mapping step.
 * Returns: Dictionary `{ full_name: 'CSV Header', email: '...', ... }`.
 */
export function suggestCsvMapping(headers = []) {
  const normalizedHeaders = headers.map((h) => ({
    original: h,
    clean: String(h).trim().toLowerCase().replaceAll('_', ' '),
    rawLower: String(h).trim().toLowerCase(),
  }));

  const mapping = {};
  for (const [targetField, candidates] of Object.entries(HEADER_SYNONYMS)) {
    const match = normalizedHeaders.find(
      (h) => candidates.includes(h.rawLower) || candidates.includes(h.clean)
    );
    if (match) {
      mapping[targetField] = match.original;
    }
  }
  return mapping;
}

/**
 * Converts one parsed CSV/JSON object row into unified lead input using a column mapping.
 * What: Reads values from mapped column names (falling back to auto-suggested headers if mapping is omitted).
 * Why: Ensures spreadsheet imports pass through the same validation and deduplication engine as live webhooks.
 * Returns: Unified raw lead input object.
 */
export function adaptCsvRow(row = {}, columnMapping = null) {
  const effectiveMapping =
    columnMapping && Object.keys(columnMapping).length > 0
      ? columnMapping
      : suggestCsvMapping(Object.keys(row));

  const read = (field) => {
    const colName = effectiveMapping[field] || field;
    const val = row[colName];
    return val !== undefined && val !== null && String(val).trim() !== ''
      ? String(val).trim()
      : null;
  };

  return {
    full_name: read('full_name') || '',
    email: read('email'),
    phone: read('phone'),
    message: read('message'),
    campaign: read('campaign'),
    utm_source: read('utm_source') || 'import',
    utm_medium: read('utm_medium') || 'bulk',
    utm_campaign: read('utm_campaign') || read('campaign'),
    utm_term: read('utm_term'),
    utm_content: read('utm_content'),
    submitted_at: read('submitted_at'),
    raw_payload: row,
  };
}
