'use client';

import { useEffect, useState } from 'react';
import { RefreshCw, ChevronUp, ChevronDown, Minus } from 'lucide-react';
import { fetchInspectionFeed } from '@/services/mockApi';
import type { InspectionFeedItem, Verdict } from '@/types';
import { cn, formatTimestamp } from '@/lib/utils';

function VerdictBadge({ verdict }: { verdict: Verdict }) {
  const styles: Record<Verdict, string> = {
    GENUINE:        'bg-emerald-500/15 text-emerald-400 border-emerald-500/25',
    SUSPECTED_FRAUD:'bg-red-500/15 text-red-400 border-red-500/25',
    INCONCLUSIVE:   'bg-amber-500/15 text-amber-400 border-amber-500/25',
  };
  const labels: Record<Verdict, string> = {
    GENUINE:        'Genuine',
    SUSPECTED_FRAUD:'Fraud',
    INCONCLUSIVE:   'Unclear',
  };
  return (
    <span className={cn('text-[10px] font-semibold px-2 py-0.5 rounded-full border', styles[verdict])}>
      {labels[verdict]}
    </span>
  );
}

function StatusDot({ status }: { status: 'PASS' | 'FAIL' | 'SKIP' }) {
  const styles = { PASS: 'text-emerald-400', FAIL: 'text-red-400', SKIP: 'text-slate-500' };
  const icons  = { PASS: <ChevronUp size={12}/>, FAIL: <ChevronDown size={12}/>, SKIP: <Minus size={12}/> };
  return <span className={cn('font-semibold flex items-center gap-0.5', styles[status])}>{icons[status]}{status}</span>;
}

export default function InspectionFeed() {
  const [items, setItems]       = useState<InspectionFeedItem[]>([]);
  const [loading, setLoading]   = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = async (showRefresh = false) => {
    if (showRefresh) setRefreshing(true);
    const data = await fetchInspectionFeed();
    setItems(data);
    setLoading(false);
    setRefreshing(false);
  };

  useEffect(() => {
    load();
    const id = setInterval(() => load(), 5000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="glass-card rounded-2xl border border-white/[0.08]">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.06]">
        <div>
          <h3 className="text-sm font-semibold text-white">Live Inspection Feed</h3>
          <p className="text-xs text-slate-500 mt-0.5">Auto-refreshes every 5 seconds</p>
        </div>
        <button
          onClick={() => load(true)}
          className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-all"
        >
          <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-white/[0.05]">
              {['Order ID', 'Product', 'Agent', 'Serial', 'Weight', 'Vision Score', 'Verdict', 'Time'].map((h) => (
                <th key={h} className="px-4 py-3 text-left font-medium text-slate-500 whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              [...Array(5)].map((_, i) => (
                <tr key={i} className="border-b border-white/[0.03]">
                  {[...Array(8)].map((__, j) => (
                    <td key={j} className="px-4 py-3">
                      <div className="h-3 bg-white/[0.06] rounded animate-pulse w-20" />
                    </td>
                  ))}
                </tr>
              ))
            ) : items.map((item, i) => (
              <tr
                key={item.orderId + i}
                className="border-b border-white/[0.03] hover:bg-white/[0.02] transition-colors"
              >
                <td className="px-4 py-3 font-mono text-cyan-400">{item.orderId}</td>
                <td className="px-4 py-3 text-slate-300 max-w-[140px] truncate">{item.product}</td>
                <td className="px-4 py-3 text-slate-400 font-mono">{item.agentId}</td>
                <td className="px-4 py-3"><StatusDot status={item.serialStatus} /></td>
                <td className="px-4 py-3"><StatusDot status={item.weightStatus} /></td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <div className="w-16 h-1.5 rounded-full bg-white/[0.1]">
                      <div
                        className={cn('h-full rounded-full', item.visionScore >= 75 ? 'bg-emerald-500' : item.visionScore >= 45 ? 'bg-amber-500' : 'bg-red-500')}
                        style={{ width: `${item.visionScore}%` }}
                      />
                    </div>
                    <span className="text-slate-400">{item.visionScore}%</span>
                  </div>
                </td>
                <td className="px-4 py-3"><VerdictBadge verdict={item.verdict} /></td>
                <td className="px-4 py-3 text-slate-500 font-mono">{formatTimestamp(item.timestamp)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
