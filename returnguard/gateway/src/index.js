'use strict';

require('dotenv').config();

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const { expressjwt: expressJwt } = require('express-jwt');
const { createProxyMiddleware } = require('http-proxy-middleware');
const { v4: uuidv4 } = require('uuid');

const { rateLimiter } = require('./middleware/rateLimiter');
const logger = require('./middleware/logger');
const authRouter = require('./auth');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'changeme-in-production';

// ─── Security Headers ────────────────────────────────────────────────────────
app.use(helmet());

// ─── CORS ────────────────────────────────────────────────────────────────────
app.use(cors({
  origin: process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : '*',
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-ID'],
  credentials: true,
}));

// ─── Request ID Injection (distributed tracing) ───────────────────────────────
app.use((req, _res, next) => {
  req.requestId = req.headers['x-request-id'] || uuidv4();
  _res.setHeader('X-Request-ID', req.requestId);
  next();
});

// ─── HTTP Request Logger ─────────────────────────────────────────────────────
app.use(morgan('combined', {
  stream: {
    write: (message) => logger.http(message.trim()),
  },
}));

// ─── Body Parsing ────────────────────────────────────────────────────────────
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

// ─── Rate Limiter ────────────────────────────────────────────────────────────
app.use(rateLimiter);

// ─── Health Check (unauthenticated) ──────────────────────────────────────────
app.get('/healthz', (_req, res) => {
  res.json({ status: 'ok', service: 'gateway', timestamp: new Date().toISOString() });
});

// ─── JWT Authentication Middleware ───────────────────────────────────────────
app.use(
  expressJwt({
    secret: JWT_SECRET,
    algorithms: ['HS256'],
  }).unless({
    path: [
      '/healthz',
      { url: /^\/api\/v1\/auth\/.*/, methods: ['GET', 'POST'] },
    ],
  })
);

// ─── Auth Routes (local handler — no proxy) ───────────────────────────────────
app.use('/api/v1/auth', authRouter);

// ─── Proxy Helper ─────────────────────────────────────────────────────────────
function buildProxy(target, pathRewrite) {
  return createProxyMiddleware({
    target,
    changeOrigin: true,
    pathRewrite,
    on: {
      proxyReq: (proxyReq, req) => {
        // Forward request ID and authenticated user info to downstream services
        proxyReq.setHeader('X-Request-ID', req.requestId || '');
        if (req.auth) {
          proxyReq.setHeader('X-User-ID', req.auth.sub || '');
          proxyReq.setHeader('X-User-Role', req.auth.role || '');
        }
      },
      error: (err, req, res) => {
        logger.error(`Proxy error for ${req.method} ${req.originalUrl}: ${err.message}`, {
          requestId: req.requestId,
          target,
        });
        res.status(502).json({
          error: 'Bad Gateway',
          message: 'Upstream service unavailable',
          requestId: req.requestId,
        });
      },
    },
  });
}

// ─── Proxy Routes ─────────────────────────────────────────────────────────────
const VERIFICATION_URL = process.env.VERIFICATION_SERVICE_URL || 'http://verification-service:3001';
const VISION_URL       = process.env.VISION_SERVICE_URL       || 'http://vision-service:8000';
const AUDIT_URL        = process.env.AUDIT_SERVICE_URL        || 'http://audit-service:3002';

app.use('/api/v1/verify', buildProxy(VERIFICATION_URL));
app.use('/api/v1/vision', buildProxy(VISION_URL));
app.use('/api/v1/audit',  buildProxy(AUDIT_URL));

// ─── 404 Handler ─────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({
    error: 'Not Found',
    path: req.originalUrl,
    requestId: req.requestId,
  });
});

// ─── Global Error Handler ─────────────────────────────────────────────────────
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, _next) => {
  // JWT auth errors
  if (err.name === 'UnauthorizedError') {
    logger.warn(`JWT auth failed: ${err.message}`, { requestId: req.requestId });
    return res.status(401).json({
      error: 'Unauthorized',
      message: err.message,
      requestId: req.requestId,
    });
  }

  logger.error(`Unhandled error: ${err.message}`, {
    requestId: req.requestId,
    stack: err.stack,
  });

  res.status(err.status || 500).json({
    error: 'Internal Server Error',
    message: process.env.NODE_ENV === 'production' ? 'An unexpected error occurred' : err.message,
    requestId: req.requestId,
  });
});

// ─── Start Server ─────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  logger.info(`ReturnGuard API Gateway listening on port ${PORT}`, {
    env: process.env.NODE_ENV || 'development',
    upstreamVerification: VERIFICATION_URL,
    upstreamVision: VISION_URL,
    upstreamAudit: AUDIT_URL,
  });
});

module.exports = app; // for testing
