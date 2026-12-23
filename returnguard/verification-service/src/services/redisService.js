'use strict';

require('dotenv').config();

const { createClient } = require('redis');

let client = null;
let publisher = null;
let subscriber = null;
let isConnected = false;

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

/**
 * Initialise and return the shared Redis client.
 * Safe to call multiple times — returns the same client once connected.
 */
async function getClient() {
  if (client && isConnected) return client;

  client = createClient({ url: REDIS_URL });

  client.on('error', (err) => {
    console.error(`[Redis] Client error: ${err.message}`);
    isConnected = false;
  });

  client.on('connect', () => {
    console.info('[Redis] Client connected');
    isConnected = true;
  });

  client.on('reconnecting', () => {
    console.warn('[Redis] Client reconnecting…');
    isConnected = false;
  });

  await client.connect();
  return client;
}

/**
 * Cache a value with an optional TTL (seconds).
 * @param {string} key
 * @param {any} value  — will be JSON-serialized
 * @param {number} [ttlSeconds=300]
 */
async function cacheSet(key, value, ttlSeconds = 300) {
  try {
    const c = await getClient();
    await c.set(key, JSON.stringify(value), { EX: ttlSeconds });
  } catch (err) {
    // Degraded mode: log and continue without caching
    console.error(`[Redis] cacheSet error for key "${key}": ${err.message}`);
  }
}

/**
 * Retrieve a cached value.
 * @param {string} key
 * @returns {any|null}  — JSON-parsed value or null if missing / on error
 */
async function cacheGet(key) {
  try {
    const c = await getClient();
    const raw = await c.get(key);
    if (raw === null) return null;
    return JSON.parse(raw);
  } catch (err) {
    console.error(`[Redis] cacheGet error for key "${key}": ${err.message}`);
    return null;
  }
}

/**
 * Delete a cached value.
 * @param {string} key
 */
async function cacheDel(key) {
  try {
    const c = await getClient();
    await c.del(key);
  } catch (err) {
    console.error(`[Redis] cacheDel error for key "${key}": ${err.message}`);
  }
}

/**
 * Publish a message to a Redis Pub/Sub channel.
 * Uses a dedicated publisher connection to avoid blocking the main client.
 * @param {string} channel
 * @param {any} payload  — will be JSON-serialized
 */
async function publish(channel, payload) {
  try {
    if (!publisher) {
      publisher = createClient({ url: REDIS_URL });
      publisher.on('error', (err) => {
        console.error(`[Redis Publisher] error: ${err.message}`);
      });
      await publisher.connect();
    }
    await publisher.publish(channel, JSON.stringify(payload));
  } catch (err) {
    console.error(`[Redis] publish error on channel "${channel}": ${err.message}`);
  }
}

/**
 * Subscribe to a Redis Pub/Sub channel.
 * @param {string} channel
 * @param {function} onMessage  — called with (channel, parsedPayload)
 */
async function subscribe(channel, onMessage) {
  try {
    if (!subscriber) {
      subscriber = createClient({ url: REDIS_URL });
      subscriber.on('error', (err) => {
        console.error(`[Redis Subscriber] error: ${err.message}`);
      });
      await subscriber.connect();
    }
    await subscriber.subscribe(channel, (message) => {
      try {
        const parsed = JSON.parse(message);
        onMessage(channel, parsed);
      } catch {
        onMessage(channel, message);
      }
    });
  } catch (err) {
    console.error(`[Redis] subscribe error on channel "${channel}": ${err.message}`);
  }
}

/**
 * Gracefully disconnect all Redis connections.
 */
async function disconnect() {
  if (client) await client.quit().catch(() => {});
  if (publisher) await publisher.quit().catch(() => {});
  if (subscriber) await subscriber.quit().catch(() => {});
  client = publisher = subscriber = null;
  isConnected = false;
}

module.exports = { getClient, cacheSet, cacheGet, cacheDel, publish, subscribe, disconnect };
