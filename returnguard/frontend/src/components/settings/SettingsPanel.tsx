'use client';

/**
 * SettingsPanel.tsx — Full settings page for ReturnGuard
 * Covers: Profile, Inspection Thresholds, Notifications, API Config, Security, About
 */

import { useState } from 'react';
import {
  User, Bell, Shield, Sliders, Server, Info,
  Save, Eye, EyeOff, CheckCircle2, ToggleLeft, ToggleRight,
  Lock, Mail, Smartphone, AlertTriangle, Zap, Database,
  RefreshCw, Download, Trash2,
} from 'lucide-react';
import { cn } from '@/lib/utils';

// ── Toast ──────────────────────────────────────────────────────────────────

function Toast({ msg, onClose }: { msg: string; onClose: () => void }) {
  return (
    <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 px-5 py-3 rounded-2xl bg-emerald-500/90 backdrop-blur text-white text-sm font-semibold shadow-2xl animate-in slide-in-from-bottom-4">
      <CheckCircle2 size={18} />
      {msg}
      <button onClick={onClose} className="ml-2 text-white/70 hover:text-white">✕</button>
    </div>
  );
}

// ── Section wrapper ────────────────────────────────────────────────────────

function Section({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="glass-card rounded-2xl border border-white/[0.08] overflow-hidden">
      <div className="flex items-center gap-3 px-6 py-4 border-b border-white/[0.06] bg-white/[0.02]">
        <span className="text-cyan-400">{icon}</span>
        <h3 className="text-sm font-bold text-white">{title}</h3>
      </div>
      <div className="p-6">{children}</div>
    </div>
  );
}

// ── Toggle ─────────────────────────────────────────────────────────────────

function Toggle({ value, onChange, label, sub }: { value: boolean; onChange: (v: boolean) => void; label: string; sub?: string }) {
  return (
    <div className="flex items-center justify-between py-3 border-b border-white/[0.05] last:border-0">
      <div>
        <p className="text-sm text-white font-medium">{label}</p>
        {sub && <p className="text-xs text-slate-500 mt-0.5">{sub}</p>}
      </div>
      <button onClick={() => onChange(!value)} className="transition">
        {value
          ? <ToggleRight size={32} className="text-cyan-400" />
          : <ToggleLeft size={32} className="text-slate-600" />}
      </button>
    </div>
  );
}

// ── Slider ─────────────────────────────────────────────────────────────────

function SliderField({ label, sub, value, min, max, unit, color, onChange }: {
  label: string; sub: string; value: number; min: number; max: number; unit: string; color: string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex justify-between items-center">
        <div>
          <p className="text-sm text-white font-medium">{label}</p>
          <p className="text-xs text-slate-500">{sub}</p>
        </div>
        <span className={cn('text-lg font-bold', color)}>{value}{unit}</span>
      </div>
      <input
        type="range" min={min} max={max} value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-1.5 rounded-full appearance-none bg-white/[0.1] accent-cyan-400 cursor-pointer"
      />
      <div className="flex justify-between text-[10px] text-slate-600">
        <span>{min}{unit}</span><span>{max}{unit}</span>
      </div>
    </div>
  );
}

// ── Main Component ─────────────────────────────────────────────────────────

