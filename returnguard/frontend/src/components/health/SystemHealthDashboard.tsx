'use client';

import { useEffect, useState, useRef } from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import { Server, Zap, Database, Activity, ChevronUp, Cpu } from 'lucide-react';
import { fetchSystemMetrics } from '@/services/mockApi';
import type { SystemMetrics, PodStatus } from '@/types';
import { cn, randomBetween } from '@/lib/utils';

function PodCard({ pod }: { pod: PodStatus }) {
  const statusColors = {
    Running:     'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
    Pending:     'text-amber-400 bg-amber-500/10 border-amber-500/20',
    Error:       'text-red-400 bg-red-500/10 border-red-500/20',
    Terminating: 'text-orange-400 bg-orange-500/10 border-orange-500/20',
  };
  const serviceIcons: Record<string, React.ReactNode> = {
    gateway:      <Zap size={14} className="text-cyan-400" />,
    verification: <Activity size={14} className="text-indigo-400" />,
    vision:       <Cpu size={14} className="text-violet-400" />,
    audit:        <Server size={14} className="text-blue-400" />,
    redis:        <Database size={14} className="text-red-400" />,
    postgres:     <Database size={14} className="text-sky-400" />,
  };

  return (
    <div className="glass-card rounded-xl p-4 border border-white/[0.08] hover:border-white/[0.14] transition-all space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {serviceIcons[pod.service] ?? <Server size={14} />}
          <span className="text-xs font-semibold text-white capitalize">{pod.service}</span>
        </div>
        <span className={cn('text-[9px] font-bold px-2 py-0.5 rounded-full border', statusColors[pod.status])}>
          {pod.status}
        </span>
      </div>
      <p className="text-[9px] text-slate-600 font-mono truncate">{pod.name}</p>
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div>
          <p className="text-slate-600 text-[10px]">CPU</p>
          <div className="flex items-center gap-1 mt-0.5">
            <div className="flex-1 h-1 rounded-full bg-white/[0.08]">
              <div className={cn('h-full rounded-full', pod.cpu > 70 ? 'bg-red-500' : pod.cpu > 50 ? 'bg-amber-500' : 'bg-cyan-500')} style={{ width: `${pod.cpu}%` }} />
            </div>
            <span className="text-slate-400 w-8 text-right">{pod.cpu}%</span>
          </div>
        </div>
        <div>
          <p className="text-slate-600 text-[10px]">Memory</p>
          <div className="flex items-center gap-1 mt-0.5">
            <div className="flex-1 h-1 rounded-full bg-white/[0.08]">
              <div className={cn('h-full rounded-full', pod.memory > 70 ? 'bg-red-500' : pod.memory > 50 ? 'bg-amber-500' : 'bg-indigo-500')} style={{ width: `${pod.memory}%` }} />
            </div>
            <span className="text-slate-400 w-8 text-right">{pod.memory}%</span>
          </div>
        </div>
      </div>
      <div className="flex justify-between text-[10px] text-slate-500">
        <span>Restarts: <span className={pod.restarts > 0 ? 'text-amber-400' : 'text-slate-400'}>{pod.restarts}</span></span>
        <span>Pods: <span className="text-slate-300">{pod.ready}/{pod.replicas}</span></span>
      </div>
    </div>
  );
}

