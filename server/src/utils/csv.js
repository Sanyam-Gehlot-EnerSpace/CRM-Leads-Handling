/**
 * FILE: server/src/utils/csv.js
 * PURPOSE (plain English): Safely formats individual cells for RFC-4180 CSV downloads while blocking spreadsheet formula injection (`=`, `+`, `-`, `@`).
 * TECHNICAL NOTES: Shared across Leads CSV export, Custom Reports CSV export, and Audit Logs CSV export.
 */

/**
 * Escapes and formula-hardens a single value for CSV output.
 * What: Formats Dates to ISO strings, neutralizes leading formula characters, and wraps commas/quotes cleanly.
 * Why: Prevents Excel/Sheets CSV injection and malformed multi-line cells across every export endpoint.
 * Returns: CSV-safe cell string.
 */
export function sanitizeCsvCell(value) {
  if (value === null || value === undefined) return '';
  let str = value instanceof Date ? value.toISOString() : String(value);
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}
