// src/services/mockApi.ts
import {
  InspectionResult,
  InspectionParams,
  AuditLog,
  SystemMetrics,
  DashboardStats,
  FraudTrendPoint,
  CategoryPoint,
  InspectionFeedItem,
  Verdict,
  PodStatus,
} from '@/types';
import { randomBetween, sleep, generateOrderId } from '@/lib/utils';

// ─── Static data pools ────────────────────────────────────────────────────────

const PRODUCTS = [
  'iPhone 15 Pro', 'Samsung Galaxy S24', 'Sony WH-1000XM5', 'MacBook Air M2',
  'iPad Pro 12.9', 'AirPods Pro 2', 'Nintendo Switch OLED', 'PS5 Controller',
  'Kindle Paperwhite', 'GoPro Hero 12', 'Dyson V15 Vacuum', 'Nespresso Vertuo',
  'Fitbit Charge 6', 'Bose QuietComfort 45', 'Dell XPS 15', 'LG OLED C3 TV',
  'Instant Pot Duo 7', 'Vitamix A3500', 'Ring Video Doorbell', 'Philips Hue Starter',
  'Navratri Mirror-Work Chaniya Choli',
  'Bridal Velvet Zardozi Lehenga Set',
  'Royal Silk Embroidered Sherwani',
  'Sequin Festive Anarkali Gown',
  'Banarasi Pure Gold Zari Saree',
];

const PRODUCT_BASELINES: Record<string, { weightGrams: number; tolerancePct: number; priceInr: number; isApparel?: boolean }> = {
  'iPhone 15 Pro':                        { weightGrams: 187,  tolerancePct: 15, priceInr: 129900 },
  'Samsung Galaxy S24':                   { weightGrams: 232,  tolerancePct: 15, priceInr: 124999 },
  'Sony WH-1000XM5':                      { weightGrams: 250,  tolerancePct: 15, priceInr: 29990  },
  'MacBook Air M2':                       { weightGrams: 1610, tolerancePct: 15, priceInr: 114900 },
  'iPad Pro 12.9':                        { weightGrams: 682,  tolerancePct: 15, priceInr: 112900 },
  'Nintendo Switch OLED':                 { weightGrams: 420,  tolerancePct: 15, priceInr: 32999  },
  'PS5 Controller':                       { weightGrams: 3900, tolerancePct: 15, priceInr: 49990  },
  'Dell XPS 15':                          { weightGrams: 1860, tolerancePct: 15, priceInr: 169900 },
  'Navratri Mirror-Work Chaniya Choli':   { weightGrams: 1850, tolerancePct: 5,  priceInr: 14999, isApparel: true },
  'Bridal Velvet Zardozi Lehenga Set':    { weightGrams: 3400, tolerancePct: 5,  priceInr: 42500, isApparel: true },
  'Royal Silk Embroidered Sherwani':      { weightGrams: 1450, tolerancePct: 5,  priceInr: 18999, isApparel: true },
  'Sequin Festive Anarkali Gown':         { weightGrams: 980,  tolerancePct: 5,  priceInr: 8999,  isApparel: true },
  'Banarasi Pure Gold Zari Saree':        { weightGrams: 820,  tolerancePct: 5,  priceInr: 22500, isApparel: true },
};

const BLACKLISTED_SERIALS = new Set([
  'AB1234C56789', 'AB5678D12345', 'R0A1B2C3D4E5F', 'SA12345678901', 'XKW123456789A',
  'ZZ9999Z99999', 'ABCDEF123456', 'AB7777G88888', 'FRAUDLAPTOP12', '1234567A',
  'NV2026USED99', 'WD2026USED88', 'DW2026TAG07',
]);

const AGENTS = [
  'AGT-001-CHEN', 'AGT-002-PATEL', 'AGT-003-NGUYEN', 'AGT-004-KIM',
  'AGT-005-RODRIGUEZ', 'AGT-006-ZHANG', 'AGT-007-OKAFOR',
];

