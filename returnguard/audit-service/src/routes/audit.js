/**
 * src/routes/audit.js
 *
 * Audit log REST endpoints + SSE stream.
 *
 * GET  /api/v1/audit/logs            — paginated audit log
 * GET  /api/v1/audit/logs/:auditId   — single log entry
 * GET  /api/v1/audit/stats           — aggregate statistics
 * GET  /api/v1/audit/stream          — SSE real-time stream
 * POST /api/v1/audit/logs            — manually create an audit entry
 */

'use strict';

const { Router } = require('express');
const { v4: uuidv4 } = require('uuid');
const logger = require('../logger');
const { getRecentEvents, getStats, eventBuffer } = require('../services/subscriber');
const sseManager = require('../services/sseManager');

const router = Router();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Safely parse a positive integer from a query parameter.
 *
 * @param {string|undefined} val
 * @param {number} defaultVal
 * @param {number} [max]
 * @returns {number}
 */
function parsePositiveInt(val, defaultVal, max) {
  const parsed = parseInt(val, 10);
  if (Number.isNaN(parsed) || parsed < 1) return defaultVal;
  if (max !== undefined) return Math.min(parsed, max);
  return parsed;
}

// ---------------------------------------------------------------------------
// GET /api/v1/audit/logs
// ---------------------------------------------------------------------------
router.get('/logs', (req, res) => {
  const page = parsePositiveInt(req.query.page, 1);
  const limit = parsePositiveInt(req.query.limit, 20, 100);
  const verdict = req.query.verdict; // optional filter
  const channel = req.query.channel; // optional filter

  // Start from the full buffer, newest first
  let events = getRecentEvents(eventBuffer.length);

  // Apply optional filters
  if (verdict) {
    events = events.filter((e) => e.verdict === verdict.toUpperCase());
  }
  if (channel) {
    events = events.filter((e) => e._channel === channel);
  }

  const total = events.length;
  const totalPages = Math.ceil(total / limit) || 1;
  const offset = (page - 1) * limit;
  const paginated = events.slice(offset, offset + limit);

  res.json({
    logs: paginated,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    },
  });
});

// ---------------------------------------------------------------------------
// GET /api/v1/audit/logs/:auditId
// ---------------------------------------------------------------------------
router.get('/logs/:auditId', (req, res) => {
  const { auditId } = req.params;

  const event = eventBuffer.find(
    (e) => e._id === auditId || e.analysisId === auditId,
  );

  if (!event) {
    return res.status(404).json({ error: `Audit log '${auditId}' not found` });
  }

  res.json(event);
});

// ---------------------------------------------------------------------------
// GET /api/v1/audit/stats
// ---------------------------------------------------------------------------
router.get('/stats', (_req, res) => {
  const stats = getStats();
  res.json({
    ...stats,
    generatedAt: new Date().toISOString(),
    bufferSize: eventBuffer.length,
  });
});

// ---------------------------------------------------------------------------
// GET /api/v1/audit/stream  — Server-Sent Events
// ---------------------------------------------------------------------------
router.get('/stream', (req, res) => {
  const clientId = uuidv4();

  // Set SSE headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no'); // Disable nginx buffering
  res.flushHeaders();

  // Send a "connected" handshake event
  res.write(
    `event: connected\ndata: ${JSON.stringify({
      clientId,
      message: 'Audit event stream connected',
      timestamp: new Date().toISOString(),
      activeClients: sseManager.clientCount() + 1,
    })}\n\n`,
  );

  // Register with the SSE manager
  sseManager.addClient(clientId, res);

  // Keep-alive heartbeat every 25 seconds
  const heartbeat = setInterval(() => {
    try {
      res.write(`: heartbeat ${new Date().toISOString()}\n\n`);
    } catch {
      clearInterval(heartbeat);
    }
  }, 25_000);

  // Cleanup on disconnect
  req.on('close', () => {
    clearInterval(heartbeat);
    sseManager.removeClient(clientId);
  });

  req.on('error', (err) => {
    logger.warn('SSE request error', { clientId, error: err.message });
    clearInterval(heartbeat);
    sseManager.removeClient(clientId);
  });
});

// ---------------------------------------------------------------------------
// POST /api/v1/audit/logs  — manually create an audit entry
// ---------------------------------------------------------------------------
router.post('/logs', (req, res) => {
  const body = req.body;

  if (!body || typeof body !== 'object') {
    return res.status(400).json({ error: 'Request body must be a JSON object' });
  }

  const entry = {
    _id: uuidv4(),
    _channel: 'manual',
    _receivedAt: new Date().toISOString(),
    ...body,
  };

  // Push directly into the shared buffer
  if (eventBuffer.length >= 1000) {
    eventBuffer.shift();
  }
  eventBuffer.push(entry);

  // Broadcast to SSE clients
  sseManager.broadcast('audit_event', entry);

  logger.info('audit.manual_entry_created', { id: entry._id });

  res.status(201).json(entry);
});

module.exports = router;
