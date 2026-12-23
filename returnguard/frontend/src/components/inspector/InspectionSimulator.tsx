'use client';

import { useState, useRef, useCallback } from 'react';
import dynamic from 'next/dynamic';
import {
  ScanLine, Package, Camera, Play, CheckCircle2, XCircle, AlertCircle,
  RotateCcw, ThumbsUp, ThumbsDown, Flag, ChevronRight, Loader2, Upload,
  Barcode, QrCode, Keyboard, Zap, X, Sparkles, ShieldAlert,
} from 'lucide-react';
import DecisionModal, { Decision } from './DecisionModal';
import {
  RadarChart, Radar, PolarGrid, PolarAngleAxis, ResponsiveContainer,
} from 'recharts';
import { useInspection, AnalysisStepState } from '@/hooks/useInspection';
import { PRODUCTS, AGENTS } from '@/services/mockApi';
import type {
  InspectionParams,
  Verdict,
  TagSealStatus,
  FestivalEvent,
  PolicyAction,
} from '@/types';
import { cn, generateOrderId, randomBetween } from '@/lib/utils';

const BARCODE_PRODUCT_MAP: Array<{ match: RegExp; productId: string; product: string; weightGrams: number; isApparel?: boolean }> = [
  { match: /^PROD001$|^AB[0-9]{4}[A-Z][0-9A-Z]{5}$/i, productId: 'PROD001', product: 'iPhone 15 Pro',                      weightGrams: 187  },
  { match: /^PROD002$|^R[0-9A-Z]{13}$/i,               productId: 'PROD002', product: 'Samsung Galaxy S24',                 weightGrams: 232  },
  { match: /^PROD004$|^ABC123DEF456$/i,                productId: 'PROD004', product: 'MacBook Air M2',                     weightGrams: 1610 },
  { match: /^PROD005$|^FRAUDLAPTOP12$/i,               productId: 'PROD005', product: 'Dell XPS 15',                        weightGrams: 1860 },
  { match: /^PROD009$|^[0-9]{7}[A-Z]$/i,               productId: 'PROD009', product: 'Sony WH-1000XM5',                    weightGrams: 250  },
  { match: /^PROD015$|^SA[0-9]{11}$/i,                 productId: 'PROD015', product: 'PS5 Controller',                     weightGrams: 3900 },
  { match: /^PROD017$|^XKW[0-9]{9}[A-Z]$/i,            productId: 'PROD017', product: 'Nintendo Switch OLED',               weightGrams: 420  },
  { match: /^PROD021$|^NV[0-9]{4}[A-Z]{2,5}[0-9]{2,4}$/i, productId: 'PROD021', product: 'Navratri Mirror-Work Chaniya Choli', weightGrams: 1850, isApparel: true },
  { match: /^PROD022$|^WD[0-9]{4}[A-Z]{2,5}[0-9]{2,4}$/i, productId: 'PROD022', product: 'Bridal Velvet Zardozi Lehenga Set',  weightGrams: 3400, isApparel: true },
  { match: /^PROD023$|^DW[0-9]{4}[A-Z]{2,5}[0-9]{2,4}$/i, productId: 'PROD023', product: 'Royal Silk Embroidered Sherwani',    weightGrams: 1450, isApparel: true },
];

const APPAREL_PRODUCTS = new Set([
  'Navratri Mirror-Work Chaniya Choli',
  'Bridal Velvet Zardozi Lehenga Set',
  'Royal Silk Embroidered Sherwani',
  'Sequin Festive Anarkali Gown',
  'Banarasi Pure Gold Zari Saree',
]);

function resolveBarcodeMatch(code: string, productId?: string) {
  if (productId) {
    const byId = BARCODE_PRODUCT_MAP.find((entry) => entry.productId === productId);
    if (byId) return byId;
  }
  return BARCODE_PRODUCT_MAP.find((entry) => entry.match.test(code.trim())) ?? null;
}

// Lazy-load camera scanner (needs browser APIs — no SSR)
const BarcodeScanner = dynamic(() => import('./BarcodeScanner'), { ssr: false });
// Lazy-load demo barcode sheet
const DemoBarcodes = dynamic(() => import('./DemoBarcodes'), { ssr: false });

// ── Sub-components ──────────────────────────────────────────────────────────

function StepIndicator({ current, steps }: { current: number; steps: string[] }) {
  return (
    <div className="flex items-center gap-0 mb-8 overflow-x-auto">
      {steps.map((label, i) => (
        <div key={label} className="flex items-center">
          <div className="flex flex-col items-center gap-1">
            <div className={cn(
              'w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold border-2 transition-all',
              i < current  ? 'bg-cyan-500 border-cyan-500 text-white' :
              i === current ? 'bg-transparent border-cyan-400 text-cyan-400 shadow-[0_0_12px_rgba(6,182,212,0.4)]' :
              'bg-transparent border-white/[0.15] text-slate-500'
            )}>
              {i < current ? <CheckCircle2 size={14} /> : i + 1}
            </div>
            <span className={cn('text-[9px] whitespace-nowrap font-medium',
              i <= current ? 'text-cyan-400' : 'text-slate-600'
            )}>{label}</span>
          </div>
          {i < steps.length - 1 && (
            <div className={cn('w-12 h-px mx-1 mb-5', i < current ? 'bg-cyan-500' : 'bg-white/[0.1]')} />
          )}
        </div>
      ))}
    </div>
  );
}

