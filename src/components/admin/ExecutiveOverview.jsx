import { useState, useEffect, useCallback } from 'react';
import {
  Users,
  Crown,
  Sparkles,
  PenTool,
  Building2,
  Mail,
  Download,
  RefreshCcw,
  Loader2,
  AlertTriangle,
  Clock,
  TrendingUp,
  ArrowRight,
  HardDrive,
} from 'lucide-react';

const formatBytes = (bytes = 0) => {
  const b = Number(bytes || 0);
  if (b >= 1024 * 1024 * 1024) return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
};

const MiniTrendBarChart = ({ data = [], valueKey = 'signups', labelKey = 'date', barColor = 'bg-indigo-600' }) => {
  const slice = data.slice(-30);
  const maxVal = Math.max(1, ...slice.map((d) => Number(d[valueKey] || 0)));

  if (slice.length === 0) {
    return <div className="h-36 flex items-center justify-center text-xs text-slate-400">No trend data yet</div>;
  }

  return (
    <div className="space-y-2">
      <div className="h-36 flex items-end gap-1 pt-4 border-b border-slate-100">
        {slice.map((d, idx) => {
          const val = Number(d[valueKey] || 0);
          const pct = Math.max(4, Math.round((val / maxVal) * 100));
          return (
            <div key={idx} className="flex-1 h-full flex flex-col justify-end group relative">
              <div
                style={{ height: `${val === 0 ? 4 : pct}%` }}
                className={`w-full rounded-t-sm transition-all ${val === 0 ? 'bg-slate-200/70' : barColor} group-hover:opacity-80`}
              />
              <div className="hidden group-hover:block absolute -top-7 left-1/2 -translate-x-1/2 z-10 px-2 py-0.5 rounded bg-slate-900 text-white text-[10px] font-bold whitespace-nowrap shadow">
                {d[labelKey]}: {val}
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-between text-[10px] font-semibold text-slate-400">
        <span>{slice[0]?.[labelKey]}</span>
        <span>Peak: {maxVal}</span>
        <span>{slice[slice.length - 1]?.[labelKey]}</span>
      </div>
    </div>
  );
};

export const ExecutiveOverview = ({ apiFetch, view = 'overview', days = 30, setDays, onNavigateTab, onExportCsv }) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errMsg, setErrMsg] = useState('');

  const loadAnalytics = useCallback(async (showSpin = true) => {
    if (showSpin) setLoading(true);
    setErrMsg('');
    try {
      const res = await apiFetch(`/api/admin/command/analytics?days=${days}`);
      setData(res);
    } catch (err) {
      setErrMsg(err.message || 'Could not load executive analytics.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, days]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadAnalytics(false);
    }, 0);
    return () => clearTimeout(t);
  }, [loadAnalytics]);

  const g = data?.growth || {};
  const tiers = g.tier_breakdown || {};
  const cohorts = g.inactive_cohorts || {};
  const ra = data?.research_agent || {};
  const ws = data?.writing_studio || {};
  const rl = data?.research_lab || {};
  const ret = data?.retention || {};

  const kpiCards = [
    {
      title: 'Users & Activity',
      value: g.total_users ?? 0,
      sub: `DAU ${g.dau ?? 0} · WAU ${g.wau ?? 0} · MAU ${g.mau ?? 0}`,
      icon: Users,
      tone: 'bg-blue-50 text-blue-600 border-blue-200',
    },
    {
      title: 'Verified Paid Subscribers',
      value: tiers.verified_paid_users ?? 0,
      sub: `Starter ${tiers.paid_starter ?? 0} · Pro ${tiers.paid_pro ?? 0} · Paid Labs ${tiers.paid_lab_orgs ?? 0}`,
      icon: Crown,
      tone: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
    {
      title: 'Lab-Inherited Pro (Partner)',
      value: tiers.lab_inherited_pro ?? 0,
      sub: `Manual admin overrides: ${tiers.manual_admin_override ?? 0} (kept separate)`,
      icon: Building2,
      tone: 'bg-indigo-50 text-indigo-600 border-indigo-200',
    },
    {
      title: 'Research Agent Syntheses',
      value: ra.paid_syntheses ?? 0,
      sub: `Coaching: ${ra.coaching_turns ?? 0} · Searches: ${ra.free_searches ?? 0}`,
      icon: Sparkles,
      tone: 'bg-purple-50 text-purple-600 border-purple-200',
    },
    {
      title: 'Writing Studio Runs',
      value: ws.total_runs ?? 0,
      sub: `Checks: ${(ws.ai_detect_runs ?? 0) + (ws.originality_runs ?? 0)} · Polish: ${(ws.polish_runs_free ?? 0) + (ws.polish_runs_paid ?? 0)}`,
      icon: PenTool,
      tone: 'bg-amber-50 text-amber-700 border-amber-200',
    },
    {
      title: 'Weekly Digest Today',
      value: `${ret.digest_sent_today ?? 0} / ${ret.daily_cap ?? 65}`,
      sub: `Auto-send: ${ret.auto_send_enabled ? 'ON' : 'PAUSED'} · Storage: ${formatBytes(rl.storage_used_bytes)}`,
      icon: Mail,
      tone: 'bg-slate-100 text-slate-800 border-slate-300',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Controls Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200/90 rounded-2xl px-4 py-3 shadow-xs">
        <div>
          <h2 className="text-sm font-black uppercase tracking-wider text-slate-900">
            {view === 'analytics' ? '5-Pillar Product Analytics' : 'Executive Command Overview'}
          </h2>
          <p className="text-xs text-slate-500 font-medium">
            Honest tier separation &amp; live product telemetry over the last {days} days
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200">
            {[7, 30, 90].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`px-3 py-1 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                  days === d ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {d}d
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onExportCsv && onExportCsv('analytics')}
            className="px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download size={13} />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={() => loadAnalytics(true)}
            disabled={loading}
            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCcw size={13} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {errMsg && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
          {errMsg}
        </div>
      )}

      {loading && !data ? (
        <div className="py-16 flex items-center justify-center gap-2 text-xs font-bold text-slate-500 bg-white rounded-3xl border border-slate-200">
          <Loader2 size={18} className="animate-spin text-indigo-600" /> Loading real-time platform analytics...
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {kpiCards.map((c, idx) => {
              const Icon = c.icon;
              return (
                <div key={idx} className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 block">
                      {c.title}
                    </span>
                    <div className="text-2xl font-black text-slate-900 mt-1">{c.value}</div>
                    <p className="text-[11px] text-slate-500 font-semibold mt-1">{c.sub}</p>
                  </div>
                  <div className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${c.tone}`}>
                    <Icon size={20} />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Alerts Row (Expiring Labs / Seat Churn) */}
          {((rl.expiring_within_7d || []).length > 0 || (rl.churn_alerts || []).length > 0) && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-amber-900">
                <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-black">Research Lab Attention Required</div>
                  <p className="font-medium text-amber-800 mt-0.5">
                    {(rl.expiring_within_7d || []).length} lab(s) expiring within 7 days · {(rl.churn_alerts || []).length} seat-churn alert(s).
                  </p>
                </div>
              </div>
              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('partner_labs')}
                  className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Review Labs</span>
                  <ArrowRight size={13} />
                </button>
              )}
            </div>
          )}

          {/* Overview Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white border border-slate-200/90 rounded-3xl p-6 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 flex items-center gap-2">
                    <TrendingUp size={15} className="text-indigo-600" /> New Researcher Signups
                  </h3>
                  <p className="text-[11px] text-slate-500">Daily registration trend (last {Math.min(days, 30)} days shown)</p>
                </div>
              </div>
              <MiniTrendBarChart data={g.signup_series || []} valueKey="signups" labelKey="date" barColor="bg-indigo-600" />
            </div>

            <div className="bg-white border border-slate-200/90 rounded-3xl p-6 shadow-xs space-y-4">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">Honest Tier Distribution</h3>
              <div className="space-y-2.5 text-xs">
                {[
                  { label: 'Free Accounts', val: tiers.free ?? 0, color: 'bg-slate-400' },
                  { label: 'Paid Starter (Revenue)', val: tiers.paid_starter ?? 0, color: 'bg-blue-600' },
                  { label: 'Paid Pro (Revenue)', val: tiers.paid_pro ?? 0, color: 'bg-emerald-600' },
                  { label: 'Lab-Inherited Pro', val: tiers.lab_inherited_pro ?? 0, color: 'bg-indigo-600' },
                  { label: 'Manual / Admin Override', val: tiers.manual_admin_override ?? 0, color: 'bg-amber-500' },
                ].map((item) => {
                  const pct = Math.round((item.val / Math.max(1, g.total_users || 1)) * 100);
                  return (
                    <div key={item.label} className="space-y-1">
                      <div className="flex justify-between font-bold text-slate-700">
                        <span>{item.label}</span>
                        <span>{item.val} ({pct}%)</span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div className={`h-full ${item.color}`} style={{ width: `${Math.min(100, Math.max(item.val > 0 ? 3 : 0, pct))}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {view === 'analytics' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Research Agent Funnel */}
              <div className="bg-white border border-slate-200/90 rounded-3xl p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">Research Agent Funnel</h3>
                    <p className="text-[11px] text-slate-500">Free Coaching → Free Shortlist → Paid Synthesis</p>
                  </div>
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
                    Error rate: {ra.error_timeout_rate_pct ?? 0}%
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/70">
                    <div className="text-[10px] font-bold text-slate-500 uppercase">Coaching</div>
                    <div className="text-xl font-black text-slate-900 mt-0.5">{ra.coaching_turns ?? 0}</div>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/70">
                    <div className="text-[10px] font-bold text-slate-500 uppercase">Free Search</div>
                    <div className="text-xl font-black text-blue-600 mt-0.5">{ra.free_searches ?? 0}</div>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/70">
                    <div className="text-[10px] font-bold text-slate-500 uppercase">Paid Synthesis</div>
                    <div className="text-xl font-black text-emerald-600 mt-0.5">{ra.paid_syntheses ?? 0}</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                  {Object.entries(ra.by_mode || {}).map(([modeKey, cnt]) => (
                    <div key={modeKey} className="flex items-center justify-between px-3 py-2 bg-slate-50 rounded-xl border border-slate-100">
                      <span className="font-semibold text-slate-600 capitalize">{modeKey.replace(/_/g, ' ')}</span>
                      <span className="font-black text-slate-900">{cnt}</span>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500 font-medium">
                  Avg credits spent / active user: <strong className="text-slate-800">{ra.avg_credits_per_active_user ?? 0}</strong> · Saved historical sessions: <strong className="text-slate-800">{ra.historical_sessions_total ?? 0}</strong>
                </p>
              </div>

              {/* Writing Studio Analytics */}
              <div className="bg-white border border-slate-200/90 rounded-3xl p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">Writing Studio Analytics</h3>
                    <p className="text-[11px] text-slate-500">Checks, Free vs. Paid polishing &amp; citation lock integrity</p>
                  </div>
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Citation Lock: {ws.citation_lock_pass_rate ?? 100}%
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                  <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/70">
                    <div className="text-[10px] font-bold text-slate-500 uppercase">AI Pattern</div>
                    <div className="text-lg font-black text-slate-900 mt-0.5">{ws.ai_detect_runs ?? 0}</div>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/70">
                    <div className="text-[10px] font-bold text-slate-500 uppercase">Originality</div>
                    <div className="text-lg font-black text-slate-900 mt-0.5">{ws.originality_runs ?? 0}</div>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/70">
                    <div className="text-[10px] font-bold text-slate-500 uppercase">Polish Free</div>
                    <div className="text-lg font-black text-indigo-600 mt-0.5">{ws.polish_runs_free ?? 0}</div>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/70">
                    <div className="text-[10px] font-bold text-slate-500 uppercase">Polish Paid</div>
                    <div className="text-lg font-black text-emerald-600 mt-0.5">{ws.polish_runs_paid ?? 0}</div>
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-600">Avg Score Improvement</span>
                  <span className="font-black text-slate-900">
                    {ws.avg_score_before || 0}% → {ws.avg_score_after || 0}%{' '}
                    <span className="text-emerald-600">(-{ws.avg_score_drop || 0} pts)</span>
                  </span>
                </div>

                <MiniTrendBarChart data={ws.daily_series || []} valueKey="runs" labelKey="date" barColor="bg-amber-500" />
              </div>

              {/* Top Disciplines (Including Custom "Other") */}
              <div className="bg-white border border-slate-200/90 rounded-3xl p-6 shadow-xs space-y-4">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">Top Academic Disciplines (Incl. Custom)</h3>
                {(g.top_disciplines || []).length === 0 ? (
                  <p className="text-xs text-slate-400">No discipline tags recorded yet.</p>
                ) : (
                  <div className="space-y-2 text-xs">
                    {g.top_disciplines.map((d) => {
                      const maxD = Math.max(1, g.top_disciplines[0]?.count || 1);
                      const pct = Math.max(6, Math.round((d.count / maxD) * 100));
                      return (
                        <div key={d.field} className="space-y-1">
                          <div className="flex justify-between font-semibold text-slate-700">
                            <span className="truncate max-w-[75%]">{d.field}</span>
                            <span className="font-black text-slate-900">{d.count}</span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div className="h-full bg-blue-600" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Retention Cohorts + Lab Storage */}
              <div className="bg-white border border-slate-200/90 rounded-3xl p-6 shadow-xs space-y-5">
                <div>
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 flex items-center gap-2">
                    <Clock size={14} className="text-indigo-600" /> Activity Cohorts &amp; Lab Footprint
                  </h3>
                  <div className="grid grid-cols-3 gap-3 mt-3 text-center">
                    <div className="p-3 bg-emerald-50 rounded-2xl border border-emerald-100">
                      <div className="text-[10px] font-bold text-emerald-700 uppercase">Active ≤7d</div>
                      <div className="text-xl font-black text-emerald-900 mt-0.5">{cohorts.active_7d ?? 0}</div>
                    </div>
                    <div className="p-3 bg-amber-50 rounded-2xl border border-amber-100">
                      <div className="text-[10px] font-bold text-amber-700 uppercase">Idle 8–28d</div>
                      <div className="text-xl font-black text-amber-900 mt-0.5">{cohorts.idle_8_28d ?? 0}</div>
                    </div>
                    <div className="p-3 bg-slate-100 rounded-2xl border border-slate-200">
                      <div className="text-[10px] font-bold text-slate-600 uppercase">Paused 28d+</div>
                      <div className="text-xl font-black text-slate-900 mt-0.5">{cohorts.auto_paused_28d_plus ?? 0}</div>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 space-y-2 text-xs">
                  <div className="flex items-center justify-between font-bold text-slate-700">
                    <span className="inline-flex items-center gap-1.5">
                      <HardDrive size={14} className="text-indigo-600" /> Lab PDFs Storage Used
                    </span>
                    <span>
                      {formatBytes(rl.storage_used_bytes)} / {formatBytes(rl.storage_limit_bytes)}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2 text-[11px] font-semibold text-slate-600">
                    <span className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200">Free Groups: {rl.free_groups ?? 0}</span>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200">Paid Labs: {rl.paid_pro_labs ?? 0}</span>
                    <span className="px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700">Partner Pro: {rl.partner_pro_labs ?? 0}</span>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200">Seats: {rl.active_seats_used ?? 0} / {rl.total_seat_capacity ?? 0}</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default ExecutiveOverview;
