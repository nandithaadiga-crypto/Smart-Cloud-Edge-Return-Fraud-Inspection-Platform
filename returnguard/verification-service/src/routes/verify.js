'use strict';

/**
 * Verification route — POST /api/v1/verify/inspect
 * Serial number pattern matching + weight tolerance validation.
 */

const express = require('express');
const Joi     = require('joi');
const { v4: uuidv4 } = require('uuid');
const { createLogger, format, transports } = require('winston');

const { getProductById, getProducts }          = require('../data/products');
const { blacklist, checkBlacklist, addToBlacklist } = require('../data/blacklist');
const { publishAuditEvent }                    = require('../services/redisService');

const router = express.Router();

const logger = createLogger({
  level: 'info',
  format: format.combine(format.timestamp(), format.json()),
  transports: [new transports.Console()],
});

// ─── Joi Schema ──────────────────────────────────────────────────────────────
const inspectSchema = Joi.object({
  orderId:             Joi.string().min(3).max(60).required(),
  serialNumber:        Joi.string().min(4).max(50).required(),
  measuredWeightGrams: Joi.number().positive().required(),
  productId:           Joi.string().required(),
  agentId:             Joi.string().required(),
});

// ─── Helpers ─────────────────────────────────────────────────────────────────
function checkSerial(serialNumber, product) {
  const pattern = new RegExp(product.serialPattern);
  if (!pattern.test(serialNumber)) return { status: 'FAIL', reason: 'Pattern mismatch' };
  const bl = checkBlacklist(serialNumber);
  if (bl.blacklisted) return { status: 'FAIL', reason: `Blacklisted: ${bl.entry.reason}` };
  return { status: 'PASS', reason: 'Valid format and not blacklisted' };
}

function checkWeight(measuredGrams, product) {
  const { nominalWeightGrams, weightTolerancePct } = product;
  const tolerance = nominalWeightGrams * (weightTolerancePct / 100);
  const delta     = Math.abs(measuredGrams - nominalWeightGrams);
  const pctDelta  = ((measuredGrams - nominalWeightGrams) / nominalWeightGrams) * 100;
  if (delta <= tolerance) {
    return { status: 'PASS', delta: pctDelta.toFixed(1), reason: `Within ±${weightTolerancePct}% tolerance` };
  }
  return { status: 'FAIL', delta: pctDelta.toFixed(1), reason: `Deviation ${pctDelta.toFixed(1)}% exceeds ±${weightTolerancePct}%` };
}

function computeConfidence(serialStatus, weightStatus) {
  let score = 50;
  if (serialStatus === 'PASS') score += 30;
  else score -= 25;
  if (weightStatus === 'PASS') score += 20;
  else score -= 15;
  return Math.max(5, Math.min(99, score));
}

// ─── POST /api/v1/verify/inspect ─────────────────────────────────────────────
router.post('/inspect', async (req, res) => {
  const { error, value } = inspectSchema.validate(req.body, { abortEarly: false });
  if (error) {
    return res.status(400).json({
      error: 'Validation Error',
      details: error.details.map((d) => d.message),
    });
  }

  const { orderId, serialNumber, measuredWeightGrams, productId, agentId } = value;

  const product = getProductById(productId);
  if (!product) {
    return res.status(404).json({ error: 'Product not found', productId });
  }

  const verificationId = uuidv4();
  const serialResult   = checkSerial(serialNumber, product);
  const weightResult   = checkWeight(measuredWeightGrams, product);

  const overallStatus = (serialResult.status === 'PASS' && weightResult.status === 'PASS')
    ? 'PASS'
    : (serialResult.status === 'FAIL' && weightResult.status === 'FAIL')
      ? 'FAIL'
      : 'PARTIAL';

  const confidenceScore = computeConfidence(serialResult.status, weightResult.status);

  const responsePayload = {
    verificationId,
    orderId,
    productId,
    productName: product.name,
    agentId,
    serialNumber,
    serialStatus:   serialResult.status,
    serialReason:   serialResult.reason,
    measuredWeightGrams,
    nominalWeightGrams: product.nominalWeightGrams,
    weightDeltaPct: weightResult.delta,
    weightStatus:   weightResult.status,
    weightReason:   weightResult.reason,
    overallStatus,
    confidenceScore,
    baseline:       { serialPattern: product.serialPattern, nominalWeightGrams: product.nominalWeightGrams, weightTolerancePct: product.weightTolerancePct },
    timestamp:      new Date().toISOString(),
    auditPublished: false,
  };

  // Publish to Redis audit channel (non-blocking)
  try {
    await publishAuditEvent('audit:events', {
      type:            'VERIFICATION',
      verificationId,
      orderId,
      agentId,
      productId,
      serialStatus:    serialResult.status,
      weightStatus:    weightResult.status,
      overallStatus,
      confidenceScore,
      timestamp:       responsePayload.timestamp,
    });
    responsePayload.auditPublished = true;
  } catch (err) {
    logger.warn('Failed to publish audit event', { error: err.message });
  }

  logger.info('Inspection completed', {
    verificationId, orderId, overallStatus, confidenceScore,
  });

  return res.json(responsePayload);
});

