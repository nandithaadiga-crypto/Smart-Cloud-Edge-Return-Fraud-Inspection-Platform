/**
 * src/services/subscriber.js
 *
 * Redis Pub/Sub subscriber.
 *
 * Subscribes to:
 *   - audit:events        — general platform events
 *   - audit:vision_events — vision analysis results from the vision-service
 *
 * On each message:
 *   1. Parse JSON payload
 *   2. Enrich with receivedAt timestamp and event source channel
 *   3. Push to in-memory circular buffer (capped at MAX_BUFFER_SIZE)
 *   4. Broadcast to all SSE clients via sseManager
 *   5. Log with Winston
 */

'use strict';

const { createClient } = require('redis');
const { v4: uuidv4 } = require('uuid');
const logger = require('../logger');
const sseManager = require('./sseManager');

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
const CHANNELS = ['audit:events', 'audit:vision_events'];
const MAX_BUFFER_SIZE = 1000;

/** @type {object[]} Circular in-memory event buffer */
const eventBuffer = [];

/** @type {import('redis').RedisClientType | null} */
let subscriberClient = null;

// ---------------------------------------------------------------------------
// Buffer helpers
// ---------------------------------------------------------------------------

/**
 * Push an event into the circular buffer.
 * When the buffer is full, remove the oldest entry.
 *
 * @param {object} event
 */
function pushToBuffer(event) {
  if (eventBuffer.length >= MAX_BUFFER_SIZE) {
    eventBuffer.shift(); // drop oldest
  }
  eventBuffer.push(event);
}

/**
 * Return a shallow copy of the buffer in reverse-chronological order.
 *
 * @param {number} [limit=100]
 * @returns {object[]}
 */
function getRecentEvents(limit = 100) {
  return eventBuffer.slice(-limit).reverse();
}

/**
 * Return aggregate statistics over all buffered events.
 *
 * @returns {object}
 */
function getStats() {
  const totalInspections = eventBuffer.length;
  let fraudDetected = 0;
  let confidenceSum = 0;
  let confidenceCount = 0;
  const byVerdict = {};
  const byCategory = {};

  for (const event of eventBuffer) {
    // Count fraud detections
    if (event.verdict === 'SUSPECTED_FRAUD') fraudDetected += 1;

    // Accumulate confidence (similarity score used as proxy)
    if (typeof event.similarityScore === 'number') {
      confidenceSum += event.similarityScore;
      confidenceCount += 1;
    }

    // Group by verdict
    if (event.verdict) {
      byVerdict[event.verdict] = (byVerdict[event.verdict] || 0) + 1;
    }

    // Group by channel (category)
    const cat = event._channel || 'unknown';
    byCategory[cat] = (byCategory[cat] || 0) + 1;
  }

  return {
    totalInspections,
    fraudDetected,
    avgConfidence: confidenceCount > 0
      ? Math.round((confidenceSum / confidenceCount) * 10000) / 10000
      : 0,
    byVerdict,
    byCategory,
  };
}

// ---------------------------------------------------------------------------
// Message handler
// ---------------------------------------------------------------------------

/**
 * Handle an incoming Redis Pub/Sub message.
 *
 * @param {string} rawMessage - Raw string from Redis
 * @param {string} channel    - Channel on which the message arrived
 */
function handleMessage(rawMessage, channel) {
  let payload;
  try {
    payload = JSON.parse(rawMessage);
  } catch (err) {
    logger.warn('subscriber: invalid JSON received', { channel, error: err.message });
    return;
  }

  const enriched = {
    _id: uuidv4(),
    _channel: channel,
    _receivedAt: new Date().toISOString(),
    ...payload,
  };

  pushToBuffer(enriched);

  // Determine SSE event type based on channel
  const eventType = channel === 'audit:vision_events' ? 'vision_analysis' : 'audit_event';
  sseManager.broadcast(eventType, enriched);

  logger.info('subscriber: event received', {
    channel,
    eventId: enriched._id,
    analysisId: enriched.analysisId,
    verdict: enriched.verdict,
  });
}

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------

/**
 * Connect to Redis and subscribe to audit channels.
 * Returns when the subscription is active.
 */
async function startSubscriber() {
  subscriberClient = createClient({ url: REDIS_URL });

  subscriberClient.on('error', (err) => {
    logger.error('Redis subscriber error', { error: err.message });
  });

  subscriberClient.on('reconnecting', () => {
    logger.warn('Redis subscriber reconnecting …');
  });

  await subscriberClient.connect();
  logger.info('Redis subscriber connected', { url: REDIS_URL });

  for (const channel of CHANNELS) {
    await subscriberClient.subscribe(channel, (message) => {
      handleMessage(message, channel);
    });
    logger.info(`Subscribed to channel: ${channel}`);
  }
}

/**
 * Gracefully disconnect the subscriber client.
 */
async function stopSubscriber() {
  if (subscriberClient) {
    await subscriberClient.quit();
    subscriberClient = null;
    logger.info('Redis subscriber disconnected');
  }
}

module.exports = {
  startSubscriber,
  stopSubscriber,
  getRecentEvents,
  getStats,
  eventBuffer, // exported for direct length checks
};
