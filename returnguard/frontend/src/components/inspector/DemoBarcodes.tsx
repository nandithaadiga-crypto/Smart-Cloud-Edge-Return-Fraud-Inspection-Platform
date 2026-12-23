'use client';

/**
 * DemoBarcodes.tsx
 * Renders scannable Code-128 barcodes for every demo product
 * using JsBarcode drawn onto HTML5 <canvas> elements.
 * Users can click any barcode to auto-fill the serial number.
 */

import { useEffect, useRef } from 'react';
import { Barcode, Copy, Check, Printer } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';

export interface DemoBarcode {
  productId: string;
  productName: string;
  serial: string;
  weight: number;
  category: string;
  status: 'genuine' | 'blacklisted' | 'weight-trap' | 'wardrobing';
  statusLabel: string;
  note: string;
}

export const DEMO_BARCODES: DemoBarcode[] = [
  // ── FESTIVAL APPAREL (ANTI-WARDROBING) ─────────────────────────────
  { productId: 'PROD021', productName: 'Navratri Mirror-Work Chaniya Choli', serial: 'NV2026DRESS01', weight: 1850, category: 'Festival Apparel', status: 'genuine',    statusLabel: '✅ Unworn Seal',   note: '360° tamper seal intact + ₹14,999 baseline' },
  { productId: 'PROD021', productName: 'Dandiya Chaniya Choli (POST-EVENT)', serial: 'NV2026USED99',  weight: 1620, category: 'Festival Apparel', status: 'wardrobing', statusLabel: '👗 Wardrobing',    note: 'Returned 1d post-Navratri — missing dupatta & cut tag' },
  { productId: 'PROD023', productName: 'Royal Silk Sherwani (DIWALI TAG)',   serial: 'DW2026SHER02',  weight: 1450, category: 'Festival Apparel', status: 'wardrobing', statusLabel: '👗 Wardrobing',    note: 'Tamper ribbon creased / fragrance detected after Diwali' },
  // ── GENUINE ────────────────────────────────────────────────────────
  { productId: 'PROD001', productName: 'iPhone 15 Pro',          serial: 'AB1234B56789', weight: 187, category: 'Smartphones',   status: 'genuine',      statusLabel: '✅ Genuine',    note: 'Valid serial + correct weight' },
  { productId: 'PROD002', productName: 'Samsung Galaxy S24 Ultra', serial: 'R0A1B2C3D4E5G', weight: 232, category: 'Smartphones', status: 'genuine',      statusLabel: '✅ Genuine',    note: 'Valid serial + correct weight' },
  { productId: 'PROD015', productName: 'PlayStation 5',           serial: 'SA12345678902', weight: 3900, category: 'Gaming',      status: 'genuine',      statusLabel: '✅ Genuine',    note: 'Valid serial + correct weight' },
  { productId: 'PROD017', productName: 'Nintendo Switch OLED',    serial: 'XKW123456789B', weight: 420, category: 'Gaming',       status: 'genuine',      statusLabel: '✅ Genuine',    note: 'Valid serial + correct weight' },
  { productId: 'PROD004', productName: 'MacBook Pro 14" M3',      serial: 'ABC123DEF456', weight: 1610, category: 'Laptops',      status: 'genuine',      statusLabel: '✅ Genuine',    note: 'Valid serial + correct weight' },
  { productId: 'PROD009', productName: 'Sony WH-1000XM5',         serial: '1234567B',      weight: 250, category: 'Headphones',   status: 'genuine',      statusLabel: '✅ Genuine',    note: 'Valid serial + correct weight' },

  // ── BLACKLISTED (stolen / counterfeit / fraud) ─────────────────────
  { productId: 'PROD001', productName: 'iPhone 15 Pro (STOLEN)',  serial: 'AB1234C56789', weight: 187, category: 'Smartphones',   status: 'blacklisted',  statusLabel: '🚨 Blacklisted', note: 'Reported stolen — Chicago, IL' },
  { productId: 'PROD002', productName: 'Galaxy S24 (STOLEN IMEI)',serial: 'R0A1B2C3D4E5F', weight: 232, category: 'Smartphones',  status: 'blacklisted',  statusLabel: '🚨 Blacklisted', note: 'IMEI flagged by carrier' },
  { productId: 'PROD015', productName: 'PS5 (PAWN-SHOP HOLD)',    serial: 'SA12345678901', weight: 3900, category: 'Gaming',      status: 'blacklisted',  statusLabel: '🚨 Blacklisted', note: 'Pawn-shop hold notice' },
  { productId: 'PROD001', productName: 'iPhone 15 Pro (FRAUD)',   serial: 'AB7777G88888', weight: 187, category: 'Smartphones',   status: 'blacklisted',  statusLabel: '🚨 Blacklisted', note: 'Fraud ring #FR-2024-0042' },
  { productId: 'PROD005', productName: 'Dell XPS 15 (FRAUD RING)',serial: 'FRAUDLAPTOP12', weight: 1860, category: 'Laptops',     status: 'blacklisted',  statusLabel: '🚨 Blacklisted', note: '12 cross-store return claims' },

  // ── WEIGHT TRAPS (genuine serial, wrong weight) ────────────────────
  { productId: 'PROD001', productName: 'iPhone 15 Pro (EMPTY BOX)',   serial: 'AB1234B56789', weight: 50,   category: 'Smartphones', status: 'weight-trap', statusLabel: '⚖️ Weight Trap', note: '187g expected → 50g entered → −73%' },
  { productId: 'PROD015', productName: 'PS5 (BRICK INSIDE)',          serial: 'SA12345678902', weight: 1200, category: 'Gaming',    status: 'weight-trap', statusLabel: '⚖️ Weight Trap', note: '3900g expected → 1200g → −69%' },
  { productId: 'PROD004', productName: 'MacBook Pro (STUFFED BOX)',   serial: 'ABC123DEF456', weight: 2800, category: 'Laptops',    status: 'weight-trap', statusLabel: '⚖️ Weight Trap', note: '1610g expected → 2800g → +74%' },
];

