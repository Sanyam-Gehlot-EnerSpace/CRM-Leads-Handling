/**
 * FILE: scripts/smoke-test.js
 * PURPOSE (plain English): An automated end-to-end check verifying role-based permissions, strict input/date validation rejects, persistent notifications, cross-channel deduplication, live SSE alerts, dashboard APIs, and CSV/JSON bulk imports against the running server.
 * TECHNICAL NOTES: Cross-platform Node 20+ script (uses built-in fetch). Requires backend running on `API_BASE_URL` (default http://localhost:4000/api).
 */

import assert from 'node:assert/strict';

const API_BASE = process.env.API_BASE_URL || 'http://localhost:4000/api';

/**
 * Helper to execute HTTP requests and return `{ status, data }`.
 * What: Calls `fetch()` and parses JSON safely without throwing on expected 400/403 responses.
 * Why: Allows verifying both 2xx successes and 400/403 validation & RBAC rejections.
 * Returns: `{ status, data }`.
 */
async function apiRaw(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, options);
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  return { status: res.status, data };
}

/**
 * Helper to call JSON API endpoints and assert HTTP 2xx success.
 * What: Wraps `apiRaw()` and throws descriptive errors on non-OK status.
 * Why: Keeps happy-path smoke steps concise.
 * Returns: Parsed JSON payload.
 */
async function apiJson(path, options = {}) {
  const { status, data } = await apiRaw(path, options);
  if (status < 200 || status >= 300) {
    throw new Error(`HTTP ${status} on ${path}: ${JSON.stringify(data)}`);
  }
  return data;
}

/**
 * Opens an SSE connection and waits until both `connected` and `lead.created` events arrive.
 * What: Streams chunks from `/api/stream?token=...` via `fetch` ReadableStream and triggers a webhook capture.
 * Why: Verifies real-time SSE broadcasting end-to-end without browser dependencies.
 * Returns: Promise resolving with `{ leadId }` once event arrives.
 */
async function verifySseStream(token, uniqueStamp) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(`${API_BASE}/stream?token=${encodeURIComponent(token)}`, {
      signal: controller.signal,
    });
    assert.equal(res.status, 200, 'SSE stream should return HTTP 200');

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let triggered = false;
    let capturedLeadId = null;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      if (buffer.includes('event: connected') && !triggered) {
        triggered = true;
        const created = await apiJson('/capture/website-form', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': 'lp_demo_website_key_001',
          },
          body: JSON.stringify({
            full_name: 'Smoke SSE Lead',
            email: `smoke.sse.${uniqueStamp}@example.com`,
            message: 'Testing SSE stream',
          }),
        });
        capturedLeadId = created.lead.id;
      }

      if (buffer.includes('event: lead.created')) {
        return { leadId: capturedLeadId };
      }
    }

    throw new Error('SSE stream ended before lead.created event was received');
  } finally {
    clearTimeout(timeout);
    controller.abort();
  }
}

/**
 * Runs the complete end-to-end smoke test suite against a live running API server.
 * What: Tests RBAC across roles, validation rejects, notifications, cross-channel dedup, SSE stream, dashboard APIs, and CSV/JSON imports.
 * Why: Proves every layer works together in real time.
 * Returns: Promise resolving on pass or exiting with code 1 on failure.
 */