// ─── GET /api/v1/verify/product/:productId ───────────────────────────────────
router.get('/product/:productId', (req, res) => {
  const product = getProductById(req.params.productId);
  if (!product) {
    return res.status(404).json({ error: 'Product not found' });
  }
  res.json(product);
});

// ─── GET /api/v1/verify/products ─────────────────────────────────────────────
router.get('/products', (req, res) => {
  const { category } = req.query;
  res.json(getProducts(category));
});

// ─── POST /api/v1/verify/wardrobing ──────────────────────────────────────────
const wardrobingSchema = Joi.object({
  orderId:                 Joi.string().min(3).max(60).required(),
  serialNumber:            Joi.string().min(4).max(50).required(),
  measuredWeightGrams:     Joi.number().positive().required(),
  productId:               Joi.string().required(),
  agentId:                 Joi.string().required(),
  tagSealStatus:           Joi.string().valid('INTACT', 'TAMPERED_OR_REATTACHED', 'MISSING_OR_CUT', 'TUCKED_OR_CREASED').default('INTACT'),
  festivalEvent:           Joi.string().valid('NONE', 'NAVRATRI_DANDIYA', 'DIWALI', 'WEDDING_SEASON', 'EID_FESTIVE', 'NEW_YEAR').default('NONE'),
  daysSinceDelivery:       Joi.number().min(0).max(60).default(3),
  perfumeOrSweatDetected:  Joi.boolean().default(false),
  makeupOrStainDetected:   Joi.boolean().default(false),
  hemOrStitchAltered:      Joi.boolean().default(false),
  missingAccessories:      Joi.boolean().default(false),
  customerReturnCount90d:  Joi.number().integer().min(0).max(50).default(0),
});

