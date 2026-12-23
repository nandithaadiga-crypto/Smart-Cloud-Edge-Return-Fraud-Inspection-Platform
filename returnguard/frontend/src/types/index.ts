// src/types/index.ts

export type Verdict = 'GENUINE' | 'SUSPECTED_FRAUD' | 'INCONCLUSIVE';

export type TagSealStatus =
  | 'INTACT'
  | 'TUCKED_OR_CREASED'
  | 'TAMPERED_OR_REATTACHED'
  | 'MISSING_OR_CUT';

export type FestivalEvent =
  | 'NONE'
  | 'NAVRATRI_DANDIYA'
  | 'DIWALI'
  | 'WEDDING_SEASON'
  | 'EID_FESTIVE'
  | 'NEW_YEAR';

export type PolicyAction =
  | 'APPROVE_FULL_REFUND'
  | 'SUPERVISOR_REVIEW'
  | 'STORE_CREDIT_OR_CLEANING_FEE'
  | 'REJECT_WARDROBING_FRAUD';

export interface WardrobingChecks {
  enabled: boolean;
  tagSealStatus: TagSealStatus;
  festivalEvent: FestivalEvent;
  daysSinceDelivery: number;
  perfumeOrSweatDetected: boolean;
  makeupOrStainDetected: boolean;
  hemOrStitchAltered: boolean;
  missingAccessories: boolean;
  customerReturnCount90d: number;
}

export interface WardrobingAssessment {
  riskScore: number;
  policyAction: PolicyAction;
  estimatedLossPreventedInr: number;
  hemlineWearPct?: number;
  creaseWearPct?: number;
  signals: string[];
}

export type ServiceStatus = 'Running' | 'Pending' | 'Error' | 'Terminating';

export interface InspectionResult {
  orderId: string;
  product: string;
  agentId: string;
  serialStatus: 'PASS' | 'FAIL' | 'SKIP';
  weightStatus: 'PASS' | 'FAIL' | 'SKIP';
  visionScore: number;
  serialScore: number;
  weightScore: number;
  overallScore: number;
  verdict: Verdict;
  timestamp: string;
  fraudIndicators: FraudIndicators;
  wardrobing?: WardrobingAssessment;
}

export interface FraudIndicators {
  serialMismatch: number;
  weightDeviation: number;
  visualTampering: number;
  barcodeAnomaly: number;
  behavioralRisk: number;
  temporalAnomaly: number;
}

export interface AuditLog {
  eventId: string;
  type: 'VERIFICATION' | 'VISION' | 'GATEWAY' | 'AUDIT';
  orderId: string;
  agentId: string;
  verdict: Verdict;
  score: number;
  timestamp: string;
  payload: Record<string, unknown>;
}

export interface PodStatus {
  name: string;
  service: string;
  replicas: number;
  ready: number;
  status: ServiceStatus;
  cpu: number;
  memory: number;
  restarts: number;
}

export interface SystemMetrics {
  pods: PodStatus[];
  latencyHistory: number[];
  throughputHistory: number[];
  redisEventRate: number[];
  hpaReplicas: number;
  timestamp: string;
}

export interface DashboardStats {
  totalInspections: number;
  fraudDetected: number;
  fraudPercent: number;
  fraudTrend: number;
  avgConfidence: number;
  avgLatencyMs: number;
  latencyTrend: number;
}

export interface FraudTrendPoint {
  date: string;
  genuine: number;
  fraud: number;
}

export interface CategoryPoint {
  category: string;
  count: number;
  color: string;
}

export interface InspectionFeedItem {
  orderId: string;
  product: string;
  agentId: string;
  serialStatus: 'PASS' | 'FAIL' | 'SKIP';
  weightStatus: 'PASS' | 'FAIL' | 'SKIP';
  visionScore: number;
  verdict: Verdict;
  timestamp: string;
}

export interface InspectionParams {
  orderId: string;
  product: string;
  serialNumber: string;
  weightGrams: number;
  agentId: string;
  referenceImageUrl?: string;
  returnedImageUrl?: string;
  wardrobing?: WardrobingChecks;
}

export type InspectionStep =
  | 'idle'
  | 'scanning'
  | 'details'
  | 'vision'
  | 'analyzing'
  | 'results';
