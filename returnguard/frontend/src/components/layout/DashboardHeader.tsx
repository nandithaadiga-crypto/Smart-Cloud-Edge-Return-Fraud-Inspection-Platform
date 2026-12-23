'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Bell, Shield, Wifi, AlertTriangle, ShieldAlert, CheckCheck, Cpu, X, ArrowRight,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface DashboardHeaderProps {
  activeTab: string;
  onTabChange?: (tab: string) => void;
}

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  time: string;
  severity: 'fraud' | 'warning' | 'system';
  targetTab: string;
  read: boolean;
}

const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'n-1',
    title: 'Dandiya Wardrobing Alert',
    message: 'Order #ORD-8421 (Navratri Chaniya Choli) flagged — cut 360° seal & 1d post-event return.',
    time: '2m ago',
    severity: 'fraud',
    targetTab: 'inspection',
    read: false,
  },
  {
    id: 'n-2',
    title: 'Blacklisted Serial Detected',
    message: 'Serial AB1234C56789 matched stolen inventory report (Chicago, IL).',
    time: '11m ago',
    severity: 'fraud',
    targetTab: 'audit',
    read: false,
  },
  {
    id: 'n-3',
    title: 'Vision HPA Auto-Scaled',
    message: 'vision-service scaled from 2 → 4 replicas after festival traffic spike (CPU 74%).',
    time: '28m ago',
    severity: 'system',
    targetTab: 'health',
    read: false,
  },
  {
    id: 'n-4',
    title: 'Weight Tolerance Mismatch',
    message: 'Return weight 1,620g deviates −12.4% from 1,850g apparel baseline (±5% limit).',
    time: '45m ago',
    severity: 'warning',
    targetTab: 'audit',
    read: true,
  },
];

const TAB_LABELS: Record<string, { title: string; subtitle: string }> = {
  dashboard:  { title: 'Operations Dashboard',        subtitle: 'Live return fraud detection metrics' },
  inspection: { title: 'Inspection Simulator',        subtitle: 'Doorstep return verification workflow' },
  vision:     { title: 'Vision AI Inspection',        subtitle: 'Barcode scanning & visual authenticity check' },
  health:     { title: 'System Health & K8s Cluster', subtitle: 'Live pod monitoring & auto-scaling status' },
  audit:      { title: 'Audit Log Viewer',            subtitle: 'Event stream from all microservices' },
  settings:   { title: 'Settings',                    subtitle: 'Agent preferences, thresholds & endpoints' },
};

export default function DashboardHeader({ activeTab, onTabChange }: DashboardHeaderProps) {
  const [time, setTime] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const tick = () => setTime(new Date().toLocaleTimeString('en-US', { hour12: false }));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!notifOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [notifOpen]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const markAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const dismissNotification = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  };

  const handleSelectNotification = (item: NotificationItem) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === item.id ? { ...n, read: true } : n))
    );
    setNotifOpen(false);
    onTabChange?.(item.targetTab);
  };

  const info = TAB_LABELS[activeTab] ?? TAB_LABELS.dashboard;

  return (
    <header className="relative z-30 flex items-center justify-between px-6 py-4 border-b border-white/[0.07] bg-[#080d1a]/80 backdrop-blur-sm flex-shrink-0">
      <div>
        <h1 className="text-lg font-semibold text-white leading-tight">{info.title}</h1>
        <p className="text-xs text-slate-500 mt-0.5">{info.subtitle}</p>
      </div>

      <div className="flex items-center gap-3">
        {/* System status */}
        <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20">
          <Wifi size={12} className="text-emerald-400" />
          <span className="text-xs font-medium text-emerald-400">All Systems Operational</span>
        </div>

        {/* Clock */}
        <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.08]">
          <span className="text-xs font-mono text-cyan-400">{time}</span>
        </div>

        {/* Notification bell + dropdown */}
        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            aria-label="Notifications"
            className={cn(
              'relative p-2 rounded-lg transition-all',
              notifOpen
                ? 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/30'
                : 'text-slate-400 hover:text-white hover:bg-white/[0.06] border border-transparent'
            )}
          >
            <Bell size={16} />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-[9px] font-bold text-white flex items-center justify-center">
                {unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-[#0d1324] border border-white/[0.12] shadow-2xl overflow-hidden z-50">
              {/* Header */}
              <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.08] bg-white/[0.02]">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-white">Fraud &amp; Cluster Alerts</span>
                  {unreadCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-red-500/15 border border-red-500/30 text-[10px] font-semibold text-red-400">
                      {unreadCount} new
                    </span>
                  )}
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllRead}
                    className="flex items-center gap-1 text-[11px] text-cyan-400 hover:text-cyan-300 font-medium transition"
                  >
                    <CheckCheck size={12} /> Mark all read
                  </button>
                )}
              </div>

              {/* List */}
              <div className="max-h-80 overflow-y-auto divide-y divide-white/[0.05]">
                {notifications.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-500">
                    No active alerts — all returns cleared.
                  </div>
                ) : (
                  notifications.map((item) => {
                    const icon =
                      item.severity === 'fraud' ? (
                        <ShieldAlert size={15} className="text-red-400 flex-shrink-0 mt-0.5" />
                      ) : item.severity === 'warning' ? (
                        <AlertTriangle size={15} className="text-amber-400 flex-shrink-0 mt-0.5" />
                      ) : (
                        <Cpu size={15} className="text-cyan-400 flex-shrink-0 mt-0.5" />
                      );
                    return (
                      <div
                        key={item.id}
                        onClick={() => handleSelectNotification(item)}
                        className={cn(
                          'flex items-start gap-3 px-4 py-3 cursor-pointer transition hover:bg-white/[0.04]',
                          !item.read && 'bg-cyan-500/[0.03]'
                        )}
                      >
                        {icon}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-xs font-semibold text-white truncate">{item.title}</p>
                            {!item.read && <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 flex-shrink-0" />}
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">{item.message}</p>
                          <span className="text-[10px] text-slate-600 mt-1 block">{item.time}</span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => dismissNotification(item.id, e)}
                          className="text-slate-600 hover:text-slate-300 p-1 rounded transition"
                          title="Dismiss alert"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Footer */}
              <div className="px-4 py-2.5 border-t border-white/[0.08] bg-white/[0.02] flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen(false);
                    onTabChange?.('audit');
                  }}
                  className="text-[11px] text-cyan-400 hover:text-cyan-300 font-semibold flex items-center gap-1 transition"
                >
                  Open Audit Logs <ArrowRight size={11} />
                </button>
                {notifications.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setNotifications([])}
                    className="text-[11px] text-slate-500 hover:text-slate-300 transition"
                  >
                    Clear all
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Agent badge */}
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-indigo-500/10 border border-indigo-500/20">
          <Shield size={13} className="text-indigo-400" />
          <span className="text-xs font-medium text-indigo-300">AGT-001</span>
        </div>
      </div>
    </header>
  );
}