router.post('/wardrobing', async (req, res) => {
  const { error, value } = wardrobingSchema.validate(req.body, { abortEarly: false });
  if (error) {
    return res.status(400).json({
      error: 'Validation Error',
      details: error.details.map((d) => d.message),
    });
  }

  const product = getProductById(value.productId);
  if (!product) {
    return res.status(404).json({ error: 'Product not found', productId: value.productId });
  }

  const verificationId = uuidv4();
  const serialResult   = checkSerial(value.serialNumber, product);
  const weightResult   = checkWeight(value.measuredWeightGrams, product);

  let riskScore = 0;
  const signals = [];

  if (serialResult.status === 'FAIL') {
    riskScore += 35;
    signals.push(`Tamper tag check failed (${serialResult.reason})`);
  }
  if (weightResult.status === 'FAIL') {
    riskScore += 20;
    signals.push(`Apparel weight deviation ${weightResult.delta}% exceeds ±${product.weightTolerancePct}%`);
  }

  const tagPenalty = {
    INTACT: 0,
    TUCKED_OR_CREASED: 25,
    TAMPERED_OR_REATTACHED: 45,
    MISSING_OR_CUT: 60,
  }[value.tagSealStatus] || 0;
  if (tagPenalty > 0) {
    riskScore += tagPenalty;
    signals.push(`360° Security Tag status: ${value.tagSealStatus}`);
  }

  if (value.perfumeOrSweatDetected) {
    riskScore += 30;
    signals.push('Perspiration / perfume odor detected on fabric');
  }
  if (value.makeupOrStainDetected) {
    riskScore += 35;
    signals.push('Makeup / haldi / hemline dirt stain detected');
  }
  if (value.hemOrStitchAltered) {
    riskScore += 25;
    signals.push('Temporary basting stitch / safety-pin alteration marks found');
  }
  if (value.missingAccessories) {
    riskScore += 20;
    signals.push('Missing dupatta, belt, latkan, or garment cover');
  }

  // Festival / event spike correlation: bought for 1-3 day window around major event
  if (value.festivalEvent !== 'NONE' && value.daysSinceDelivery <= 3) {
    riskScore += 22;
    signals.push(`High-risk 1-3 day ${value.festivalEvent} event return window (${value.daysSinceDelivery}d after delivery)`);
  } else if (value.festivalEvent !== 'NONE' && value.daysSinceDelivery <= 6) {
    riskScore += 10;
    signals.push(`Festival season return (${value.festivalEvent}, ${value.daysSinceDelivery}d window)`);
  }

  if (value.customerReturnCount90d >= 3) {
    riskScore += 25;
    signals.push(`Repeat festival wardrobing pattern (${value.customerReturnCount90d} high-value returns in 90d)`);
  }

  const wardrobingRiskScore = Math.min(100, riskScore);
  const overallStatus = wardrobingRiskScore >= 55 ? 'FAIL' : wardrobingRiskScore >= 25 ? 'PARTIAL' : 'PASS';
  const policyAction = wardrobingRiskScore >= 55
    ? 'REJECT_WARDROBING_FRAUD'
    : wardrobingRiskScore >= 30
      ? 'STORE_CREDIT_OR_CLEANING_FEE'
      : wardrobingRiskScore >= 15
        ? 'SUPERVISOR_REVIEW'
        : 'APPROVE_FULL_REFUND';

  const priceInr = product.priceInr || 9999;
  const estimatedLossPrevented = policyAction === 'REJECT_WARDROBING_FRAUD'
    ? priceInr
    : policyAction === 'STORE_CREDIT_OR_CLEANING_FEE'
      ? Math.round(priceInr * 0.35)
      : 0;

  const responsePayload = {
    verificationId,
    orderId: value.orderId,
    productId: product.id,
    productName: product.name,
    agentId: value.agentId,
    serialNumber: value.serialNumber,
    serialStatus: serialResult.status,
    weightStatus: weightResult.status,
    weightDeltaPct: weightResult.delta,
    wardrobingRiskScore,
    confidenceScore: Math.max(5, 100 - wardrobingRiskScore),
    overallStatus,
    policyAction,
    estimatedLossPrevented,
    signals,
    timestamp: new Date().toISOString(),
  };

  try {
    await publishAuditEvent('audit:events', {
      type: 'WARDROBING_CHECK',
      ...responsePayload,
    });
  } catch (err) {
    logger.warn('Failed to publish wardrobing audit event', { error: err.message });
  }

  return res.json(responsePayload);
});

// ─── POST /api/v1/verify/universal (All Categories + Custom Objects) ──────────
const CATEGORY_TOLERANCE_DEFAULTS = {
  electronics: 15,
  apparel:     5,
  cosmetics:   3,
  appliances:  8,
  luxury:      2,
  general:     10,
};

const universalSchema = Joi.object({
  orderId:                Joi.string().min(3).max(60).required(),
  serialNumber:           Joi.string().min(3).max(60).required(),
  measuredWeightGrams:    Joi.number().positive().required(),
  productId:              Joi.string().default('CUSTOM'),
  customProductName:      Joi.string().max(120).optional(),
  category:               Joi.string().valid('electronics', 'apparel', 'cosmetics', 'appliances', 'luxury', 'general').default('general'),
  nominalWeightGrams:     Joi.number().positive().optional(),
  tolerancePct:           Joi.number().min(1).max(50).optional(),
  priceInr:               Joi.number().min(0).default(10000),
  agentId:                Joi.string().required(),
  sealStatus:             Joi.string().valid('INTACT', 'TUCKED_OR_CREASED', 'TAMPERED_OR_REATTACHED', 'MISSING_OR_CUT').default('INTACT'),
  anomalyFlags:           Joi.array().items(Joi.string()).default([]),
  eventWindowName:        Joi.string().default('NONE'),
  daysSinceDelivery:      Joi.number().min(0).max(90).default(3),
  customerReturnCount90d: Joi.number().integer().min(0).max(50).default(0),
});

