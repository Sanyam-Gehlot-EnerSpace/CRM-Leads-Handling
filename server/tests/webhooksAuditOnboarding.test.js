/**
 * FILE: server/tests/webhooksAuditOnboarding.test.js
 * PURPOSE (plain English): Verifies redacted Webhook delivery logging & retry recovery, filtered Audit Logs CSV exports, and user Onboarding completion persistence.
 * TECHNICAL NOTES: Uses Supertest against `/api/capture`, `/api/webhooks/*`, `/api/audit-logs/*`, and `/api/auth/onboarding`.
 */

import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { query } from '../src/db/pool.js';

describe('Feature 10, 11 & 12 — Webhooks, Audit CSV & Onboarding', () => {
  let adminToken = '';
  let agentToken = '';
  let adminId = '';
  let createdLeadId = '';
  let retriedLeadId = '';
  let failedLogId = '';

  beforeAll(async () => {
    const [adminRes, agentRes] = await Promise.all([
      request(app).post('/api/auth/login').send({ email: 'admin@leadpulse.io', password: 'Password123!' }),
      request(app).post('/api/auth/login').send({ email: 'liam@leadpulse.io', password: 'Password123!' }),
    ]);
    adminToken = adminRes.body.token;
    adminId = adminRes.body.user.id;
    agentToken = agentRes.body.token;
  });

  afterAll(async () => {
    if (createdLeadId) await query('DELETE FROM leads WHERE id = $1', [createdLeadId]);
    if (retriedLeadId) await query('DELETE FROM leads WHERE id = $1', [retriedLeadId]);
    if (failedLogId) await query('DELETE FROM webhook_logs WHERE id = $1', [failedLogId]);
  });

  it('logs sanitized webhooks, computes source health, and retries failed deliveries', async () => {
    const stamp = Date.now();
    const capRes = await request(app)
      .post('/api/capture/website-form')
      .set('x-api-key', 'lp_demo_website_key_001')
      .send({
        full_name: 'Webhook Logged Lead',
        email: `webhook.${stamp}@example.com`,
        phone: '+14155550161',
        secret: 'do-not-store-plain',
        password: 'supersecretpassword',
      });
    expect(capRes.status).toBe(201);
    createdLeadId = capRes.body.lead.id;

    // Agent denied
    const agentDenied = await request(app)
      .get('/api/webhooks/logs')
      .set('Authorization', `Bearer ${agentToken}`);
    expect(agentDenied.status).toBe(403);

    const logsRes = await request(app)
      .get('/api/webhooks/logs?limit=10')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(logsRes.status).toBe(200);
    const matching = logsRes.body.logs.find((l) => l.lead_id === createdLeadId);
    expect(matching).toBeDefined();
    expect(matching.sanitized_payload.secret).toBe('[REDACTED]');
    expect(matching.sanitized_payload.password).toBe('[REDACTED]');

    // Health endpoint
    const healthRes = await request(app)
      .get('/api/webhooks/health')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.sources.length).toBeGreaterThan(0);

    // Trigger failed capture (missing name/email) -> then retry after patching or simulate failed payload retry
    const srcRes = await query(`SELECT id FROM sources WHERE key = 'website-form' LIMIT 1`);
    const retryInsert = await query(
      `INSERT INTO webhook_logs (source_id, source_key, status, http_status, payload_size, error_reason, sanitized_payload)
       VALUES ($1, 'website-form', 'failed', 400, 128, 'Transient error', $2::jsonb)
       RETURNING id`,
      [
        srcRes.rows[0].id,
        JSON.stringify({
          full_name: 'Recovered Webhook Lead',
          email: `recovered.${stamp}@example.com`,
          phone: '+14155550162',
        }),
      ]
    );
    failedLogId = retryInsert.rows[0].id;

    const retryRes = await request(app)
      .post(`/api/webhooks/logs/${failedLogId}/retry`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(retryRes.status).toBe(200);
    expect(retryRes.body.log.status).toBe('success');
    expect(retryRes.body.log.retried_at).toBeTruthy();
    retriedLeadId = retryRes.body.result.lead.id;
  });

  it('filters audit logs by user & date range, blocks Feb 30, and exports CSV', async () => {
    const badDate = await request(app)
      .get('/api/audit-logs?from=2026-02-30')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(badDate.status).toBe(400);

    const csvRes = await request(app)
      .get(`/api/audit-logs/export.csv?actorId=${adminId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain('Event ID,Timestamp,Type');
  });

  it('persists onboarding completion state across /api/auth/onboarding and /api/auth/me', async () => {
    const res = await request(app)
      .post('/api/auth/onboarding')
      .set('Authorization', `Bearer ${agentToken}`)
      .send({ completed: true });
    expect(res.status).toBe(200);
    expect(res.body.user.onboarding_completed).toBe(true);

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${agentToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.onboarding_completed).toBe(true);
  });
});
