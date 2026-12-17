/**
 * FILE: server/seeds/seed.js
 * PURPOSE (plain English): Fills the database with realistic sample users, lead channels, and 300+ historical leads so the dashboard charts and workflows look alive right away.
 * TECHNICAL NOTES: Idempotent dev seeder (truncates domain tables and resets round-robin settings). Run via `npm run db:seed`.
 */

import bcrypt from 'bcrypt';
import { closePool, withTransaction } from '../src/db/pool.js';
import { hashApiKey } from '../src/utils/crypto.js';

const FIRST_NAMES = [
  'Olivia',
  'Ethan',
  'Sofia',
  'Noah',
  'Aanya',
  'Lucas',
  'Chloe',
  'Mateo',
  'Zara',
  'Benjamin',
  'Hannah',
  'Daniel',
  'Nadia',
  'Julian',
  'Meera',
  'Samuel',
  'Elena',
  'Ryan',
  'Kavya',
  'Marcus',
  'Grace',
  'Isaac',
  'Tara',
  'Owen',
  'Leah',
  'Arjun',
  'Clara',
  'Victor',
  'Riya',
  'Nathan',
];

const LAST_NAMES = [
  'Anderson',
  'Patel',
  'Rivera',
  'Kim',
  'Brooks',
  'Sharma',
  'Bennett',
  'Morales',
  'Hayes',
  'Kapoor',
  'Foster',
  'Nguyen',
  'Coleman',
  'Verma',
  'Sullivan',
  'Chen',
  'Jenkins',
  'Rao',
  'Mitchell',
  'Diaz',
  'Wallace',
  'Menon',
  'Harper',
  'Flores',
];

const INQUIRIES = [
  'Interested in enterprise CRM pricing for a 25-seat sales team',
  'Requesting a product demo for automated lead routing and webhooks',
  'Looking to integrate Meta Lead Ads and WhatsApp inquiries into one CRM',
  'Need migration help from spreadsheets to a centralized pipeline',
  'Following up on annual plan discount and onboarding timeline',
  'Want custom API webhook setup for our 4 regional landing pages',
  'Exploring multi-channel attribution and UTM campaign tracking',
  'Checking SLA & role-based access options for 3 sales managers',
  'Saw your booth QR code — looking for a quick 15-min discovery call',
  'Need CSV bulk import + automatic deduplication across ad accounts',
];

const CAMPAIGNS = [
  { name: 'Q4 Growth Sprint', utmSource: 'meta', utmMedium: 'paid_social', utmCampaign: 'q4_growth_sprint' },
  { name: 'High-Intent Search', utmSource: 'google', utmMedium: 'cpc', utmCampaign: 'crm_software_exact' },
  { name: 'Organic Inbound', utmSource: 'website', utmMedium: 'organic', utmCampaign: 'pricing_page' },
  { name: 'WhatsApp Concierge', utmSource: 'whatsapp', utmMedium: 'chat', utmCampaign: 'instant_quote_bot' },
  { name: 'SaaS Summit Booth', utmSource: 'qr', utmMedium: 'offline_event', utmCampaign: 'saas_summit_2026' },
];

const NOTES_SAMPLES = [
  'Spoke briefly by phone — asked for a tailored deck before Thursday.',
  'Sent pricing breakdown and scheduled a 20-minute walkthrough.',
  'Decision maker confirmed budget for this quarter; moving to Qualified.',
  'Waiting on IT security questionnaire response.',
  'Signed annual contract; onboarding kickoff scheduled for Monday.',
];

/**
 * Picks a deterministic pseudo-random element from an array using a seeded step.
 * What: Maps an integer index to an array item in a repeatable spread.
 * Why: Keeps seed data realistic while producing consistent results across runs.
 * Returns: One element from the input array.
 */
function pick(list, seedIndex) {
  return list[Math.abs(seedIndex) % list.length];
}

/**
 * Chooses a source index following realistic channel weights (Website > Meta > Google > WhatsApp > QR).
 * What: Maps a uniform index (0..99) to one of the 5 seeded sources.
 * Why: Produces an organic-looking distribution donut chart on first load.
 * Returns: Integer index 0..4.
 */
function pickWeightedSourceIndex(i) {
  const bucket = (i * 17 + 11) % 100;
  if (bucket < 34) return 0; // Website Form ~34%
  if (bucket < 62) return 1; // Meta Lead Ads ~28%
  if (bucket < 80) return 2; // Google Lead Ads ~18%
  if (bucket < 92) return 3; // WhatsApp Chatbot ~12%
  return 4; // Event QR ~8%
}

/**
 * Chooses a pipeline status weighted realistically by lead age.
 * What: Older leads are more likely converted/contacted; brand-new leads are mostly `new` or `contacted`.
 * Why: Makes conversion trends, funnel charts, and Kanban columns realistic.
 * Returns: One of the lead_status enum strings.
 */
