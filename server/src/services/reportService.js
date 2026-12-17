/**
 * FILE: server/src/services/reportService.js
 * PURPOSE (plain English): Generates custom grouped CRM performance reports for interactive preview, formula-safe CSV download, branded multi-row PDF export via pdfkit, and saved scheduled report stubs.
 * TECHNICAL NOTES: Validates group-by keys against an allowlist to avoid SQL injection, enforces date-range validation, and notifies the requester when scheduled runs execute.
 */

import PDFDocument from 'pdfkit';
import { PERMISSIONS, hasPermission } from '../config/permissions.js';
import { query } from '../db/pool.js';
import { insertNotification } from '../repositories/notificationRepository.js';
import { sendUserSseEvent } from '../realtime/sseHub.js';
import { AppError } from '../utils/errors.js';
import { sanitizeCsvCell } from '../utils/csv.js';
import { checkDateRange } from '../validators/dateValidator.js';

const GROUP_EXPRESSIONS = {
  source: "COALESCE(s.name, 'Direct')",
  status: 'INITCAP(l.status::text)',
  assignee: "COALESCE(u.name, 'Unassigned')",
  temperature: 'INITCAP(l.temperature)',
  month: "TO_CHAR(l.created_at, 'YYYY-MM')",
};

/**
 * Generates grouped report summary rows from PostgreSQL using allowlisted dimensions.
 * What: Validates `from`/`to` dates, runs `GROUP BY` over active leads, and calculates totals + rates.
 * Why: Shared core engine for UI preview, CSV export, and PDF document generation.
 * Returns: `{ title, groupBy, metrics, rows, totals, generatedAt }`.
 */
export async function buildCustomReport({
  title = 'LeadPulse Performance Report',
  groupBy = 'source',
  from = '',
  to = '',
  metrics = ['leads', 'converted', 'conversionRate', 'avgScore', 'avgResponseMins'],
  actor = null,
}) {
  const rangeCheck = checkDateRange(from, to);
  if (!rangeCheck.valid) {
    throw new AppError(rangeCheck.reason, { statusCode: 400, code: 'VALIDATION_ERROR' });
  }

  const groupExpr = GROUP_EXPRESSIONS[groupBy] || GROUP_EXPRESSIONS.source;
  const conds = ['l.is_archived = false'];
  const params = [];

  if (actor && !hasPermission(actor.role, PERMISSIONS.ANALYTICS_READ_ALL)) {
    params.push(actor.id);
    conds.push(`l.assigned_to = $${params.length}`);
  }

  if (from) {
    params.push(`${from}T00:00:00.000Z`);
    conds.push(`l.created_at >= $${params.length}::timestamptz`);
  }
  if (to) {
    params.push(`${to}T23:59:59.999Z`);
    conds.push(`l.created_at <= $${params.length}::timestamptz`);
  }

  const res = await query(
    `SELECT ${groupExpr} AS group_label,
            COUNT(l.id)::int AS leads,
            COUNT(l.id) FILTER (WHERE l.status = 'converted')::int AS converted,
            COALESCE(ROUND(AVG(l.score))::int, 0) AS avg_score,
            COALESCE(
              ROUND(AVG(EXTRACT(EPOCH FROM (l.first_contacted_at - l.created_at)) / 60.0)
                FILTER (WHERE l.first_contacted_at IS NOT NULL AND l.first_contacted_at >= l.created_at), 1),
              0
            )::float AS avg_response_mins
     FROM leads l
     LEFT JOIN sources s ON s.id = l.source_id
     LEFT JOIN users u ON u.id = l.assigned_to
     WHERE ${conds.join(' AND ')}
     GROUP BY ${groupExpr}
     ORDER BY leads DESC, group_label ASC`,
    params
  );

  const rows = res.rows.map((r) => ({
    groupLabel: r.group_label,
    leads: r.leads,
    converted: r.converted,
    conversionRate: r.leads > 0 ? Number(((r.converted / r.leads) * 100).toFixed(1)) : 0,
    avgScore: r.avg_score,
    avgResponseMins: Number(r.avg_response_mins || 0),
  }));

  const totalLeads = rows.reduce((s, r) => s + r.leads, 0);
  const totalConverted = rows.reduce((s, r) => s + r.converted, 0);
  const totals = {
    leads: totalLeads,
    converted: totalConverted,
    conversionRate:
      totalLeads > 0 ? Number(((totalConverted / totalLeads) * 100).toFixed(1)) : 0,
  };

  return {
    title,
    groupBy,
    from: from || null,
    to: to || null,
    metrics,
    rows,
    totals,
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Formats a built report into a formula-safe RFC 4180 CSV string.
 * What: Renders header row and sanitized cells for every group row + summary totals row.
 * Why: Gives Managers/Admins instant spreadsheet exports matching on-screen report tables.
 * Returns: UTF-8 CSV string.
 */
export function formatReportAsCsv(report) {
  const headers = ['Segment', ...report.metrics];
  const lines = [headers.map((h) => sanitizeCsvCell(h)).join(',')];

  for (const row of report.rows) {
    const cells = [row.groupLabel, ...report.metrics.map((m) => row[m] ?? '')];
    lines.push(cells.map((c) => sanitizeCsvCell(c)).join(','));
  }

  const totalCells = [
    'TOTAL',
    ...report.metrics.map((m) => (report.totals[m] !== undefined ? report.totals[m] : '')),
  ];
  lines.push(totalCells.map((c) => sanitizeCsvCell(c)).join(','));
  return lines.join('\r\n');
}

/**
 * Renders a branded LeadPulse executive PDF buffer using `pdfkit`.
 * What: Builds header banner, date range metadata, KPI totals summary, and tabular breakdown rows.
 * Why: Delivers shareable stakeholder reports without needing headless Chromium.
 * Returns: Promise<Buffer> containing valid `%PDF-...` document bytes.
 */
export function renderReportPdfBuffer(report) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 44, size: 'A4' });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header band
    doc.rect(0, 0, doc.page.width, 84).fill('#3B3F9E');
    doc.fillColor('#FFFFFF').fontSize(18).font('Helvetica-Bold').text(report.title, 44, 24);
    doc
      .fontSize(10)
      .font('Helvetica')
      .text(
        `LeadPulse CRM · Grouped by ${report.groupBy.toUpperCase()} · ${
          report.from || 'All-time'
        } to ${report.to || 'Today'}`,
        44,
        52
      );

    // Summary row
    doc.moveDown(3);
    doc
      .fillColor('#1E2140')
      .fontSize(11)
      .font('Helvetica-Bold')
      .text(
        `Total Leads: ${report.totals.leads}   |   Converted: ${report.totals.converted}   |   Conversion Rate: ${report.totals.conversionRate}%`,
        44,
        104
      );

    // Table header
    let y = 138;
    doc.rect(44, y, doc.page.width - 88, 22).fill('#ECECF5');
    doc.fillColor('#3B3F9E').fontSize(9).font('Helvetica-Bold');
    doc.text('Segment', 52, y + 7, { width: 170 });
    doc.text('Leads', 230, y + 7, { width: 55, align: 'right' });
    doc.text('Won', 295, y + 7, { width: 55, align: 'right' });
    doc.text('Conv %', 360, y + 7, { width: 60, align: 'right' });
    doc.text('Avg Score', 428, y + 7, { width: 60, align: 'right' });
    doc.text('Resp (m)', 494, y + 7, { width: 55, align: 'right' });

    y += 28;
    doc.font('Helvetica').fontSize(9).fillColor('#1E2140');

    for (const row of report.rows.slice(0, 35)) {
      if (y > doc.page.height - 64) {
        doc.addPage();
        y = 48;
      }
      doc.text(String(row.groupLabel).slice(0, 32), 52, y, { width: 170 });
      doc.text(String(row.leads), 230, y, { width: 55, align: 'right' });
      doc.text(String(row.converted), 295, y, { width: 55, align: 'right' });
      doc.text(`${row.conversionRate}%`, 360, y, { width: 60, align: 'right' });
      doc.text(String(row.avgScore), 428, y, { width: 60, align: 'right' });
      doc.text(`${row.avgResponseMins}m`, 494, y, { width: 55, align: 'right' });
      y += 20;
    }

    doc
      .fontSize(8)
      .fillColor('#7F8192')
      .text(`Generated by LeadPulse CRM on ${new Date(report.generatedAt).toUTCString()}`, 44, doc.page.height - 36);

    doc.end();
  });
}