export default function SettingsPanel() {
  const [toast, setToast] = useState('');
  const [tab, setTab] = useState('profile');

  // Profile
  const [name, setName]       = useState('Alex Johnson');
  const [email, setEmail]     = useState('alex.johnson@returnguard.io');
  const [phone, setPhone]     = useState('+91 98765 43210');
  const [role]                = useState('Inspector');
  const [storeId]             = useState('STORE_001');
  const [showPass, setShowPass] = useState(false);
  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');

  // Thresholds
  const [approveThreshold, setApproveThreshold] = useState(70);
  const [flagThreshold,    setFlagThreshold]    = useState(40);
  const [weightTolerance,  setWeightTolerance]  = useState(15);
  const [visionWeight,     setVisionWeight]     = useState(30);
  const [serialWeight,     setSerialWeight]     = useState(40);
  const [weightWeight,     setWeightWeight]     = useState(30);

  // Notifications
  const [emailAlerts,   setEmailAlerts]   = useState(true);
  const [smsAlerts,     setSmsAlerts]     = useState(false);
  const [fraudAlerts,   setFraudAlerts]   = useState(true);
  const [approvalNotes, setApprovalNotes] = useState(true);
  const [systemAlerts,  setSystemAlerts]  = useState(true);
  const [dailyReport,   setDailyReport]   = useState(true);

  // API
  const [apiUrl,        setApiUrl]        = useState('http://localhost:3000');
  const [visionUrl,     setVisionUrl]     = useState('http://localhost:8000');
  const [auditUrl,      setAuditUrl]      = useState('http://localhost:3002');
  const [timeout,       setTimeout_]      = useState(5000);
  const [retries,       setRetries]       = useState(3);

  // Security
  const [mfa,           setMfa]           = useState(false);
  const [sessionTimeout,setSessionTimeout]= useState(480);
  const [auditLogging,  setAuditLogging]  = useState(true);
  const [ipRestrict,    setIpRestrict]    = useState(false);

  const save = (section: string) => {
    setToast(`${section} saved successfully!`);
    setTimeout(() => setToast(''), 3000);
  };

  const tabs = [
    { id: 'profile',       label: 'Profile',       icon: <User size={15} /> },
    { id: 'thresholds',    label: 'Thresholds',    icon: <Sliders size={15} /> },
    { id: 'notifications', label: 'Notifications', icon: <Bell size={15} /> },
    { id: 'api',           label: 'API Config',    icon: <Server size={15} /> },
    { id: 'security',      label: 'Security',      icon: <Shield size={15} /> },
    { id: 'about',         label: 'About',         icon: <Info size={15} /> },
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {toast && <Toast msg={toast} onClose={() => setToast('')} />}

      {/* Header */}
      <div className="glass-card rounded-2xl p-5 border border-white/[0.08]">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
            <Sliders size={18} className="text-white" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Settings</h2>
            <p className="text-xs text-slate-500">Configure your ReturnGuard agent environment</p>
          </div>
        </div>
      </div>

      {/* Tab bar */}
      <div className="flex gap-1 p-1 bg-white/[0.03] rounded-2xl border border-white/[0.06] overflow-x-auto">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              'flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all',
              tab === t.id
                ? 'bg-gradient-to-r from-cyan-500 to-indigo-600 text-white shadow-lg shadow-cyan-500/20'
                : 'text-slate-400 hover:text-white hover:bg-white/[0.05]'
            )}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {/* ── Profile ── */}
      {tab === 'profile' && (
        <div className="space-y-5">
          <Section title="Agent Profile" icon={<User size={16} />}>
            <div className="flex items-center gap-5 mb-6 pb-6 border-b border-white/[0.06]">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-2xl font-black text-white flex-shrink-0">
                {name.split(' ').map(n => n[0]).join('')}
              </div>
              <div>
                <p className="text-base font-bold text-white">{name}</p>
                <p className="text-xs text-slate-400 mt-0.5">{role} · {storeId}</p>
                <span className="inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-500/25 text-[10px] text-cyan-400 font-semibold">
                  <Zap size={9} /> Active
                </span>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {[
                { label: 'Full Name', icon: <User size={13} />, value: name, onChange: setName },
                { label: 'Email Address', icon: <Mail size={13} />, value: email, onChange: setEmail },
                { label: 'Phone Number', icon: <Smartphone size={13} />, value: phone, onChange: setPhone },
              ].map(({ label, icon, value, onChange }) => (
                <div key={label}>
                  <label className="text-xs text-slate-500 mb-1.5 flex items-center gap-1.5">{icon}{label}</label>
                  <input
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-cyan-500/50 transition"
                  />
                </div>
              ))}
              <div>
                <label className="text-xs text-slate-500 mb-1.5 flex items-center gap-1.5"><Shield size={13} />Role</label>
                <input value={role} disabled className="w-full px-3 py-2.5 rounded-xl bg-white/[0.02] border border-white/[0.06] text-sm text-slate-500 cursor-not-allowed" />
              </div>
            </div>
            <button onClick={() => save('Profile')} className="mt-5 flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 text-white text-sm font-semibold hover:opacity-90 transition">
              <Save size={15} /> Save Profile
            </button>
          </Section>

          <Section title="Change Password" icon={<Lock size={16} />}>
            <div className="space-y-4">
              {[
                { label: 'Current Password', value: currentPass, onChange: setCurrentPass },
                { label: 'New Password',      value: newPass,    onChange: setNewPass },
              ].map(({ label, value, onChange }) => (
                <div key={label}>
                  <label className="text-xs text-slate-500 mb-1.5 block">{label}</label>
                  <div className="relative">
                    <input
                      type={showPass ? 'text' : 'password'}
                      value={value}
                      onChange={(e) => onChange(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-3 py-2.5 pr-10 rounded-xl bg-white/[0.05] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-cyan-500/50 transition"
                    />
                    <button onClick={() => setShowPass(!showPass)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white">
                      {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>
              ))}
              <button onClick={() => save('Password')} className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white text-sm font-semibold transition">
                <Lock size={15} /> Update Password
              </button>
            </div>
          </Section>
        </div>
      )}

      {/* ── Thresholds ── */}
      {tab === 'thresholds' && (
        <div className="space-y-5">
          <Section title="Decision Thresholds" icon={<Sliders size={16} />}>
            <div className="space-y-6">
              <SliderField label="Auto-Approve Threshold" sub="Confidence score above this → automatically approved" value={approveThreshold} min={50} max={95} unit="%" color="text-emerald-400" onChange={setApproveThreshold} />
              <SliderField label="Flag-for-Review Threshold" sub="Confidence score below this → sent to supervisor" value={flagThreshold} min={10} max={70} unit="%" color="text-amber-400" onChange={setFlagThreshold} />
              <SliderField label="Weight Tolerance" sub="Allowed % deviation from warehouse baseline weight" value={weightTolerance} min={5} max={30} unit="%" color="text-cyan-400" onChange={setWeightTolerance} />
            </div>
          </Section>

          <Section title="Scoring Weights" icon={<Zap size={16} />}>
            <div className="mb-4 px-3 py-2 rounded-xl bg-amber-500/8 border border-amber-500/20 flex items-center gap-2">
              <AlertTriangle size={13} className="text-amber-400" />
              <p className="text-xs text-amber-300">Serial + Weight + Vision weights must add up to 100%</p>
            </div>
            <div className="space-y-6">
              <SliderField label="Serial Number Weight" sub="Contribution of serial check to overall score" value={serialWeight} min={10} max={70} unit="%" color="text-cyan-400" onChange={setSerialWeight} />
              <SliderField label="Weight Check Weight" sub="Contribution of weight check to overall score" value={weightWeight} min={10} max={60} unit="%" color="text-indigo-400" onChange={setWeightWeight} />
              <SliderField label="Vision AI Weight" sub="Contribution of visual similarity to overall score" value={visionWeight} min={10} max={60} unit="%" color="text-violet-400" onChange={setVisionWeight} />
            </div>
            <div className={cn('mt-4 px-3 py-2 rounded-xl border text-xs font-semibold text-center',
              serialWeight + weightWeight + visionWeight === 100
                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-400'
                : 'bg-red-500/10 border-red-500/25 text-red-400'
            )}>
              Total: {serialWeight + weightWeight + visionWeight}% {serialWeight + weightWeight + visionWeight === 100 ? '✅' : '⚠️ Must equal 100%'}
            </div>
            <button onClick={() => save('Thresholds')} className="mt-5 flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 text-white text-sm font-semibold hover:opacity-90 transition">
              <Save size={15} /> Save Thresholds
            </button>
          </Section>
        </div>
      )}

      {/* ── Notifications ── */}
      {tab === 'notifications' && (
        <div className="space-y-5">
          <Section title="Notification Channels" icon={<Bell size={16} />}>
            <div className="space-y-1">
              <Toggle value={emailAlerts} onChange={setEmailAlerts} label="Email Alerts" sub="Receive inspection decisions via email" />
              <Toggle value={smsAlerts}   onChange={setSmsAlerts}   label="SMS Alerts"   sub="Receive real-time SMS for fraud detections" />
            </div>
          </Section>
          <Section title="Alert Types" icon={<AlertTriangle size={16} />}>
            <div className="space-y-1">
              <Toggle value={fraudAlerts}   onChange={setFraudAlerts}   label="Fraud Detection Alerts"   sub="Instant alert when a fraud is detected" />
              <Toggle value={approvalNotes} onChange={setApprovalNotes} label="Approval Notifications"   sub="Notify when a return is approved" />
              <Toggle value={systemAlerts}  onChange={setSystemAlerts}  label="System Health Alerts"     sub="Alert when a microservice goes down" />
              <Toggle value={dailyReport}   onChange={setDailyReport}   label="Daily Summary Report"     sub="Daily email with inspection stats at 9:00 AM" />
            </div>
          </Section>
          <button onClick={() => save('Notifications')} className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 text-white text-sm font-semibold hover:opacity-90 transition">
            <Save size={15} /> Save Notifications
          </button>
        </div>
      )}

      {/* ── API Config ── */}
      {tab === 'api' && (
        <div className="space-y-5">
          <Section title="Service Endpoints" icon={<Server size={16} />}>
            <div className="space-y-4">
              {[
                { label: 'API Gateway URL',       value: apiUrl,    onChange: setApiUrl,    hint: 'Main gateway — handles auth + routing' },
                { label: 'Vision Service URL',    value: visionUrl, onChange: setVisionUrl, hint: 'Python FastAPI — image analysis endpoint' },
                { label: 'Audit Service URL',     value: auditUrl,  onChange: setAuditUrl,  hint: 'Event log service — real-time SSE stream' },
              ].map(({ label, value, onChange, hint }) => (
                <div key={label}>
                  <label className="text-xs text-slate-500 mb-1.5 block">{label}</label>
                  <input
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.1] text-sm text-white font-mono focus:outline-none focus:border-cyan-500/50 transition"
                  />
                  <p className="text-[10px] text-slate-600 mt-1">{hint}</p>
                </div>
              ))}
            </div>
          </Section>
          <Section title="Request Settings" icon={<RefreshCw size={16} />}>
            <div className="grid grid-cols-2 gap-5">
              <div>
                <label className="text-xs text-slate-500 mb-1.5 block">Request Timeout (ms)</label>
                <input type="number" value={timeout} onChange={(e) => setTimeout_(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-cyan-500/50 transition" />
              </div>
              <div>
                <label className="text-xs text-slate-500 mb-1.5 block">Max Retries</label>
                <input type="number" value={retries} onChange={(e) => setRetries(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-cyan-500/50 transition" />
              </div>
            </div>
            <button onClick={() => save('API Configuration')} className="mt-5 flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 text-white text-sm font-semibold hover:opacity-90 transition">
              <Save size={15} /> Save API Config
            </button>
          </Section>
        </div>
      )}

      {/* ── Security ── */}
      {tab === 'security' && (
        <div className="space-y-5">
          <Section title="Security Settings" icon={<Shield size={16} />}>
            <div className="space-y-1">
              <Toggle value={mfa}          onChange={setMfa}          label="Multi-Factor Authentication" sub="Require OTP on login (recommended)" />
              <Toggle value={auditLogging} onChange={setAuditLogging} label="Full Audit Logging"           sub="Log all actions to the audit trail" />
              <Toggle value={ipRestrict}   onChange={setIpRestrict}   label="IP Restriction"               sub="Only allow access from whitelisted IPs" />
            </div>
            <div className="mt-4">
              <label className="text-xs text-slate-500 mb-1.5 block">Session Timeout (minutes)</label>
              <input type="number" value={sessionTimeout} onChange={(e) => setSessionTimeout(Number(e.target.value))}
                className="w-48 px-3 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-cyan-500/50 transition" />
              <p className="text-[10px] text-slate-600 mt-1">Current: {sessionTimeout / 60}h session duration (JWT expires after this)</p>
            </div>
            <button onClick={() => save('Security')} className="mt-5 flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 text-white text-sm font-semibold hover:opacity-90 transition">
              <Save size={15} /> Save Security Settings
            </button>
          </Section>
          <Section title="Data Management" icon={<Database size={16} />}>
            <div className="space-y-3">
              <button className="w-full flex items-center gap-3 px-4 py-3 rounded-xl bg-white/[0.03] border border-white/[0.08] hover:bg-white/[0.06] transition text-sm text-slate-300">
                <Download size={16} className="text-cyan-400" /> Export All Audit Logs (CSV)
              </button>
              <button className="w-full flex items-center gap-3 px-4 py-3 rounded-xl bg-white/[0.03] border border-white/[0.08] hover:bg-white/[0.06] transition text-sm text-slate-300">
                <RefreshCw size={16} className="text-indigo-400" /> Clear Redis Cache
              </button>
              <button className="w-full flex items-center gap-3 px-4 py-3 rounded-xl bg-red-500/5 border border-red-500/20 hover:bg-red-500/10 transition text-sm text-red-400">
                <Trash2 size={16} /> Purge Audit Logs Older Than 90 Days
              </button>
            </div>
          </Section>
        </div>
      )}

      {/* ── About ── */}
      {tab === 'about' && (
        <Section title="About ReturnGuard" icon={<Info size={16} />}>
          <div className="space-y-5">
            <div className="flex items-center gap-4 pb-5 border-b border-white/[0.06]">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-cyan-500 to-indigo-600 flex items-center justify-center">
                <Shield size={28} className="text-white" />
              </div>
              <div>
                <h4 className="text-base font-black text-white">ReturnGuard</h4>
                <p className="text-xs text-slate-400">Distributed Anti-Fraud & Return Inspection Engine</p>
                <span className="text-[10px] text-cyan-400 font-mono">v2.4.0 · Production</span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              {[
                ['Platform',         'Microservices (Docker + K8s)'],
                ['Frontend',         'Next.js 14 · React 18 · TypeScript'],
                ['API Gateway',      'Node.js · Express · JWT Auth'],
                ['Vision Service',   'Python · FastAPI · PIL · NumPy'],
                ['Audit Service',    'Node.js · Redis Pub/Sub · SSE'],
                ['Database',         'PostgreSQL 15 · Redis 7'],
                ['Container Runtime','Docker Desktop · WSL2'],
                ['Kubernetes',       'Minikube / Kind (local)'],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl bg-white/[0.02] border border-white/[0.06] px-3 py-2.5">
                  <p className="text-slate-500">{k}</p>
                  <p className="text-white font-medium mt-0.5">{v}</p>
                </div>
              ))}
            </div>
            <div className="rounded-xl bg-cyan-500/5 border border-cyan-500/15 px-4 py-3 text-xs text-slate-400 leading-relaxed">
              Built as a production-grade placement project demonstrating distributed microservices, real-time fraud detection, computer vision AI, Kubernetes auto-scaling, and enterprise-grade DevOps practices.
            </div>
          </div>
        </Section>
      )}
    </div>
  );
}