// ── Single barcode card ───────────────────────────────────────────────

function BarcodeCard({
  item,
  onSelect,
}: {
  item: DemoBarcode;
  onSelect: (serial: string, weight: number, productId: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!canvasRef.current) return;
    // Dynamically import JsBarcode to avoid SSR issues
    import('jsbarcode').then(({ default: JsBarcode }) => {
      try {
        JsBarcode(canvasRef.current!, item.serial, {
          format: 'CODE128',
          width: 1.6,
          height: 55,
          displayValue: true,
          fontSize: 9,
          textMargin: 3,
          margin: 6,
          background: '#0d1117',
          lineColor: item.status === 'genuine'
            ? '#34d399'
            : item.status === 'blacklisted'
            ? '#f87171'
            : item.status === 'wardrobing'
            ? '#e879f9'
            : '#fbbf24',
          fontOptions: 'bold',
          font: 'monospace',
        });
      } catch {
        // JsBarcode may throw on special chars — render text fallback
        const ctx = canvasRef.current!.getContext('2d');
        if (ctx) {
          canvasRef.current!.width = 240;
          canvasRef.current!.height = 70;
          ctx.fillStyle = '#0d1117';
          ctx.fillRect(0, 0, 240, 70);
          ctx.fillStyle = '#94a3b8';
          ctx.font = '11px monospace';
          ctx.fillText(item.serial, 10, 40);
        }
      }
    });
  }, [item.serial, item.status]);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    await navigator.clipboard.writeText(item.serial);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const borderColor = {
    genuine: 'border-emerald-500/25 hover:border-emerald-500/50',
    blacklisted: 'border-red-500/25 hover:border-red-500/50',
    'weight-trap': 'border-amber-500/25 hover:border-amber-500/50',
    wardrobing: 'border-fuchsia-500/25 hover:border-fuchsia-500/50',
  }[item.status];

  const badgeBg = {
    genuine: 'bg-emerald-500/10 text-emerald-400',
    blacklisted: 'bg-red-500/10 text-red-400',
    'weight-trap': 'bg-amber-500/10 text-amber-400',
    wardrobing: 'bg-fuchsia-500/10 text-fuchsia-400',
  }[item.status];

  return (
    <div
      onClick={() => onSelect(item.serial, item.weight, item.productId)}
      className={cn(
        'glass-card rounded-2xl border p-4 cursor-pointer transition-all duration-200 group',
        borderColor,
        'bg-white/[0.02] hover:bg-white/[0.04]'
      )}
    >
      {/* Product name + status badge */}
      <div className="flex items-start justify-between gap-2 mb-3">
        <div>
          <p className="text-xs font-semibold text-white leading-tight">{item.productName}</p>
          <p className="text-[10px] text-slate-500 mt-0.5">{item.category} · {item.weight}g</p>
        </div>
        <span className={cn('text-[9px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap', badgeBg)}>
          {item.statusLabel}
        </span>
      </div>

      {/* Barcode canvas */}
      <div className="flex justify-center bg-[#0d1117] rounded-xl overflow-hidden mb-3 py-1">
        <canvas ref={canvasRef} className="max-w-full" />
      </div>

      {/* Serial + actions */}
      <div className="flex items-center justify-between gap-2">
        <code className="text-[10px] text-slate-400 font-mono truncate">{item.serial}</code>
        <div className="flex gap-1 flex-shrink-0">
          <button
            onClick={handleCopy}
            className="w-6 h-6 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center transition"
            title="Copy serial"
          >
            {copied ? <Check size={10} className="text-emerald-400" /> : <Copy size={10} className="text-slate-400" />}
          </button>
        </div>
      </div>

      {/* Note */}
      <p className="text-[9px] text-slate-600 mt-2 leading-relaxed">{item.note}</p>

      {/* Click hint */}
      <div className="mt-2 text-[9px] text-cyan-500/50 group-hover:text-cyan-400 transition text-center">
        Click to auto-fill → inspection form
      </div>
    </div>
  );
}