/**
 * Lists saved report schedules created by team Managers/Admins.
 * What: Queries `report_schedules` joined with creator name.
 * Why: Displays scheduled digests inside ReportsPage.
 * Returns: Array of schedule rows.
 */
export async function listReportSchedules() {
  const res = await query(
    `SELECT rs.*, u.name AS creator_name
     FROM report_schedules rs
     LEFT JOIN users u ON u.id = rs.created_by
     ORDER BY rs.created_at DESC`
  );
  return { schedules: res.rows };
}

/**
 * Creates a saved report schedule preset.
 * What: Inserts schedule row into `report_schedules`.
 * Why: Lets Managers save recurring report configs.
 * Returns: `{ schedule }`.
 */
export async function createReportSchedule({ name, frequency, config }, actor) {
  const res = await query(
    `INSERT INTO report_schedules (name, frequency, config, created_by)
     VALUES ($1, $2, $3::jsonb, $4)
     RETURNING *`,
    [name.trim(), frequency, JSON.stringify(config || {}), actor.id]
  );
  return { schedule: res.rows[0] };
}

/**
 * Executes a scheduled report stub run immediately and pushes a `report_ready` notification.
 * What: Builds report summary, stamps `last_run_at = NOW()`, and notifies requester via bell + SSE.
 * Why: Demonstrates end-to-end scheduled report delivery without external email servers.
 * Returns: `{ schedule, report }`.
 */
export async function triggerReportScheduleRun(id, actor) {
  const res = await query(
    `UPDATE report_schedules SET last_run_at = NOW() WHERE id = $1 RETURNING *`,
    [id]
  );
  const schedule = res.rows[0];
  if (!schedule) {
    throw new AppError('Report schedule not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  const report = await buildCustomReport({
    title: schedule.name,
    ...(schedule.config || {}),
    actor,
  });

  const notification = await insertNotification({
    userId: actor.id,
    type: 'report_ready',
    title: `Scheduled report ready: ${schedule.name}`,
    body: `${report.totals.leads} leads summarized (${report.totals.conversionRate}% conversion).`,
  });
  sendUserSseEvent(actor.id, 'notification.created', { notification });

  return { schedule, report };
}

/**
 * Deletes a saved report schedule.
 * What: Removes row from `report_schedules`.
 * Why: Keeps schedule presets clean.
 * Returns: `{ deleted: true, id }`.
 */
export async function deleteReportSchedule(id) {
  const res = await query(`DELETE FROM report_schedules WHERE id = $1 RETURNING id`, [id]);
  if (!res.rows[0]) {
    throw new AppError('Report schedule not found', { statusCode: 404, code: 'NOT_FOUND' });
  }
  return { deleted: true, id };
}
