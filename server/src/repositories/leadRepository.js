/**
 * FILE: server/src/repositories/leadRepository.js
 * PURPOSE (plain English): Holds all SQL queries for saving, deduplicating, merging, and logging audit history for leads in PostgreSQL.
 * TECHNICAL NOTES: Uses parameterized queries and row locks (`FOR UPDATE`) during deduplication merges inside transactions.
 */

import { query } from '../db/pool.js';

/**
 * Looks for an existing lead matching normalized email OR E.164 phone within the dedup window.
 * What: Checks `leads` inside the configured `windowDays` lookback and locks the newest match.
 * Why: Prevents creating duplicate lead rows when the same person submits via two channels.
 * Returns: Matching lead row (with `matched_on` indicator) or null.
 */
export async function findDuplicateLead(client, { emailNormalized, phoneE164, windowDays }) {
  if (!emailNormalized && !phoneE164) return null;

  const conditions = [];
  const params = [windowDays];
  let idx = 2;

  if (emailNormalized) {
    conditions.push(`email_normalized = $${idx++}`);
    params.push(emailNormalized);
  }
  if (phoneE164) {
    conditions.push(`phone_e164 = $${idx++}`);
    params.push(phoneE164);
  }

  const res = await client.query(
    `SELECT *
     FROM leads
     WHERE is_archived = false
       AND created_at >= NOW() - ($1 * INTERVAL '1 day')
       AND (${conditions.join(' OR ')})
     ORDER BY created_at DESC
     LIMIT 1
     FOR UPDATE`,
    params
  );

  if (res.rowCount === 0) return null;
  const row = res.rows[0];
  const matchedOn =
    emailNormalized && row.email_normalized === emailNormalized ? 'email_normalized' : 'phone_e164';
  return { lead: row, matchedOn };
}

/**
 * Inserts a brand-new normalized lead row inside an active transaction.
 * What: Writes all contact, attribution, status, assignee, and raw_payload columns.
 * Why: Single authoritative insert query for webhooks, forms, and bulk imports.
 * Returns: Newly inserted lead row.
 */
export async function insertLead(client, data) {
  const res = await client.query(
    `INSERT INTO leads (
       full_name, email, email_normalized, phone_raw, phone_e164,
       message, source_id, campaign, utm_source, utm_medium, utm_campaign,
       utm_term, utm_content, status, assigned_to, raw_payload, submitted_at, sla_due_at
     )
     VALUES (
       $1, $2, $3, $4, $5,
       $6, $7, $8, $9, $10, $11,
       $12, $13, 'new', $14, $15::jsonb, $16, $17
     )
     RETURNING *`,
    [
      data.fullName,
      data.email,
      data.emailNormalized,
      data.phoneRaw,
      data.phoneE164,
      data.message,
      data.sourceId,
      data.campaign,
      data.utmSource,
      data.utmMedium,
      data.utmCampaign,
      data.utmTerm,
      data.utmContent,
      data.assignedTo,
      JSON.stringify(data.rawPayload || {}),
      data.submittedAt,
      data.slaDueAt || null,
    ]
  );
  return res.rows[0];
}

/**
 * Conservatively merges incoming lead details into an existing lead and increments `merged_count`.
 * What: Fills missing contact/UTM fields, appends new inquiry messages if distinct, and bumps merge count.
 * Why: Preserves verified existing data while capturing new touchpoints from follow-up submissions.
 * Returns: Updated lead row.
 */
export async function mergeIntoLead(client, existing, incoming) {
  const mergedName = existing.full_name || incoming.fullName;
  const mergedEmail = existing.email || incoming.email;
  const mergedEmailNorm = existing.email_normalized || incoming.emailNormalized;
  const mergedPhoneRaw = existing.phone_raw || incoming.phoneRaw;
  const mergedPhoneE164 = existing.phone_e164 || incoming.phoneE164;

  let mergedMessage = existing.message;
  if (incoming.message) {
    if (!existing.message) {
      mergedMessage = incoming.message;
    } else if (!existing.message.includes(incoming.message)) {
      mergedMessage = `${existing.message}\n---\n[Follow-up]: ${incoming.message}`;
    }
  }

  const res = await client.query(
    `UPDATE leads
     SET full_name = $1,
         email = $2,
         email_normalized = $3,
         phone_raw = $4,
         phone_e164 = $5,
         message = $6,
         campaign = COALESCE(campaign, $7),
         utm_source = COALESCE(utm_source, $8),
         utm_medium = COALESCE(utm_medium, $9),
         utm_campaign = COALESCE(utm_campaign, $10),
         utm_term = COALESCE(utm_term, $11),
         utm_content = COALESCE(utm_content, $12),
         merged_count = merged_count + 1
     WHERE id = $13
     RETURNING *`,
    [
      mergedName,
      mergedEmail,
      mergedEmailNorm,
      mergedPhoneRaw,
      mergedPhoneE164,
      mergedMessage,
      incoming.campaign,
      incoming.utmSource,
      incoming.utmMedium,
      incoming.utmCampaign,
      incoming.utmTerm,
      incoming.utmContent,
      existing.id,
    ]
  );
  return res.rows[0];
}

