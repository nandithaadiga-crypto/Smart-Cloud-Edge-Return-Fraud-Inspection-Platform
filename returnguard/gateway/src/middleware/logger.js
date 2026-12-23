'use strict';

const { createLogger, format, transports } = require('winston');
const { combine, timestamp, printf, colorize, errors } = format;
const path = require('path');

// ─── Custom Log Format ────────────────────────────────────────────────────────
const logFormat = printf(({ level, message, timestamp: ts, stack, ...meta }) => {
  const metaStr = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
  return `[${ts}] [${level.toUpperCase()}] ${stack || message}${metaStr}`;
});

// ─── Winston Logger ───────────────────────────────────────────────────────────
const logger = createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: combine(
    timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    errors({ stack: true }),
    logFormat
  ),
  transports: [
    // ── Console transport ──
    new transports.Console({
      format: combine(
        colorize({ all: true }),
        timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
        errors({ stack: true }),
        logFormat
      ),
    }),
    // ── Combined log file ──
    new transports.File({
      filename: path.join(process.env.LOG_DIR || 'logs', 'gateway-combined.log'),
      maxsize: 10 * 1024 * 1024, // 10 MB
      maxFiles: 5,
      tailable: true,
    }),
    // ── Error-only log file ──
    new transports.File({
      level: 'error',
      filename: path.join(process.env.LOG_DIR || 'logs', 'gateway-error.log'),
      maxsize: 10 * 1024 * 1024,
      maxFiles: 5,
      tailable: true,
    }),
  ],
  exitOnError: false,
});

// Add `http` level support (between verbose and debug in winston)
logger.http = (message, meta = {}) => logger.log('http', message, meta);

module.exports = logger;
