/**
 * FILE: client/src/api/client.js
 * PURPOSE (plain English): Handles every conversation between the browser and the backend API — automatically attaching the user's login token and reading clean error messages.
 * TECHNICAL NOTES: Wraps `fetch()` for JSON requests, FormData uploads, and CSV blob downloads. Exposes `API_BASE_URL` for SSE streams.
 */

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000/api';
const TOKEN_STORAGE_KEY = 'leadpulse_token';

/**
 * Reads the stored JWT token from localStorage.
 * What: Retrieves the user's saved session token.
 * Why: Used by API requests and the SSE EventSource connection.
 * Returns: JWT string or null.
 */
export function getStoredToken() {
  return window.localStorage.getItem(TOKEN_STORAGE_KEY);
}

/**
 * Saves or clears the JWT token in localStorage.
 * What: Persists token on login or removes it on logout/401.
 * Why: Keeps users signed in across page reloads.
 * Returns: void.
 */
export function setStoredToken(token) {
  if (token) {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

/**
 * Executes an authenticated JSON or FormData HTTP request against the backend API.
 * What: Attaches `Authorization: Bearer` header, handles JSON parsing, and throws readable Error instances.
 * Why: Centralizes error handling and authentication headers across all TanStack Query hooks.
 * Returns: Parsed JSON response object.
 */
export async function apiFetch(path, options = {}) {
  const token = getStoredToken();
  const isFormData = options.body instanceof FormData;

  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (response.status === 401) {
    setStoredToken(null);
    window.dispatchEvent(new CustomEvent('leadpulse:unauthorized'));
  }

  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json')
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    const message = payload?.error?.message || `Request failed (${response.status})`;
    const err = new Error(message);
    err.status = response.status;
    err.code = payload?.error?.code || 'API_ERROR';
    err.details = payload?.error?.details || null;
    throw err;
  }

  return payload;
}

/**
 * Downloads a CSV export file honoring current query parameters.
 * What: Fetches `/leads/export.csv?...` with Bearer token and triggers a browser file download.
 * Why: Browser `<a href>` links cannot pass custom Authorization headers.
 * Returns: Promise resolving after download starts.
 */
export async function downloadCsvExport(queryString = '') {
  const token = getStoredToken();
  const url = `${API_BASE_URL}/leads/export.csv${queryString ? `?${queryString}` : ''}`;
  const response = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!response.ok) {
    throw new Error('Failed to export leads CSV');
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = `leads-export-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}

/**
 * Downloads a generated CSV or PDF custom report via POST `/api/reports/export.*`.
 * What: Sends report config with JWT Authorization header and downloads returned file blob.
 * Why: Supports both spreadsheet CSV and branded `pdfkit` PDF downloads directly from the UI.
 * Returns: Promise resolving once download triggers.
 */
export async function downloadReportFile(path, config, filename) {
  const token = getStoredToken();
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(config),
  });

  if (!response.ok) {
    throw new Error('Failed to generate report download');
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}

/**
 * Downloads an authenticated CSV file from any GET endpoint (e.g. `/audit-logs/export.csv`).
 * What: Fetches with Bearer token and initiates browser download with suggested filename.
 * Why: Supports filtered Audit Logs compliance exports without exposing tokens in URL query strings.
 * Returns: Promise resolving after download begins.
 */
export async function downloadAuthorizedGetCsv(path, filename) {
  const token = getStoredToken();
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    throw new Error('Failed to export CSV');
  }
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}
