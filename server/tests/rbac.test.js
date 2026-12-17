/**
 * FILE: server/tests/rbac.test.js
 * PURPOSE (plain English): Verifies Role-Based Access Control across Admin, Manager, and Sales Staff (`agent`), including IDOR protection so sales reps cannot read or edit leads assigned to other reps.
 * TECHNICAL NOTES: Tests every capability in the RBAC permission matrix against live Express routes via Supertest.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { closePool, query } from '../src/db/pool.js';

describe('Task 1 — RBAC Permissions Matrix & IDOR Enforcement', () => {
  let adminToken;
  let managerToken;
  let liamToken;
  let liamUser;
  let mayaUser;
  let liamLeadId;
  let mayaLeadId;
  let testSourceId;

  beforeAll(async () => {
    const [adminRes, mgrRes, liamRes, mayaRes] = await Promise.all([
      request(app).post('/api/auth/login').send({ email: 'admin@leadpulse.io', password: 'Password123!' }),
      request(app).post('/api/auth/login').send({ email: 'manager@leadpulse.io', password: 'Password123!' }),
      request(app).post('/api/auth/login').send({ email: 'liam@leadpulse.io', password: 'Password123!' }),
      request(app).post('/api/auth/login').send({ email: 'maya@leadpulse.io', password: 'Password123!' }),
    ]);

    adminToken = adminRes.body.token;
    managerToken = mgrRes.body.token;
    liamToken = liamRes.body.token;
    liamUser = liamRes.body.user;
    mayaUser = mayaRes.body.user;

    expect(adminRes.body.user.permissions).toContain('audit:read');
    expect(mgrRes.body.user.permissions).not.toContain('settings:manage');
    expect(liamRes.body.user.permissions).not.toContain('leads:read_all');

    // Create one lead assigned to Liam and one assigned to Maya
    const stamp = Date.now();
    const liamLead = await request(app)
      .post('/api/capture/website-form')
      .set('x-api-key', 'lp_demo_website_key_001')
      .send({ full_name: 'Liam Owned Lead', email: `liam.own.${stamp}@example.com` });
    liamLeadId = liamLead.body.lead.id;
    await query('UPDATE leads SET assigned_to = $1 WHERE id = $2', [liamUser.id, liamLeadId]);

    const mayaLead = await request(app)
      .post('/api/capture/website-form')
      .set('x-api-key', 'lp_demo_website_key_001')
      .send({ full_name: 'Maya Owned Lead', email: `maya.own.${stamp}@example.com` });
    mayaLeadId = mayaLead.body.lead.id;
    await query('UPDATE leads SET assigned_to = $1 WHERE id = $2', [mayaUser.id, mayaLeadId]);
  });

  afterAll(async () => {
    const ids = [liamLeadId, mayaLeadId].filter(Boolean);
    if (ids.length > 0) {
      await query('DELETE FROM leads WHERE id = ANY($1::uuid[])', [ids]);
    }
    if (testSourceId) {
      await query('DELETE FROM sources WHERE id = $1', [testSourceId]);
    }
    await closePool();
  });

  it('restricts Settings management, User role management, and Audit Logs to Admin only', async () => {
    // Settings PATCH
    const agentSettings = await request(app)
      .patch('/api/settings')
      .set('Authorization', `Bearer ${liamToken}`)
      .send({ dedup_window_days: 45 });
    expect(agentSettings.status).toBe(403);

    const mgrSettings = await request(app)
      .patch('/api/settings')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ dedup_window_days: 45 });
    expect(mgrSettings.status).toBe(403);

    const adminSettings = await request(app)
      .patch('/api/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ dedup_window_days: 30 });
    expect(adminSettings.status).toBe(200);

    // Users role management
    const mgrUserPatch = await request(app)
      .patch(`/api/users/${liamUser.id}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ role: 'manager' });
    expect(mgrUserPatch.status).toBe(403);

    // Audit Logs
    expect((await request(app).get('/api/audit-logs').set('Authorization', `Bearer ${liamToken}`)).status).toBe(403);
    expect((await request(app).get('/api/audit-logs').set('Authorization', `Bearer ${managerToken}`)).status).toBe(403);
    expect((await request(app).get('/api/audit-logs').set('Authorization', `Bearer ${adminToken}`)).status).toBe(200);
  });

  it('enforces Sources & Import rules (Manager creates/toggles, only Admin rotates keys, Sales blocked)', async () => {
    const agentSources = await request(app).get('/api/sources').set('Authorization', `Bearer ${liamToken}`);
    expect(agentSources.status).toBe(403);

    const mgrCreate = await request(app)
      .post('/api/sources')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ name: `RBAC Source ${Date.now()}`, type: 'landing' });
    expect(mgrCreate.status).toBe(201);
    testSourceId = mgrCreate.body.source.id;

    // Manager cannot rotate API keys
    const mgrRotate = await request(app)
      .post(`/api/sources/${testSourceId}/rotate-key`)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(mgrRotate.status).toBe(403);

    // Admin can rotate API keys
    const adminRotate = await request(app)
      .post(`/api/sources/${testSourceId}/rotate-key`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminRotate.status).toBe(200);

    // Sales Staff cannot run imports
    const agentImport = await request(app)
      .post('/api/import/json')
      .set('Authorization', `Bearer ${liamToken}`)
      .send({ leads: [{ full_name: 'Blocked', email: 'blocked@example.com' }] });
    expect(agentImport.status).toBe(403);
  });

  it('prevents IDOR: Sales Staff only sees own leads and cannot read, edit, note, reassign, bulk, or delete others', async () => {
    // Even with forged ?assignee=mayaUser.id, Sales Staff only receives Liam's leads
    const listRes = await request(app)
      .get(`/api/leads?limit=100&assignee=${mayaUser.id}`)
      .set('Authorization', `Bearer ${liamToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.leads.length).toBeGreaterThan(0);
    expect(listRes.body.leads.every((l) => l.assigned_to === liamUser.id)).toBe(true);

    // Cannot read Maya's lead by ID
    const idorRead = await request(app)
      .get(`/api/leads/${mayaLeadId}`)
      .set('Authorization', `Bearer ${liamToken}`);
    expect(idorRead.status).toBe(403);

    // Cannot modify or note Maya's lead by ID
    const idorPatch = await request(app)
      .patch(`/api/leads/${mayaLeadId}`)
      .set('Authorization', `Bearer ${liamToken}`)
      .send({ status: 'contacted' });
    expect(idorPatch.status).toBe(403);

    const idorNote = await request(app)
      .post(`/api/leads/${mayaLeadId}/notes`)
      .set('Authorization', `Bearer ${liamToken}`)
      .send({ body: 'Unauthorized note attempt' });
    expect(idorNote.status).toBe(403);

    // Cannot reassign own lead
    const reassignAttempt = await request(app)
      .patch(`/api/leads/${liamLeadId}`)
      .set('Authorization', `Bearer ${liamToken}`)
      .send({ assigned_to: mayaUser.id });
    expect(reassignAttempt.status).toBe(403);

    // CAN update status and add notes on own lead
    const ownStatus = await request(app)
      .patch(`/api/leads/${liamLeadId}`)
      .set('Authorization', `Bearer ${liamToken}`)
      .send({ status: 'contacted' });
    expect(ownStatus.status).toBe(200);

    const ownNote = await request(app)
      .post(`/api/leads/${liamLeadId}/notes`)
      .set('Authorization', `Bearer ${liamToken}`)
      .send({ body: 'Called prospect' });
    expect(ownNote.status).toBe(201);

    // Cannot bulk update or delete leads
    const bulkAttempt = await request(app)
      .post('/api/leads/bulk')
      .set('Authorization', `Bearer ${liamToken}`)
      .send({ leadIds: [liamLeadId], status: 'qualified' });
    expect(bulkAttempt.status).toBe(403);

    const deleteAttempt = await request(app)
      .delete(`/api/leads/${liamLeadId}`)
      .set('Authorization', `Bearer ${liamToken}`);
    expect(deleteAttempt.status).toBe(403);
  });

  it('scopes dashboard KPIs and analytics to own leads for Sales Staff', async () => {
    const [adminKpi, liamKpi, liamAnalytics] = await Promise.all([
      request(app).get('/api/dashboard/kpis').set('Authorization', `Bearer ${adminToken}`),
      request(app).get('/api/dashboard/kpis').set('Authorization', `Bearer ${liamToken}`),
      request(app).get('/api/dashboard/analytics').set('Authorization', `Bearer ${liamToken}`),
    ]);

    expect(adminKpi.body.scope).toBe('all');
    expect(liamKpi.body.scope).toBe('own');
    expect(liamKpi.body.totalLeads.value).toBeLessThan(adminKpi.body.totalLeads.value);
    expect(liamAnalytics.body.scope).toBe('own');
  });
});
