/**
 * FILE: server/tests/realtimeAndDashboard.test.js
 * PURPOSE (plain English): Tests live Server-Sent Events (SSE) notifications, lead search/filter/export workflows, and dashboard KPI & chart summary APIs.
 * TECHNICAL NOTES: Starts an ephemeral HTTP server for streaming SSE tests and uses Supertest for REST assertions.
 */

import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { closePool, query } from '../src/db/pool.js';

describe('Phase 5 — Realtime SSE, Lead Management & Dashboard APIs', () => {
  let token;
  let adminUser;
  const createdLeadIds = [];

  beforeAll(async () => {
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@leadpulse.io', password: 'Password123!' });
    token = loginRes.body.token;
    adminUser = loginRes.body.user;
  });

  afterAll(async () => {
    if (createdLeadIds.length > 0) {
      await query('DELETE FROM leads WHERE id = ANY($1::uuid[])', [createdLeadIds]);
    }
    await closePool();
  });

  it('streams lead.created SSE event to connected client when a webhook arrives', async () => {
    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();

    const receivedEvents = [];

    try {
      await new Promise((resolve, reject) => {
        const req = http.get(
          `http://127.0.0.1:${port}/api/stream?token=${encodeURIComponent(token)}`,
          (res) => {
            expect(res.statusCode).toBe(200);
            expect(res.headers['content-type']).toContain('text/event-stream');

            let buffer = '';
            res.on('data', (chunk) => {
              buffer += chunk.toString('utf8');
              if (buffer.includes('event: connected') && receivedEvents.length === 0) {
                receivedEvents.push('connected');
                // Trigger a lead webhook while SSE is connected
                fetch(`http://127.0.0.1:${port}/api/capture/website-form`, {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'x-api-key': 'lp_demo_website_key_001',
                  },
                  body: JSON.stringify({
                    full_name: 'SSE Live Lead',
                    email: `sse.${Date.now()}@example.com`,
                    message: 'Real-time test',
                  }),
                })
                  .then((r) => r.json())
                  .then((data) => {
                    if (data?.lead?.id) createdLeadIds.push(data.lead.id);
                  })
                  .catch(reject);
              }

              if (buffer.includes('event: lead.created')) {
                receivedEvents.push('lead.created');
                req.destroy();
                resolve();
              }
            });
          }
        );

        req.on('error', (err) => {
          if (err.code !== 'ECONNRESET') reject(err);
        });

        setTimeout(() => {
          req.destroy();
          reject(new Error('Timed out waiting for SSE lead.created event'));
        }, 4000);
      });

      expect(receivedEvents).toContain('connected');
      expect(receivedEvents).toContain('lead.created');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('lists, searches, updates, notes, bulk-updates, and exports leads as CSV', async () => {
    // Create a lead to manipulate cleanly
    const captureRes = await request(app)
      .post('/api/capture/website-form')
      .set('x-api-key', 'lp_demo_website_key_001')
      .send({
        full_name: 'Workflow Test Prospect',
        email: `workflow.${Date.now()}@example.com`,
        phone: '+16285550172',
        message: 'Looking for enterprise onboarding',
      });

    const leadId = captureRes.body.lead.id;
    createdLeadIds.push(leadId);

    // Search via GET /api/leads
    const listRes = await request(app)
      .get('/api/leads?q=Workflow%20Test%20Prospect&status=new')
      .set('Authorization', `Bearer ${token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.leads.some((l) => l.id === leadId)).toBe(true);

    // PATCH lead status
    const patchRes = await request(app)
      .patch(`/api/leads/${leadId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'qualified', assigned_to: adminUser.id });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.lead.status).toBe('qualified');
    expect(patchRes.body.lead.assigned_to).toBe(adminUser.id);

    // POST note
    const noteRes = await request(app)
      .post(`/api/leads/${leadId}/notes`)
      .set('Authorization', `Bearer ${token}`)
      .send({ body: 'Confirmed Q4 budget on discovery call.' });
    expect(noteRes.status).toBe(201);
    expect(noteRes.body.note.body).toContain('Q4 budget');

    // GET lead detail with notes & activities
    const detailRes = await request(app)
      .get(`/api/leads/${leadId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.notes.length).toBe(1);
    expect(detailRes.body.activities.some((a) => a.type === 'status_changed')).toBe(true);
    expect(detailRes.body.activities.some((a) => a.type === 'note_added')).toBe(true);

    // Bulk update
    const bulkRes = await request(app)
      .post('/api/leads/bulk')
      .set('Authorization', `Bearer ${token}`)
      .send({ leadIds: [leadId], status: 'converted' });
    expect(bulkRes.status).toBe(200);
    expect(bulkRes.body.updatedCount).toBe(1);
    expect(bulkRes.body.leads[0].status).toBe('converted');

    // CSV export honoring filters
    const csvRes = await request(app)
      .get('/api/leads/export.csv?q=Workflow%20Test%20Prospect')
      .set('Authorization', `Bearer ${token}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain('Workflow Test Prospect');
    expect(csvRes.text).toContain('converted');
  });

  it('returns accurate aggregates across all dashboard and analytics endpoints', async () => {
    const [kpis, timelineYear, timelineMonth, timelineWeek, sources, recent, insight, analytics] =
      await Promise.all([
        request(app).get('/api/dashboard/kpis').set('Authorization', `Bearer ${token}`),
        request(app).get('/api/dashboard/timeline?range=year').set('Authorization', `Bearer ${token}`),
        request(app).get('/api/dashboard/timeline?range=month').set('Authorization', `Bearer ${token}`),
        request(app).get('/api/dashboard/timeline?range=week').set('Authorization', `Bearer ${token}`),
        request(app).get('/api/dashboard/sources').set('Authorization', `Bearer ${token}`),
        request(app).get('/api/dashboard/recent').set('Authorization', `Bearer ${token}`),
        request(app).get('/api/dashboard/insight').set('Authorization', `Bearer ${token}`),
        request(app).get('/api/dashboard/analytics').set('Authorization', `Bearer ${token}`),
      ]);

    expect(kpis.status).toBe(200);
    expect(kpis.body.totalLeads.value).toBeGreaterThanOrEqual(300);
    expect(kpis.body.newToday.series.length).toBe(7);

    expect(timelineYear.body.series.length).toBe(12);
    expect(timelineMonth.body.series.length).toBe(10);
    expect(timelineWeek.body.series.length).toBe(7);

    expect(sources.body.sources.length).toBeGreaterThanOrEqual(5);
    const pctSum = sources.body.sources.reduce((acc, s) => acc + s.percentage, 0);
    expect(pctSum).toBeGreaterThan(99);
    expect(pctSum).toBeLessThanOrEqual(100.5);

    expect(recent.body.leads.length).toBe(12);
    expect(insight.body.message.length).toBeGreaterThan(10);

    expect(analytics.body.funnel.length).toBe(5);
    expect(analytics.body.channels.length).toBeGreaterThanOrEqual(5);
  });
});