const CATEGORIES = [
  { category: 'Electronics', color: '#06b6d4' },
  { category: 'Appliances',  color: '#6366f1' },
  { category: 'Gaming',      color: '#10b981' },
  { category: 'Audio',       color: '#f59e0b' },
  { category: 'Smart Home',  color: '#ec4899' },
];

function pickRandom<T>(arr: T[]): T {
  return arr[randomBetween(0, arr.length - 1)];
}

function generateVerdict(score: number): Verdict {
  if (score >= 75) return 'GENUINE';
  if (score <= 40) return 'SUSPECTED_FRAUD';
  return 'INCONCLUSIVE';
}

function generateFeedItem(): InspectionFeedItem {
  const score = randomBetween(10, 98);
  const verdict = generateVerdict(score);
  return {
    orderId:      generateOrderId(),
    product:      pickRandom(PRODUCTS),
    agentId:      pickRandom(AGENTS),
    serialStatus: randomBetween(0, 10) > 2 ? 'PASS' : randomBetween(0, 1) === 0 ? 'FAIL' : 'SKIP',
    weightStatus: randomBetween(0, 10) > 2 ? 'PASS' : randomBetween(0, 1) === 0 ? 'FAIL' : 'SKIP',
    visionScore:  score,
    verdict,
    timestamp:    new Date(Date.now() - randomBetween(0, 60000)).toISOString(),
  };
}

// ─── Mock API functions ────────────────────────────────────────────────────────

// ─── Real Client-Side Vision Pixel Analysis (mirrors Python Vision Service) ───

function loadCanvasPixels(dataUrl: string, size = 128): Promise<Uint8ClampedArray | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) return resolve(null);
      ctx.drawImage(img, 0, 0, size, size);
      resolve(ctx.getImageData(0, 0, size, size).data);
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

function normalizedCorrelation(a: Float64Array, b: Float64Array): number {
  let sumA = 0, sumB = 0;
  for (let i = 0; i < a.length; i++) { sumA += a[i]; sumB += b[i]; }
  const muA = sumA / a.length;
  const muB = sumB / b.length;
  let num = 0, denA = 0, denB = 0;
  for (let i = 0; i < a.length; i++) {
    const da = a[i] - muA;
    const db = b[i] - muB;
    num += da * db;
    denA += da * da;
    denB += db * db;
  }
  const denom = Math.sqrt(denA * denB);
  if (denom < 1e-10) return 1;
  return Math.max(0, Math.min(1, (num / denom + 1) / 2));
}

async function analyzeImagesBrowser(refUrl: string, retUrl: string) {
  const size = 128;
  const [refPx, retPx] = await Promise.all([loadCanvasPixels(refUrl, size), loadCanvasPixels(retUrl, size)]);
  if (!refPx || !retPx) return null;

  const bins = 32;
  const buildHist = (px: Uint8ClampedArray, startY = 0) => {
    const hist = new Float64Array(bins * 3);
    const startIdx = startY * size * 4;
    let count = 0;
    for (let i = startIdx; i < px.length; i += 4) {
      hist[Math.floor((px[i] / 256) * bins)]++;
      hist[bins + Math.floor((px[i + 1] / 256) * bins)]++;
      hist[bins * 2 + Math.floor((px[i + 2] / 256) * bins)]++;
      count++;
    }
    if (count > 0) for (let i = 0; i < hist.length; i++) hist[i] /= count * 3;
    return hist;
  };

  const buildEdges = (px: Uint8ClampedArray) => {
    const edges = new Float64Array(size * size);
    const luma = (idx: number) => 0.299 * px[idx] + 0.587 * px[idx + 1] + 0.114 * px[idx + 2];
    for (let y = 1; y < size - 1; y++) {
      for (let x = 1; x < size - 1; x++) {
        const idx = (y * size + x) * 4;
        const gx = Math.abs(luma(idx + 4) - luma(idx - 4));
        const gy = Math.abs(luma(idx + size * 4) - luma(idx - size * 4));
        edges[y * size + x] = Math.min(255, gx + gy) / 255;
      }
    }
    return edges;
  };

  const histSim = normalizedCorrelation(buildHist(refPx), buildHist(retPx));
  const edgeSim = normalizedCorrelation(buildEdges(refPx), buildEdges(retPx));
  const hemSim  = normalizedCorrelation(buildHist(refPx, Math.floor(size * 0.75)), buildHist(retPx, Math.floor(size * 0.75)));

  const similarityPct = Math.round((0.6 * histSim + 0.4 * edgeSim) * 100);
  const hemlineWearPct = Math.round((1 - hemSim) * 100);
  const creaseWearPct  = Math.round((1 - edgeSim) * 100);

  return { similarityPct, hemlineWearPct, creaseWearPct };
}