router.post('/universal', async (req, res) => {
  const { error, value } = universalSchema.validate(req.body, { abortEarly: false });
  if (error) {
    return res.status(400).json({
      error: 'Validation Error',
      details: error.details.map((d) => d.message),
    });
  }

  const catalogProduct = value.productId !== 'CUSTOM' ? getProductById(value.productId) : null;
  const effectiveProduct = catalogProduct || {
    id: value.productId,
    name: value.customProductName || 'Custom Return Item',
    serialPattern: '^[A-Za-z0-9\\-_]{3,60}$',
    nominalWeightGrams: value.nominalWeightGrams || value.measuredWeightGrams,
    weightTolerancePct: value.tolerancePct || CATEGORY_TOLERANCE_DEFAULTS[value.category] || 10,
    priceInr: value.priceInr,
  };

  const verificationId = uuidv4();
  const serialResult   = checkSerial(value.serialNumber, effectiveProduct);
  const weightResult   = checkWeight(value.measuredWeightGrams, effectiveProduct);

  let riskScore = 0;
  const signals = [];

  if (serialResult.status === 'FAIL') {
    riskScore += 35;
    signals.push(`Identifier/tag failed (${serialResult.reason})`);
  }
  if (weightResult.status === 'FAIL') {
    riskScore += 25;
    signals.push(`Weight deviation ${weightResult.delta}% exceeds ±${effectiveProduct.weightTolerancePct}% (${value.category} policy)`);
  }

  const sealPenalty = {
    INTACT: 0,
    TUCKED_OR_CREASED: 25,
    TAMPERED_OR_REATTACHED: 45,
    MISSING_OR_CUT: 60,
  }[value.sealStatus] || 0;
  if (sealPenalty > 0) {
    riskScore += sealPenalty;
    signals.push(`Tamper/security seal compromised: ${value.sealStatus}`);
  }

  for (const flag of value.anomalyFlags) {
    riskScore += 22;
    signals.push(`Doorstep inspection flag: ${flag}`);
  }

  if (value.eventWindowName !== 'NONE' && value.daysSinceDelivery <= 3) {
    riskScore += 20;
    signals.push(`Short ${value.daysSinceDelivery}d return window around ${value.eventWindowName}`);
  }
  if (value.customerReturnCount90d >= 3) {
    riskScore += 22;
    signals.push(`High repeat return velocity (${value.customerReturnCount90d} returns in 90d)`);
  }

  const domainRiskScore = Math.min(100, riskScore);
  const overallStatus = domainRiskScore >= 55 ? 'FAIL' : domainRiskScore >= 25 ? 'PARTIAL' : 'PASS';
  const policyAction = domainRiskScore >= 55
    ? 'REJECT_RETURN_FRAUD'
    : domainRiskScore >= 30
      ? 'PARTIAL_DEDUCTION_OR_CREDIT'
      : domainRiskScore >= 15
        ? 'SUPERVISOR_REVIEW'
        : 'APPROVE_FULL_REFUND';

  const priceInr = effectiveProduct.priceInr || value.priceInr;
  const estimatedLossPrevented = policyAction === 'REJECT_RETURN_FRAUD'
    ? priceInr
    : policyAction === 'PARTIAL_DEDUCTION_OR_CREDIT'
      ? Math.round(priceInr * 0.35)
      : 0;

  const responsePayload = {
    verificationId,
    orderId: value.orderId,
    productId: effectiveProduct.id,
    productName: effectiveProduct.name,
    category: value.category,
    agentId: value.agentId,
    serialNumber: value.serialNumber,
    serialStatus: serialResult.status,
    weightStatus: weightResult.status,
    weightDeltaPct: weightResult.delta,
    tolerancePct: effectiveProduct.weightTolerancePct,
    domainRiskScore,
    confidenceScore: Math.max(5, 100 - domainRiskScore),
    overallStatus,
    policyAction,
    estimatedLossPrevented,
    signals,
    timestamp: new Date().toISOString(),
  };

  try {
    await publishAuditEvent('audit:events', {
      type: 'UNIVERSAL_VERIFICATION',
      ...responsePayload,
    });
  } catch (err) {
    logger.warn('Failed to publish universal audit event', { error: err.message });
  }

  return res.json(responsePayload);
});

// ─── GET /api/v1/verify/blacklist ────────────────────────────────────────────
router.get('/blacklist', (_req, res) => {
  res.json(blacklist);
});

// ─── POST /api/v1/verify/blacklist ───────────────────────────────────────────
router.post('/blacklist', (req, res) => {
  const { serial, reason } = req.body;
  if (!serial || !reason) {
    return res.status(400).json({ error: 'serial and reason are required' });
  }
  const existing = checkBlacklist(serial);
  if (existing.blacklisted) {
    return res.status(409).json({ error: 'Serial already blacklisted', existing: existing.entry });
  }
  addToBlacklist({ serial, reason, notes: 'Flagged via ReturnGuard API' });
  res.status(201).json({ serial, reason, flaggedBy: 'api' });
});

module.exports = router;
