'use client';

import { useEffect, useState } from 'react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { fetchCategoryBreakdown } from '@/services/mockApi';
import type { CategoryPoint } from '@/types';

export default function CategoryBreakdown() {
  const [data, setData] = useState<CategoryPoint[]>([]);

  useEffect(() => {
    fetchCategoryBreakdown().then(setData);
    const id = setInterval(() => fetchCategoryBreakdown().then(setData), 20000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="glass-card rounded-2xl p-5 border border-white/[0.08] h-full">
      <div className="mb-4">
        <h3 className="text-sm font-semibold text-white">Inspections by Category</h3>
        <p className="text-xs text-slate-500 mt-0.5">Product type distribution today</p>
      </div>

      <ResponsiveContainer width="100%" height={200}>
        <PieChart>
          <Pie
            data={data}
            cx="50%"
            cy="50%"
            innerRadius={55}
            outerRadius={80}
            paddingAngle={3}
            dataKey="count"
            nameKey="category"
          >
            {data.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={entry.color} stroke="transparent" />
            ))}
          </Pie>
          <Tooltip
            contentStyle={{
              background: 'rgba(8,13,26,0.95)',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: '10px',
              color: '#e2e8f0',
              fontSize: '12px',
            }}
            formatter={(value) => [value, 'Inspections']}
          />
          <Legend
            wrapperStyle={{ fontSize: '11px', color: '#94a3b8' }}
            formatter={(value) => <span style={{ color: '#94a3b8' }}>{value}</span>}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
