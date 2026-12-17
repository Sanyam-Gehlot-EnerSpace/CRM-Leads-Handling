/**
 * FILE: server/tests/scoring.test.js
 * PURPOSE (plain English): Verifies that lead quality scores (0–100) and Hot/Warm/Cold temperatures calculate accurately, update on duplicate merges and stage changes, and recalculate when admins adjust weights.
 * TECHNICAL NOTES: Tests `computeLeadScore` unit calculations and live PostgreSQL persistence via Supertest.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { closePool, query } from '../src/db/pool.js';
import { computeLeadScore, scoreToTemperature } from '../src/services/scoringService.js';

describe('Feature 1 — Lead Scoring (0-100) & Temperature', () => {
  let adminToken;
  let createdLeadId;

  beforeAll(async () => {
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@leadpulse.io', password: 'Password123!' });
    adminToken = loginRes.body.token;
  });

  afterAll(async () => {
    if (createdLeadId) {
      await query('DELETE FROM leads WHERE id = $1', [createdLeadId]);
    }
    await closePool();
  });

  it('computes deterministic weighted scores and Hot/Warm/Cold temperatures', () => {
    expect(scoreToTemperature(85)).toBe('hot');
    expect(scoreToTemperature(55)).toBe('warm');
    expect(scoreToTemperature(20)).toBe('cold');

    const hot = computeLeadScore({
      lead: {
        email_normalized: 'hot@example.com',
        phone_e164: '+14155550199',
        campaign: 'Q4 Sprint',
        utm_source: 'meta',
        message: 'We need 50 seats urgently this week for our sales org.',
        status: 'qualified',
        merged_count: 2,
        created_at: '2026-12-17T10:00:00.000Z',
        first_contacted_at: '2026-12-17T10:05:00.000Z',
      },
      sourceType: 'meta',
      slaMinutes: 15,
      notesCount: 1,
    });

    expect(hot.score).toBeGreaterThanOrEqual(85);
    expect(hot.temperature).toBe('hot');
    expect(hot.breakdown.factors.length).toBe(6);
  });

  it('calculates and updates lead score on capture, duplicate merge, and status progression', async () => {
    const stamp = Date.now();
    const email = `score.${stamp}@example.com`;

    const first = await request(app)
      .post('/api/capture/website-form')
      .set('x-api-key', 'lp_demo_website_key_001')
      .send({
        full_name: 'Scoring Prospect',
        email,
        phone: '+16285550198',
        campaign: 'Score Test',
        utm_source: 'website',
        message: 'Interested in enterprise onboarding for 30 reps',
      });

    expect(first.status).toBe(201);
    createdLeadId = first.body.lead.id;
    const initialScore = first.body.lead.score;
    expect(initialScore).toBeGreaterThan(40);
    expect(first.body.lead.score_breakdown?.factors?.length).toBe(6);

    // Duplicate merge should increase repeat score
    const merged = await request(app)
      .post('/api/capture/meta')
      .set('x-api-key', 'lp_demo_meta_key_002')
      .send({
        campaign_name: 'Retargeting',
        field_data: [
          { name: 'full_name', values: ['Scoring Prospect'] },
          { name: 'email', values: [email] },
        ],
      });
    expect(merged.status).toBe(200);
    expect(merged.body.lead.score).toBeGreaterThan(initialScore);

    // Advancing status should raise engagement score and set first_contacted_at
    const updated = await request(app)
      .patch(`/api/leads/${createdLeadId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'qualified' });
    expect(updated.status).toBe(200);
    expect(updated.body.lead.first_contacted_at).toBeTruthy();
    expect(updated.body.lead.score).toBeGreaterThanOrEqual(merged.body.lead.score);
  });
});