/**
 * Writes an audit trail entry to `lead_activities`.
 * What: Records events like `created`, `merged`, `status_changed`, `assigned`, or `note_added`.
 * Why: Gives sales teams full visibility into how a lead entered and evolved over time.
 * Returns: Inserted activity row.
 */
export async function insertLeadActivity(client, { leadId, type, meta = {}, actorId = null }) {
  const exec = client ? client.query.bind(client) : query;
  const res = await exec(
    `INSERT INTO lead_activities (lead_id, type, meta, actor_id)
     VALUES ($1, $2, $3::jsonb, $4)
     RETURNING *`,
    [leadId, type, JSON.stringify(meta), actorId]
  );
  return res.rows[0];
}

/**
 * Fetches a lead with its joined source name and assignee info.
 * What: Queries one lead by UUID with `source_name`, `source_type`, and `assignee_name`.
 * Why: Returns a complete enriched lead object for API responses and SSE broadcasts.
 * Returns: Enriched lead row or null.
 */
export async function findEnrichedLeadById(id, client = null) {
  const exec = client ? client.query.bind(client) : query;
  const res = await exec(
    `SELECT l.*,
            s.name AS source_name,
            s.key AS source_key,
            s.type AS source_type,
            COALESCE(s.sla_minutes, 15) AS source_sla_minutes,
            u.name AS assignee_name,
            u.avatar_url AS assignee_avatar,
            COALESCE(
              (SELECT json_agg(json_build_object('id', t.id, 'name', t.name, 'color', t.color) ORDER BY t.name)
               FROM lead_tags lt
               JOIN tags t ON t.id = lt.tag_id
               WHERE lt.lead_id = l.id),
              '[]'::json
            ) AS tags
     FROM leads l
     LEFT JOIN sources s ON s.id = l.source_id
     LEFT JOIN users u ON u.id = l.assigned_to
     WHERE l.id = $1
     LIMIT 1`,
    [id]
  );
  return res.rows[0] || null;
}

/**
 * Builds parameterized WHERE conditions and bind values from lead filter options.
 * What: Converts `q`, `source`, `status`, `assignee`, `from`, and `to` into safe SQL predicates.
 * Why: Shared by both `listLeads` (paginated) and `exportLeads` (CSV) so exported rows always match table filters.
 * Returns: `{ whereSql, params }`.
 */
function buildLeadFilters(filters = {}) {
  const conditions = ['l.is_archived = false'];
  const params = [];
  let idx = 1;

  if (filters.q) {
    const pattern = `%${filters.q}%`;
    conditions.push(
      `(l.full_name ILIKE $${idx} OR l.email ILIKE $${idx} OR l.phone_e164 ILIKE $${idx} OR l.message ILIKE $${idx})`
    );
    params.push(pattern);
    idx += 1;
  }

  if (filters.source) {
    // Allow filtering by UUID or source key slug
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      filters.source
    );
    if (isUuid) {
      conditions.push(`l.source_id = $${idx++}`);
      params.push(filters.source);
    } else {
      conditions.push(`s.key = $${idx++}`);
      params.push(filters.source);
    }
  }

  if (filters.status) {
    conditions.push(`l.status = $${idx++}`);
    params.push(filters.status);
  }

  if (filters.temperature) {
    conditions.push(`l.temperature = $${idx++}`);
    params.push(filters.temperature);
  }

  if (filters.tag) {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      filters.tag
    );
    if (isUuid) {
      conditions.push(`EXISTS (SELECT 1 FROM lead_tags lt WHERE lt.lead_id = l.id AND lt.tag_id = $${idx++})`);
    } else {
      conditions.push(
        `EXISTS (SELECT 1 FROM lead_tags lt JOIN tags t ON t.id = lt.tag_id WHERE lt.lead_id = l.id AND LOWER(t.name) = LOWER($${idx++}))`
      );
    }
    params.push(filters.tag);
  }

  if (filters.assignee) {
    if (filters.assignee === 'unassigned') {
      conditions.push('l.assigned_to IS NULL');
    } else {
      conditions.push(`l.assigned_to = $${idx++}`);
      params.push(filters.assignee);
    }
  }

  if (filters.from) {
    conditions.push(`l.created_at >= $${idx++}::timestamptz`);
    params.push(filters.from);
  }

  if (filters.to) {
    conditions.push(`l.created_at <= $${idx++}::timestamptz`);
    params.push(filters.to);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  return { whereSql, params };
}

