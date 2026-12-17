/**
 * FILE: server/src/realtime/sseHub.js
 * PURPOSE (plain English): Keeps live browser connections open and pushes instant updates whenever a lead is created, merged, or updated — so dashboards update without refreshing.
 * TECHNICAL NOTES: Subscribes to `leadEventBus` and broadcasts Server-Sent Events (SSE) frames with periodic heartbeats and automatic disconnect cleanup.
 */

import crypto from 'node:crypto';
import { SSE_HEARTBEAT_MS } from '../config/constants.js';
import { leadEventBus } from '../services/leadProcessingService.js';

const clients = new Map();

/**
 * Formats and writes a single Server-Sent Event frame to an HTTP response stream.
 * What: Serializes event name and JSON data according to the SSE text protocol.
 * Why: Browser EventSource listens for named `event:` frames (`lead.created`, `lead.merged`, `lead.updated`).
 * Returns: void.
 */
function sendSseEvent(res, eventName, data) {
  res.write(`event: ${eventName}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

/**
 * Broadcasts an event to every currently connected dashboard client.
 * What: Iterates over active response streams and writes the event frame safely.
 * Why: Powers live KPI refreshes, toast alerts, and Kanban/table synchronization.
 * Returns: Number of clients notified.
 */
export function broadcastLeadEvent(eventName, payload) {
  let sent = 0;
  for (const [clientId, client] of clients.entries()) {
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

/**
 * Express route handler for GET /api/stream.
 * What: Upgrades the HTTP response to an SSE stream, registers the client, and maintains a 25s heartbeat.
 * Why: Streams realtime lead events without WebSocket infrastructure complexity.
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

  clients.set(clientId, { res, heartbeat });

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
