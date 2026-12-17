/**
 * FILE: server/tests/adapters.test.js
 * PURPOSE (plain English): Verifies that payloads from websites, Meta Lead Ads, Google Ads, WhatsApp chatbots, QR codes, and 50-row CSV files all map into leads with accurate source attribution.
 * TECHNICAL NOTES: Tests pure adapter functions plus live Express capture, sources CRUD, and CSV import endpoints via Supertest.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { closePool, query } from '../src/db/pool.js';
import { adaptGenericPayload } from '../src/adapters/genericAdapter.js';
import { adaptMetaPayload } from '../src/adapters/metaAdapter.js';
import { adaptGooglePayload } from '../src/adapters/googleAdapter.js';
import { adaptChatbotPayload } from '../src/adapters/chatbotAdapter.js';
import { adaptQrPayload } from '../src/adapters/qrAdapter.js';
import { adaptCsvRow, suggestCsvMapping } from '../src/adapters/csvAdapter.js';

describe('Phase 3 — Capture Adapters & Ingestion Endpoints', () => {
  let adminToken;
  const createdLeadIds = [];
  const createdSourceIds = [];

  beforeAll(async () => {
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@leadpulse.io', password: 'Password123!' });
    adminToken = loginRes.body.token;
  });

  afterAll(async () => {
    if (createdLeadIds.length > 0) {
      await query('DELETE FROM leads WHERE id = ANY($1::uuid[])', [createdLeadIds]);
    }
    if (createdSourceIds.length > 0) {
      await query('DELETE FROM sources WHERE id = ANY($1::uuid[])', [createdSourceIds]);
    }
    await closePool();
  });

  it('adapts generic web form payloads with aliases', () => {
    const mapped = adaptGenericPayload({
      firstName: 'Sam',
      lastName: 'Rivera',
      emailAddress: 'sam@acme.io',
      phoneNumber: '+1 415 555 0101',
      inquiry: 'Pricing question',
      utm_source: 'blog',
    });

    expect(mapped.full_name).toBe('Sam Rivera');
    expect(mapped.email).toBe('sam@acme.io');
    expect(mapped.phone).toBe('+1 415 555 0101');
    expect(mapped.message).toBe('Pricing question');
    expect(mapped.utm_source).toBe('blog');
  });

  it('adapts Meta Lead Ads Graph webhook payloads', () => {
    const mapped = adaptMetaPayload({
      entry: [
        {
          changes: [
            {
              value: {
                leadgen_id: 'lg_12345',
                campaign_name: 'Spring Meta Retargeting',
                ad_name: 'Carousel v2',
                created_time: 1760000000,
                field_data: [
                  { name: 'full_name', values: ['Diana Prince'] },
                  { name: 'email', values: ['diana@themyscira.io'] },
                  { name: 'phone_number', values: ['+14155550112'] },
                  { name: 'company_size', values: ['50-100'] },
                ],
              },
            },
          ],
        },
      ],
    });

    expect(mapped.full_name).toBe('Diana Prince');
    expect(mapped.email).toBe('diana@themyscira.io');
    expect(mapped.phone).toBe('+14155550112');
    expect(mapped.campaign).toBe('Spring Meta Retargeting');
    expect(mapped.utm_source).toBe('meta');
    expect(mapped.message).toContain('company size: 50-100');
  });

  it('adapts Google Ads Lead Form Extension payloads', () => {
    const mapped = adaptGooglePayload({
      campaign_id: 998877,
      campaign_name: 'Search CRM High Intent',
      form_id: 'form_44',
      user_column_data: [
        { column_id: 'FULL_NAME', string_value: 'Bruce Wayne' },
        { column_id: 'EMAIL', string_value: 'bruce@wayne.enterprises' },
        { column_id: 'PHONE_NUMBER', string_value: '+14155550188' },
        { column_id: 'COMMENTS', string_value: 'Enterprise quote for 200 seats' },
      ],
    });

    expect(mapped.full_name).toBe('Bruce Wayne');
    expect(mapped.email).toBe('bruce@wayne.enterprises');
    expect(mapped.utm_source).toBe('google');
    expect(mapped.utm_medium).toBe('cpc');
    expect(mapped.message).toBe('Enterprise quote for 200 seats');
  });

  it('adapts WhatsApp / Chatbot and QR payloads', () => {
    const wa = adaptChatbotPayload({
      messaging_product: 'whatsapp',
      contacts: [{ profile: { name: 'Kiran Nair' }, wa_id: '+14155550177' }],
      messages: [{ from: '+14155550177', text: { body: 'Hi, need a demo!' } }],
    });
    expect(wa.full_name).toBe('Kiran Nair');
    expect(wa.phone).toBe('+14155550177');
    expect(wa.utm_source).toBe('whatsapp');

    const qr = adaptQrPayload({
      name: 'Nora Gomez',
      email: 'nora@booth.co',
      event_name: 'TechCrunch Booth A4',
      qr_code_id: 'qr_a4',
    });
    expect(qr.campaign).toBe('TechCrunch Booth A4');
    expect(qr.utm_medium).toBe('offline_qr');
  });

  it('suggests CSV mappings and adapts CSV rows', () => {
    const mapping = suggestCsvMapping(['Contact Name', 'E-mail', 'Mobile', 'Notes']);
    expect(mapping).toEqual({
      full_name: 'Contact Name',
      email: 'E-mail',
      phone: 'Mobile',
      message: 'Notes',
    });

    const row = adaptCsvRow(
      { 'Contact Name': 'Ada Lovelace', 'E-mail': 'ada@analytical.org', Mobile: '+14155550122' },
      mapping
    );
    expect(row.full_name).toBe('Ada Lovelace');
    expect(row.email).toBe('ada@analytical.org');
  });

  it('rejects capture calls missing or using an invalid x-api-key', async () => {
    const missing = await request(app)
      .post('/api/capture/website-form')
      .send({ full_name: 'No Key', email: 'nokey@test.io' });
    expect(missing.status).toBe(401);
    expect(missing.body.error.code).toBe('MISSING_API_KEY');

    const invalid = await request(app)
      .post('/api/capture/website-form')
      .set('x-api-key', 'wrong-key')
      .send({ full_name: 'Bad Key', email: 'badkey@test.io' });
    expect(invalid.status).toBe(401);
    expect(invalid.body.error.code).toBe('INVALID_API_KEY');
  });

  it('ingests a generic form webhook and a Meta payload with correct attribution', async () => {
    const uniqueSuffix = Date.now();
    const formRes = await request(app)
      .post('/api/capture/website-form')
      .set('x-api-key', 'lp_demo_website_key_001')
      .send({
        full_name: 'phase3 web lead',
        email: `phase3.web.${uniqueSuffix}@example.com`,
        phone: '(415) 555-0191',
        message: 'Testing generic capture endpoint',
      });

    expect(formRes.status).toBe(201);
    expect(formRes.body.action).toBe('created');
    expect(formRes.body.lead.source_key).toBe('website-form');
    createdLeadIds.push(formRes.body.lead.id);

    const metaRes = await request(app)
      .post('/api/capture/meta')
      .set('x-api-key', 'lp_demo_meta_key_002')
      .send({
        campaign_name: 'Phase3 Meta Test',
        field_data: [
          { name: 'full_name', values: ['Phase3 Meta Person'] },
          { name: 'email', values: [`phase3.meta.${uniqueSuffix}@example.com`] },
          { name: 'phone_number', values: ['+14155550192'] },
        ],
      });

    expect(metaRes.status).toBe(201);
    expect(metaRes.body.lead.source_key).toBe('meta-lead-ads');
    expect(metaRes.body.lead.campaign).toBe('Phase3 Meta Test');
    createdLeadIds.push(metaRes.body.lead.id);
  });

  it('supports Sources CRUD and rotating API keys', async () => {
    const createRes = await request(app)
      .post('/api/sources')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: `Test Landing ${Date.now()}`, type: 'landing' });

    expect(createRes.status).toBe(201);
    expect(createRes.body.apiKey).toMatch(/^lp_live_/);
    createdSourceIds.push(createRes.body.source.id);

    const rotateRes = await request(app)
      .post(`/api/sources/${createRes.body.source.id}/rotate-key`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(rotateRes.status).toBe(200);
    expect(rotateRes.body.apiKey).not.toBe(createRes.body.apiKey);

    const snippetRes = await request(app)
      .get(`/api/sources/${createRes.body.source.id}/snippet`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(snippetRes.status).toBe(200);
    expect(snippetRes.body.curlSnippet).toContain('/api/capture/');
  });

  it('previews and imports a 50-row CSV file into PostgreSQL', async () => {
    const batch = Date.now();
    const lines = ['Full Name,Email,Phone,Message,Campaign'];
    for (let i = 1; i <= 50; i += 1) {
      lines.push(
        `Csv Lead ${i},csv.${batch}.${i}@example.com,+1628555${String(9000 + i).padStart(4, '0')},Bulk row ${i},CSV Batch`
      );
    }
    const csvBuffer = Buffer.from(lines.join('\n'), 'utf8');

    const previewRes = await request(app)
      .post('/api/import/csv/preview')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', csvBuffer, 'leads50.csv');

    expect(previewRes.status).toBe(200);
    expect(previewRes.body.totalRows).toBe(50);
    expect(previewRes.body.suggestedMapping.full_name).toBe('Full Name');

    const importRes = await request(app)
      .post('/api/import/csv')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', csvBuffer, 'leads50.csv');

    expect(importRes.status).toBe(201);
    expect(importRes.body.job.total).toBe(50);
    expect(importRes.body.job.created).toBe(50);
    expect(importRes.body.job.failed).toBe(0);

    // Clean up imported test leads
    const cleanup = await query(
      `DELETE FROM leads WHERE email_normalized LIKE $1`,
      [`csv.${batch}.%`]
    );
    expect(cleanup.rowCount).toBe(50);
  });
});
