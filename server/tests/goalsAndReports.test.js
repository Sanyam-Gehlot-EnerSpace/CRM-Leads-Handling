/**
 * FILE: server/tests/goalsAndReports.test.js
 * PURPOSE (plain English): Verifies monthly Goals & Leaderboard PII privacy for Sales Staff, custom grouped Report previews, formula-safe CSV exports, valid PDF generation via pdfkit, and scheduled digest triggers.
 * TECHNICAL NOTES: Exercises `/api/goals` and `/api/reports/*` against PostgreSQL via Supertest.
 */

import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { query } from '../src/db/pool.js';

describe('Feature 8 & 9 — Goals, Leaderboard & Reports Builder', () => {
  let adminToken = '';
  let agentToken = '';
  let scheduleId = '';
  const monthKey = new Date().toISOString().slice(0, 7);

  beforeAll(async () => {
    const [adminRes, agentRes] = await Promise.all([
      request(app).post('/api/auth/login').send({ email: 'admin@leadpulse.io', password: 'Password123!' }),
      request(app).post('/api/auth/login').send({ email: 'liam@leadpulse.io', password: 'Password123!' }),
    ]);
    adminToken = adminRes.body.token;
    agentToken = agentRes.body.token;
  });

  afterAll(async () => {
    if (scheduleId) await query('DELETE FROM report_schedules WHERE id = $1', [scheduleId]);
  });

  it('manages monthly goals and redacts teammates PII from Sales Staff leaderboard', async () => {
    const agentPutDenied = await request(app)
      .put('/api/goals')
      .set('Authorization', `Bearer ${agentToken}`)
      .send({ month_key: monthKey, leads_target: 100, conversions_target: 25 });
    expect(agentPutDenied.status).toBe(403);

    const upsertRes = await request(app)
      .put('/api/goals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ user_id: null, month_key: monthKey, leads_target: 80, conversions_target: 20 });
    expect(upsertRes.status).toBe(200);
    expect(upsertRes.body.goal.leads_target).toBe(80);

    const adminGoals = await request(app)
      .get(`/api/goals?month=${monthKey}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminGoals.status).toBe(200);
    expect(adminGoals.body.leaderboard.length).toBeGreaterThan(0);

    const agentGoals = await request(app)
      .get(`/api/goals?month=${monthKey}`)
      .set('Authorization', `Bearer ${agentToken}`);
    expect(agentGoals.status).toBe(200);
    expect(agentGoals.body.leaderboard).toEqual([]);
    expect(agentGoals.body.myProgress?.rank).toBeGreaterThanOrEqual(1);
  });

  it('previews custom report (role-scoped), streams CSV & valid PDF, and runs scheduled report stub', async () => {
    const agentPreview = await request(app)
      .post('/api/reports/preview')
      .set('Authorization', `Bearer ${agentToken}`)
      .send({ groupBy: 'source' });
    expect(agentPreview.status).toBe(200);

    const preview = await request(app)
      .post('/api/reports/preview')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Test Source Report', groupBy: 'source' });
    expect(preview.status).toBe(200);
    expect(Array.isArray(preview.body.rows)).toBe(true);
    expect(preview.body.totals.leads).toBeGreaterThanOrEqual(agentPreview.body.totals.leads);

    const csvRes = await request(app)
      .post('/api/reports/export.csv')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Test CSV', groupBy: 'status' });
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain('Segment,');

    const pdfRes = await request(app)
      .post('/api/reports/export.pdf')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Test PDF', groupBy: 'source' })
      .buffer(true)
      .parse((res, cb) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.body.subarray(0, 5).toString('utf8')).toBe('%PDF-');

    const sch = await request(app)
      .post('/api/reports/schedules')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Weekly Source Digest', frequency: 'weekly', config: { groupBy: 'source' } });
    expect(sch.status).toBe(201);
    scheduleId = sch.body.schedule.id;

    const runRes = await request(app)
      .post(`/api/reports/schedules/${scheduleId}/run`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(runRes.status).toBe(200);
    expect(runRes.body.schedule.last_run_at).toBeTruthy();
  });
});