function AnalysisStep({ step, index }: { step: AnalysisStepState; index: number }) {
  const icons = {
    pending: <div className="w-4 h-4 rounded-full border-2 border-white/20" />,
    running: <Loader2 size={16} className="text-cyan-400 animate-spin" />,
    done:    <CheckCircle2 size={16} className="text-emerald-400" />,
    error:   <XCircle size={16} className="text-red-400" />,
  };
  const colors = {
    pending: 'text-slate-500',
    running: 'text-cyan-300',
    done:    'text-emerald-400',
    error:   'text-red-400',
  };
  const stepColors = ['text-blue-400','text-indigo-400','text-violet-400','text-purple-400','text-pink-400'];

  return (
    <div className={cn(
      'flex items-center gap-3 px-4 py-3 rounded-xl border transition-all duration-300',
      step.status === 'running' ? 'bg-cyan-500/5 border-cyan-500/20' :
      step.status === 'done'    ? 'bg-emerald-500/5 border-emerald-500/15' :
      step.status === 'error'   ? 'bg-red-500/5 border-red-500/15' :
      'bg-white/[0.02] border-white/[0.06]'
    )}>
      <span className={stepColors[index]}>{icons[step.status]}</span>
      <span className={cn('text-sm flex-1', colors[step.status])}>{step.label}</span>
      {step.durationMs && (
        <span className="text-xs text-slate-500 font-mono">{step.durationMs}ms</span>
      )}
    </div>
  );
}

function ConfidenceBar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="space-y-1.5">
      <div className="flex justify-between text-xs">
        <span className="text-slate-400">{label}</span>
        <span className={cn('font-semibold', color)}>{value}%</span>
      </div>
      <div className="h-2 bg-white/[0.08] rounded-full overflow-hidden">
        <div
          className={cn('h-full rounded-full transition-all duration-1000', color.replace('text-', 'bg-'))}
          style={{ width: `${value}%` }}
        />
      </div>
    </div>
  );
}

// ── Scan-method pill selector ────────────────────────────────────────────────

type ScanMode = 'camera' | 'manual' | 'demo';

function ScanModeSelector({
  mode, onChange,
}: { mode: ScanMode; onChange: (m: ScanMode) => void }) {
  const opts: Array<{ key: ScanMode; label: string; icon: React.ReactNode }> = [
    { key: 'camera', label: 'Camera Scan', icon: <QrCode size={13} /> },
    { key: 'demo',   label: 'Demo Sheet',  icon: <Barcode size={13} /> },
    { key: 'manual', label: 'Type Manual', icon: <Keyboard size={13} /> },
  ];
  return (
    <div className="flex gap-2 p-1 bg-white/[0.04] rounded-xl border border-white/[0.08]">
      {opts.map((o) => (
        <button
          key={o.key}
          onClick={() => onChange(o.key)}
          className={cn(
            'flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-all',
            mode === o.key
              ? 'bg-gradient-to-r from-cyan-500 to-indigo-600 text-white shadow-lg shadow-cyan-500/20'
              : 'text-slate-400 hover:text-white hover:bg-white/[0.06]'
          )}
        >
          {o.icon} {o.label}
        </button>
      ))}
    </div>
  );
}

// ── Live scan indicator ──────────────────────────────────────────────────────

function LiveScanPreview({ onOpenCamera }: { onOpenCamera: () => void }) {
  return (
    <div
      onClick={onOpenCamera}
      className="relative h-36 rounded-xl border-2 border-dashed border-cyan-500/30 bg-black/30 overflow-hidden flex items-center justify-center cursor-pointer hover:border-cyan-400/60 transition group"
    >
      {/* Fake barcode stripes */}
      <div className="absolute inset-0 flex items-center justify-center opacity-10 group-hover:opacity-20 transition">
        <div className="flex gap-0.5">
          {[...Array(32)].map((_, i) => (
            <div
              key={i}
              className={cn('bg-cyan-400 rounded-sm',
                i % 4 === 0 ? 'w-1.5 h-20' : i % 3 === 0 ? 'w-0.5 h-16' : i % 2 === 0 ? 'w-1 h-20' : 'w-px h-14'
              )}
            />
          ))}
        </div>
      </div>
      {/* Animated scan line */}
      <div
        className="absolute w-full h-0.5 bg-gradient-to-r from-transparent via-cyan-400 to-transparent shadow-[0_0_10px_rgba(6,182,212,0.9)]"
        style={{ animation: 'scanline 2s ease-in-out infinite' }}
      />
      {/* CTA */}
      <div className="relative z-10 text-center px-4">
        <div className="w-12 h-12 rounded-2xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center mx-auto mb-2 group-hover:bg-cyan-500/30 transition">
          <Camera size={22} className="text-cyan-400" />
        </div>
        <p className="text-sm font-semibold text-white">Open Camera Scanner</p>
        <p className="text-[10px] text-slate-500 mt-0.5">Code128 · QR · EAN-13 · UPC-A · Code39</p>
      </div>
    </div>
  );
}

// ── Main component ───────────────────────────────────────────────────────────

const STEP_LABELS = ['Scan Product', 'Enter Details', 'Vision Capture', 'Analyzing', 'Results'];