// ─── Inspection Engine ────────────────────────────────────────────────────────

export async function runInspection(params: InspectionParams): Promise<InspectionResult> {
  await sleep(randomBetween(250, 450));

  const serialUpper = params.serialNumber.trim().toUpperCase();
  const baseline = PRODUCT_BASELINES[params.product];
  const isSerialFraud = BLACKLISTED_SERIALS.has(serialUpper) || serialUpper.startsWith('FAKE');

  const serialStatus: 'PASS' | 'FAIL' = isSerialFraud ? 'FAIL' : 'PASS';
  const serialScore = isSerialFraud ? randomBetween(8, 28) : randomBetween(88, 99);

  let weightStatus: 'PASS' | 'FAIL' = 'PASS';
  let weightScore = randomBetween(85, 98);
  let weightDeltaPct = 0;
  if (baseline && params.weightGrams > 0) {
    weightDeltaPct = Math.abs(((params.weightGrams - baseline.weightGrams) / baseline.weightGrams) * 100);
    if (weightDeltaPct > baseline.tolerancePct) {
      weightStatus = 'FAIL';
      weightScore = Math.max(10, Math.round(90 - weightDeltaPct * 1.4));
    } else {
      weightScore = Math.max(75, Math.round(98 - weightDeltaPct));
    }
  }

  let visionScore = isSerialFraud ? randomBetween(20, 45) : randomBetween(82, 97);
  let hemlineWearPct: number | undefined;
  let creaseWearPct: number | undefined;

  if (params.referenceImageUrl && params.returnedImageUrl) {
    const cv = await analyzeImagesBrowser(params.referenceImageUrl, params.returnedImageUrl);
    if (cv) {
      visionScore = cv.similarityPct;
      hemlineWearPct = cv.hemlineWearPct;
      creaseWearPct = cv.creaseWearPct;
    }
  }

  // Festival & Apparel Anti-Wardrobing Evaluation
  let wardrobingResult: InspectionResult['wardrobing'];
  let wardrobingPenalty = 0;

  if (params.wardrobing?.enabled || baseline?.isApparel) {
    const w = params.wardrobing ?? {
      enabled: true,
      tagSealStatus: 'INTACT',
      festivalEvent: 'NONE',
      daysSinceDelivery: 3,
      perfumeOrSweatDetected: false,
      makeupOrStainDetected: false,
      hemOrStitchAltered: false,
      missingAccessories: false,
      customerReturnCount90d: 0,
    };

    let riskScore = 0;
    const signals: string[] = [];

    if (isSerialFraud) {
      riskScore += 35;
      signals.push('Tamper tag serial flagged in wardrobing blacklist');
    }
    if (weightStatus === 'FAIL') {
      riskScore += 20;
      signals.push(`Garment weight shifted by ${weightDeltaPct.toFixed(1)}% (exceeds ±${baseline?.tolerancePct ?? 5}% apparel limit)`);
    }

    const tagPenalties = {
      INTACT: 0,
      TUCKED_OR_CREASED: 28,
      TAMPERED_OR_REATTACHED: 48,
      MISSING_OR_CUT: 65,
    };
    if (tagPenalties[w.tagSealStatus] > 0) {
      riskScore += tagPenalties[w.tagSealStatus];
      signals.push(`360° External Security Seal: ${w.tagSealStatus.replace(/_/g, ' ')}`);
    }

    if (w.perfumeOrSweatDetected) {
      riskScore += 30;
      signals.push('Perfume / perspiration odor detected on garment');
    }
    if (w.makeupOrStainDetected) {
      riskScore += 35;
      signals.push('Makeup / haldi / ground dust stain found');
    }
    if (w.hemOrStitchAltered) {
      riskScore += 25;
      signals.push('Temporary basting stitch or safety-pin marks detected');
    }
    if (w.missingAccessories) {
      riskScore += 20;
      signals.push('Missing dupatta, latkan, belt, or protective garment bag');
    }
    if (w.festivalEvent !== 'NONE' && w.daysSinceDelivery <= 3) {
      riskScore += 22;
      signals.push(`1–3 day ${w.festivalEvent.replace(/_/g, ' ')} event spike (${w.daysSinceDelivery}d post-delivery return)`);
    } else if (w.festivalEvent !== 'NONE' && w.daysSinceDelivery <= 6) {
      riskScore += 10;
      signals.push(`Festival window return (${w.festivalEvent.replace(/_/g, ' ')}, ${w.daysSinceDelivery}d window)`);
    }
    if (w.customerReturnCount90d >= 3) {
      riskScore += 25;
      signals.push(`Repeat festival wardrobing history (${w.customerReturnCount90d} high-value returns in 90d)`);
    }
    if (hemlineWearPct !== undefined && hemlineWearPct >= 35) {
      riskScore += 25;
      signals.push(`CV Hemline contamination mismatch (${hemlineWearPct}% pixel/stain shift)`);
    }
    if (creaseWearPct !== undefined && creaseWearPct >= 40) {
      riskScore += 15;
      signals.push(`CV Fabric crease/wear distortion (${creaseWearPct}% edge shift)`);
    }

    const cappedRisk = Math.min(100, riskScore);
    wardrobingPenalty = cappedRisk;
    const policyAction = cappedRisk >= 55
      ? 'REJECT_WARDROBING_FRAUD'
      : cappedRisk >= 30
        ? 'STORE_CREDIT_OR_CLEANING_FEE'
        : cappedRisk >= 15
          ? 'SUPERVISOR_REVIEW'
          : 'APPROVE_FULL_REFUND';

    const priceInr = baseline?.priceInr ?? 14999;
    const estimatedLossPreventedInr = policyAction === 'REJECT_WARDROBING_FRAUD'
      ? priceInr
      : policyAction === 'STORE_CREDIT_OR_CLEANING_FEE'
        ? Math.round(priceInr * 0.35)
        : 0;

    wardrobingResult = {
      riskScore: cappedRisk,
      policyAction,
      estimatedLossPreventedInr,
      hemlineWearPct,
      creaseWearPct,
      signals,
    };
  }

  const baseScore = Math.round(serialScore * 0.35 + weightScore * 0.25 + visionScore * 0.4);
  const finalScore = Math.max(5, Math.min(99,
    wardrobingResult
      ? Math.round(baseScore * 0.45 + (100 - wardrobingPenalty) * 0.55)
      : isSerialFraud
        ? Math.min(baseScore, 35)
        : baseScore
  ));

  const temporalSpike = wardrobingResult
    ? (params.wardrobing?.festivalEvent !== 'NONE' && (params.wardrobing?.daysSinceDelivery ?? 5) <= 3 ? 88 : 20)
    : (isSerialFraud ? randomBetween(40, 75) : randomBetween(2, 20));

  return {
    orderId:      params.orderId,
    product:      params.product,
    agentId:      params.agentId,
    serialStatus,
    weightStatus,
    visionScore,
    serialScore,
    weightScore,
    overallScore: finalScore,
    verdict:      generateVerdict(finalScore),
    timestamp:    new Date().toISOString(),
    wardrobing:   wardrobingResult,
    fraudIndicators: {
      serialMismatch:   isSerialFraud ? randomBetween(75, 96) : randomBetween(3, 18),
      weightDeviation:  weightStatus === 'FAIL' ? Math.min(95, Math.round(45 + weightDeltaPct)) : randomBetween(2, 15),
      visualTampering:  Math.max(4, Math.min(96, 100 - visionScore)),
      barcodeAnomaly:   isSerialFraud ? randomBetween(70, 92) : randomBetween(2, 16),
      behavioralRisk:   wardrobingResult ? Math.min(96, 15 + (params.wardrobing?.customerReturnCount90d ?? 0) * 20) : randomBetween(5, 25),
      temporalAnomaly:  temporalSpike,
    },
  };
}

