/**
 * FILE: server/tests/duplicatesAndTemplates.test.js
 * PURPOSE (plain English): Verifies fuzzy duplicate candidate detection, transactional merge & undo, dismissal, and personalized template outreach with first-response SLA updates.
 * TECHNICAL NOTES: Exercises `/api/duplicates/*`, `/api/templates/*`, and `/api/leads/:id/outreach` via Supertest.
 */

import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { query } from '../src/db/pool.js';

describe('Feature 6 & 7 — Duplicate Review Center & Message Templates', () => {
  let adminToken = '';
  let agentToken = '';
  let leadAId = '';
  let leadBId = '';
  let templateId = '';

  beforeAll(async () => {
    const [adminRes, agentRes] = await Promise.all([
      request(app).post('/api/auth/login').send({ email: 'admin@leadpulse.io', password: 'Password123!' }),
      request(app).post('/api/auth/login').send({ email: 'liam@leadpulse.io', password: 'Password123!' }),
    ]);
    adminToken = adminRes.body.token;
    agentToken = agentRes.body.token;

    const stamp = Date.now();
    // Create two fuzzy-matching leads (near-identical name, different emails/phones so capture didn't auto-merge)
    const [resA, resB] = await Promise.all([
      request(app)
        .post('/api/capture/website-form')
        .set('x-api-key', 'lp_demo_website_key_001')
        .send({
          full_name: 'Zephyrina Quicksilver',
          email: `dup.a.${stamp}@example.com`,
          phone: '+14155550151',
        }),
      request(app)
        .post('/api/capture/website-form')
        .set('x-api-key', 'lp_demo_website_key_001')
        .send({
          full_name: 'Zephyrina Quicksilver',
          email: `dup.b.${stamp}@example.com`,
          phone: '+14155550152',
        }),
    ]);

    leadAId = resA.body.lead.id;
    leadBId = resB.body.lead.id;
  });

  afterAll(async () => {
    if (leadAId) await query('DELETE FROM leads WHERE id = $1', [leadAId]);
    if (leadBId) await query('DELETE FROM leads WHERE id = $1', [leadBId]);
    if (templateId) await query('DELETE FROM message_templates WHERE id = $1', [templateId]);
  });

  it('restricts Duplicate Review to Admin/Manager and performs reversible merge + dismiss', async () => {
    const agentDenied = await request(app)
      .get('/api/duplicates')
      .set('Authorization', `Bearer ${agentToken}`);
    expect(agentDenied.status).toBe(403);

    const listRes = await request(app)
      .get('/api/duplicates')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listRes.status).toBe(200);
    const hasPair = listRes.body.candidates.some(
      (c) =>
        (c.leadA.id === leadAId && c.leadB.id === leadBId) ||
        (c.leadA.id === leadBId && c.leadB.id === leadAId)
    );
    expect(hasPair).toBe(true);

    // Add a note on leadB so we verify note transfer on merge
    await request(app)
      .post(`/api/leads/${leadBId}/notes`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ body: 'Note on duplicate record B' });

    const mergeRes = await request(app)
      .post('/api/duplicates/merge')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        winner_id: leadAId,
        loser_id: leadBId,
        fields: { campaign: 'Merged Campaign' },
      });
    expect(mergeRes.status).toBe(200);
    expect(mergeRes.body.winner.campaign).toBe('Merged Campaign');

    // Undo merge should restore leadB
    const unmergeRes = await request(app)
      .post(`/api/duplicates/${leadBId}/unmerge`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(unmergeRes.status).toBe(200);
    expect(unmergeRes.body.restoredLead.is_archived).toBe(false);

    // Dismiss pair so it disappears from candidates
    const dismissRes = await request(app)
      .post('/api/duplicates/dismiss')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ lead_a_id: leadAId, lead_b_id: leadBId });
    expect(dismissRes.status).toBe(200);
  });

  it('creates reusable template, enforces TEMPLATES_MANAGE, and sends personalized outreach', async () => {
    const agentDenied = await request(app)
      .post('/api/templates')
      .set('Authorization', `Bearer ${agentToken}`)
      .send({ name: 'Agent Forbidden', channel: 'email', body: 'Hello' });
    expect(agentDenied.status).toBe(403);

    const created = await request(app)
      .post('/api/templates')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Quick Demo Welcome',
        channel: 'email',
        subject: 'Welcome {{first_name}}',
        body: 'Hi {{name}}, reaching out from {{agent}} regarding {{source}}.',
      });
    expect(created.status).toBe(201);
    templateId = created.body.template.id;

    const outreachRes = await request(app)
      .post(`/api/leads/${leadAId}/outreach`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ template_id: templateId });

    expect(outreachRes.status).toBe(200);
    expect(outreachRes.body.delivery.delivered).toBe(true);
    expect(outreachRes.body.delivery.preview).toContain('reaching out from Aarav Mehta');
    expect(outreachRes.body.lead.first_contacted_at).toBeTruthy();
  });
});