/**
 * Maps sort option keys to safe SQL ORDER BY clauses.
 * What: Resolves an allowlisted sort string into a column expression.
 * Why: Prevents SQL injection while supporting column header sorting.
 * Returns: SQL ORDER BY fragment.
 */
function resolveLeadSort(sort) {
  switch (sort) {
    case 'oldest':
      return 'l.created_at ASC';
    case 'name_asc':
      return 'LOWER(l.full_name) ASC, l.created_at DESC';
    case 'name_desc':
      return 'LOWER(l.full_name) DESC, l.created_at DESC';
    case 'updated':
      return 'l.updated_at DESC';
    case 'score_desc':
      return 'l.score DESC, l.created_at DESC';
    case 'sla_due':
      return 'l.sla_due_at ASC NULLS LAST, l.created_at DESC';
    case 'newest':
    default:
      return 'l.created_at DESC';
  }
}

/**
 * Lists paginated, filtered, and sorted leads with total count.
 * What: Queries leads joined with source and assignee names, plus total matching count.
 * Why: Powers the Leads table, Kanban board, search, and filters.
 * Returns: `{ leads, total }`.
 */
export async function listLeads(filters = {}) {
  const page = Number(filters.page || 1);
  const limit = Number(filters.limit || 20);
  const offset = (page - 1) * limit;

  const { whereSql, params } = buildLeadFilters(filters);
  const orderSql = resolveLeadSort(filters.sort);

  const countRes = await query(
    `SELECT COUNT(*)::int AS total
     FROM leads l
     LEFT JOIN sources s ON s.id = l.source_id
     ${whereSql}`,
    params
  );

  const listParams = [...params, limit, offset];
  const rowsRes = await query(
    `SELECT l.*,
            s.name AS source_name,
            s.key AS source_key,
            s.type AS source_type,
            COALESCE(s.sla_minutes, 15) AS source_sla_minutes,
            u.name AS assignee_name,
            u.avatar_url AS assignee_avatar,
            COALESCE(
              (SELECT json_agg(json_build_object('id', t.id, 'name', t.name, 'color', t.color) ORDER BY t.name)
               FROM lead_tags lt
               JOIN tags t ON t.id = lt.tag_id
               WHERE lt.lead_id = l.id),
              '[]'::json
            ) AS tags
     FROM leads l
     LEFT JOIN sources s ON s.id = l.source_id
     LEFT JOIN users u ON u.id = l.assigned_to
     ${whereSql}
     ORDER BY ${orderSql}
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    listParams
  );

  return {
    leads: rowsRes.rows,
    total: countRes.rows[0]?.total || 0,
  };
}

/**
 * Fetches all matching leads (up to 10,000) for CSV export using active filters.
 * What: Runs the filtered lead query without pagination.
 * Why: Exports the exact filtered dataset the user is viewing.
 * Returns: Array of enriched lead rows.
 */
export async function exportLeadsList(filters = {}) {
  const { whereSql, params } = buildLeadFilters(filters);
  const orderSql = resolveLeadSort(filters.sort);

  const res = await query(
    `SELECT l.id, l.full_name, l.email, l.phone_e164, l.status, l.message,
            s.name AS source_name, l.campaign, l.utm_source, l.utm_medium, l.utm_campaign,
            u.name AS assignee_name, l.merged_count, l.submitted_at, l.created_at
     FROM leads l
     LEFT JOIN sources s ON s.id = l.source_id
     LEFT JOIN users u ON u.id = l.assigned_to
     ${whereSql}
     ORDER BY ${orderSql}
     LIMIT 10000`,
    params
  );
  return res.rows;
}

/**
 * Fetches notes and activity timeline for a single lead.
 * What: Queries `lead_notes` and `lead_activities` joined with author/actor names.
 * Why: Populates the Lead Detail Drawer timeline and conversation history.
 * Returns: `{ notes, activities }`.
 */
export async function getLeadHistory(leadId) {
  const [notesRes, activitiesRes] = await Promise.all([
    query(
      `SELECT n.id, n.lead_id, n.body, n.created_at,
              n.author_id, u.name AS author_name, u.avatar_url AS author_avatar
       FROM lead_notes n
       LEFT JOIN users u ON u.id = n.author_id
       WHERE n.lead_id = $1
       ORDER BY n.created_at DESC`,
      [leadId]
    ),
    query(
      `SELECT a.id, a.lead_id, a.type, a.meta, a.created_at,
              a.actor_id, u.name AS actor_name
       FROM lead_activities a
       LEFT JOIN users u ON u.id = a.actor_id
       WHERE a.lead_id = $1
       ORDER BY a.created_at DESC`,
      [leadId]
    ),
  ]);

  return {
    notes: notesRes.rows,
    activities: activitiesRes.rows,
  };
}

/**
 * Updates mutable lead columns inside a transaction.
 * What: Applies partial updates (`status`, `assigned_to`, `full_name`, `email`, `email_normalized`, `phone_raw`, `phone_e164`, `message`, `campaign`).
 * Why: Powers Kanban drag-and-drop, assignee changes, and inline lead editing.
 * Returns: Updated raw lead row or null.
 */
export async function updateLeadFields(client, id, patch) {
  const sets = [];
  const params = [];
  let idx = 1;

  const columnMap = {
    status: 'status',
    assigned_to: 'assigned_to',
    full_name: 'full_name',
    email: 'email',
    email_normalized: 'email_normalized',
    phone_raw: 'phone_raw',
    phone_e164: 'phone_e164',
    message: 'message',
    campaign: 'campaign',
    follow_up_at: 'follow_up_at',
    first_contacted_at: 'first_contacted_at',
    sla_breached: 'sla_breached',
  };

  for (const [key, col] of Object.entries(columnMap)) {
    if (patch[key] !== undefined) {
      sets.push(`${col} = $${idx++}`);
      params.push(patch[key]);
    }
  }

  if (sets.length === 0) return null;

  params.push(id);
  const res = await client.query(
    `UPDATE leads
     SET ${sets.join(', ')}
     WHERE id = $${idx}
     RETURNING *`,
    params
  );
  return res.rows[0] || null;
}

/**
 * Inserts a team note on a lead inside an active transaction.
 * What: Writes a row to `lead_notes` and joins author details.
 * Why: Lets reps collaborate and record call/demo notes directly on each lead.
 * Returns: Enriched note object.
 */
export async function insertLeadNote(client, { leadId, authorId, body }) {
  const res = await client.query(
    `INSERT INTO lead_notes (lead_id, author_id, body)
     VALUES ($1, $2, $3)
     RETURNING id, lead_id, author_id, body, created_at`,
    [leadId, authorId, body]
  );
  const note = res.rows[0];
  const userRes = await client.query(
    `SELECT name AS author_name, avatar_url AS author_avatar FROM users WHERE id = $1`,
    [authorId]
  );
  return {
    ...note,
    author_name: userRes.rows[0]?.author_name || 'Team Member',
    author_avatar: userRes.rows[0]?.author_avatar || null,
  };
}

/**
 * Deletes a lead record by UUID inside a transaction (cascades to notes & activities).
 * What: Removes a lead from `leads` table and returns deleted ID.
 * Why: Supports Admin/Manager lead deletion while PostgreSQL ON DELETE CASCADE cleans child rows.
 * Returns: Deleted row `{ id, full_name }` or null.
 */
export async function deleteLeadRow(client, id) {
  const res = await client.query(
    `DELETE FROM leads
     WHERE id = $1
     RETURNING id, full_name, assigned_to`,
    [id]
  );
  return res.rows[0] || null;
}

/**
 * Lists paginated workspace audit log entries from `lead_activities` (Admin only).
 * What: Joins `lead_activities` with lead name, actor name/role, and source name.
 * Why: Gives Admins a centralized audit trail across lead captures, merges, reassignments, and stage moves.
 * Returns: `{ logs, total }`.
 */
export async function listAuditLogs({
  page = 1,
  limit = 30,
  type = '',
  actorId = '',
  from = '',
  to = '',
} = {}) {
  const offset = (page - 1) * limit;
  const conditions = [];
  const params = [];
  let idx = 1;

  if (type) {
    conditions.push(`a.type = $${idx++}`);
    params.push(type);
  }
  if (actorId) {
    conditions.push(`a.actor_id = $${idx++}`);
    params.push(actorId);
  }
  if (from) {
    conditions.push(`a.created_at >= $${idx++}::timestamptz`);
    params.push(`${from}T00:00:00.000Z`);
  }
  if (to) {
    conditions.push(`a.created_at <= $${idx++}::timestamptz`);
    params.push(`${to}T23:59:59.999Z`);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countRes = await query(
    `SELECT COUNT(*)::int AS total FROM lead_activities a ${whereSql}`,
    params
  );

  const listParams = [...params, limit, offset];
  const rowsRes = await query(
    `SELECT a.id, a.lead_id, a.type, a.meta, a.created_at,
            l.full_name AS lead_name, l.email AS lead_email,
            u.name AS actor_name, u.role AS actor_role
     FROM lead_activities a
     LEFT JOIN leads l ON l.id = a.lead_id
     LEFT JOIN users u ON u.id = a.actor_id
     ${whereSql}
     ORDER BY a.created_at DESC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    listParams
  );

  return {
    logs: rowsRes.rows,
    total: countRes.rows[0]?.total || 0,
  };
}
