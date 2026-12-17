/**
 * FILE: server/tests/processor.test.js
 * PURPOSE (plain English): Verifies the core lead processing brain — cleaning messy names/emails/phones, catching duplicates across different ad channels, and routing leads fairly to agents.
 * TECHNICAL NOTES: Covers pure normalizer unit tests plus transactional DB deduplication, activity audit logging, and round-robin/override assignment tests.
 */

import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { closePool, query } from '../src/db/pool.js';
import { normalizeEmail, normalizeName, normalizePhone } from '../src/utils/normalizer.js';
import { validateAndNormalizeLead } from '../src/services/leadProcessingService.js';

describe('Phase 4 — Processing Engine (Normalization, Dedup, Assignment)', () => {
  const cleanupLeadIds = [];
  const cleanupSourceIds = [];

  afterAll(async () => {
    if (cleanupLeadIds.length > 0) {
      await query('DELETE FROM leads WHERE id = ANY($1::uuid[])', [cleanupLeadIds]);
    }
    if (cleanupSourceIds.length > 0) {
      await query('DELETE FROM sources WHERE id = ANY($1::uuid[])', [cleanupSourceIds]);
    }
    await closePool();
  });

  it('normalizes names while preserving intentional mixed-case surnames', () => {
    expect(normalizeName('  alice   smith  ')).toBe('Alice Smith');
    expect(normalizeName('ROBERT JONES')).toBe('Robert Jones');
    expect(normalizeName('Sarah McDonald')).toBe('Sarah McDonald');
    expect(normalizeName('   ')).toBe('');
  });

  it('normalizes emails and flags malformed emails', () => {
    expect(normalizeEmail('  Alex.Morgan@Company.COM ')).toEqual({
      email: 'Alex.Morgan@Company.COM',
      emailNormalized: 'alex.morgan@company.com',
      valid: true,
    });
    expect(normalizeEmail('not-valid-email').valid).toBe(false);
  });

  it('normalizes phone variations into identical E.164 strings', () => {
    const a = normalizePhone('(628) 555-0144', 'US');
    const b = normalizePhone('628.555.0144', 'US');
    const c = normalizePhone('+1 628 555 0144', 'US');

    expect(a.valid).toBe(true);
    expect(a.phoneE164).toBe('+16285550144');
    expect(b.phoneE164).toBe(a.phoneE164);
    expect(c.phoneE164).toBe(a.phoneE164);

    expect(normalizePhone('123', 'US').valid).toBe(false);
  });

  it('requires full_name plus at least one valid email or phone', () => {
    expect(() => validateAndNormalizeLead({ full_name: '', email: 'a@b.com' })).toThrow(
      /Lead validation failed/
    );
    expect(() => validateAndNormalizeLead({ full_name: 'Only Name' })).toThrow(
      /Lead validation failed/
    );
  });

  it('merges cross-channel duplicates on normalized email and logs merged activity', async () => {
    const stamp = Date.now();
    const emailLower = `dedup.person.${stamp}@example.com`;

    // 1. Submit via Website Form
    const firstRes = await request(app)
      .post('/api/capture/website-form')
      .set('x-api-key', 'lp_demo_website_key_001')
      .send({
        full_name: 'JORDAN   BLAKE',
        email: emailLower,
        message: 'Initial website inquiry',
      });

    expect(firstRes.status).toBe(201);
    expect(firstRes.body.action).toBe('created');
    expect(firstRes.body.lead.full_name).toBe('Jordan Blake');
    const leadId = firstRes.body.lead.id;
    cleanupLeadIds.push(leadId);

    // 2. Submit same person via Google Ads with uppercase email and a valid phone
    const secondRes = await request(app)
      .post('/api/capture/google')
      .set('x-api-key', 'lp_demo_google_key_003')
      .send({
        campaign_name: 'Search Retargeting',
        user_column_data: [
          { column_id: 'FULL_NAME', string_value: 'Jordan Blake' },
          { column_id: 'EMAIL', string_value: emailLower.toUpperCase() },
          { column_id: 'PHONE_NUMBER', string_value: '(628) 555-0181' },
          { column_id: 'COMMENTS', string_value: 'Second touchpoint from Google Ad' },
        ],
      });

    expect(secondRes.status).toBe(200);
    expect(secondRes.body.action).toBe('merged');
    expect(secondRes.body.lead.id).toBe(leadId);
    expect(secondRes.body.lead.merged_count).toBe(1);
    expect(secondRes.body.lead.phone_e164).toBe('+16285550181');
    expect(secondRes.body.lead.message).toContain('Initial website inquiry');
    expect(secondRes.body.lead.message).toContain('Second touchpoint from Google Ad');

    const activities = await query(
      `SELECT type, meta FROM lead_activities WHERE lead_id = $1 ORDER BY created_at ASC`,
      [leadId]
    );
    expect(activities.rows.map((r) => r.type)).toEqual(['created', 'merged']);
    expect(activities.rows[1].meta.matched_on).toBe('email_normalized');
  });

  it('merges duplicates matching on phone_e164 across formatting variations', async () => {
    const uniqueTail = String(Date.now()).slice(-4);
    const firstRes = await request(app)
      .post('/api/capture/website-form')
      .set('x-api-key', 'lp_demo_website_key_001')
      .send({
        full_name: 'Phone Dedup User',
        phone: `(628) 555-${uniqueTail}`,
      });

    expect(firstRes.status).toBe(201);
    const leadId = firstRes.body.lead.id;
    cleanupLeadIds.push(leadId);

    const secondRes = await request(app)
      .post('/api/capture/whatsapp-bot')
      .set('x-api-key', 'lp_demo_whatsapp_key_004')
      .send({
        messaging_product: 'whatsapp',
        contacts: [{ profile: { name: 'Phone Dedup User' }, wa_id: `+1628555${uniqueTail}` }],
        messages: [{ from: `+1628555${uniqueTail}`, text: { body: 'Pinged on WhatsApp' } }],
      });

    expect(secondRes.status).toBe(200);
    expect(secondRes.body.action).toBe('merged');
    expect(secondRes.body.lead.id).toBe(leadId);
    expect(secondRes.body.matchedOn).toBe('phone_e164');
  });

  it('rotates round-robin assignment across active agents and honors per-source override', async () => {
    const stamp = Date.now();
    const r1 = await request(app)
      .post('/api/capture/website-form')
      .set('x-api-key', 'lp_demo_website_key_001')
      .send({ full_name: 'RR Lead One', email: `rr1.${stamp}@example.com` });
    const r2 = await request(app)
      .post('/api/capture/website-form')
      .set('x-api-key', 'lp_demo_website_key_001')
      .send({ full_name: 'RR Lead Two', email: `rr2.${stamp}@example.com` });

    cleanupLeadIds.push(r1.body.lead.id, r2.body.lead.id);
    expect(r1.body.lead.assigned_to).toBeTruthy();
    expect(r2.body.lead.assigned_to).toBeTruthy();
    expect(r1.body.lead.assigned_to).not.toBe(r2.body.lead.assigned_to);

    // Create a source with an explicit default_assignee_id override
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@leadpulse.io', password: 'Password123!' });
    const adminId = loginRes.body.user.id;
    const token = loginRes.body.token;

    const srcRes = await request(app)
      .post('/api/sources')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: `Override Source ${stamp}`,
        type: 'landing',
        default_assignee_id: adminId,
      });

    cleanupSourceIds.push(srcRes.body.source.id);

    const overrideLead = await request(app)
      .post(`/api/capture/${srcRes.body.source.key}`)
      .set('x-api-key', srcRes.body.apiKey)
      .send({ full_name: 'VIP Override Lead', email: `vip.${stamp}@example.com` });

    cleanupLeadIds.push(overrideLead.body.lead.id);
    expect(overrideLead.body.lead.assigned_to).toBe(adminId);
  });
});