// ── Main export ───────────────────────────────────────────────────────

interface DemoBarcodesProps {
  onSelect: (serial: string, weight: number, productId: string) => void;
}

export default function DemoBarcodes({ onSelect }: DemoBarcodesProps) {
  const [filter, setFilter] = useState<'all' | 'genuine' | 'blacklisted' | 'weight-trap' | 'wardrobing'>('all');

  const filters: Array<{ key: typeof filter; label: string; color: string }> = [
    { key: 'all',          label: 'All Barcodes',     color: 'border-white/20 text-slate-300 hover:border-white/40' },
    { key: 'genuine',      label: '✅ Genuine',       color: 'border-emerald-500/30 text-emerald-400 hover:border-emerald-400' },
    { key: 'wardrobing',   label: '👗 Wardrobing',    color: 'border-fuchsia-500/30 text-fuchsia-400 hover:border-fuchsia-400' },
    { key: 'blacklisted',  label: '🚨 Blacklisted',   color: 'border-red-500/30 text-red-400 hover:border-red-400' },
    { key: 'weight-trap',  label: '⚖️ Weight Trap',   color: 'border-amber-500/30 text-amber-400 hover:border-amber-400' },
  ];

  const visible = filter === 'all' ? DEMO_BARCODES : DEMO_BARCODES.filter((b) => b.status === filter);

  const handlePrint = () => window.print();

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2">
          <Barcode size={18} className="text-cyan-400" />
          <h3 className="text-sm font-semibold text-white">Demo Barcode Sheet</h3>
          <span className="text-[10px] text-slate-500 ml-1">— scan or click to auto-fill</span>
        </div>
        <button
          onClick={handlePrint}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.05] border border-white/[0.1] text-slate-400 text-xs font-medium hover:bg-white/[0.1] transition"
        >
          <Printer size={12} />
          Print for Camera Scan
        </button>
      </div>

      {/* Filter tabs */}
      <div className="flex flex-wrap gap-2">
        {filters.map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={cn(
              'px-3 py-1.5 rounded-xl border text-[11px] font-semibold transition',
              f.color,
              filter === f.key ? 'bg-white/[0.08]' : 'bg-transparent'
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* How to use tip */}
      <div className="px-4 py-3 rounded-xl bg-cyan-500/5 border border-cyan-500/15 text-xs text-cyan-300/70 space-y-1">
        <p className="font-semibold text-cyan-400">How to use these barcodes:</p>
        <p>① <strong>Camera scan:</strong> Click "Scan Barcode" in the inspection form → point your camera at any barcode below.</p>
        <p>② <strong>Print sheet:</strong> Click "Print for Camera Scan" → print this page → scan with the inspection camera.</p>
        <p>③ <strong>Quick fill:</strong> Click any card to instantly auto-fill the serial + weight into the inspection form.</p>
      </div>

      {/* Barcode grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {visible.map((item, i) => (
          <BarcodeCard key={`${item.serial}-${i}`} item={item} onSelect={onSelect} />
        ))}
      </div>

      {/* Print styles are in globals.css */}
    </div>
  );
}