export default function InspectionSimulator() {
  const inspection = useInspection();

  // Form state
  const [orderId,       setOrderId]       = useState(() => generateOrderId());
  const [product,       setProduct]       = useState(PRODUCTS[0]);
  const [serialNumber,  setSerialNumber]  = useState('');
  const [weightGrams,   setWeightGrams]   = useState('');
  const [agentId,       setAgentId]       = useState(AGENTS[0]);
  const [warehouseImg,  setWarehouseImg]  = useState<string | null>(null);
  const [returnImg,     setReturnImg]     = useState<string | null>(null);

  // Barcode UI state
  const [scanMode,      setScanMode]      = useState<ScanMode>('camera');
  const [cameraOpen,    setCameraOpen]    = useState(false);
  const [scannedSerial, setScannedSerial] = useState('');
  const [showDemoSheet, setShowDemoSheet] = useState(false);

  // Festival / Apparel Anti-Wardrobing state
  const [wardrobingEnabled,       setWardrobingEnabled]       = useState(false);
  const [tagSealStatus,           setTagSealStatus]           = useState<TagSealStatus>('INTACT');
  const [festivalEvent,           setFestivalEvent]           = useState<FestivalEvent>('NAVRATRI_DANDIYA');
  const [daysSinceDelivery,       setDaysSinceDelivery]       = useState(2);
  const [perfumeOrSweatDetected,  setPerfumeOrSweatDetected]  = useState(false);
  const [makeupOrStainDetected,   setMakeupOrStainDetected]   = useState(false);
  const [hemOrStitchAltered,      setHemOrStitchAltered]      = useState(false);
  const [missingAccessories,      setMissingAccessories]      = useState(false);
  const [customerReturnCount90d,  setCustomerReturnCount90d]  = useState(1);

  // Decision modal state
  const [decisionOpen,   setDecisionOpen]   = useState(false);
  const [pendingDecision, setPendingDecision] = useState<Decision>('approve');
  const [finalDecision,  setFinalDecision]  = useState<{ decision: Decision; note: string } | null>(null);

  const warehouseRef = useRef<HTMLInputElement>(null);
  const returnRef    = useRef<HTMLInputElement>(null);

  const stepIndex = {
    idle: 0, scanning: 0, details: 1, vision: 2, analyzing: 3, results: 4,
  }[inspection.step];

  // ── Handlers ────────────────────────────────────────────────────────────

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>, setter: (s: string) => void) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => setter(ev.target?.result as string);
    reader.readAsDataURL(file);
  };

  const { goToDetails } = inspection;

  /** Called by the camera scanner or image upload when a barcode is decoded */
  const handleCameraScan = useCallback((value: string) => {
    const cleaned = value.trim();
    const matched = resolveBarcodeMatch(cleaned);
    setCameraOpen(false);
    setScannedSerial(cleaned);
    setSerialNumber(cleaned);
    if (matched) {
      setProduct(matched.product);
      setWeightGrams(String(matched.weightGrams));
      if (matched.isApparel) setWardrobingEnabled(true);
    }
    // Advance to details step automatically
    goToDetails();
  }, [goToDetails]);

  /** Called when the user clicks a barcode card in DemoBarcodes */
  const handleDemoSelect = useCallback((serial: string, weight: number, productId: string) => {
    const matched = resolveBarcodeMatch(serial, productId);
    setSerialNumber(serial);
    setWeightGrams(String(weight));
    setScannedSerial(serial);
    if (matched) {
      setProduct(matched.product);
      if (matched.isApparel) {
        setWardrobingEnabled(true);
        if (serial.includes('USED')) {
          setTagSealStatus('MISSING_OR_CUT');
          setMakeupOrStainDetected(true);
          setPerfumeOrSweatDetected(true);
          setMissingAccessories(true);
          setDaysSinceDelivery(1);
          setCustomerReturnCount90d(4);
        }
      }
    }
    setShowDemoSheet(false);
    goToDetails();
  }, [goToDetails]);

  const handleAnalyze = () => {
    const params: InspectionParams = {
      orderId,
      product,
      serialNumber: serialNumber || `SN-${randomBetween(100000, 999999)}`,
      weightGrams: parseFloat(weightGrams) || randomBetween(150, 500),
      agentId,
      referenceImageUrl: warehouseImg ?? undefined,
      returnedImageUrl:  returnImg ?? undefined,
      wardrobing: wardrobingEnabled ? {
        enabled: true,
        tagSealStatus,
        festivalEvent,
        daysSinceDelivery,
        perfumeOrSweatDetected,
        makeupOrStainDetected,
        hemOrStitchAltered,
        missingAccessories,
        customerReturnCount90d,
      } : undefined,
    };
    inspection.analyze(params);
  };

  const handleReset = () => {
    inspection.reset();
    setOrderId(generateOrderId());
    setWarehouseImg(null);
    setReturnImg(null);
    setSerialNumber('');
    setWeightGrams('');
    setScannedSerial('');
    setScanMode('camera');
    setShowDemoSheet(false);
    setFinalDecision(null);
    setDecisionOpen(false);
    setTagSealStatus('INTACT');
    setPerfumeOrSweatDetected(false);
    setMakeupOrStainDetected(false);
    setHemOrStitchAltered(false);
    setMissingAccessories(false);
    setCustomerReturnCount90d(1);
  };

  const openDecision = (d: Decision) => {
    setPendingDecision(d);
    setDecisionOpen(true);
  };

  const handleDecisionConfirm = (decision: Decision, note: string) => {
    setFinalDecision({ decision, note });
    setDecisionOpen(false);
  };

  const verdictStyle: Record<Verdict, { bg: string; border: string; text: string; icon: React.ReactNode }> = {
    GENUINE:        { bg: 'bg-emerald-500/10', border: 'border-emerald-500/30', text: 'text-emerald-400', icon: <CheckCircle2 size={48} className="text-emerald-400" /> },
    SUSPECTED_FRAUD:{ bg: 'bg-red-500/10',     border: 'border-red-500/30',     text: 'text-red-400',     icon: <XCircle     size={48} className="text-red-400" /> },
    INCONCLUSIVE:   { bg: 'bg-amber-500/10',   border: 'border-amber-500/30',   text: 'text-amber-400',   icon: <AlertCircle size={48} className="text-amber-400" /> },
  };

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="max-w-3xl mx-auto space-y-6">

      {/* Camera scanner modal */}
      {cameraOpen && (
        <BarcodeScanner
          onScan={handleCameraScan}
          onClose={() => setCameraOpen(false)}
        />
      )}

      {/* Decision confirmation modal */}
      {decisionOpen && inspection.result && (
        <DecisionModal
          decision={pendingDecision}
          orderId={inspection.result.orderId}
          product={inspection.result.product}
          serial={scannedSerial || serialNumber}
          confidence={inspection.result.overallScore}
          onConfirm={handleDecisionConfirm}
          onCancel={() => setDecisionOpen(false)}
        />
      )}

      {/* Title bar */}
      <div className="glass-card rounded-2xl p-5 border border-white/[0.08]">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-500 to-indigo-600 flex items-center justify-center">
            <ScanLine size={18} className="text-white" />
          </div>
          <div className="flex-1">
            <h2 className="text-base font-bold text-white">Live Agent Inspection Simulator</h2>
            <p className="text-xs text-slate-500">Simulate doorstep return fraud detection in real-time</p>
          </div>
          {scannedSerial && (
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25">
              <Zap size={11} className="text-emerald-400" />
              <span className="text-[10px] font-mono text-emerald-300 max-w-[120px] truncate">{scannedSerial}</span>
            </div>
          )}
        </div>
      </div>

      {/* Step indicator */}
      <StepIndicator current={stepIndex} steps={STEP_LABELS} />

      {/* ── STEP 0: Scan ── */}
      {(inspection.step === 'idle' || inspection.step === 'scanning') && (
        <div className="glass-card rounded-2xl p-6 border border-white/[0.08] space-y-5">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Package size={16} className="text-cyan-400" />
            Step 1 — Scan Product or Tamper Tag
          </h3>

          {/* Inspection Domain Toggle: Electronics vs Festival Apparel Anti-Wardrobing */}
          <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-white/[0.03] border border-white/[0.08]">
            <div className="flex items-center gap-2.5">
              <Sparkles size={16} className={wardrobingEnabled ? 'text-fuchsia-400' : 'text-slate-500'} />
              <div>
                <p className="text-xs font-semibold text-white">Festival &amp; Apparel Anti-Wardrobing Mode</p>
                <p className="text-[10px] text-slate-500">Catches one-day Dandiya / Diwali / wedding wear-and-return abuse</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const next = !wardrobingEnabled;
                setWardrobingEnabled(next);
                if (next && !APPAREL_PRODUCTS.has(product)) {
                  setProduct('Navratri Mirror-Work Chaniya Choli');
                  setWeightGrams('1850');
                }
              }}
              className={cn(
                'px-3 py-1.5 rounded-lg text-[11px] font-bold border transition whitespace-nowrap',
                wardrobingEnabled
                  ? 'bg-fuchsia-500/20 border-fuchsia-500/40 text-fuchsia-300'
                  : 'bg-white/[0.04] border-white/[0.1] text-slate-400 hover:text-white'
              )}
            >
              {wardrobingEnabled ? '👗 Apparel Mode ON' : 'Enable Apparel Mode'}
            </button>
          </div>

          {/* Scan mode selector */}
          <ScanModeSelector mode={scanMode} onChange={(m) => {
            setScanMode(m);
            if (m === 'demo') setShowDemoSheet(true);
            else setShowDemoSheet(false);
          }} />

          {/* Camera mode */}
          {scanMode === 'camera' && (
            <LiveScanPreview onOpenCamera={() => setCameraOpen(true)} />
          )}

          {/* Demo sheet mode */}
          {scanMode === 'demo' && (
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4 max-h-[500px] overflow-y-auto">
              <DemoBarcodes onSelect={handleDemoSelect} />
            </div>
          )}

          {/* Manual type mode */}
          {scanMode === 'manual' && (
            <div className="space-y-3">
              <div>
                <label className="text-xs text-slate-500 mb-1.5 block">Type / Paste Serial Number</label>
                <div className="relative">
                  <input
                    placeholder="e.g. AB1234B56789"
                    value={serialNumber}
                    onChange={(e) => setSerialNumber(e.target.value)}
                    className="w-full px-3 py-2.5 pr-10 rounded-lg bg-white/[0.05] border border-white/[0.1] text-sm text-white font-mono focus:outline-none focus:border-cyan-500/50 transition placeholder:text-slate-700"
                  />
                  {serialNumber && (
                    <button
                      onClick={() => setSerialNumber('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              </div>
              {/* Quick-pick blacklisted serials */}
              <div>
                <p className="text-[10px] text-slate-600 mb-2">Quick-fill test serials:</p>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { serial: 'AB1234B56789',  label: '✅ Genuine iPhone',     color: 'border-emerald-500/30 text-emerald-400' },
                    { serial: 'NV2026DRESS01', label: '✅ Unworn Dress',       color: 'border-emerald-500/30 text-emerald-400' },
                    { serial: 'NV2026USED99',  label: '👗 Dandiya Wardrobing', color: 'border-fuchsia-500/30 text-fuchsia-400' },
                    { serial: 'AB1234C56789',  label: '🚨 Stolen Serial',      color: 'border-red-500/30 text-red-400' },
                  ].map(({ serial, label, color }) => (
                    <button
                      key={serial}
                      onClick={() => {
                        setSerialNumber(serial);
                        const matched = resolveBarcodeMatch(serial);
                        if (matched) {
                          setProduct(matched.product);
                          setWeightGrams(String(matched.weightGrams));
                          setWardrobingEnabled(Boolean(matched.isApparel));
                          if (serial === 'NV2026USED99') {
                            setTagSealStatus('MISSING_OR_CUT');
                            setFestivalEvent('NAVRATRI_DANDIYA');
                            setDaysSinceDelivery(1);
                            setMakeupOrStainDetected(true);
                            setPerfumeOrSweatDetected(true);
                            setMissingAccessories(true);
                            setCustomerReturnCount90d(4);
                          }
                        }
                      }}
                      className={cn(
                        'px-2.5 py-1 rounded-lg border text-[10px] font-semibold transition hover:opacity-80',
                        color,
                        'bg-white/[0.03]'
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Order ID */}
          <div className="grid grid-cols-2 gap-4 pt-1">
            <div>
              <label className="text-xs text-slate-500 mb-1.5 block">Order ID</label>
              <input
                value={orderId}
                onChange={(e) => setOrderId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-white/[0.05] border border-white/[0.1] text-sm text-white font-mono focus:outline-none focus:border-cyan-500/50 transition"
              />
            </div>
            <div>
              <label className="text-xs text-slate-500 mb-1.5 block">Product</label>
              <select
                value={product}
                onChange={(e) => {
                  const val = e.target.value;
                  setProduct(val);
                  if (APPAREL_PRODUCTS.has(val)) setWardrobingEnabled(true);
                }}
                className="w-full px-3 py-2 rounded-lg bg-[#0a0f1e] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-cyan-500/50 transition"
              >
                {PRODUCTS.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
          </div>

          {/* Continue button (only shown in camera/manual modes, demo mode auto-advances) */}
          {scanMode !== 'demo' && (
            <button
              onClick={inspection.goToDetails}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 text-white text-sm font-semibold hover:opacity-90 transition flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/20"
            >
              <ScanLine size={16} />
              {scannedSerial ? 'Barcode Captured — Continue' : 'Continue to Details'}
              <ChevronRight size={16} />
            </button>
          )}
        </div>
      )}

      {/* ── STEP 1: Details ── */}
      {inspection.step === 'details' && (
        <div className="glass-card rounded-2xl p-6 border border-white/[0.08] space-y-5">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Keyboard size={15} className="text-cyan-400" />
            Step 2 — Inspection Details
          </h3>

          {/* Show scanned serial badge */}
          {scannedSerial && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-cyan-500/8 border border-cyan-500/20">
              <Zap size={13} className="text-cyan-400 flex-shrink-0" />
              <div>
                <p className="text-[10px] text-slate-500">Barcode scanned</p>
                <p className="text-xs font-mono text-cyan-300">{scannedSerial}</p>
              </div>
              <button
                onClick={() => setCameraOpen(true)}
                className="ml-auto text-[10px] text-cyan-500 hover:text-cyan-300 transition"
              >
                Re-scan
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-slate-500 mb-1.5 block">Serial Number</label>
              <input
                placeholder="e.g. AB1234C56789"
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-white/[0.05] border border-white/[0.1] text-sm text-white font-mono focus:outline-none focus:border-cyan-500/50 transition"
              />
              <p className="text-[10px] text-slate-600 mt-1">Leave blank for auto-generated demo value</p>
            </div>
            <div>
              <label className="text-xs text-slate-500 mb-1.5 block">Measured Weight (grams)</label>
              <input
                type="number"
                placeholder="e.g. 187"
                value={weightGrams}
                onChange={(e) => setWeightGrams(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-white/[0.05] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-cyan-500/50 transition"
              />
              <p className="text-[10px] text-slate-600 mt-1">±15% tolerance from baseline</p>
            </div>
            <div>
              <label className="text-xs text-slate-500 mb-1.5 block">Agent ID</label>
              <select
                value={agentId}
                onChange={(e) => setAgentId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0a0f1e] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-cyan-500/50 transition"
              >
                {AGENTS.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-500 mb-1.5 block">Tolerance Mode</label>
              <div className="px-3 py-2 rounded-lg bg-white/[0.03] border border-white/[0.08] text-xs text-slate-300 flex items-center justify-between">
                <span>{wardrobingEnabled || APPAREL_PRODUCTS.has(product) ? 'Strict Apparel (±5%)' : 'Standard Goods (±15%)'}</span>
                <button
                  type="button"
                  onClick={() => setWardrobingEnabled((v) => !v)}
                  className="text-[10px] text-fuchsia-400 hover:text-fuchsia-300 font-semibold"
                >
                  {wardrobingEnabled ? 'Disable Wardrobing' : 'Enable Wardrobing'}
                </button>
              </div>
            </div>
          </div>

          {/* Anti-Wardrobing Doorstep Checklist */}
          {(wardrobingEnabled || APPAREL_PRODUCTS.has(product)) && (
            <div className="rounded-xl border border-fuchsia-500/25 bg-fuchsia-500/[0.04] p-4 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-fuchsia-300 flex items-center gap-1.5 uppercase tracking-wider">
                  <Sparkles size={13} /> Anti-Wardrobing &amp; 360° Tag Inspection
                </h4>
                <span className="text-[10px] text-slate-400">Festival Wear Protection</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] text-slate-400 mb-1 block">360° External Security Seal</label>
                  <select
                    value={tagSealStatus}
                    onChange={(e) => setTagSealStatus(e.target.value as TagSealStatus)}
                    className="w-full px-2.5 py-2 rounded-lg bg-[#0a0f1e] border border-white/[0.1] text-xs text-white focus:outline-none focus:border-fuchsia-500/50"
                  >
                    <option value="INTACT">✅ Intact &amp; Unbroken</option>
                    <option value="TUCKED_OR_CREASED">⚠️ Tucked / Creased Tag</option>
                    <option value="TAMPERED_OR_REATTACHED">🚨 Re-glued / Tampered</option>
                    <option value="MISSING_OR_CUT">🚨 Cut / Missing Seal</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] text-slate-400 mb-1 block">Festival / Event Window</label>
                  <select
                    value={festivalEvent}
                    onChange={(e) => setFestivalEvent(e.target.value as FestivalEvent)}
                    className="w-full px-2.5 py-2 rounded-lg bg-[#0a0f1e] border border-white/[0.1] text-xs text-white focus:outline-none focus:border-fuchsia-500/50"
                  >
                    <option value="NAVRATRI_DANDIYA">Navratri / Dandiya</option>
                    <option value="DIWALI">Diwali Festive</option>
                    <option value="WEDDING_SEASON">Wedding / Sangeet</option>
                    <option value="EID_FESTIVE">Eid / Puja</option>
                    <option value="NEW_YEAR">New Year Party</option>
                    <option value="NONE">Regular Day</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] text-slate-400 mb-1 block">Days After Delivery / Past 90d Returns</label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={daysSinceDelivery}
                      onChange={(e) => setDaysSinceDelivery(Number(e.target.value) || 0)}
                      title="Days since delivery"
                      className="w-1/2 px-2.5 py-2 rounded-lg bg-white/[0.05] border border-white/[0.1] text-xs text-white"
                    />
                    <input
                      type="number"
                      min={0}
                      max={30}
                      value={customerReturnCount90d}
                      onChange={(e) => setCustomerReturnCount90d(Number(e.target.value) || 0)}
                      title="Customer festive returns in last 90 days"
                      className="w-1/2 px-2.5 py-2 rounded-lg bg-white/[0.05] border border-white/[0.1] text-xs text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Doorstep physical wear checkboxes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                {[
                  { checked: perfumeOrSweatDetected, set: setPerfumeOrSweatDetected, label: 'Perfume / Sweat / Deodorant Odor' },
                  { checked: makeupOrStainDetected,  set: setMakeupOrStainDetected,  label: 'Makeup / Haldi / Hemline Dust Stain' },
                  { checked: hemOrStitchAltered,     set: setHemOrStitchAltered,     label: 'Safety-Pin / Temporary Stitch Marks' },
                  { checked: missingAccessories,     set: setMissingAccessories,     label: 'Missing Dupatta / Latkan / Garment Bag' },
                ].map((item) => (
                  <label
                    key={item.label}
                    className={cn(
                      'flex items-center gap-2.5 px-3 py-2 rounded-lg border text-xs cursor-pointer transition',
                      item.checked
                        ? 'bg-red-500/10 border-red-500/35 text-red-300'
                        : 'bg-white/[0.02] border-white/[0.08] text-slate-300 hover:border-white/[0.16]'
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={item.checked}
                      onChange={(e) => item.set(e.target.checked)}
                      className="accent-fuchsia-500"
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <button
            onClick={inspection.goToVision}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 text-white text-sm font-semibold hover:opacity-90 transition flex items-center justify-center gap-2"
          >
            Continue to Vision Capture <ChevronRight size={16} />
          </button>
        </div>
      )}

      {/* ── STEP 2: Vision ── */}
      {inspection.step === 'vision' && (
        <div className="glass-card rounded-2xl p-6 border border-white/[0.08] space-y-5">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Camera size={16} className="text-cyan-400" /> Step 3 — Vision Capture
          </h3>
          <div className="grid grid-cols-2 gap-4">
            {/* Warehouse image */}
            <div>
              <p className="text-xs text-slate-500 mb-2">Warehouse Reference Image</p>
              <input ref={warehouseRef} type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload(e, setWarehouseImg)} />
              <button
                onClick={() => warehouseRef.current?.click()}
                className="w-full h-36 rounded-xl border-2 border-dashed border-white/[0.12] hover:border-cyan-500/40 transition flex flex-col items-center justify-center gap-2 bg-white/[0.02] overflow-hidden"
              >
                {warehouseImg ? (
                  <img src={warehouseImg} alt="Warehouse" className="w-full h-full object-cover rounded-xl" />
                ) : (
                  <>
                    <Upload size={24} className="text-slate-500" />
                    <span className="text-xs text-slate-500">Upload Reference Photo</span>
                  </>
                )}
              </button>
            </div>
            {/* Return image */}
            <div>
              <p className="text-xs text-slate-500 mb-2">Returned Item Photo</p>
              <input ref={returnRef} type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload(e, setReturnImg)} />
              <button
                onClick={() => returnRef.current?.click()}
                className="w-full h-36 rounded-xl border-2 border-dashed border-white/[0.12] hover:border-cyan-500/40 transition flex flex-col items-center justify-center gap-2 bg-white/[0.02] overflow-hidden"
              >
                {returnImg ? (
                  <img src={returnImg} alt="Returned" className="w-full h-full object-cover rounded-xl" />
                ) : (
                  <>
                    <Camera size={24} className="text-slate-500" />
                    <span className="text-xs text-slate-500">Upload Returned Item Photo</span>
                  </>
                )}
              </button>
            </div>
          </div>
          <p className="text-xs text-slate-500 text-center">
            Upload both photos to run live RGB histogram + edge &amp; hemline wear comparison (optional in demo mode)
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                setWarehouseImg('/demo/demo-dandiya-warehouse.png');
                setReturnImg('/demo/demo-dandiya-warehouse.png');
              }}
              className="px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[11px] font-semibold hover:bg-emerald-500/20 transition"
            >
              Load Unworn Dress Pair
            </button>
            <button
              type="button"
              onClick={() => {
                setWarehouseImg('/demo/demo-dandiya-warehouse.png');
                setReturnImg('/demo/demo-dandiya-returned-worn.png');
              }}
              className="px-3 py-1.5 rounded-lg bg-fuchsia-500/10 border border-fuchsia-500/30 text-fuchsia-300 text-[11px] font-semibold hover:bg-fuchsia-500/20 transition"
            >
              Load Worn Dandiya Dress Pair
            </button>
            <button
              type="button"
              onClick={() => {
                setWarehouseImg('/demo/demo-dandiya-warehouse.png');
                setReturnImg('/demo/demo-barcode-genuine.png');
              }}
              className="px-3 py-1.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-[11px] font-semibold hover:bg-red-500/20 transition"
            >
              Load Swapped-Box Pair
            </button>
          </div>
          <button
            onClick={handleAnalyze}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 text-white text-sm font-semibold hover:opacity-90 transition flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/25"
          >
            <Play size={16} /> Run Full Inspection
          </button>
        </div>
      )}

      {/* ── STEP 3: Analyzing ── */}
      {inspection.step === 'analyzing' && (
        <div className="glass-card rounded-2xl p-6 border border-white/[0.08] space-y-4">
          <div className="text-center mb-4">
            <div className="w-14 h-14 rounded-full bg-cyan-500/10 border border-cyan-500/25 flex items-center justify-center mx-auto mb-3">
              <Loader2 size={28} className="text-cyan-400 animate-spin" />
            </div>
            <h3 className="text-base font-semibold text-white">Running Inspection Pipeline</h3>
            <p className="text-xs text-slate-500 mt-1">Routing through microservices...</p>
          </div>
          <div className="space-y-2">
            {inspection.analysisSteps.map((s, i) => (
              <AnalysisStep key={i} step={s} index={i} />
            ))}
          </div>
        </div>
      )}

      {/* ── STEP 4: Results ── */}
      {inspection.step === 'results' && inspection.result && (() => {
        const r = inspection.result;
        const vs = verdictStyle[r.verdict];
        const radarData = [
          { axis: 'Serial',   value: r.fraudIndicators.serialMismatch },
          { axis: 'Weight',   value: r.fraudIndicators.weightDeviation },
          { axis: 'Visual',   value: r.fraudIndicators.visualTampering },
          { axis: 'Barcode',  value: r.fraudIndicators.barcodeAnomaly },
          { axis: 'Behavior', value: r.fraudIndicators.behavioralRisk },
          { axis: 'Temporal', value: r.fraudIndicators.temporalAnomaly },
        ];

        return (
          <div className="space-y-4">
            {/* Verdict banner */}
            <div className={cn('rounded-2xl p-6 border flex flex-col items-center text-center', vs.bg, vs.border)}>
              {vs.icon}
              <h3 className={cn('text-2xl font-black mt-3 tracking-wide', vs.text)}>
                {r.verdict === 'GENUINE' ? '✅ GENUINE ITEM' : r.verdict === 'SUSPECTED_FRAUD' ? '🚨 SUSPECTED FRAUD' : '⚠️ INCONCLUSIVE'}
              </h3>
              <p className="text-slate-400 text-sm mt-1">
                Order <span className="font-mono text-white">{r.orderId}</span> · {r.product}
              </p>
              {scannedSerial && (
                <div className="mt-2 flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.06] border border-white/[0.1]">
                  <Barcode size={11} className="text-slate-400" />
                  <span className="text-[10px] font-mono text-slate-300">{scannedSerial}</span>
                </div>
              )}
              <div className="mt-3 px-4 py-2 rounded-full bg-white/[0.06] border border-white/[0.1]">
                <span className="text-xs text-slate-400">Overall Confidence: </span>
                <span className={cn('text-lg font-bold ml-1', vs.text)}>{r.overallScore}%</span>
              </div>
            </div>

            {/* Sub-scores + Radar */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="glass-card rounded-2xl p-5 border border-white/[0.08] space-y-4">
                <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Sub-Scores</h4>
                <ConfidenceBar label="Serial Verification" value={r.serialScore} color="text-cyan-400" />
                <ConfidenceBar label="Weight Verification" value={r.weightScore} color="text-indigo-400" />
                <ConfidenceBar label="Visual Similarity"   value={r.visionScore} color="text-violet-400" />
                <div className="pt-2 border-t border-white/[0.06] space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Serial Status</span>
                    <span className={r.serialStatus === 'PASS' ? 'text-emerald-400' : 'text-red-400'}>{r.serialStatus}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Weight Status</span>
                    <span className={r.weightStatus === 'PASS' ? 'text-emerald-400' : 'text-red-400'}>{r.weightStatus}</span>
                  </div>
                </div>
              </div>

              <div className="glass-card rounded-2xl p-5 border border-white/[0.08]">
                <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Fraud Risk Radar</h4>
                <ResponsiveContainer width="100%" height={180}>
                  <RadarChart data={radarData}>
                    <PolarGrid stroke="rgba(255,255,255,0.08)" />
                    <PolarAngleAxis dataKey="axis" tick={{ fill: '#64748b', fontSize: 10 }} />
                    <Radar
                      dataKey="value"
                      stroke={r.verdict === 'GENUINE' ? '#06b6d4' : r.verdict === 'SUSPECTED_FRAUD' ? '#ef4444' : '#f59e0b'}
                      fill={r.verdict === 'GENUINE' ? '#06b6d4' : r.verdict === 'SUSPECTED_FRAUD' ? '#ef4444' : '#f59e0b'}
                      fillOpacity={0.15}
                      strokeWidth={1.5}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Festival Apparel Anti-Wardrobing Verdict Card */}
            {r.wardrobing && (() => {
              const w = r.wardrobing;
              const policyLabels: Record<PolicyAction, { label: string; style: string }> = {
                APPROVE_FULL_REFUND:          { label: '✅ Approve Full Refund (Unworn)',       style: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300' },
                SUPERVISOR_REVIEW:            { label: '⚠️ Hold for Supervisor Physical Check', style: 'bg-amber-500/15 border-amber-500/30 text-amber-300' },
                STORE_CREDIT_OR_CLEANING_FEE: { label: '💳 Store Credit / 35% Cleaning Fee',    style: 'bg-amber-500/15 border-amber-500/30 text-amber-300' },
                REJECT_WARDROBING_FRAUD:      { label: '🚨 Reject Refund — Wardrobing Fraud',   style: 'bg-red-500/15 border-red-500/30 text-red-300' },
              };
              const pInfo = policyLabels[w.policyAction];
              return (
                <div className="glass-card rounded-2xl p-5 border border-fuchsia-500/25 bg-fuchsia-500/[0.03] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-fuchsia-300 uppercase tracking-wider flex items-center gap-1.5">
                      <ShieldAlert size={14} /> Festival Anti-Wardrobing Assessment
                    </h4>
                    <span className={cn('px-3 py-1 rounded-full border text-[11px] font-bold', pInfo.style)}>
                      {pInfo.label}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-3">
                      <p className="text-[10px] text-slate-500">Wardrobing Risk</p>
                      <p className={cn('text-lg font-black mt-0.5', w.riskScore >= 55 ? 'text-red-400' : w.riskScore >= 25 ? 'text-amber-400' : 'text-emerald-400')}>
                        {w.riskScore}%
                      </p>
                    </div>
                    <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-3">
                      <p className="text-[10px] text-slate-500">Economy Protected</p>
                      <p className="text-lg font-black text-cyan-400 mt-0.5">
                        ₹{w.estimatedLossPreventedInr.toLocaleString('en-IN')}
                      </p>
                    </div>
                    <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-3">
                      <p className="text-[10px] text-slate-500">CV Hemline Wear</p>
                      <p className="text-lg font-bold text-slate-200 mt-0.5">
                        {w.hemlineWearPct !== undefined ? `${w.hemlineWearPct}%` : 'N/A'}
                      </p>
                    </div>
                    <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-3">
                      <p className="text-[10px] text-slate-500">CV Crease Shift</p>
                      <p className="text-lg font-bold text-slate-200 mt-0.5">
                        {w.creaseWearPct !== undefined ? `${w.creaseWearPct}%` : 'N/A'}
                      </p>
                    </div>
                  </div>

                  {w.signals.length > 0 ? (
                    <div className="space-y-1.5 pt-1">
                      <p className="text-[10px] text-slate-500 uppercase font-semibold">Detected Fraud / Abuse Signals</p>
                      <ul className="space-y-1">
                        {w.signals.map((sig) => (
                          <li key={sig} className="text-xs text-red-300/90 flex items-center gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-fuchsia-400 flex-shrink-0" />
                            {sig}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <p className="text-xs text-emerald-400/90">No festival wear, stain, odor, or tamper-tag anomalies detected.</p>
                  )}
                </div>
              );
            })()}

            {/* Action buttons */}
            <div className="grid grid-cols-3 gap-3">
              {finalDecision ? (
                /* Show what decision was made */
                <div className={cn(
                  'col-span-3 flex items-center justify-center gap-3 py-4 rounded-xl border text-sm font-bold',
                  finalDecision.decision === 'approve' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' :
                  finalDecision.decision === 'flag'    ? 'bg-amber-500/10 border-amber-500/30 text-amber-400' :
                  'bg-red-500/10 border-red-500/30 text-red-400'
                )}>
                  <CheckCircle2 size={18} />
                  {finalDecision.decision === 'approve' ? '✅ Refund Approved & Issued' :
                   finalDecision.decision === 'flag'    ? '⚠️ Flagged for Supervisor Review' :
                   '🚨 Return Rejected — Refund Blocked'}
                </div>
              ) : (
                <>
                  <button
                    onClick={() => openDecision('approve')}
                    className="py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-sm font-semibold hover:bg-emerald-500/20 active:scale-95 transition flex items-center justify-center gap-2"
                  >
                    <ThumbsUp size={15} /> Approve Refund
                  </button>
                  <button
                    onClick={() => openDecision('flag')}
                    className="py-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-400 text-sm font-semibold hover:bg-amber-500/20 active:scale-95 transition flex items-center justify-center gap-2"
                  >
                    <Flag size={15} /> Flag for Review
                  </button>
                  <button
                    onClick={() => openDecision('reject')}
                    className="py-3 rounded-xl bg-red-500/10 border border-red-500/25 text-red-400 text-sm font-semibold hover:bg-red-500/20 active:scale-95 transition flex items-center justify-center gap-2"
                  >
                    <ThumbsDown size={15} /> Reject Return
                  </button>
                </>
              )}
            </div>
            <button
              onClick={handleReset}
              className="w-full py-3 rounded-xl bg-white/[0.05] border border-white/[0.1] text-slate-300 text-sm font-medium hover:bg-white/[0.08] transition flex items-center justify-center gap-2"
            >
              <RotateCcw size={15} /> Start New Inspection
            </button>
          </div>
        );
      })()}
    </div>
  );
}
