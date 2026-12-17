/**
 * FILE: scripts/smoke-test.js
 * PURPOSE (plain English): An automated end-to-end check that logs in as a real user, sends leads through webhooks and bulk imports, tests duplicate merging, listens for live SSE alerts, and verifies all dashboard endpoints against the running API server.
 * TECHNICAL NOTES: Cross-platform Node 20+ script (uses built-in fetch). Requires backend running on `API_BASE_URL` (default http://localhost:4000/api).
 */

import assert from 'node:assert/strict';

const API_BASE = process.env.API_BASE_URL || 'http://localhost:4000/api';

/**
 * Helper to call JSON API endpoints and assert HTTP success.
 * What: Wraps native `fetch()` with JSON headers and throws descriptive errors on failure.
 * Why: Keeps the smoke test sequence clean and easy to follow.
 * Returns: Parsed JSON payload.
 */
async function apiJson(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, options);
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} on ${path}: ${JSON.stringify(data)}`);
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
 * What: Tests auth, cross-channel deduplication, SSE stream, dashboard endpoints, and CSV/JSON imports.
 * Why: Proves all Phases 0-5 backend features work together in real time.
 * Returns: Promise resolving on pass or exiting with code 1 on failure.
 */
async function runSmokeTest() {
  const stamp = Date.now();
  console.log(`Running smoke test against ${API_BASE}...`);

  // 1. Login -> JWT
  const login = await apiJson('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@leadpulse.io', password: 'Password123!' }),
  });
  assert.ok(login.token, 'Login must return JWT token');
  const authHeaders = {
    Authorization: `Bearer ${login.token}`,
    'Content-Type': 'application/json',
  };
  console.log('1. Login OK');

  // 2. Capture lead via Website Form + duplicate via Meta Ads -> merged_count = 1
  const phoneFor = (offset) => String((stamp + offset) % 10000).padStart(4, '0');
  const email = `smoke.dedup.${stamp}@example.com`;
  const first = await apiJson('/capture/website-form', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': 'lp_demo_website_key_001' },
    body: JSON.stringify({
      full_name: 'smoke test prospect',
      email,
      phone: `(415) 890-${phoneFor(0)}`,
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
  assert.equal(second.lead.id, first.lead.id);
  assert.equal(second.lead.merged_count, 1);

  const detail = await apiJson(`/leads/${first.lead.id}`, { headers: authHeaders });
  assert.ok(
    detail.activities.some((a) => a.type === 'merged'),
    'Merged activity must be recorded'
  );
  console.log('2. Cross-channel capture & dedup merge OK (merged_count = 1)');

  // 3. Open SSE stream and confirm lead.created arrives
  await verifySseStream(login.token, stamp);
  console.log('3. Live SSE lead.created stream OK');

  // 4. Verify all /api/dashboard/* endpoints
  const [kpis, timeline, sources, recent, insight] = await Promise.all([
    apiJson('/dashboard/kpis', { headers: authHeaders }),
    apiJson('/dashboard/timeline?range=year', { headers: authHeaders }),
    apiJson('/dashboard/sources', { headers: authHeaders }),
    apiJson('/dashboard/recent', { headers: authHeaders }),
    apiJson('/dashboard/insight', { headers: authHeaders }),
  ]);

  assert.ok(kpis.totalLeads.value > 0, 'KPI totalLeads should be > 0');
  assert.equal(timeline.series.length, 12, 'Year timeline should have 12 monthly buckets');
  assert.ok(sources.sources.length >= 5, 'Should have >= 5 sources');
  assert.ok(recent.leads.length > 0, 'Should have recent leads');
  assert.ok(insight.message.length > 5, 'Insight banner message should be populated');
  console.log('4. All /api/dashboard/* endpoints OK');

  // 5. Small CSV import + JSON import
  const csvContent = [
    'Full Name,Email,Phone,Message',
    `CSV Smoke One,csv.smoke.1.${stamp}@example.com,+1415890${phoneFor(1)},CSV row 1`,
    `CSV Smoke Two,csv.smoke.2.${stamp}@example.com,+1415890${phoneFor(2)},CSV row 2`,
  ].join('\n');

  const formData = new FormData();
  formData.append('file', new Blob([csvContent], { type: 'text/csv' }), 'smoke.csv');

  const csvRes = await fetch(`${API_BASE}/import/csv`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${login.token}` },
    body: formData,
  });
  const csvJob = await csvRes.json();
  assert.equal(csvRes.status, 201);
  assert.equal(csvJob.job.created, 2);

  const jsonJob = await apiJson('/import/json', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      leads: [
        {
          full_name: 'JSON Smoke Lead',
          email: `json.smoke.${stamp}@example.com`,
          phone: `+1415890${phoneFor(3)}`,
          message: 'JSON import test',
        },
      ],
    }),
  });
  assert.equal(jsonJob.job.created, 1);
  console.log('5. CSV & JSON bulk imports OK');

  console.log('\nSMOKE TEST PASSED!');
}

runSmokeTest().catch((err) => {
  console.error('\nSMOKE TEST FAILED:', err);
  process.exit(1);
});