export async function fetchInspectionFeed(): Promise<InspectionFeedItem[]> {
  await sleep(randomBetween(100, 300));
  return Array.from({ length: 10 }, generateFeedItem).sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );
}

export async function fetchDashboardStats(): Promise<DashboardStats> {
  await sleep(randomBetween(100, 250));
  const total = randomBetween(280, 420);
  const fraud = randomBetween(18, 55);
  return {
    totalInspections: total,
    fraudDetected:    fraud,
    fraudPercent:     parseFloat(((fraud / total) * 100).toFixed(1)),
    fraudTrend:       randomBetween(-5, 15),
    avgConfidence:    randomBetween(72, 92),
    avgLatencyMs:     randomBetween(140, 320),
    latencyTrend:     randomBetween(-20, 30),
  };
}

export async function fetchFraudTrend(): Promise<FraudTrendPoint[]> {
  await sleep(100);
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return days.map((day) => ({
    date:    day,
    genuine: randomBetween(60, 150),
    fraud:   randomBetween(5, 35),
  }));
}

export async function fetchCategoryBreakdown(): Promise<CategoryPoint[]> {
  await sleep(100);
  return CATEGORIES.map((c) => ({
    ...c,
    count: randomBetween(30, 150),
  }));
}

export async function fetchAuditLogs(): Promise<AuditLog[]> {
  await sleep(randomBetween(150, 350));
  const types: AuditLog['type'][] = ['VERIFICATION', 'VISION', 'GATEWAY', 'AUDIT'];
  return Array.from({ length: 30 }, (_, i) => {
    const score = randomBetween(10, 99);
    return {
      eventId:  `EVT-${Date.now()}-${i.toString().padStart(4, '0')}`,
      type:     pickRandom(types),
      orderId:  generateOrderId(),
      agentId:  pickRandom(AGENTS),
      verdict:  generateVerdict(score),
      score,
      timestamp: new Date(Date.now() - i * randomBetween(5000, 60000)).toISOString(),
      payload: {
        serviceVersion: '2.4.1',
        region:         'us-east-1',
        podId:          `pod-${randomBetween(1000, 9999)}`,
        processingMs:   randomBetween(50, 400),
        modelVersion:   'rg-vision-v3',
      },
    };
  });
}

