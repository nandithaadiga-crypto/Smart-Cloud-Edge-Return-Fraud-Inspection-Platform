'use client';

import { useEffect, useState } from 'react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from 'recharts';
import { TrendingUp } from 'lucide-react';
import { fetchFraudTrend } from '@/services/mockApi';
import type { FraudTrendPoint } from '@/types';

export default function FraudTrendChart() {
  const [data, setData] = useState<FraudTrendPoint[]>([]);

  useEffect(() => {
    fetchFraudTrend().then(setData);
    const id = setInterval(() => fetchFraudTrend().then(setData), 15000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="glass-card rounded-2xl p-5 border border-white/[0.08] h-full">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h3 className="text-sm font-semibold text-white">Fraud Detection Trend</h3>
          <p className="text-xs text-slate-500 mt-0.5">Last 7 days — genuine vs. fraud inspections</p>
        </div>
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-500/10 border border-cyan-500/20">
          <TrendingUp size={12} className="text-cyan-400" />
          <span className="text-xs text-cyan-400 font-medium">Live</span>
        </div>
      </div>

      <ResponsiveContainer width="100%" height={220}>
        <AreaChart data={data} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
          <defs>
            <linearGradient id="genuineGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.3} />
              <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id="fraudGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#ef4444" stopOpacity={0.3} />
              <stop offset="95%" stopColor="#ef4444" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
          <XAxis
            dataKey="date"
            tick={{ fill: '#64748b', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tick={{ fill: '#64748b', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              background: 'rgba(8,13,26,0.95)',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: '12px',
              color: '#e2e8f0',
              fontSize: '12px',
            }}
          />
          <Legend
            wrapperStyle={{ fontSize: '12px', color: '#94a3b8' }}
          />
          <Area
            type="monotone"
            dataKey="genuine"
            name="Genuine"
            stroke="#06b6d4"
            strokeWidth={2}
            fill="url(#genuineGrad)"
            dot={false}
          />
          <Area
            type="monotone"
            dataKey="fraud"
            name="Fraud"
            stroke="#ef4444"
            strokeWidth={2}
            fill="url(#fraudGrad)"
            dot={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