function MetricChart({ data, label, color, unit }: { data: number[]; label: string; color: string; unit: string }) {
  const chartData = data.map((v, i) => ({ t: i, v }));
  return (
    <div className="glass-card rounded-xl p-4 border border-white/[0.08]">
      <div className="flex justify-between items-center mb-3">
        <p className="text-xs font-semibold text-white">{label}</p>
        <span className="text-xs font-mono text-cyan-400">{data[data.length - 1]}{unit}</span>
      </div>
      <ResponsiveContainer width="100%" height={80}>
        <LineChart data={chartData}>
          <CartesianGrid strokeDasharray="2 2" stroke="rgba(255,255,255,0.04)" />
          <XAxis dataKey="t" hide />
          <YAxis hide />
          <Tooltip
            contentStyle={{ background: '#080d1a', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', fontSize: '11px', color: '#e2e8f0' }}
            formatter={(v) => [`${v}${unit}`, label]}
            labelFormatter={() => ''}
          />
          <Line type="monotone" dataKey="v" stroke={color} dot={false} strokeWidth={1.5} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function SystemHealthDashboard() {
  const [metrics, setMetrics]     = useState<SystemMetrics | null>(null);
  const [hpaReplicas, setHpa]     = useState(2);
  const [simulating, setSimulating] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    fetchSystemMetrics().then((m) => { setMetrics(m); setHpa(m.hpaReplicas); });
    intervalRef.current = setInterval(() => {
      fetchSystemMetrics().then((m) => setMetrics(m));
    }, 3000);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, []);

  const simulateScale = async () => {
    setSimulating(true);
    for (let r = hpaReplicas + 1; r <= 6; r++) {
      await new Promise<void>((res) => setTimeout(res, 800));
      setHpa(r);
    }
    setSimulating(false);
  };

  if (!metrics) {
    return (
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {[...Array(6)].map((_, i) => (
          <div key={i} className="glass-card rounded-xl p-4 border border-white/[0.08] animate-pulse h-32" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Pod Grid */}
      <div>
        <h3 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
          <Server size={15} className="text-cyan-400" /> Pod Status — Kubernetes Cluster
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
          {metrics.pods.map((pod) => <PodCard key={pod.name} pod={pod} />)}
        </div>
      </div>

      {/* Live Metrics Charts */}
      <div>
        <h3 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
          <Activity size={15} className="text-cyan-400" /> Live Performance Metrics
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <MetricChart data={metrics.latencyHistory}    label="API Response Latency"    color="#06b6d4" unit="ms" />
          <MetricChart data={metrics.throughputHistory} label="Request Throughput"       color="#6366f1" unit="/s" />
          <MetricChart data={metrics.redisEventRate}    label="Redis Event Stream"       color="#10b981" unit="ev/s" />
        </div>
      </div>

      {/* HPA Panel */}
      <div className="glass-card rounded-2xl p-5 border border-white/[0.08]">
        <h3 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
          <ChevronUp size={15} className="text-violet-400" /> Horizontal Pod Autoscaler — vision-service
        </h3>
        <div className="flex items-center gap-6 flex-wrap">
          <div className="text-center">
            <p className="text-xs text-slate-500 mb-1">Current Replicas</p>
            <div className="text-4xl font-black text-violet-400 tabular-nums">{hpaReplicas}</div>
          </div>
          <div className="text-center">
            <p className="text-xs text-slate-500 mb-1">Min</p>
            <div className="text-2xl font-bold text-slate-400">2</div>
          </div>
          <div className="text-center">
            <p className="text-xs text-slate-500 mb-1">Max</p>
            <div className="text-2xl font-bold text-slate-400">6</div>
          </div>
          <div>
            <p className="text-xs text-slate-500 mb-1.5">Scale-up at</p>
            <div className="flex items-center gap-2">
              <div className="w-24 h-2 rounded-full bg-white/[0.08]">
                <div className="h-full rounded-full bg-gradient-to-r from-amber-500 to-red-500" style={{ width: '70%' }} />
              </div>
              <span className="text-xs text-amber-400 font-semibold">70% CPU</span>
            </div>
          </div>
          {/* Replica dots */}
          <div className="flex gap-2 items-center">
            {[...Array(6)].map((_, i) => (
              <div
                key={i}
                className={cn(
                  'w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold border transition-all duration-500',
                  i < hpaReplicas
                    ? 'bg-violet-500/20 border-violet-500/40 text-violet-300'
                    : 'bg-white/[0.03] border-white/[0.08] text-slate-700'
                )}
              >
                {i < hpaReplicas ? '●' : '○'}
              </div>
            ))}
          </div>
          <button
            onClick={simulateScale}
            disabled={simulating || hpaReplicas >= 6}
            className="ml-auto px-4 py-2 rounded-lg bg-violet-500/20 border border-violet-500/30 text-violet-300 text-xs font-semibold hover:bg-violet-500/30 transition disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {simulating ? 'Scaling...' : hpaReplicas >= 6 ? 'Max Replicas' : '⬆ Simulate Scale-Up'}
          </button>
        </div>

        {/* Service dependency graph */}
        <div className="mt-5 pt-4 border-t border-white/[0.06]">
          <p className="text-xs text-slate-500 mb-3">Service Dependency Graph</p>
          <div className="flex items-center gap-2 text-xs flex-wrap">
            {['Browser', '→', 'Gateway', '→', 'Verification', '→', 'Redis'].map((n, i) => (
              <span key={i} className={i % 2 === 0
                ? 'px-3 py-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-cyan-300 font-medium'
                : 'text-slate-600 font-bold'}>{n}</span>
            ))}
          </div>
          <div className="flex items-center gap-2 text-xs flex-wrap mt-2">
            {['', '', '', '→', 'Vision', '→', 'Redis'].map((n, i) => (
              <span key={i} className={n && i % 2 === 0
                ? 'px-3 py-1.5 rounded-lg bg-violet-500/10 border border-violet-500/20 text-violet-300 font-medium'
                : 'text-slate-600 font-bold invisible first:visible'}>{n || '...'}</span>
            ))}
          </div>
          <div className="flex items-center gap-2 text-xs flex-wrap mt-2">
            {['', '', '', '→', 'Audit', '→', 'PostgreSQL'].map((n, i) => (
              <span key={i} className={n && i % 2 === 0
                ? 'px-3 py-1.5 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-300 font-medium'
                : 'text-slate-600 font-bold'}>{n || ''}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