export async function fetchSystemMetrics(): Promise<SystemMetrics> {
  await sleep(randomBetween(100, 200));
  const services: Array<{ name: string; service: string }> = [
    { name: 'gateway-7d9f-xk2',      service: 'gateway' },
    { name: 'verification-5c8b-p1r', service: 'verification' },
    { name: 'vision-3a7e-mn4',       service: 'vision' },
    { name: 'vision-3a7e-vp9',       service: 'vision' },
    { name: 'audit-6b2c-qt8',        service: 'audit' },
    { name: 'redis-master-0',         service: 'redis' },
    { name: 'postgres-primary-0',     service: 'postgres' },
  ];

  const pods: PodStatus[] = services.map((s) => ({
    name:     s.name,
    service:  s.service,
    replicas: s.service === 'vision' ? 2 : 1,
    ready:    1,
    status:   'Running' as const,
    cpu:      randomBetween(15, 85),
    memory:   randomBetween(20, 75),
    restarts: randomBetween(0, 2),
  }));

  return {
    pods,
    latencyHistory:    Array.from({ length: 30 }, () => randomBetween(80, 450)),
    throughputHistory: Array.from({ length: 30 }, () => randomBetween(20, 120)),
    redisEventRate:    Array.from({ length: 30 }, () => randomBetween(50, 300)),
    hpaReplicas:       randomBetween(2, 4),
    timestamp:         new Date().toISOString(),
  };
}

export { PRODUCTS, AGENTS };
