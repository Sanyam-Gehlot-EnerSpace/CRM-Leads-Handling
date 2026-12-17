/**
 * FILE: server/src/realtime/sseHub.js
 * PURPOSE (plain English): Keeps live browser connections open and pushes instant lead and notification updates to authorized users without refreshing the page.
 * TECHNICAL NOTES: Subscribes to `leadEventBus`, filters lead events by role ownership (`assigned_to === client.userId` for Sales Staff), and supports user-targeted `notification.created` SSE frames.
 */

import crypto from 'node:crypto';
import { SSE_HEARTBEAT_MS } from '../config/constants.js';
import { PERMISSIONS, hasPermission } from '../config/permissions.js';
import { leadEventBus } from '../services/leadProcessingService.js';

const clients = new Map();

/**
 * Formats and writes a single Server-Sent Event frame to an HTTP response stream.
 * What: Serializes event name and JSON data according to the SSE text protocol.
 * Why: Browser EventSource listens for named `event:` frames (`lead.created`, `notification.created`, etc.).
 * Returns: void.
 */
function sendSseEvent(res, eventName, data) {
  res.write(`event: ${eventName}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

/**
 * Checks whether an SSE client is authorized to receive a lead event.
 * What: Grants all lead events to Admin/Manager (`leads:read_all`); restricts Sales Staff to leads assigned to them.
 * Why: Prevents leaking other reps' lead PII over the real-time SSE stream.
 * Returns: Boolean.
 */
function canClientReceiveLead(client, payload) {
  if (hasPermission(client.role, PERMISSIONS.LEADS_READ_ALL)) {
    return true;
  }
  const assignedTo = payload?.lead?.assigned_to ?? payload?.assigned_to;
  return assignedTo === client.userId || payload?.previousAssignee === client.userId;
}

/**
 * Broadcasts a lead event to authorized connected dashboard clients.
 * What: Iterates over active streams, checks RBAC scope, and writes the event frame safely.
 * Why: Powers live KPI refreshes, toast alerts, and Kanban/table synchronization per role.
 * Returns: Number of clients notified.
 */
export function broadcastLeadEvent(eventName, payload) {
  let sent = 0;
  for (const [clientId, client] of clients.entries()) {
    if (!canClientReceiveLead(client, payload)) {
      continue;
    }
    try {
      sendSseEvent(client.res, eventName, payload);
      sent += 1;
    } catch {
      clearInterval(client.heartbeat);
      clients.delete(clientId);
    }
  }
  return sent;
}

/**
 * Sends a notification event strictly to the owning user's open SSE connections.
 * What: Delivers `notification.created` only to clients whose `userId` matches `targetUserId`.
 * Why: Updates the bell badge and Notifications page live in real time without exposing private alerts.
 * Returns: Number of user connections notified.
 */
export function sendUserSseEvent(targetUserId, eventName, payload) {
  if (!targetUserId) return 0;
  let sent = 0;
  for (const [clientId, client] of clients.entries()) {
    if (client.userId !== targetUserId) continue;
    try {
      sendSseEvent(client.res, eventName, payload);
      sent += 1;
    } catch {
      clearInterval(client.heartbeat);
      clients.delete(clientId);
    }
  }
  return sent;
}

// Subscribe once to the shared lead processing event bus
leadEventBus.on('lead.created', (payload) => broadcastLeadEvent('lead.created', payload));
leadEventBus.on('lead.merged', (payload) => broadcastLeadEvent('lead.merged', payload));
leadEventBus.on('lead.updated', (payload) => broadcastLeadEvent('lead.updated', payload));
leadEventBus.on('lead.deleted', (payload) => broadcastLeadEvent('lead.deleted', payload));

/**
 * Express route handler for GET /api/stream.
 * What: Upgrades the HTTP response to an SSE stream, registers user metadata, and maintains a 25s heartbeat.
 * Why: Streams realtime lead & notification events without WebSocket infrastructure complexity.
 * Returns: Keeps response open until client disconnects.
 */
export function sseStreamHandler(req, res) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');

  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  const clientId = crypto.randomUUID();
  sendSseEvent(res, 'connected', { clientId, userId: req.user?.id || null });

  const heartbeat = setInterval(() => {
    try {
      res.write(`: heartbeat ${Date.now()}\n\n`);
    } catch {
      clearInterval(heartbeat);
      clients.delete(clientId);
    }
  }, SSE_HEARTBEAT_MS);

  clients.set(clientId, {
    res,
    heartbeat,
    userId: req.user?.id || null,
    role: req.user?.role || null,
  });

  req.on('close', () => {
    clearInterval(heartbeat);
    clients.delete(clientId);
  });
}

/**
 * Returns the count of currently connected SSE subscribers (useful for diagnostics/tests).
 * What: Reads `clients.size`.
 * Why: Allows monitoring and test assertions on connection cleanup.
 * Returns: Integer count.
 */
export function getConnectedClientCount() {
  return clients.size;
}
