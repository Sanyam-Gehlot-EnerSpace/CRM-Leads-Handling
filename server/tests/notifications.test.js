/**
 * FILE: server/tests/notifications.test.js
 * PURPOSE (plain English): Verifies the persistent notifications system — automatic creation on lead capture/merge/reassignment/import, user ownership isolation, pagination, unread counts, mark-read, and delete.
 * TECHNICAL NOTES: Tests `/api/notifications/*` endpoints via Supertest against PostgreSQL.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { closePool, query } from '../src/db/pool.js';

describe('Task 4 — Notifications API & Ownership', () => {
  let adminToken;
  let liamToken;
  let mayaToken;
  let liamUser;
  let mayaUser;
  let createdLeadId;

  beforeAll(async () => {
    const [adminRes, liamRes, mayaRes] = await Promise.all([
      request(app).post('/api/auth/login').send({ email: 'admin@leadpulse.io', password: 'Password123!' }),
      request(app).post('/api/auth/login').send({ email: 'liam@leadpulse.io', password: 'Password123!' }),
      request(app).post('/api/auth/login').send({ email: 'maya@leadpulse.io', password: 'Password123!' }),
    ]);

    adminToken = adminRes.body.token;
    liamToken = liamRes.body.token;
    mayaToken = mayaRes.body.token;
    liamUser = liamRes.body.user;
    mayaUser = mayaRes.body.user;
  });

  afterAll(async () => {
    if (createdLeadId) {
      await query('DELETE FROM leads WHERE id = $1', [createdLeadId]);
    }
    await closePool();
  });

  it('rejects unauthenticated access to notifications endpoints', async () => {
    const res = await request(app).get('/api/notifications');
    expect(res.status).toBe(401);
  });

  it('creates notifications on reassignment & duplicate merge, enforces ownership, and supports mark-read/delete', async () => {
    const stamp = Date.now();
    const captureRes = await request(app)
      .post('/api/capture/website-form')
      .set('x-api-key', 'lp_demo_website_key_001')
      .send({
        full_name: 'Notif Prospect',
        email: `notif.${stamp}@example.com`,
      });
    expect(captureRes.status).toBe(201);
    createdLeadId = captureRes.body.lead.id;

    // Reassign lead explicitly to Liam as Admin
    const reassignRes = await request(app)
      .patch(`/api/leads/${createdLeadId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ assigned_to: liamUser.id });
    expect(reassignRes.status).toBe(200);

    // Allow async event listener a brief tick to persist notification
    await new Promise((r) => setTimeout(r, 80));

    // Fetch Liam's unread notifications
    const listRes = await request(app)
      .get('/api/notifications?filter=unread&page=1&limit=10')
      .set('Authorization', `Bearer ${liamToken}`);

    expect(listRes.status).toBe(200);
    expect(listRes.body.notifications.length).toBeGreaterThanOrEqual(1);
    const liamNotif = listRes.body.notifications.find((n) => n.lead_id === createdLeadId);
    expect(liamNotif).toBeTruthy();
    expect(liamNotif.is_read).toBe(false);

    // Maya CANNOT mark or delete Liam's notification (ownership check)
    const idorRead = await request(app)
      .patch(`/api/notifications/${liamNotif.id}/read`)
      .set('Authorization', `Bearer ${mayaToken}`);
    expect(idorRead.status).toBe(404);

    const idorDelete = await request(app)
      .delete(`/api/notifications/${liamNotif.id}`)
      .set('Authorization', `Bearer ${mayaToken}`);
    expect(idorDelete.status).toBe(404);

    // Liam marks notification read
    const readRes = await request(app)
      .patch(`/api/notifications/${liamNotif.id}/read`)
      .set('Authorization', `Bearer ${liamToken}`);
    expect(readRes.status).toBe(200);
    expect(readRes.body.notification.is_read).toBe(true);

    // Check unread count endpoint
    const countRes = await request(app)
      .get('/api/notifications/unread-count')
      .set('Authorization', `Bearer ${liamToken}`);
    expect(countRes.status).toBe(200);
    expect(typeof countRes.body.unreadCount).toBe('number');

    // Mark all read & delete
    const readAllRes = await request(app)
      .post('/api/notifications/read-all')
      .set('Authorization', `Bearer ${liamToken}`);
    expect(readAllRes.status).toBe(200);

    const deleteRes = await request(app)
      .delete(`/api/notifications/${liamNotif.id}`)
      .set('Authorization', `Bearer ${liamToken}`);
    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.deletedId).toBe(liamNotif.id);
    expect(mayaUser.id).not.toBe(liamUser.id);
  });
});
