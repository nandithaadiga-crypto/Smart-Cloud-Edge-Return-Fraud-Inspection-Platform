'use client';

import { Fragment, useEffect, useState } from 'react';
import { RefreshCw, ChevronDown, ChevronRight, Filter } from 'lucide-react';
import { fetchAuditLogs } from '@/services/mockApi';
import type { AuditLog, Verdict } from '@/types';
import { cn, formatTimestamp } from '@/lib/utils';

function VerdictBadge({ verdict }: { verdict: Verdict }) {
  const s: Record<Verdict, string> = {
    GENUINE:        'bg-emerald-500/15 text-emerald-400 border-emerald-500/25',
    SUSPECTED_FRAUD:'bg-red-500/15 text-red-400 border-red-500/25',
    INCONCLUSIVE:   'bg-amber-500/15 text-amber-400 border-amber-500/25',
  };
  return (
    <span className={cn('text-[10px] font-semibold px-2 py-0.5 rounded-full border', s[verdict])}>
      {verdict === 'GENUINE' ? 'Genuine' : verdict === 'SUSPECTED_FRAUD' ? 'Fraud' : 'Unclear'}
    </span>
  );
}

function TypeBadge({ type }: { type: AuditLog['type'] }) {
  const styles: Record<string, string> = {
    VERIFICATION: 'bg-cyan-500/10 text-cyan-400',
    VISION:       'bg-violet-500/10 text-violet-400',
    GATEWAY:      'bg-blue-500/10 text-blue-400',
    AUDIT:        'bg-indigo-500/10 text-indigo-400',
  };
  return (
    <span className={cn('text-[10px] font-mono font-semibold px-2 py-0.5 rounded', styles[type] ?? '')}>
      {type}
    </span>
  );
}

export default function AuditLogViewer() {
  const [logs, setLogs]         = useState<AuditLog[]>([]);
  const [loading, setLoading]   = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [typeFilter, setType]   = useState<string>('ALL');
  const [verdictFilter, setVerdict] = useState<string>('ALL');
  const [live, setLive]         = useState(false);

  const load = async () => {
    setLoading(true);
    const data = await fetchAuditLogs();
    setLogs(data);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (!live) return;
    const id = setInterval(load, 3000);
    return () => clearInterval(id);
  }, [live]);

  const filtered = logs
    .filter((l) => typeFilter === 'ALL' || l.type === typeFilter)
    .filter((l) => verdictFilter === 'ALL' || l.verdict === verdictFilter);

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="glass-card rounded-2xl p-4 border border-white/[0.08] flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <Filter size={14} className="text-slate-500" />
          <span className="text-xs text-slate-500">Filter:</span>
        </div>

        <select
          value={typeFilter}
          onChange={(e) => setType(e.target.value)}
          className="px-3 py-1.5 rounded-lg bg-white/[0.05] border border-white/[0.1] text-xs text-white focus:outline-none focus:border-cyan-500/50"
        >
          <option value="ALL">All Types</option>
          <option value="VERIFICATION">Verification</option>
          <option value="VISION">Vision</option>
          <option value="GATEWAY">Gateway</option>
          <option value="AUDIT">Audit</option>
        </select>

        <select
          value={verdictFilter}
          onChange={(e) => setVerdict(e.target.value)}
          className="px-3 py-1.5 rounded-lg bg-white/[0.05] border border-white/[0.1] text-xs text-white focus:outline-none focus:border-cyan-500/50"
        >
          <option value="ALL">All Verdicts</option>
          <option value="GENUINE">Genuine</option>
          <option value="SUSPECTED_FRAUD">Fraud</option>
          <option value="INCONCLUSIVE">Inconclusive</option>
        </select>

        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={() => setLive((l) => !l)}
            className={cn(
              'flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition',
              live
                ? 'bg-cyan-500/15 border-cyan-500/30 text-cyan-400'
                : 'bg-white/[0.04] border-white/[0.1] text-slate-400 hover:text-white'
            )}
          >
            <span className={cn('w-1.5 h-1.5 rounded-full', live ? 'bg-cyan-400 animate-pulse' : 'bg-slate-500')} />
            {live ? 'Live' : 'Paused'}
          </button>
          <button
            onClick={load}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Stats summary */}
      <div className="grid grid-cols-4 gap-3">
        {[
          { label: 'Total Events', value: logs.length, color: 'text-cyan-400' },
          { label: 'Fraud Events', value: logs.filter(l => l.verdict === 'SUSPECTED_FRAUD').length, color: 'text-red-400' },
          { label: 'Genuine', value: logs.filter(l => l.verdict === 'GENUINE').length, color: 'text-emerald-400' },
          { label: 'Avg Score', value: `${Math.round(logs.reduce((s, l) => s + l.score, 0) / (logs.length || 1))}%`, color: 'text-indigo-400' },
        ].map((s) => (
          <div key={s.label} className="glass-card rounded-xl p-3 border border-white/[0.07] text-center">
            <p className="text-xs text-slate-500">{s.label}</p>
            <p className={cn('text-xl font-bold mt-1', s.color)}>{s.value}</p>
          </div>
        ))}
      </div>

      {/* Log table */}
      <div className="glass-card rounded-2xl border border-white/[0.08] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-white/[0.05]">
                {['', 'Event ID', 'Type', 'Order ID', 'Agent', 'Verdict', 'Score', 'Time'].map((h) => (
                  <th key={h} className="px-4 py-3 text-left font-medium text-slate-500 whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                [...Array(8)].map((_, i) => (
                  <tr key={i} className="border-b border-white/[0.03]">
                    {[...Array(8)].map((__, j) => (
                      <td key={j} className="px-4 py-3">
                        <div className="h-3 bg-white/[0.06] rounded animate-pulse w-20" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : filtered.map((log) => (
                <Fragment key={log.eventId}>
                  <tr
                    className="border-b border-white/[0.03] hover:bg-white/[0.02] transition-colors cursor-pointer"
                    onClick={() => setExpanded(expanded === log.eventId ? null : log.eventId)}
                  >
                    <td className="px-3 py-3 text-slate-600">
                      {expanded === log.eventId ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                    </td>
                    <td className="px-4 py-3 font-mono text-cyan-400/80 whitespace-nowrap">{log.eventId.slice(0, 20)}…</td>
                    <td className="px-4 py-3"><TypeBadge type={log.type} /></td>
                    <td className="px-4 py-3 font-mono text-slate-300">{log.orderId}</td>
                    <td className="px-4 py-3 text-slate-400">{log.agentId}</td>
                    <td className="px-4 py-3"><VerdictBadge verdict={log.verdict} /></td>
                    <td className="px-4 py-3">
                      <span className={cn('font-semibold', log.score >= 75 ? 'text-emerald-400' : log.score >= 45 ? 'text-amber-400' : 'text-red-400')}>
                        {log.score}%
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-500 font-mono">{formatTimestamp(log.timestamp)}</td>
                  </tr>
                  {expanded === log.eventId && (
                    <tr className="border-b border-white/[0.03]">
                      <td colSpan={8} className="px-6 py-4 bg-white/[0.015]">
                        <pre className="text-[10px] text-slate-400 overflow-auto max-h-40 font-mono">
                          {JSON.stringify({ eventId: log.eventId, type: log.type, orderId: log.orderId, agentId: log.agentId, verdict: log.verdict, score: log.score, timestamp: log.timestamp, payload: log.payload }, null, 2)}
                        </pre>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
