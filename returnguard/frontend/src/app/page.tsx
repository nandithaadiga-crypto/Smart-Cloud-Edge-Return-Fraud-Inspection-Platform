'use client';

import { useState } from 'react';
import Sidebar from '@/components/layout/Sidebar';
import DashboardHeader from '@/components/layout/DashboardHeader';
import StatsCards from '@/components/dashboard/StatsCards';
import InspectionFeed from '@/components/dashboard/InspectionFeed';
import FraudTrendChart from '@/components/dashboard/FraudTrendChart';
import CategoryBreakdown from '@/components/dashboard/CategoryBreakdown';
import InspectionSimulator from '@/components/inspector/InspectionSimulator';
import SystemHealthDashboard from '@/components/health/SystemHealthDashboard';
import AuditLogViewer from '@/components/audit/AuditLogViewer';
import SettingsPanel from '@/components/settings/SettingsPanel';

type Tab = 'dashboard' | 'inspection' | 'vision' | 'health' | 'audit' | 'settings';

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<Tab>('dashboard');

  return (
    <div className="flex h-screen overflow-hidden bg-[#0a0f1e]">
      <Sidebar activeTab={activeTab} onTabChange={(t) => setActiveTab(t as Tab)} />
      <div className="flex-1 flex flex-col overflow-hidden">
        <DashboardHeader activeTab={activeTab} onTabChange={(t) => setActiveTab(t as Tab)} />
        <main className="flex-1 overflow-y-auto p-6 space-y-6">

          {activeTab === 'dashboard' && (
            <>
              <StatsCards />
              <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                <div className="xl:col-span-2"><FraudTrendChart /></div>
                <div><CategoryBreakdown /></div>
              </div>
              <InspectionFeed />
            </>
          )}

          {(activeTab === 'inspection' || activeTab === 'vision') && <InspectionSimulator />}
          {activeTab === 'health'     && <SystemHealthDashboard />}
          {activeTab === 'audit'      && <AuditLogViewer />}
          {activeTab === 'settings'   && <SettingsPanel />}

        </main>
      </div>
    </div>
  );
}
