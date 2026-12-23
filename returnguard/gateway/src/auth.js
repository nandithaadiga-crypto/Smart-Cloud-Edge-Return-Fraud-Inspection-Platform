'use strict';

require('dotenv').config();

const express = require('express');
const jwt = require('jsonwebtoken');
const { expressjwt: expressJwt } = require('express-jwt');

const logger = require('./middleware/logger');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'changeme-in-production';
const JWT_EXPIRES_IN = '8h';

// ─── Hardcoded Agent Credentials ─────────────────────────────────────────────
// In production these would be stored in a hashed form in a database.
const AGENTS = [
  {
    id: 'usr_agent001',
    username: 'agent001',
    password: 'returnguard123',
    role: 'inspector',
    name: 'Alex Johnson',
    storeId: 'STORE_001',
  },
  {
    id: 'usr_agent002',
    username: 'agent002',
    password: 'password456',
    role: 'supervisor',
    name: 'Maria Garcia',
    storeId: 'STORE_002',
  },
];

/**
 * Build a signed JWT for the given agent record.
 */
function signToken(agent, expiresIn = JWT_EXPIRES_IN) {
  const payload = {
    sub: agent.id,
    username: agent.username,
    role: agent.role,
    name: agent.name,
    storeId: agent.storeId,
    iat: Math.floor(Date.now() / 1000),
  };
  return jwt.sign(payload, JWT_SECRET, { algorithm: 'HS256', expiresIn });
}

/**
 * Strip sensitive fields before returning user info.
 */
function safeAgent(agent) {
  const { password, ...safe } = agent; // eslint-disable-line no-unused-vars
  return safe;
}

// ─── POST /api/v1/auth/login ──────────────────────────────────────────────────
router.post('/login', (req, res) => {
  const { username, password } = req.body || {};

  if (!username || !password) {
    return res.status(400).json({ error: 'username and password are required' });
  }

  const agent = AGENTS.find(
    (a) => a.username === username && a.password === password
  );

  if (!agent) {
    logger.warn(`Failed login attempt for username: ${username}`, {
      ip: req.ip,
    });
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  const token = signToken(agent);

  logger.info(`Agent logged in: ${agent.username}`, {
    agentId: agent.id,
    role: agent.role,
  });

  res.json({
    token,
    tokenType: 'Bearer',
    expiresIn: JWT_EXPIRES_IN,
    user: safeAgent(agent),
  });
});

// ─── POST /api/v1/auth/refresh ────────────────────────────────────────────────
// Accepts a valid (non-expired) token in the Authorization header and issues a fresh one.
router.post(
  '/refresh',
  expressJwt({ secret: JWT_SECRET, algorithms: ['HS256'] }),
  (req, res) => {
    // req.auth is populated by express-jwt
    const { sub, username, role, name, storeId } = req.auth;

    const freshAgent = { id: sub, username, role, name, storeId };
    const token = signToken(freshAgent);

    logger.info(`Token refreshed for agent: ${username}`, { agentId: sub });

    res.json({
      token,
      tokenType: 'Bearer',
      expiresIn: JWT_EXPIRES_IN,
    });
  }
);

// ─── GET /api/v1/auth/me ──────────────────────────────────────────────────────
// Returns the decoded JWT payload (requires a valid token).
router.get(
  '/me',
  expressJwt({ secret: JWT_SECRET, algorithms: ['HS256'] }),
  (req, res) => {
    res.json({ user: req.auth });
  }
);

// ─── Error handler specific to auth routes ────────────────────────────────────
// eslint-disable-next-line no-unused-vars
router.use((err, req, res, _next) => {
  if (err.name === 'UnauthorizedError') {
    return res.status(401).json({ error: 'Unauthorized', message: err.message });
  }
  logger.error(`Auth route error: ${err.message}`, { stack: err.stack });
  res.status(500).json({ error: 'Internal Server Error' });
});

module.exports = router;
