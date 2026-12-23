// src/components/layout/Sidebar.tsx
'use client';

import { useState } from 'react';
import {
  ShieldCheck, LayoutDashboard, ScanLine, Eye, ScrollText,
  Activity, Settings, LogOut, ChevronLeft, ChevronRight, User, Zap,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface NavItem {
  icon:  React.ElementType;
  label: string;
  id:    string;
  badge?: string;
}

const NAV_ITEMS: NavItem[] = [
  { icon: LayoutDashboard, label: 'Dashboard',       id: 'dashboard' },
  { icon: ScanLine,        label: 'Inspection',      id: 'inspection' },
  { icon: Eye,             label: 'Vision Analysis', id: 'vision',   badge: 'AI' },
  { icon: ScrollText,      label: 'Audit Logs',      id: 'audit' },
  { icon: Activity,        label: 'System Health',   id: 'health' },
  { icon: Settings,        label: 'Settings',        id: 'settings' },
];

interface SidebarProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
}

export default function Sidebar({ activeTab, onTabChange }: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <aside
      className={cn(
        'relative flex flex-col h-screen border-r border-white/[0.08] transition-all duration-300 ease-in-out',
        'bg-[#080d1a]',
        collapsed ? 'w-16' : 'w-60'
      )}
    >
      {/* Top — Logo */}
      <div className="flex items-center gap-3 px-4 py-5 border-b border-white/[0.06]">
        <div className="flex-shrink-0 w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-cyan-500/20">
          <ShieldCheck size={18} className="text-white" />
        </div>
        {!collapsed && (
          <div className="overflow-hidden">
            <p className="text-sm font-bold text-white leading-tight whitespace-nowrap">ReturnGuard</p>
            <p className="text-[10px] text-slate-500 whitespace-nowrap">Anti-Fraud Engine v2.4</p>
          </div>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto py-4 space-y-1 px-2">
        {NAV_ITEMS.map((item) => {
          const Icon    = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onTabChange(item.id)}
              className={cn(
                'w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 group',
                isActive
                  ? 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/25'
                  : 'text-slate-400 hover:text-white hover:bg-white/[0.05] border border-transparent'
              )}
              title={collapsed ? item.label : undefined}
            >
              <Icon
                size={18}
                className={cn(
                  'flex-shrink-0 transition-colors',
                  isActive ? 'text-cyan-400' : 'text-slate-500 group-hover:text-slate-300'
                )}
              />
              {!collapsed && (
                <span className="flex-1 text-left truncate">{item.label}</span>
              )}
              {!collapsed && item.badge && (
                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                  {item.badge}
                </span>
              )}
              {isActive && !collapsed && (
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 flex-shrink-0" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom — user */}
      <div className="border-t border-white/[0.06] p-3 space-y-2">
        {!collapsed && (
          <div className="flex items-center gap-3 px-2 py-2 rounded-xl bg-white/[0.03] border border-white/[0.06]">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center flex-shrink-0">
              <User size={14} className="text-white" />
            </div>
            <div className="overflow-hidden flex-1">
              <p className="text-xs font-semibold text-white truncate">Admin User</p>
              <p className="text-[10px] text-slate-500 truncate">admin@returnguard.io</p>
            </div>
            <button className="text-slate-500 hover:text-red-400 transition-colors p-1">
              <LogOut size={14} />
            </button>
          </div>
        )}

        {/* Collapse toggle */}
        <button
          onClick={() => setCollapsed((c) => !c)}
          className="w-full flex items-center justify-center gap-2 py-2 rounded-xl text-slate-500 hover:text-white hover:bg-white/[0.05] transition-all text-xs"
        >
          {collapsed ? <ChevronRight size={16} /> : (
            <>
              <ChevronLeft size={16} />
              <span>Collapse</span>
            </>
          )}
        </button>
      </div>

      {/* Live indicator */}
      {!collapsed && (
        <div className="absolute top-4 right-3 flex items-center gap-1.5">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-cyan-500" />
          </span>
          <span className="text-[10px] text-cyan-400 font-medium">LIVE</span>
        </div>
      )}
    </aside>
  );
}
