'use strict';

const rateLimit = require('express-rate-limit');

/**
 * Global rate limiter: 100 requests per 15-minute window per IP address.
 * On breach returns a JSON error body (not HTML).
 */
const rateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,
  standardHeaders: true,  // Return `RateLimit-*` headers (RFC 6585 draft-7)
  legacyHeaders: false,   // Disable `X-RateLimit-*` headers
  keyGenerator: (req) => {
    // Respect X-Forwarded-For when behind a trusted reverse proxy
    return req.headers['x-forwarded-for']?.split(',')[0].trim() || req.ip;
  },
  handler: (req, res) => {
    res.status(429).json({
      error: 'Too Many Requests',
      message: 'You have exceeded the rate limit. Please try again later.',
      retryAfter: Math.ceil(req.rateLimit.resetTime / 1000),
      requestId: req.requestId || null,
    });
  },
  skip: (req) => {
    // Always allow health checks through without counting against the limit
    return req.path === '/healthz';
  },
});

module.exports = { rateLimiter };
