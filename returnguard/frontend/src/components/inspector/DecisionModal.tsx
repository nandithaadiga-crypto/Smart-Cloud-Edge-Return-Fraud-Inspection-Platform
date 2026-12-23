'use client';

/**
 * DecisionModal.tsx
 * Confirmation modal for Approve / Flag / Reject decisions.
 * Shows a toast notification after the action is confirmed.
 */

import { useState } from 'react';
import { ThumbsUp, ThumbsDown, Flag, X, CheckCircle2, Loader2, AlertTriangle, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';

export type Decision = 'approve' | 'flag' | 'reject';

interface DecisionModalProps {
  decision: Decision;
  orderId: string;
  product: string;
  serial: string;
  confidence: number;
  onConfirm: (decision: Decision, note: string) => void;
  onCancel: () => void;
}

const CONFIG = {
  approve: {
    icon: <ThumbsUp size={28} className="text-emerald-400" />,
    title: 'Approve Refund',
    subtitle: 'Confirm this return as genuine and issue refund',
    color: 'emerald',
    bg: 'bg-emerald-500/10',
    border: 'border-emerald-500/30',
    btnClass: 'bg-emerald-500 hover:bg-emerald-600',
    textColor: 'text-emerald-400',
    confirmLabel: 'Approve & Issue Refund',
    successMsg: '✅ Refund Approved',
    successSub: 'Refund has been issued and customer notified.',
    noteLabel: 'Approval note (optional)',
    notePlaceholder: 'e.g. All checks passed — genuine return confirmed',
  },
  flag: {
    icon: <Flag size={28} className="text-amber-400" />,
    title: 'Flag for Supervisor Review',
    subtitle: 'Send this case for manual supervisor inspection',
    color: 'amber',
    bg: 'bg-amber-500/10',
    border: 'border-amber-500/30',
    btnClass: 'bg-amber-500 hover:bg-amber-600',
    textColor: 'text-amber-400',
    confirmLabel: 'Flag for Review',
    successMsg: '⚠️ Flagged for Review',
    successSub: 'Case sent to supervisor queue for manual inspection.',
    noteLabel: 'Reason for flagging (required)',
    notePlaceholder: 'e.g. Visual score borderline — needs physical check',
  },
  reject: {
    icon: <ThumbsDown size={28} className="text-red-400" />,
    title: 'Reject Return',
    subtitle: 'Mark this return as fraudulent and block the refund',
    color: 'red',
    bg: 'bg-red-500/10',
    border: 'border-red-500/30',
    btnClass: 'bg-red-500 hover:bg-red-600',
    textColor: 'text-red-400',
    confirmLabel: 'Reject & Block Refund',
    successMsg: '🚨 Return Rejected',
    successSub: 'Refund blocked. Fraud case logged to audit trail.',
    noteLabel: 'Rejection reason (required)',
    notePlaceholder: 'e.g. Serial blacklisted — stolen device confirmed',
  },
};

export default function DecisionModal({
  decision, orderId, product, serial, confidence, onConfirm, onCancel,
}: DecisionModalProps) {
  const cfg = CONFIG[decision];
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  const needsNote = decision !== 'approve';

  const handleConfirm = async () => {
    if (needsNote && !note.trim()) {
      setError('Please enter a reason before confirming.');
      return;
    }
    setError('');
    setLoading(true);

    // Simulate API call to audit service
    await new Promise((r) => setTimeout(r, 1200));

    setLoading(false);
    setDone(true);

    // Auto-close after 2 seconds
    setTimeout(() => {
      onConfirm(decision, note.trim());
    }, 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className={cn(
        'w-full max-w-md rounded-3xl border shadow-2xl overflow-hidden',
        'bg-[#0d1117]',
        cfg.border
      )}>

        {/* Success state */}
        {done ? (
          <div className={cn('flex flex-col items-center text-center p-10 gap-4', cfg.bg)}>
            <div className={cn('w-16 h-16 rounded-full flex items-center justify-center border-2', cfg.border)}>
              <CheckCircle2 size={32} className={cfg.textColor} />
            </div>
            <div>
              <h3 className={cn('text-xl font-black', cfg.textColor)}>{cfg.successMsg}</h3>
              <p className="text-slate-400 text-sm mt-1">{cfg.successSub}</p>
              <p className="text-slate-600 text-xs mt-3 font-mono">Order: {orderId}</p>
            </div>
          </div>
        ) : (
          <>
            {/* Header */}
            <div className={cn('flex items-center justify-between px-6 py-5 border-b', cfg.border, cfg.bg)}>
              <div className="flex items-center gap-3">
                {cfg.icon}
                <div>
                  <h3 className="text-base font-bold text-white">{cfg.title}</h3>
                  <p className="text-xs text-slate-400">{cfg.subtitle}</p>
                </div>
              </div>
              <button onClick={onCancel} className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.15] flex items-center justify-center transition">
                <X size={15} className="text-slate-400" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {/* Order summary */}
              <div className="rounded-xl bg-white/[0.03] border border-white/[0.08] p-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Order ID</span>
                  <span className="font-mono text-white">{orderId}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Product</span>
                  <span className="text-slate-300 truncate max-w-[180px] text-right">{product}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Serial</span>
                  <span className="font-mono text-slate-300">{serial || 'N/A'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">AI Confidence</span>
                  <span className={cn('font-bold', confidence >= 70 ? 'text-emerald-400' : confidence >= 40 ? 'text-amber-400' : 'text-red-400')}>
                    {confidence}%
                  </span>
                </div>
              </div>

              {/* Warning for reject */}
              {decision === 'reject' && (
                <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-red-500/8 border border-red-500/20">
                  <AlertTriangle size={14} className="text-red-400 flex-shrink-0 mt-0.5" />
                  <p className="text-xs text-red-300">This will permanently block the refund and add this case to the fraud audit trail.</p>
                </div>
              )}

              {/* Note input */}
              <div>
                <label className="text-xs text-slate-400 mb-1.5 block">
                  {cfg.noteLabel}
                  {needsNote && <span className="text-red-400 ml-1">*</span>}
                </label>
                <textarea
                  rows={3}
                  value={note}
                  onChange={(e) => { setNote(e.target.value); setError(''); }}
                  placeholder={cfg.notePlaceholder}
                  className="w-full px-3 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.1] text-sm text-white resize-none focus:outline-none focus:border-cyan-500/50 transition placeholder:text-slate-700"
                />
                {error && <p className="text-xs text-red-400 mt-1">{error}</p>}
              </div>

              {/* Action buttons */}
              <div className="flex gap-3">
                <button
                  onClick={onCancel}
                  className="flex-1 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.1] text-slate-300 text-sm font-medium hover:bg-white/[0.08] transition"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirm}
                  disabled={loading}
                  className={cn(
                    'flex-1 py-2.5 rounded-xl text-white text-sm font-bold transition flex items-center justify-center gap-2',
                    cfg.btnClass,
                    loading && 'opacity-70 cursor-not-allowed'
                  )}
                >
                  {loading ? (
                    <><Loader2 size={15} className="animate-spin" /> Processing…</>
                  ) : (
                    cfg.confirmLabel
                  )}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
