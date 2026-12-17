/**
 * FILE: server/tests/auth.test.js
 * PURPOSE (plain English): Automated checks verifying that team login works, wrong passwords are rejected, and private routes block visitors without a valid token.
 * TECHNICAL NOTES: Runs against the Express app via Supertest and the seeded PostgreSQL database.
 */

import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { closePool } from '../src/db/pool.js';
import { requireRole } from '../src/middleware/auth.js';

describe('Phase 2 — Auth & Core Middleware', () => {
  afterAll(async () => {
    await closePool();
  });

  it('GET /api/health returns ok status', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('POST /api/auth/login returns validation error for malformed input', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'not-an-email', password: '123' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(Array.isArray(res.body.error.details)).toBe(true);
  });

  it('POST /api/auth/login rejects wrong credentials', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@leadpulse.io', password: 'WrongPassword!' });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('POST /api/auth/login succeeds for seeded admin and GET /api/auth/me returns profile', async () => {
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@leadpulse.io', password: 'Password123!' });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.token).toBeTruthy();
    expect(loginRes.body.user.email).toBe('admin@leadpulse.io');
    expect(loginRes.body.user.password_hash).toBeUndefined();

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.token}`);

    expect(meRes.status).toBe(200);
    expect(meRes.body.user.role).toBe('admin');

    const usersRes = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${loginRes.body.token}`);

    expect(usersRes.status).toBe(200);
    expect(usersRes.body.users.length).toBeGreaterThanOrEqual(4);
  });

  it('GET /api/auth/me rejects missing or invalid tokens', async () => {
    const missingRes = await request(app).get('/api/auth/me');
    expect(missingRes.status).toBe(401);
    expect(missingRes.body.error.code).toBe('UNAUTHORIZED');

    const badRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer not.a.valid.jwt');
    expect(badRes.status).toBe(401);
    expect(badRes.body.error.code).toBe('UNAUTHORIZED');
  });

  it('requireRole blocks unauthorized roles and allows matching roles', () => {
    const guard = requireRole('admin', 'manager');
    let nextArg = null;

    guard({ user: { role: 'agent' } }, {}, (err) => {
      nextArg = err || 'ok';
    });
    expect(nextArg?.statusCode).toBe(403);
    expect(nextArg?.code).toBe('FORBIDDEN');

    guard({ user: { role: 'manager' } }, {}, (err) => {
      nextArg = err || 'ok';
    });
    expect(nextArg).toBe('ok');
  });
});
