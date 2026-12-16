import { useState, useEffect, useCallback } from 'react';
import {
  Mail,
  Send,
  Play,
  RefreshCcw,
  Loader2,
  PauseCircle,
  MailX,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { toast } from 'sonner';

export const RetentionDigestPanel = ({ apiFetch }) => {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [runningDry, setRunningDry] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [dryRunResult, setDryRunResult] = useState(null);
  const [overrideField, setOverrideField] = useState('');

  const loadOverview = useCallback(async (showSpin = true) => {
    if (showSpin) setLoading(true);
    try {
      const res = await apiFetch('/api/admin/command/retention/overview');
      setOverview(res);
    } catch (err) {
      toast.error(err.message || 'Could not load retention overview.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadOverview(false);
    }, 0);
    return () => clearTimeout(t);
  }, [loadOverview]);

  const handleDryRun = async () => {
    setRunningDry(true);
    try {
      const res = await apiFetch('/api/admin/command/retention/dry-run', { method: 'POST' });
      setDryRunResult(res.stats || res);
      toast.success('Digest dry-run simulation complete (0 emails sent).');
      loadOverview();
    } catch (err) {
      toast.error(err.message || 'Dry-run failed.');
    } finally {
      setRunningDry(false);
    }
  };

  const handleSendTest = async (e) => {
    e.preventDefault();
    setSendingTest(true);
    try {
      const res = await apiFetch('/api/retention/digest/send-test', {
        method: 'POST',
        body: JSON.stringify({ override_field: overrideField.trim() || null }),
      });
      toast.success(`Test Weekly Digest sent to ${res.recipient}!`);
    } catch (err) {
      toast.error(err.message || 'Could not dispatch preview email.');
    } finally {
      setSendingTest(false);
    }
  };

  const stats = dryRunResult || overview?.dry_run_stats || {};
  const sentToday = Number(overview?.sent_today || 0);
  const dailyCap = Number(overview?.daily_cap || 65);
  const capPct = Math.min(100, Math.round((sentToday / Math.max(1, dailyCap)) * 100));

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200/90 rounded-3xl p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Mail size={20} />
            </div>
            <div>
              <h2 className="text-sm font-black uppercase tracking-wider text-slate-900">
                Weekly Discipline Digest &amp; Retention Engine
              </h2>
              <p className="text-xs text-slate-500 font-medium">
                7-day signup staggering · Daily cap protection · {overview?.inactivity_pause_days || 28}-day inactivity auto-pause
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`px-3 py-1 rounded-full text-[11px] font-black uppercase border ${
                overview?.auto_send_enabled
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              Auto-Send ({overview?.answering_node?.node_kind === 'render' ? 'Render' : 'Node'}):{' '}
              {overview?.auto_send_enabled ? 'ACTIVE' : 'PAUSED'}
            </span>
            <button
              type="button"
              onClick={() => loadOverview(true)}
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCcw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
            </button>
          </div>
        </div>

        {/* Daily Quota Meter */}
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-slate-700">
            <span>Daily Digest Quota Used Today</span>
            <span className="font-mono">{sentToday} / {dailyCap} emails (reserves Resend OTP headroom)</span>
          </div>
          <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all ${capPct >= 90 ? 'bg-amber-500' : 'bg-indigo-600'}`}
              style={{ width: `${capPct}%` }}
            />
          </div>
        </div>

        {/* Eligibility Breakdown */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { label: 'Due Today', val: stats.due_total ?? 0, tone: 'text-indigo-700 bg-indigo-50 border-indigo-200', icon: CheckCircle2 },
            { label: 'Will Send (Capped)', val: stats.selected ?? 0, tone: 'text-emerald-700 bg-emerald-50 border-emerald-200', icon: Send },
            { label: 'Rolled Over', val: stats.rolled_over ?? 0, tone: 'text-amber-800 bg-amber-50 border-amber-200', icon: AlertTriangle },
            { label: '28d Auto-Paused', val: stats.skipped_inactive ?? 0, tone: 'text-slate-700 bg-slate-100 border-slate-200', icon: PauseCircle },
            { label: 'Unsubscribed', val: stats.skipped_unsubscribed ?? 0, tone: 'text-rose-700 bg-rose-50 border-rose-200', icon: MailX },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.label} className={`p-3.5 rounded-2xl border ${item.tone}`}>
                <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider">
                  <span>{item.label}</span>
                  <Icon size={13} />
                </div>
                <div className="text-2xl font-black mt-1">{item.val}</div>
              </div>
            );
          })}
        </div>

        {/* Founder Actions */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
          <div className="p-4 rounded-2xl border border-slate-200 space-y-3">
            <div>
              <div className="text-xs font-black text-slate-900">Queue Dry-Run Simulation</div>
              <p className="text-[11px] text-slate-500">
                Safely recalculates today&apos;s due recipients, rollover, and inactivity pauses without sending a single email.
              </p>
            </div>
            <button
              type="button"
              disabled={runningDry}
              onClick={handleDryRun}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {runningDry ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
              <span>{runningDry ? 'Simulating...' : 'Run Digest Dry-Run Preview'}</span>
            </button>
          </div>

          <form onSubmit={handleSendTest} className="p-4 rounded-2xl border border-slate-200 space-y-3">
            <div>
              <div className="text-xs font-black text-slate-900">Send Test Digest to Founder Inbox</div>
              <p className="text-[11px] text-slate-500">
                Dispatches a real preview email strictly to your own founder inbox to inspect Gmail &amp; mobile layout.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={overrideField}
                onChange={(e) => setOverrideField(e.target.value)}
                placeholder="Optional discipline (e.g. Computer Science)"
                className="flex-1 min-w-[180px] px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
              />
              <button
                type="submit"
                disabled={sendingTest}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {sendingTest ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                <span>{sendingTest ? 'Sending...' : 'Send Test Digest'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default RetentionDigestPanel;
