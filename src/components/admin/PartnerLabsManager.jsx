import { useState, useEffect, useCallback } from 'react';
import {
  Building2,
  Crown,
  Loader2,
  RefreshCcw,
  ShieldCheck,
  X,
  Download,
  Users,
  AlertTriangle,
  HardDrive,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '../../supabaseClient';
import { BASE_URL } from '../../utils/api';

const formatMB = (b = 0) => `${(Number(b || 0) / (1024 * 1024)).toFixed(1)} MB`;

export const PartnerLabsManager = ({ apiFetch, onExportCsv }) => {
  const [labs, setLabs] = useState([]);
  const [summary, setSummary] = useState(null);
  const [publicEnabled, setPublicEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [editingLab, setEditingLab] = useState(null);
  const [saving, setSaving] = useState(false);

  const [expandedLabId, setExpandedLabId] = useState(null);
  const [detailsMap, setDetailsMap] = useState({});
  const [loadingDetailId, setLoadingDetailId] = useState(null);

  const [form, setForm] = useState({
    plan_tier: 'partner_pro',
    seat_limit: 10,
    expires_in_days: 120,
    partner_note: '',
  });

  const loadLabs = useCallback(async (showSpin = true) => {
    if (showSpin) setLoading(true);
    try {
      if (apiFetch) {
        try {
          const data = await apiFetch('/api/admin/command/labs/overview');
          setPublicEnabled(Boolean(data.public_enabled));
          setSummary(data.summary || null);
          setLabs(data.labs || []);
          return;
        } catch {
          // Fall back gracefully to Stage 5A list endpoint
        }
      }
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) return;
      const res = await fetch(`${BASE_URL}/api/research-lab/admin/all`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!res.ok) throw new Error('Could not load Research Labs.');
      const data = await res.json();
      setPublicEnabled(Boolean(data.public_enabled));
      setLabs(data.labs || []);
    } catch (err) {
      toast.error(err.message || 'Failed to load labs.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadLabs(false);
    }, 0);
    return () => clearTimeout(t);
  }, [loadLabs]);

  const toggleInspectLab = async (labId) => {
    if (expandedLabId === labId) {
      setExpandedLabId(null);
      return;
    }
    setExpandedLabId(labId);
    if (detailsMap[labId] || !apiFetch) return;
    setLoadingDetailId(labId);
    try {
      const res = await apiFetch(`/api/admin/command/labs/${labId}/details`);
      setDetailsMap((prev) => ({ ...prev, [labId]: res }));
    } catch (err) {
      toast.error(err.message || 'Could not load lab details.');
    } finally {
      setLoadingDetailId(null);
    }
  };

  const openGrantModal = (lab) => {
    setEditingLab(lab);
    setForm({
      plan_tier: lab.plan_tier === 'free_group' ? 'partner_pro' : lab.plan_tier,
      seat_limit: Math.max(lab.seat_limit || 10, 5),
      expires_in_days: lab.days_until_expiry || 120,
      partner_note: lab.partner_note || '',
    });
  };

  const handleGrantSubmit = async (e) => {
    e.preventDefault();
    if (!editingLab || saving) return;
    setSaving(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const res = await fetch(`${BASE_URL}/api/research-lab/admin/${editingLab.id}/grant`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          plan_tier: form.plan_tier,
          seat_limit: Number(form.seat_limit),
          expires_in_days: form.plan_tier === 'free_group' ? null : Number(form.expires_in_days),
          partner_note: form.partner_note,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Could not update Lab grant.');
      toast.success(`Updated "${editingLab.name}" to ${form.plan_tier} (${form.seat_limit} seats)!`);
      setEditingLab(null);
      await loadLabs();
    } catch (err) {
      toast.error(err.message || 'Grant failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
          {[
            { label: 'Free Groups', val: summary.free_groups ?? 0 },
            { label: 'Paid Labs', val: summary.paid_pro_labs ?? 0 },
            { label: 'Partner Pro', val: summary.partner_pro_labs ?? 0 },
            { label: 'Active Seats', val: `${summary.active_seats ?? 0}/${summary.total_seats ?? 0}` },
            { label: 'Cloud PDFs Used', val: formatMB(summary.storage_used_bytes) },
            { label: 'Expiring ≤7d', val: summary.expiring_soon_count ?? 0 },
          ].map((k) => (
            <div key={k.label} className="bg-white border border-slate-200/90 rounded-2xl p-3.5 shadow-xs">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-500">{k.label}</div>
              <div className="text-lg font-black text-slate-900 mt-0.5">{k.val}</div>
            </div>
          ))}
        </div>
      )}

      <div className="bg-white border border-slate-200/90 rounded-3xl p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Building2 size={20} />
            </div>
            <div>
              <h2 className="text-sm font-black uppercase tracking-wider text-slate-900">
                Research Labs &amp; Partner Controls (Stage 5A)
              </h2>
              <p className="text-xs text-slate-500 font-medium">
                Grant semester Partner Pro access, monitor 30-day churn &amp; inspect cloud storage. Rollout flag:{' '}
                <strong>{publicEnabled ? 'PUBLIC' : 'PREVIEW ONLY'}</strong>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {onExportCsv && (
              <button
                type="button"
                onClick={() => onExportCsv('labs')}
                className="px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-xs font-bold text-indigo-700 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download size={13} /> Export CSV
              </button>
            )}
            <button
              type="button"
              onClick={() => loadLabs(true)}
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCcw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
            </button>
          </div>
        </div>

        {loading ? (
          <div className="py-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
            <Loader2 size={16} className="animate-spin text-indigo-600" /> Loading Labs...
          </div>
        ) : labs.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">
            No Research Labs created yet. Create one inside <strong>Research Lab</strong> to test granting Partner Pro status.
          </div>
        ) : (
          <div className="space-y-3">
            {labs.map((lab) => {
              const isExpanded = expandedLabId === lab.id;
              const detail = detailsMap[lab.id];
              return (
                <div
                  key={lab.id}
                  className="rounded-2xl bg-slate-50 border border-slate-200/80 overflow-hidden"
                >
                  <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-slate-900">{lab.name}</span>
                        <span
                          className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full border ${
                            lab.grants_pro
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {lab.plan_tier}
                        </span>
                        {lab.expiring_soon && (
                          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 inline-flex items-center gap-1">
                            <AlertTriangle size={10} /> Expiring {lab.days_until_expiry}d
                          </span>
                        )}
                        {lab.churn_alert && (
                          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 border border-rose-200">
                            Churn Alert ({lab.joins_30d} joins/30d)
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 font-medium flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1">
                          <Users size={12} /> {lab.active_members}/{lab.seat_limit} seats
                        </span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <HardDrive size={12} /> {formatMB(lab.storage_used_bytes)}/{formatMB(lab.storage_limit_bytes)}
                        </span>
                        {lab.days_until_expiry !== null && (
                          <>
                            <span>·</span>
                            <span>Expires in {lab.days_until_expiry}d</span>
                          </>
                        )}
                        {lab.partner_note && (
                          <>
                            <span>·</span>
                            <span>&ldquo;{lab.partner_note}&rdquo;</span>
                          </>
                        )}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleInspectLab(lab.id)}
                        className="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>Members &amp; Feed</span>
                        {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                      </button>
                      <button
                        type="button"
                        onClick={() => openGrantModal(lab)}
                        className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Crown size={13} /> Grant / Manage Plan
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="px-4 pb-4 pt-2 border-t border-slate-200/70 bg-white grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      {loadingDetailId === lab.id ? (
                        <div className="col-span-2 py-4 flex items-center justify-center gap-2 text-slate-500">
                          <Loader2 size={14} className="animate-spin text-indigo-600" /> Loading lab members &amp; activity...
                        </div>
                      ) : (
                        <>
                          <div className="space-y-1.5">
                            <div className="text-[10px] font-black uppercase text-slate-500">Active Members ({(detail?.members || []).length})</div>
                            {(detail?.members || []).length === 0 ? (
                              <p className="text-slate-400">No members found.</p>
                            ) : (
                              detail.members.map((m) => (
                                <div key={m.user_id} className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-100">
                                  <div className="min-w-0">
                                    <span className="font-bold text-slate-800">{m.full_name || 'Member'}</span>{' '}
                                    <span className="text-[11px] text-slate-500 font-mono">{m.email}</span>
                                  </div>
                                  <span className="text-[10px] font-black uppercase text-indigo-600">{m.role}</span>
                                </div>
                              ))
                            )}
                          </div>
                          <div className="space-y-1.5">
                            <div className="text-[10px] font-black uppercase text-slate-500">Recent Lab Activity</div>
                            {(detail?.activity || []).length === 0 ? (
                              <p className="text-slate-400">No recent activity.</p>
                            ) : (
                              detail.activity.slice(0, 6).map((act) => (
                                <div key={act.id} className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-100 text-[11px]">
                                  <strong>{act.actor_name}</strong> {act.action}{' '}
                                  {act.detail && <span className="text-slate-500">({act.detail})</span>}
                                </div>
                              ))
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {editingLab && (
          <div className="fixed inset-0 z-[10010] bg-slate-900/60 flex items-center justify-center p-4" onClick={() => setEditingLab(null)}>
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleGrantSubmit}
              className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <ShieldCheck size={16} className="text-indigo-600" />
                  Manage Lab Plan — {editingLab.name}
                </h3>
                <button type="button" onClick={() => setEditingLab(null)} className="text-slate-400 cursor-pointer">
                  <X size={16} />
                </button>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600 uppercase">Lab Tier</label>
                <select
                  value={form.plan_tier}
                  onChange={(e) => setForm({ ...form, plan_tier: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold"
                >
                  <option value="partner_pro">Partner Pro Lab (Faculty Approved · 1 GB · Pro Inheritance)</option>
                  <option value="paid_pro">Paid Lab Pro (1 GB · Pro Inheritance)</option>
                  <option value="free_group">Free Study Group (3 seats · 50 MB · No Pro)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600 uppercase">Seat Limit</label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={form.seat_limit}
                    onChange={(e) => setForm({ ...form, seat_limit: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold"
                  />
                </div>
                {form.plan_tier !== 'free_group' && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-600 uppercase">Valid For (Days)</label>
                    <input
                      type="number"
                      min={1}
                      max={1095}
                      value={form.expires_in_days}
                      onChange={(e) => setForm({ ...form, expires_in_days: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold"
                    />
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600 uppercase">Admin / Partner Note</label>
                <input
                  type="text"
                  value={form.partner_note}
                  onChange={(e) => setForm({ ...form, partner_note: e.target.value })}
                  placeholder="e.g., Fall 2026 Thesis Cohort — Verified Faculty"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingLab(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-xs font-bold cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer">
                  {saving ? 'Saving...' : 'Save Lab Grant'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
