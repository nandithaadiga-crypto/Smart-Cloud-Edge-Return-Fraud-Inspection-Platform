'use client';

import { useEffect, useState } from 'react';
import { ScanLine, AlertTriangle, Zap, TrendingUp, TrendingDown } from 'lucide-react';
import { fetchDashboardStats } from '@/services/mockApi';
import type { DashboardStats } from '@/types';
import { cn } from '@/lib/utils';

function StatCard({
  title, value, sub, icon: Icon, iconColor, trend, trendLabel,
}: {
  title: string;
  value: string | number;
  sub?: string;
  icon: React.ElementType;
  iconColor: string;
  trend?: number;
  trendLabel?: string;
}) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const target = typeof value === 'number' ? value : 0;
    if (target === 0) return;
    let start = 0;
    const step = Math.ceil(target / 40);
    const id = setInterval(() => {
      start += step;
      if (start >= target) { setDisplay(target); clearInterval(id); }
      else setDisplay(start);
    }, 20);
    return () => clearInterval(id);
  }, [value]);

  const isPositiveTrend = trend !== undefined && trend > 0;

  return (
    <div className="glass-card rounded-2xl p-5 border border-white/[0.08] hover:border-white/[0.14] transition-all duration-300 group">
      <div className="flex items-start justify-between mb-4">
        <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center', iconColor)}>
          <Icon size={18} className="text-white" />
        </div>
        {trend !== undefined && (
          <div className={cn(
            'flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-full',
            isPositiveTrend ? 'text-emerald-400 bg-emerald-500/10' : 'text-red-400 bg-red-500/10'
          )}>
            {isPositiveTrend ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
            {Math.abs(trend)}%
          </div>
        )}
      </div>
      <div className="space-y-1">
        <p className="text-xs text-slate-500 font-medium uppercase tracking-wider">{title}</p>
        <p className="text-3xl font-bold text-white tabular-nums">
          {typeof value === 'number' ? display.toLocaleString() : value}
        </p>
        {sub && <p className="text-xs text-slate-500">{sub}</p>}
        {trendLabel && <p className="text-xs text-slate-500">{trendLabel}</p>}
      </div>
    </div>
  );
}

export default function StatsCards() {
  const [stats, setStats] = useState<DashboardStats | null>(null);

  useEffect(() => {
    fetchDashboardStats().then(setStats);
    const id = setInterval(() => fetchDashboardStats().then(setStats), 10000);
    return () => clearInterval(id);
  }, []);

  if (!stats) {
    return (
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="glass-card rounded-2xl p-5 border border-white/[0.08] animate-pulse h-36" />
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
      <StatCard
        title="Inspections Today"
        value={stats.totalInspections}
        sub="Across all agents"
        icon={ScanLine}
        iconColor="bg-gradient-to-br from-cyan-500 to-blue-600"
        trend={12}
        trendLabel="vs. yesterday"
      />
      <StatCard
        title="Fraud Detected"
        value={stats.fraudDetected}
        sub={`${stats.fraudPercent}% detection rate`}
        icon={AlertTriangle}
        iconColor="bg-gradient-to-br from-red-500 to-rose-600"
        trend={stats.fraudTrend}
        trendLabel="vs. last week"
      />
      <StatCard
        title="Avg. Confidence"
        value={`${stats.avgConfidence}%`}
        sub="Model certainty score"
        icon={Zap}
        iconColor="bg-gradient-to-br from-amber-500 to-orange-600"
      />
      <StatCard
        title="P99 Latency"
        value={`${stats.avgLatencyMs}ms`}
        sub="End-to-end inspection"
        icon={TrendingUp}
        iconColor="bg-gradient-to-br from-emerald-500 to-teal-600"
        trend={-stats.latencyTrend > 0 ? -stats.latencyTrend : stats.latencyTrend}
        trendLabel="latency improvement"
      />
    </div>
  );
}
