// src/hooks/useMetrics.ts
'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { SystemMetrics, DashboardStats } from '@/types';
import { fetchSystemMetrics, fetchDashboardStats } from '@/services/mockApi';
import { randomBetween, clamp } from '@/lib/utils';

export function useMetrics(intervalMs = 3000) {
  const [metrics, setMetrics] = useState<SystemMetrics | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    const data = await fetchSystemMetrics();
    setMetrics(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchData();
    const id = setInterval(() => {
      setMetrics((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          pods: prev.pods.map((p) => ({
            ...p,
            cpu:    clamp(p.cpu + randomBetween(-8, 8), 5, 95),
            memory: clamp(p.memory + randomBetween(-5, 5), 10, 90),
          })),
          latencyHistory: [
            ...prev.latencyHistory.slice(1),
            randomBetween(80, 450),
          ],
          throughputHistory: [
            ...prev.throughputHistory.slice(1),
            randomBetween(20, 120),
          ],
          redisEventRate: [
            ...prev.redisEventRate.slice(1),
            randomBetween(50, 300),
          ],
          hpaReplicas: clamp(
            prev.hpaReplicas + (Math.random() > 0.85 ? 1 : Math.random() > 0.85 ? -1 : 0),
            2,
            6
          ),
          timestamp: new Date().toISOString(),
        };
      });
    }, intervalMs);

    return () => clearInterval(id);
  }, [fetchData, intervalMs]);

  return { metrics, loading, refetch: fetchData };
}

export function useDashboardStats(intervalMs = 30000) {
  const [stats,   setStats]   = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    const data = await fetchDashboardStats();
    setStats(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchData();
    const id = setInterval(fetchData, intervalMs);
    return () => clearInterval(id);
  }, [fetchData, intervalMs]);

  return { stats, loading, refetch: fetchData };
}

export function useAnimatedCounter(target: number, duration = 800) {
  const [value, setValue] = useState(0);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    const start = performance.now();
    const startVal = value;

    function step(now: number) {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
      setValue(Math.round(startVal + (target - startVal) * eased));
      if (progress < 1) rafRef.current = requestAnimationFrame(step);
    }

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, duration]);

  return value;
}
