/**
 * FILE: server/tests/tagsAndViews.test.js
 * PURPOSE (plain English): Verifies global Tags management, lead tagging & filtering, and personal vs team-shared Saved Views with strict RBAC and ownership isolation.
 * TECHNICAL NOTES: Exercises `/api/tags`, `/api/leads/:id/tags`, `/api/views`, and `GET /api/leads?tag=...` via Supertest.
 */

import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { query } from '../src/db/pool.js';

describe('Feature 4 — Tags & Saved Views', () => {
  let adminToken = '';
  let agentToken = '';
  let createdTagId = '';
  let createdLeadId = '';
  let adminViewId = '';
  let agentViewId = '';

  beforeAll(async () => {
    const [adminLogin, agentLogin] = await Promise.all([
      request(app).post('/api/auth/login').send({ email: 'admin@leadpulse.io', password: 'Password123!' }),
      request(app).post('/api/auth/login').send({ email: 'liam@leadpulse.io', password: 'Password123!' }),
    ]);
    adminToken = adminLogin.body.token;
    agentToken = agentLogin.body.token;

    const leadRes = await request(app)
      .post('/api/capture/website-form')
      .set('x-api-key', 'lp_demo_website_key_001')
      .send({
        full_name: 'Tagged Enterprise Lead',
        email: `tagged.${Date.now()}@example.com`,
        phone: '+14155550133',
      });
    createdLeadId = leadRes.body.lead.id;
  });

  afterAll(async () => {
    if (createdLeadId) await query('DELETE FROM leads WHERE id = $1', [createdLeadId]);
    if (createdTagId) await query('DELETE FROM tags WHERE id = $1', [createdTagId]);
    if (adminViewId) await query('DELETE FROM saved_views WHERE id = $1', [adminViewId]);
    if (agentViewId) await query('DELETE FROM saved_views WHERE id = $1', [agentViewId]);
  });

  it('creates tags, attaches to a lead, filters leads by tag, and enforces TAGS_MANAGE', async () => {
    const agentDenied = await request(app)
      .post('/api/tags')
      .set('Authorization', `Bearer ${agentToken}`)
      .send({ name: 'UnauthorizedTag', color: '#3B3F9E' });
    expect(agentDenied.status).toBe(403);

    const tagName = `VIP-${Date.now()}`;
    const created = await request(app)
      .post('/api/tags')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: tagName, color: '#8FD18A' });
    expect(created.status).toBe(201);
    createdTagId = created.body.tag.id;

    const attached = await request(app)
      .post(`/api/leads/${createdLeadId}/tags`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ tag_id: createdTagId });
    expect(attached.status).toBe(200);
    expect(attached.body.tags.some((t) => t.id === createdTagId)).toBe(true);

    const filtered = await request(app)
      .get(`/api/leads?tag=${encodeURIComponent(tagName)}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(filtered.status).toBe(200);
    expect(filtered.body.leads.some((l) => l.id === createdLeadId)).toBe(true);

    const detached = await request(app)
      .delete(`/api/leads/${createdLeadId}/tags/${createdTagId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(detached.status).toBe(200);
    expect(detached.body.tags.some((t) => t.id === createdTagId)).toBe(false);
  });

  it('manages personal and shared saved views while enforcing VIEWS_SHARE and ownership', async () => {
    const shareDenied = await request(app)
      .post('/api/views')
      .set('Authorization', `Bearer ${agentToken}`)
      .send({ name: 'Illegal Shared View', filters: { temperature: 'hot' }, is_shared: true });
    expect(shareDenied.status).toBe(403);

    const personalView = await request(app)
      .post('/api/views')
      .set('Authorization', `Bearer ${agentToken}`)
      .send({ name: 'My Warm Leads', filters: { temperature: 'warm' }, is_pinned: true });
    expect(personalView.status).toBe(201);
    agentViewId = personalView.body.view.id;

    const adminShared = await request(app)
      .post('/api/views')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Team Hot Queue', filters: { temperature: 'hot' }, is_shared: true, is_pinned: true });
    expect(adminShared.status).toBe(201);
    adminViewId = adminShared.body.view.id;

    // Agent sees both their own personal view and team shared view, but cannot delete admin's view
    const agentList = await request(app)
      .get('/api/views')
      .set('Authorization', `Bearer ${agentToken}`);
    expect(agentList.status).toBe(200);
    expect(agentList.body.views.some((v) => v.id === adminViewId)).toBe(true);
    expect(agentList.body.views.some((v) => v.id === agentViewId)).toBe(true);

    const deleteDenied = await request(app)
      .delete(`/api/views/${adminViewId}`)
      .set('Authorization', `Bearer ${agentToken}`);
    expect(deleteDenied.status).toBe(403);
  });
});