function pickStatusByAge(daysAgo, i) {
  const r = (i * 29 + 7) % 100;
  if (daysAgo <= 3) {
    if (r < 62) return 'new';
    if (r < 85) return 'contacted';
    return 'qualified';
  }
  if (daysAgo <= 30) {
    if (r < 28) return 'new';
    if (r < 54) return 'contacted';
    if (r < 74) return 'qualified';
    if (r < 92) return 'converted';
    return 'lost';
  }
  if (r < 10) return 'new';
  if (r < 30) return 'contacted';
  if (r < 48) return 'qualified';
  if (r < 82) return 'converted';
  return 'lost';
}

/**
 * Populates PostgreSQL with demo users, sources, settings, 300 leads, activities, and notes.
 * What: Executes a single atomic transaction resetting tables and inserting realistic 12-month data.
 * Why: Gives developers, reviewers, and tests a complete, visually accurate dataset immediately.
 * Returns: Promise resolving after commit.
 */
async function runSeed() {
  const passwordHash = await bcrypt.hash('Password123!', 10);

  await withTransaction(async (client) => {
    // Clear existing rows cleanly in dependency order
    await client.query(
      'TRUNCATE TABLE notifications, lead_notes, lead_activities, import_jobs, leads, sources, users RESTART IDENTITY CASCADE'
    );

    await client.query(
      `UPDATE workspace_settings
       SET workspace_name = 'EnerSpace Growth Team',
           dedup_window_days = 30,
           default_country = 'US',
           round_robin_index = 0
       WHERE id = 1`
    );

    // 1. Insert 4 team members
    const usersInput = [
      {
        name: 'Aarav Mehta',
        email: 'admin@leadpulse.io',
        role: 'admin',
        avatarUrl: 'https://api.dicebear.com/9.x/notionists/svg?seed=Aarav',
      },
      {
        name: 'Priya Sharma',
        email: 'manager@leadpulse.io',
        role: 'manager',
        avatarUrl: 'https://api.dicebear.com/9.x/notionists/svg?seed=Priya',
      },
      {
        name: 'Liam Carter',
        email: 'liam@leadpulse.io',
        role: 'agent',
        avatarUrl: 'https://api.dicebear.com/9.x/notionists/svg?seed=Liam',
      },
      {
        name: 'Maya Lin',
        email: 'maya@leadpulse.io',
        role: 'agent',
        avatarUrl: 'https://api.dicebear.com/9.x/notionists/svg?seed=Maya',
      },
    ];

    const insertedUsers = [];
    for (const u of usersInput) {
      const res = await client.query(
        `INSERT INTO users (name, email, password_hash, role, avatar_url, is_active)
         VALUES ($1, $2, $3, $4, $5, true)
         RETURNING id, name, email, role`,
        [u.name, u.email, passwordHash, u.role, u.avatarUrl]
      );
      insertedUsers.push(res.rows[0]);
    }

    const agents = insertedUsers.filter((u) => u.role === 'agent' || u.role === 'manager');

    // 2. Insert 5 lead channels / sources
    const sourcesInput = [
      {
        key: 'website-form',
        name: 'Website Form',
        type: 'form',
        rawKey: 'lp_demo_website_key_001',
        mapping: { name: 'full_name', email: 'email', phone: 'phone', message: 'message' },
      },
      {
        key: 'meta-lead-ads',
        name: 'Meta Ads',
        type: 'meta',
        rawKey: 'lp_demo_meta_key_002',
        mapping: { adapter: 'meta' },
      },
      {
        key: 'google-lead-ads',
        name: 'Google Ads',
        type: 'google',
        rawKey: 'lp_demo_google_key_003',
        mapping: { adapter: 'google' },
      },
      {
        key: 'whatsapp-bot',
        name: 'Chatbot & WhatsApp',
        type: 'whatsapp',
        rawKey: 'lp_demo_whatsapp_key_004',
        mapping: { adapter: 'chatbot' },
      },
      {
        key: 'landing-qr',
        name: 'QR & Events',
        type: 'qr',
        rawKey: 'lp_demo_qr_key_005',
        mapping: { adapter: 'qr' },
      },
    ];

    const insertedSources = [];
    for (const s of sourcesInput) {
      const res = await client.query(
        `INSERT INTO sources (key, name, type, api_key_hash, api_key_prefix, field_mapping, is_active)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, true)
         RETURNING id, key, name, type`,
        [s.key, s.name, s.type, hashApiKey(s.rawKey), s.rawKey.slice(0, 14), JSON.stringify(s.mapping)]
      );
      insertedSources.push(res.rows[0]);
    }

    // 3. Insert 300 realistic leads across the past 12 months (including today)
    const now = Date.now();
    const totalLeads = 300;

    for (let i = 0; i < totalLeads; i += 1) {
      const firstName = pick(FIRST_NAMES, i * 3 + 1);
      const lastName = pick(LAST_NAMES, i * 5 + 2);
      const fullName = `${firstName} ${lastName}`;
      const email = `${firstName.toLowerCase()}.${lastName.toLowerCase()}${i + 1}@example.com`;

      // Valid US-style E.164 phone numbers (+1 415 555 xxxx / +1 650 555 xxxx)
      const areaCode = i % 2 === 0 ? '415' : '650';
      const lineNum = String(1000 + ((i * 37) % 8999)).padStart(4, '0');
      const phoneE164 = `+1${areaCode}555${lineNum}`;

      const sourceIdx = pickWeightedSourceIndex(i);
      const source = insertedSources[sourceIdx];
      const campaign = CAMPAIGNS[sourceIdx];
      const assignee = agents[i % agents.length];

      // Spread leads across 360 days, with ~12 leads in the last 24 hours so "New Today" is meaningful
      let daysAgo;
      if (i < 12) {
        daysAgo = 0;
      } else if (i < 42) {
        daysAgo = (i % 7) + 1;
      } else if (i < 110) {
        daysAgo = (i % 30) + 1;
      } else {
        daysAgo = Math.floor(((i - 110) / (totalLeads - 110)) * 330) + 30;
      }

      const hoursOffset = (i * 7) % 18;
      const submittedAt = new Date(now - daysAgo * 86_400_000 - hoursOffset * 3_600_000);
      const status = pickStatusByAge(daysAgo, i);
      const message = pick(INQUIRIES, i);
      const mergedCount = i % 19 === 0 ? 1 : 0;

      const rawPayload = {
        full_name: fullName,
        email,
        phone: phoneE164,
        message,
        source_key: source.key,
        campaign: campaign.name,
      };

      const leadRes = await client.query(
        `INSERT INTO leads (
           full_name, email, email_normalized, phone_raw, phone_e164,
           message, source_id, campaign, utm_source, utm_medium, utm_campaign,
           status, assigned_to, raw_payload, submitted_at, created_at, updated_at, merged_count
         )
         VALUES (
           $1, $2, $3, $4, $5,
           $6, $7, $8, $9, $10, $11,
           $12, $13, $14::jsonb, $15, $15, $15, $16
         )
         RETURNING id`,
        [
          fullName,
          email,
          email.toLowerCase(),
          phoneE164,
          phoneE164,
          message,
          source.id,
          campaign.name,
          campaign.utmSource,
          campaign.utmMedium,
          campaign.utmCampaign,
          status,
          assignee.id,
          JSON.stringify(rawPayload),
          submittedAt.toISOString(),
          mergedCount,
        ]
      );

      const leadId = leadRes.rows[0].id;

      // Record initial creation activity
      await client.query(
        `INSERT INTO lead_activities (lead_id, type, meta, actor_id, created_at)
         VALUES ($1, 'created', $2::jsonb, $3, $4)`,
        [
          leadId,
          JSON.stringify({ source_key: source.key, channel: source.name }),
          assignee.id,
          submittedAt.toISOString(),
        ]
      );

      if (mergedCount > 0) {
        await client.query(
          `INSERT INTO lead_activities (lead_id, type, meta, actor_id, created_at)
           VALUES ($1, 'merged', $2::jsonb, NULL, $3)`,
          [
            leadId,
            JSON.stringify({ matched_on: 'email_normalized', source_key: 'website-form' }),
            new Date(submittedAt.getTime() + 1_800_000).toISOString(),
          ]
        );
      }

      if (status !== 'new') {
        await client.query(
          `INSERT INTO lead_activities (lead_id, type, meta, actor_id, created_at)
           VALUES ($1, 'status_changed', $2::jsonb, $3, $4)`,
          [
            leadId,
            JSON.stringify({ from: 'new', to: status }),
            assignee.id,
            new Date(submittedAt.getTime() + 3_600_000).toISOString(),
          ]
        );
      }

      // Add a sample note on ~1 out of 4 leads
      if (i % 4 === 0) {
        await client.query(
          `INSERT INTO lead_notes (lead_id, author_id, body, created_at)
           VALUES ($1, $2, $3, $4)`,
          [
            leadId,
            assignee.id,
            pick(NOTES_SAMPLES, i),
            new Date(submittedAt.getTime() + 7_200_000).toISOString(),
          ]
        );
      }

      // Seed initial notifications for recent leads so the Notifications page is populated
      if (i < 8) {
        await client.query(
          `INSERT INTO notifications (user_id, type, title, body, lead_id, is_read, created_at)
           VALUES ($1, 'lead_assigned', $2, $3, $4, $5, $6)`,
          [
            assignee.id,
            `New lead assigned: ${fullName}`,
            `Captured via ${source.name}.`,
            leadId,
            i >= 4,
            submittedAt.toISOString(),
          ]
        );
      }
    }

    // Seed one unread welcome/summary notification for Admin
    await client.query(
      `INSERT INTO notifications (user_id, type, title, body, is_read)
       VALUES ($1, 'import_completed', 'Workspace demo dataset loaded', '300 multi-channel leads across 5 sources are ready to inspect.', false)`,
      [insertedUsers[0].id]
    );

    console.log('Seeded 4 users, 5 sources, and 300 leads successfully.');
    console.log('Demo login: admin@leadpulse.io / Password123!');
  });
}

runSeed()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });
