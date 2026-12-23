/**
 * src/services/sseManager.js
 *
 * Manages Server-Sent Events (SSE) connections.
 * Tracks connected clients and broadcasts events to all of them.
 */

'use strict';

const logger = require('../logger');

/** @type {Map<string, import('express').Response>} */
const clients = new Map();

/**
 * Register a new SSE client connection.
 *
 * @param {string} clientId - Unique identifier for this connection
 * @param {import('express').Response} res - Express response object
 */
function addClient(clientId, res) {
  clients.set(clientId, res);
  logger.info('SSE client connected', { clientId, totalClients: clients.size });
}

/**
 * Remove a client (called on connection close / error).
 *
 * @param {string} clientId
 */
function removeClient(clientId) {
  clients.delete(clientId);
  logger.info('SSE client disconnected', { clientId, totalClients: clients.size });
}

/**
 * Broadcast a structured event to every connected SSE client.
 *
 * @param {string} eventType - SSE event name
 * @param {object} data      - Payload (will be JSON-serialised)
 */
function broadcast(eventType, data) {
  if (clients.size === 0) return;

  const payload = `event: ${eventType}\ndata: ${JSON.stringify(data)}\n\n`;
  let dropped = 0;

  for (const [clientId, res] of clients.entries()) {
    try {
      res.write(payload);
    } catch (err) {
      logger.warn('SSE write failed — removing client', { clientId, error: err.message });
      clients.delete(clientId);
      dropped += 1;
    }
  }

  if (dropped > 0) {
    logger.info('SSE broadcast complete', {
      eventType,
      delivered: clients.size,
      dropped,
    });
  }
}

/**
 * Return the current number of connected SSE clients.
 */
function clientCount() {
  return clients.size;
}

module.exports = { addClient, removeClient, broadcast, clientCount };
