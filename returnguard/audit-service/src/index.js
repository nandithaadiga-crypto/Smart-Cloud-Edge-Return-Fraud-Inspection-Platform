/**
 * ReturnGuard Audit Service — src/index.js
 *
 * Express application entry point.
 * Starts Redis subscriber on boot and mounts audit routes.
 */

'use strict';

require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const logger = require('./logger');
const { startSubscriber } = require('./services/subscriber');
const auditRoutes = require('./routes/audit');

const PORT = parseInt(process.env.PORT || '3002', 10);

// ---------------------------------------------------------------------------
// Application
// ---------------------------------------------------------------------------
const app = express();

// Security headers
app.use(helmet());

// CORS — accept all origins in dev, tighten via env in production
app.use(cors());

// Request logging
app.use(morgan('combined', {
  stream: { write: (msg) => logger.info(msg.trim()) },
}));

// JSON body parsing
app.use(express.json({ limit: '1mb' }));

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------
app.get('/healthz', (_req, res) => {
  res.json({ status: 'ok', service: 'audit' });
});

app.use('/api/v1/audit', auditRoutes);

// 404 handler
app.use((_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Global error handler
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  logger.error('Unhandled error', { error: err.message, stack: err.stack });
  res.status(500).json({ error: 'Internal server error' });
});

// ---------------------------------------------------------------------------
// Startup
// ---------------------------------------------------------------------------
async function main() {
  // Start the Redis subscriber (subscribes to audit channels)
  try {
    await startSubscriber();
    logger.info('Redis subscriber started');
  } catch (err) {
    logger.error('Failed to start Redis subscriber', { error: err.message });
    // Non-fatal in development — service still serves HTTP
  }

  app.listen(PORT, () => {
    logger.info(`Audit service listening on port ${PORT}`);
  });
}

main().catch((err) => {
  logger.error('Fatal startup error', { error: err.message });
  process.exit(1);
});

module.exports = app; // for testing
