/**
 * FILE: server/src/services/sourceService.js
 * PURPOSE (plain English): Manages lead capture channels — creating keys, pausing/resuming channels, and generating copy-paste HTML forms and curl examples.
 * TECHNICAL NOTES: Coordinates slug generation, API key creation, and snippet templating.
 */

import { AppError } from '../utils/errors.js';
import { generateApiKey } from '../utils/crypto.js';
import {
  createSource,
  findSourceById,
  listSources,
  rotateSourceApiKey,
  updateSource,
} from '../repositories/sourceRepository.js';

/**
 * Converts a human-readable source name into a URL-safe slug key.
 * What: Lowercases, replaces non-alphanumeric runs with hyphens, and trims edges.
 * Why: Gives users automatic clean keys like `spring-webinar-form` when they don't supply one.
 * Returns: Slug string.
 */
function slugifyKey(name) {
  const base = String(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return base || `source-${Date.now()}`;
}

/**
 * Returns all lead sources with lead counts.
 * What: Fetches all sources from repository.
 * Why: Used on Sources page and filter dropdowns.
 * Returns: Array of sources.
 */
export async function getAllSources() {
  return listSources();
}

/**
 * Creates a new lead source and generates its one-time plaintext API key.
 * What: Generates slug + random API key, persists hash, and returns both source and raw apiKey.
 * Why: The plaintext key is shown once at creation time and never stored in Postgres.
 * Returns: `{ source, apiKey }`.
 */
export async function createNewSource(input) {
  const key = input.key || slugifyKey(input.name);
  const { rawKey, keyHash, keyPrefix } = generateApiKey();

  const source = await createSource({
    key,
    name: input.name,
    type: input.type,
    apiKeyHash: keyHash,
    apiKeyPrefix: keyPrefix,
    fieldMapping: input.field_mapping,
    defaultAssigneeId: input.default_assignee_id,
    slaMinutes: input.sla_minutes ?? 15,
    isActive: input.is_active,
  });

  return { source, apiKey: rawKey };
}

/**
 * Updates an existing source's settings or active status.
 * What: Delegates update to repository and throws 404 if missing.
 * Why: Allows admins/managers to toggle or reconfigure channels cleanly.
 * Returns: Updated source object.
 */
export async function modifySource(id, patch) {
  const updated = await updateSource(id, patch);
  if (!updated) {
    throw new AppError('Source not found', { statusCode: 404, code: 'SOURCE_NOT_FOUND' });
  }
  return updated;
}

/**
 * Generates a brand-new API key for an existing source, revoking the old key.
 * What: Produces fresh key credentials and updates DB hash.
 * Why: Lets teams rotate keys safely if a key leaks or changes hands.
 * Returns: `{ source, apiKey }`.
 */
export async function rotateKeyForSource(id) {
  const { rawKey, keyHash, keyPrefix } = generateApiKey();
  const updated = await rotateSourceApiKey(id, { apiKeyHash: keyHash, apiKeyPrefix: keyPrefix });
  if (!updated) {
    throw new AppError('Source not found', { statusCode: 404, code: 'SOURCE_NOT_FOUND' });
  }
  return { source: updated, apiKey: rawKey };
}

/**
 * Builds copy-ready curl and embeddable HTML form snippets for a source.
 * What: Fetches source by ID and formats webhook URL, sample JSON payload, and standalone HTML form.
 * Why: Makes it effortless for non-technical or frontend teams to connect a new channel in seconds.
 * Returns: `{ source, endpointUrl, curlSnippet, htmlSnippet }`.
 */
export async function getSourceSnippet(id, apiBaseUrl = 'http://localhost:4000/api') {
  const source = await findSourceById(id);
  if (!source) {
    throw new AppError('Source not found', { statusCode: 404, code: 'SOURCE_NOT_FOUND' });
  }

  const endpointUrl = `${apiBaseUrl}/capture/${source.key}`;
  const keyPlaceholder = `${source.api_key_prefix}...YOUR_API_KEY`;

  const curlSnippet = `curl -X POST "${endpointUrl}" \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: ${keyPlaceholder}" \\
  -d '{
    "full_name": "Alex Morgan",
    "email": "alex@company.com",
    "phone": "+1 415 555 0199",
    "message": "Interested in a product demo",
    "utm_source": "${source.key}",
    "utm_medium": "${source.type}",
    "utm_campaign": "spring_launch"
  }'`;

  const htmlSnippet = `<form id="leadpulse-form" style="max-width:420px;font-family:sans-serif;display:grid;gap:10px">
  <input name="full_name" placeholder="Full Name" required />
  <input name="email" type="email" placeholder="Work Email" required />
  <input name="phone" placeholder="Phone Number" />
  <textarea name="message" placeholder="How can we help?"></textarea>
  <button type="submit">Request Demo</button>
  <p id="leadpulse-status"></p>
</form>
<script>
document.getElementById('leadpulse-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target).entries());
  const res = await fetch('${endpointUrl}', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': '${keyPlaceholder}' },
    body: JSON.stringify(data),
  });
  document.getElementById('leadpulse-status').textContent = res.ok ? 'Thank you! We will be in touch.' : 'Submission failed.';
});
</script>`;

  return { source, endpointUrl, curlSnippet, htmlSnippet };
}
