/**
 * FILE: server/tests/tasksAndSla.test.js
 * PURPOSE (plain English): Integration tests verifying follow-up tasks CRUD, past-date rejection, Sales Staff row-level task privacy, and SLA breach detection + notifications.
 * TECHNICAL NOTES: Uses Supertest against the Express app backed by PostgreSQL. Cleans up created rows after assertions.
 */

import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { query } from '../src/db/pool.js';
import { detectAndNotifySlaBreaches } from '../src/services/slaService.js';

describe('Feature 2 & 3 — Tasks, Calendar & SLA Tracking', () => {
  let adminToken = '';
  let agentToken = '';
  let agentUserId = '';
  let adminUserId = '';
  let testLeadId = '';
  let createdTaskId = '';
  let adminTaskId = '';

  beforeAll(async () => {
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@leadpulse.io',
      password: 'Password123!',
    });
    adminToken = adminLogin.body.token;
    adminUserId = adminLogin.body.user.id;

    const agentLogin = await request(app).post('/api/auth/login').send({
      email: 'liam@leadpulse.io',
      password: 'Password123!',
    });
    agentToken = agentLogin.body.token;
    agentUserId = agentLogin.body.user.id;

    const stamp = Date.now();
    const leadRes = await request(app)
      .post('/api/capture/website-form')
      .set('x-api-key', 'lp_demo_website_key_001')
      .send({
        full_name: 'SLA Task Prospect',
        email: `sla.task.${stamp}@example.com`,
        phone: '+14155550177',
      });
    testLeadId = leadRes.body.lead.id;
  });

  afterAll(async () => {
    if (createdTaskId) await query('DELETE FROM tasks WHERE id = $1', [createdTaskId]);
    if (adminTaskId) await query('DELETE FROM tasks WHERE id = $1', [adminTaskId]);
    if (testLeadId) await query('DELETE FROM leads WHERE id = $1', [testLeadId]);
  });

  it('rejects tasks scheduled in the past with HTTP 400', async () => {
    const pastIso = new Date(Date.now() - 86_400_000).toISOString();
    const res = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Backdated call',
        type: 'call',
        priority: 'medium',
        due_at: pastIso,
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('creates, lists, calendars, and completes a follow-up task with manager assignment', async () => {
    const futureIso = new Date(Date.now() + 7_200_000).toISOString();
    const created = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        lead_id: testLeadId,
        title: 'Call decision maker',
        type: 'call',
        priority: 'high',
        due_at: futureIso,
        assigned_to: agentUserId,
      });

    expect(created.status).toBe(201);
    createdTaskId = created.body.task.id;
    expect(created.body.task.assigned_to).toBe(agentUserId);

    const cal = await request(app)
      .get('/api/tasks/calendar')
      .set('Authorization', `Bearer ${agentToken}`);
    expect(cal.status).toBe(200);
    expect(cal.body.tasks.some((t) => t.id === createdTaskId)).toBe(true);

    const completed = await request(app)
      .patch(`/api/tasks/${createdTaskId}`)
      .set('Authorization', `Bearer ${agentToken}`)
      .send({ status: 'completed' });
    expect(completed.status).toBe(200);
    expect(completed.body.task.status).toBe('completed');
    expect(completed.body.task.completed_at).toBeTruthy();
  });

  it('blocks Sales Staff from reading/modifying another user task or reassigning', async () => {
    const adminTaskRes = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Executive private task',
        type: 'meeting',
        priority: 'medium',
        due_at: new Date(Date.now() + 86_400_000).toISOString(),
        assigned_to: adminUserId,
      });
    expect(adminTaskRes.status).toBe(201);
    adminTaskId = adminTaskRes.body.task.id;

    // Agent list excludes Admin's task
    const agentList = await request(app)
      .get('/api/tasks?scope=all&limit=50')
      .set('Authorization', `Bearer ${agentToken}`);
    expect(agentList.status).toBe(200);
    expect(agentList.body.tasks.some((t) => t.id === adminTaskId)).toBe(false);

    // Agent cannot patch Admin's task directly
    const patchForbidden = await request(app)
      .patch(`/api/tasks/${adminTaskId}`)
      .set('Authorization', `Bearer ${agentToken}`)
      .send({ status: 'completed' });
    expect(patchForbidden.status).toBe(403);

    // Agent cannot assign task to someone else on creation
    const assignForbidden = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${agentToken}`)
      .send({
        title: 'Reassign attempt',
        due_at: new Date(Date.now() + 86_400_000).toISOString(),
        assigned_to: adminUserId,
      });
    expect(assignForbidden.status).toBe(403);
  });

  it('detects SLA breach, sends alert, and exposes SLA metrics on dashboard KPIs', async () => {
    // Force SLA due date into the past while uncontacted
    await query(
      `UPDATE leads SET sla_due_at = NOW() - INTERVAL '30 minutes', first_contacted_at = NULL, sla_breached = false WHERE id = $1`,
      [testLeadId]
    );

    const breached = await detectAndNotifySlaBreaches({ triggerNotification: true });
    expect(breached.some((b) => b.id === testLeadId)).toBe(true);

    const kpiRes = await request(app)
      .get('/api/dashboard/kpis')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(kpiRes.status).toBe(200);
    expect(kpiRes.body.sla).toBeDefined();
    expect(kpiRes.body.sla.breachedCount).toBeGreaterThanOrEqual(1);
  });
});
