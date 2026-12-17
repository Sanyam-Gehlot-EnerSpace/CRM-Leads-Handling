/**
 * FILE: server/seeds/seed.js
 * PURPOSE (plain English): Fills the database with realistic sample users, lead channels, and 300+ historical leads so the dashboard charts and workflows look alive right away.
 * TECHNICAL NOTES: Idempotent dev seeder (truncates domain tables and resets round-robin settings). Run via `npm run db:seed`.
 */

import bcrypt from 'bcrypt';
import { closePool, withTransaction } from '../src/db/pool.js';
import { computeLeadScore } from '../src/services/scoringService.js';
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
      'TRUNCATE TABLE report_schedules, webhook_logs, goals, message_templates, duplicate_dismissals, saved_views, lead_tags, tags, tasks, notifications, lead_notes, lead_activities, import_jobs, leads, sources, users RESTART IDENTITY CASCADE'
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
    const insertedLeads = [];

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
      const slaDueAt = new Date(submittedAt.getTime() + 15 * 60_000);
      const firstContactedAt =
        status !== 'new' ? new Date(submittedAt.getTime() + ((i % 20) + 3) * 60_000) : null;
      const slaBreached = !firstContactedAt && slaDueAt.getTime() < now && i % 5 === 0;
      const hasNote = i % 4 === 0;

      const scoring = computeLeadScore({
        lead: {
          email,
          phone_e164: phoneE164,
          phone_raw: phoneE164,
          message,
          utm_source: campaign.utmSource,
          utm_campaign: campaign.utmCampaign,
          status,
          merged_count: mergedCount,
          created_at: submittedAt.toISOString(),
          first_contacted_at: firstContactedAt ? firstContactedAt.toISOString() : null,
        },
        sourceType: source.type,
        slaMinutes: 15,
        notesCount: hasNote ? 1 : 0,
      });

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
           status, assigned_to, raw_payload, submitted_at, created_at, updated_at, merged_count,
           score, temperature, score_breakdown, sla_due_at, first_contacted_at, sla_breached
         )
         VALUES (
           $1, $2, $3, $4, $5,
           $6, $7, $8, $9, $10, $11,
           $12, $13, $14::jsonb, $15, $15, $15, $16,
           $17, $18, $19::jsonb, $20, $21, $22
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
          scoring.score,
          scoring.temperature,
          JSON.stringify(scoring.breakdown),
          slaDueAt.toISOString(),
          firstContactedAt ? firstContactedAt.toISOString() : null,
          slaBreached,
        ]
      );

      const leadId = leadRes.rows[0].id;
      insertedLeads.push({ id: leadId, fullName, assigneeId: assignee.id, sourceId: source.id, sourceKey: source.key });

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

    // 4. Seed Tags & Saved Views
    const tagDefs = [
      { name: 'Enterprise', color: '#3B3F9E' },
      { name: 'VIP', color: '#EF4444' },
      { name: 'Demo Requested', color: '#10B981' },
      { name: 'Fast Track', color: '#F59E0B' },
      { name: 'Partner', color: '#6366F1' },
    ];
    const tagIds = [];
    for (const td of tagDefs) {
      const tr = await client.query(
        `INSERT INTO tags (name, color, created_by) VALUES ($1, $2, $3) RETURNING id`,
        [td.name, td.color, insertedUsers[0].id]
      );
      tagIds.push(tr.rows[0].id);
    }
    for (let i = 0; i < 45 && i < insertedLeads.length; i += 1) {
      await client.query(
        `INSERT INTO lead_tags (lead_id, tag_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [insertedLeads[i].id, tagIds[i % tagIds.length]]
      );
    }

    await client.query(
      `INSERT INTO saved_views (name, owner_id, filters, sort, is_pinned, is_shared)
       VALUES
         ('Hot Leads Queue', $1, '{"temperature":"hot"}'::jsonb, 'score_desc', true, true),
         ('Urgent SLA Triage', $1, '{"status":"new"}'::jsonb, 'sla_due', true, true)`,
      [insertedUsers[0].id]
    );

    // 5. Seed Follow-up Tasks across Today, Overdue, Upcoming, Completed
    const taskOffsets = [-4, -1, 1, 2, 4, 24, 48, 72, -12, 3];
    const taskTitles = [
      'Discovery callback',
      'Send pricing proposal',
      'Schedule live demo',
      'Follow up on security review',
      'Check contract signature status',
    ];
    for (let i = 0; i < 10 && i < insertedLeads.length; i += 1) {
      const lead = insertedLeads[i];
      const offsetHours = taskOffsets[i];
      const dueAt = new Date(now + offsetHours * 3_600_000);
      const isDone = i >= 8;
      await client.query(
        `INSERT INTO tasks (lead_id, title, type, priority, status, due_at, assigned_to, created_by, completed_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          lead.id,
          `${taskTitles[i % taskTitles.length]} (${lead.fullName})`,
          i % 3 === 0 ? 'call' : i % 3 === 1 ? 'email' : 'meeting',
          i < 3 ? 'high' : 'medium',
          isDone ? 'completed' : 'pending',
          dueAt.toISOString(),
          lead.assigneeId,
          insertedUsers[0].id,
          isDone ? new Date(now - 3_600_000).toISOString() : null,
        ]
      );
    }

    // 6. Seed Message Templates
    await client.query(
      `INSERT INTO message_templates (name, channel, subject, body, created_by)
       VALUES
         ('Warm Inbound First Touch', 'email', 'Following up on your {{source}} inquiry, {{first_name}}', 'Hi {{first_name}},\n\nThanks for connecting via {{source}}! I would love to learn about your goals and share how LeadPulse helps teams close faster.\n\nBest,\n{{agent}}', $1),
         ('WhatsApp Quick Intro', 'whatsapp', NULL, 'Hi {{first_name}}! This is {{agent}} from EnerSpace following up on your {{source}} request. Have 5 mins for a quick chat today?', $1),
         ('SMS Demo Reminder', 'sms', NULL, 'Hi {{first_name}}, {{agent}} here—still interested in seeing a quick LeadPulse walkthrough this week?', $1)`,
      [insertedUsers[0].id]
    );

    // 7. Seed Current Month Goals (Team + Reps)
    const currMonth = new Date().toISOString().slice(0, 7);
    await client.query(
      `INSERT INTO goals (user_id, month_key, leads_target, conversions_target, created_by)
       VALUES (NULL, $1, 60, 15, $2)`,
      [currMonth, insertedUsers[0].id]
    );
    for (const rep of agents) {
      await client.query(
        `INSERT INTO goals (user_id, month_key, leads_target, conversions_target, created_by)
         VALUES ($1, $2, 20, 5, $3)`,
        [rep.id, currMonth, insertedUsers[0].id]
      );
    }

    // 8. Seed Sample Webhook Delivery Logs
    for (let i = 0; i < 8 && i < insertedLeads.length; i += 1) {
      const lead = insertedLeads[i];
      const isFailed = i === 7;
      await client.query(
        `INSERT INTO webhook_logs (source_id, source_key, status, http_status, payload_size, error_reason, sanitized_payload, lead_id)
         VALUES ($1, $2, $3, $4, 342, $5, $6::jsonb, $7)`,
        [
          lead.sourceId,
          lead.sourceKey,
          isFailed ? 'failed' : 'success',
          isFailed ? 400 : 201,
          isFailed ? 'Missing required phone field on legacy form' : null,
          JSON.stringify({ full_name: lead.fullName, email: `sample.${i}@example.com`, secret: '[REDACTED]' }),
          isFailed ? null : lead.id,
        ]
      );
    }

    console.log('Seeded 4 users, 5 sources, 300 leads, tags, views, tasks, templates, goals, and webhook logs.');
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