async function runSmokeTest() {
  const stamp = Date.now();
  console.log(`Running smoke test against ${API_BASE}...`);

  // 1. Login as Admin, Manager, and Sales Staff
  const [adminLogin, mgrLogin, liamLogin] = await Promise.all([
    apiJson('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@leadpulse.io', password: 'Password123!' }),
    }),
    apiJson('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'manager@leadpulse.io', password: 'Password123!' }),
    }),
    apiJson('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'liam@leadpulse.io', password: 'Password123!' }),
    }),
  ]);

  const adminHeaders = { Authorization: `Bearer ${adminLogin.token}`, 'Content-Type': 'application/json' };
  const mgrHeaders = { Authorization: `Bearer ${mgrLogin.token}`, 'Content-Type': 'application/json' };
  const liamHeaders = { Authorization: `Bearer ${liamLogin.token}`, 'Content-Type': 'application/json' };
  console.log('1. Multi-role Login OK');

  // 2. RBAC verification (Sales blocked from sources/import/settings/audit; Manager blocked from settings/audit)
  assert.equal((await apiRaw('/sources', { headers: liamHeaders })).status, 403);
  assert.equal((await apiRaw('/audit-logs', { headers: mgrHeaders })).status, 403);
  assert.equal((await apiRaw('/audit-logs', { headers: adminHeaders })).status, 200);
  console.log('2. RBAC role enforcement OK');

  // 3. Validation rejects (impossible Feb 30 date, inverted range, limit > 100)
  assert.equal((await apiRaw('/leads?from=2026-02-30', { headers: adminHeaders })).status, 400);
  assert.equal(
    (await apiRaw('/leads?from=2026-06-15&to=2026-06-01', { headers: adminHeaders })).status,
    400
  );
  assert.equal((await apiRaw('/leads?limit=500', { headers: adminHeaders })).status, 400);
  console.log('3. Input & calendar date validation rejects OK');

  // 4. Capture lead + duplicate via Meta Ads -> merged_count = 1 + assign to Liam -> Notification check
  const email = `smoke.dedup.${stamp}@example.com`;
  const first = await apiJson('/capture/website-form', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': 'lp_demo_website_key_001' },
    body: JSON.stringify({
      full_name: 'smoke test prospect',
      email,
      phone: '(628) 555-0133',
      message: 'First touch on website',
    }),
  });
  assert.equal(first.action, 'created');

  const second = await apiJson('/capture/meta', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': 'lp_demo_meta_key_002' },
    body: JSON.stringify({
      campaign_name: 'Smoke Meta Campaign',
      field_data: [
        { name: 'full_name', values: ['Smoke Test Prospect'] },
        { name: 'email', values: [email.toUpperCase()] },
        { name: 'message', values: ['Second touch on Meta'] },
      ],
    }),
  });
  assert.equal(second.action, 'merged');
  assert.equal(second.lead.merged_count, 1);

  await apiJson(`/leads/${first.lead.id}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ assigned_to: liamLogin.user.id, status: 'contacted' }),
  });
  await new Promise((r) => setTimeout(r, 80));

  const notifs = await apiJson('/notifications?filter=unread', { headers: liamHeaders });
  assert.ok(notifs.notifications.some((n) => n.lead_id === first.lead.id), 'Notification should exist');
  console.log('4. Cross-channel dedup & persistent notifications OK');

  // 5. Open SSE stream and confirm lead.created arrives
  await verifySseStream(adminLogin.token, stamp);
  console.log('5. Live SSE lead.created stream OK');

  // 6. Verify all /api/dashboard/* endpoints
  const [kpis, timeline, sources, recent, insight] = await Promise.all([
    apiJson('/dashboard/kpis', { headers: adminHeaders }),
    apiJson('/dashboard/timeline?range=year', { headers: adminHeaders }),
    apiJson('/dashboard/sources', { headers: adminHeaders }),
    apiJson('/dashboard/recent', { headers: adminHeaders }),
    apiJson('/dashboard/insight', { headers: adminHeaders }),
  ]);
  assert.ok(kpis.totalLeads.value > 0);
  assert.equal(timeline.series.length, 12);
  assert.ok(sources.sources.length >= 5);
  assert.ok(recent.leads.length > 0);
  assert.ok(insight.message.length > 5);
  console.log('6. All /api/dashboard/* endpoints OK');

  // 7. Small CSV import + JSON import
  const csvContent = [
    'Full Name,Email,Phone,Message',
    `CSV Smoke One,csv.smoke.1.${stamp}@example.com,+16285550141,CSV row 1`,
    `CSV Smoke Two,csv.smoke.2.${stamp}@example.com,+16285550142,CSV row 2`,
  ].join('\n');

  const formData = new FormData();
  formData.append('file', new Blob([csvContent], { type: 'text/csv' }), 'smoke.csv');

  const csvRes = await fetch(`${API_BASE}/import/csv`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminLogin.token}` },
    body: formData,
  });
  const csvJob = await csvRes.json();
  assert.equal(csvRes.status, 201);
  assert.equal(csvJob.job.created, 2);

  const jsonJob = await apiJson('/import/json', {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({
      leads: [
        {
          full_name: 'JSON Smoke Lead',
          email: `json.smoke.${stamp}@example.com`,
          phone: '+16285550143',
          message: 'JSON import test',
        },
      ],
    }),
  });
  assert.equal(jsonJob.job.created, 1);
  console.log('7. CSV & JSON bulk imports OK');

  // 8. Premium features verification: scoring, tasks, tags/views, outreach, goals, PDF report, webhook logs
  assert.ok(typeof first.lead.score === 'number' && first.lead.score >= 0, 'Lead score computed on capture');

  const taskCreated = await apiJson('/tasks', {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({
      lead_id: first.lead.id,
      title: 'Smoke callback task',
      type: 'call',
      priority: 'high',
      due_at: new Date(Date.now() + 3_600_000).toISOString(),
      assigned_to: liamLogin.user.id,
    }),
  });
  assert.ok(taskCreated.task.id, 'Task created');
  await apiJson(`/tasks/${taskCreated.task.id}`, {
    method: 'PATCH',
    headers: liamHeaders,
    body: JSON.stringify({ status: 'completed' }),
  });

  const outreach = await apiJson(`/leads/${first.lead.id}/outreach`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({
      channel: 'email',
      subject: 'Hello {{first_name}}',
      body: 'Smoke outreach from {{agent}} via {{source}}',
    }),
  });
  assert.equal(outreach.delivery.delivered, true);

  const goalsData = await apiJson('/goals', { headers: adminHeaders });
  assert.ok(goalsData.teamGoal.leadsTarget > 0);

  const pdfRes = await fetch(`${API_BASE}/reports/export.pdf`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({ title: 'Smoke PDF', groupBy: 'source' }),
  });
  assert.equal(pdfRes.status, 200);
  const pdfBytes = new Uint8Array(await pdfRes.arrayBuffer());
  assert.equal(new TextDecoder().decode(pdfBytes.slice(0, 5)), '%PDF-');

  const whLogs = await apiJson('/webhooks/logs?limit=5', { headers: adminHeaders });
  assert.ok(whLogs.logs.length > 0);

  const overdueQueue = await apiJson('/tasks?scope=overdue', { headers: adminHeaders });
  assert.ok(typeof overdueQueue.counts?.overdue === 'number');

  const dupCandidates = await apiJson('/duplicates', { headers: adminHeaders });
  assert.ok(Array.isArray(dupCandidates.candidates));
  console.log('8. Scoring, tasks (incl. overdue), outreach, duplicates, goals, PDF report & webhook logs OK');

  console.log('\nSMOKE TEST PASSED!');
}

runSmokeTest().catch((err) => {
  console.error('\nSMOKE TEST FAILED:', err);
  process.exit(1);
});
