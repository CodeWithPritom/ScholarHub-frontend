import { useState, useEffect, useCallback } from 'react';
import {
  X,
  Loader2,
  UserCheck,
  Crown,
  Building2,
  Coins,
  ShieldCheck,
  Mail,
  Bell,
  RotateCcw,
  Ban,
  Trash2,
  CheckCircle2,
  BookOpen,
} from 'lucide-react';
import { toast } from 'sonner';

export const UserInspectorDrawer = ({
  user,
  isOpen,
  onClose,
  apiFetch,
  onUserMutated,
  onDeletePermanent,
}) => {
  const [dossier, setDossier] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState('');

  // Audited action form state
  const [reason, setReason] = useState('');
  const [creditMode, setCreditMode] = useState('add');
  const [creditAmount, setCreditAmount] = useState(500);
  const [targetTier, setTargetTier] = useState('pro');
  const [durationDays, setDurationDays] = useState(30);

  const targetUserId = user?.id || '';

  const loadDossier = useCallback(async (showSpin = true) => {
    if (!targetUserId || !isOpen) return;
    if (showSpin) setLoading(true);
    try {
      const data = await apiFetch(`/api/admin/command/users/${targetUserId}/inspector`);
      setDossier(data);
      setTargetTier(data.personal_tier || 'free');
    } catch (err) {
      toast.error(err.message || 'Could not load user dossier.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, isOpen, targetUserId]);

  useEffect(() => {
    if (!isOpen || !targetUserId) return;
    const t = setTimeout(() => {
      setReason('');
      loadDossier(true);
    }, 0);
    return () => clearTimeout(t);
  }, [isOpen, targetUserId, loadDossier]);

  if (!isOpen || !user) return null;

  const runAction = async (payload, actionKey) => {
    const cleanReason = reason.trim();
    if (cleanReason.length < 3) {
      toast.warning('Please enter a short audit reason (at least 3 characters) before applying this change.');
      return;
    }
    setBusyAction(actionKey);
    try {
      const res = await apiFetch(`/api/admin/command/users/${user.id}/action`, {
        method: 'POST',
        body: JSON.stringify({ ...payload, reason: cleanReason }),
      });
      toast.success(res.message || 'User updated & logged.');
      await loadDossier();
      if (onUserMutated) onUserMutated();
    } catch (err) {
      toast.error(err.message || 'Action failed.');
    } finally {
      setBusyAction('');
    }
  };

  const prefs = dossier?.retention_prefs || { weekly_digest_enabled: true, in_app_reminders_enabled: true };
  const isSuspended = (dossier?.status || user.status) === 'suspended';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/55 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70 shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 flex items-center gap-2">
              <UserCheck size={17} className="text-indigo-600" /> User Inspector &amp; Controls
            </h3>
            <p className="text-xs text-slate-500 font-mono truncate">{dossier?.email || user.email || user.id}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-slate-900 flex items-center justify-center cursor-pointer"
          >
            <X size={17} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
          {loading && !dossier ? (
            <div className="py-16 flex items-center justify-center gap-2 text-slate-500 font-bold">
              <Loader2 size={18} className="animate-spin text-indigo-600" /> Loading researcher profile...
            </div>
          ) : (
            <>
              {/* Summary Badges */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-black text-slate-900">{dossier?.full_name || user.full_name || 'Academic User'}</div>
                    <div className="text-[11px] text-slate-500">
                      {dossier?.academic_field || 'Discipline unset'} {dossier?.academic_status ? `· ${dossier.academic_status}` : ''}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2.5 py-1 rounded-lg text-[10px] font-black uppercase bg-indigo-50 text-indigo-700 border border-indigo-200">
                      Effective: {dossier?.effective_tier || 'free'}
                    </span>
                    {dossier?.lab_pro_entitlement && (
                      <span className="px-2.5 py-1 rounded-lg text-[10px] font-black uppercase bg-purple-50 text-purple-700 border border-purple-200 inline-flex items-center gap-1">
                        <Crown size={11} /> Lab Pro
                      </span>
                    )}
                    <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase border ${isSuspended ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'}`}>
                      {dossier?.status || 'active'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-200/70">
                  <div>
                    <span className="text-[10px] text-slate-500 font-bold uppercase block">Credits</span>
                    <strong className="text-slate-900">{dossier?.compute_credits ?? 0} / {dossier?.total_credits ?? 500}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 font-bold uppercase block">Saved Papers</span>
                    <strong className="text-slate-900">{dossier?.saved_papers_count ?? 0}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 font-bold uppercase block">Recent Sessions</span>
                    <strong className="text-slate-900">{(dossier?.recent_sessions || []).length}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 font-bold uppercase block">Last Active</span>
                    <strong className="text-slate-900">
                      {dossier?.last_active_at || dossier?.last_sign_in_at
                        ? new Date(dossier.last_active_at || dossier.last_sign_in_at).toLocaleDateString()
                        : '—'}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Lab Memberships & Recent Sessions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl border border-slate-200 space-y-2">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Building2 size={13} className="text-indigo-600" /> Research Labs ({(dossier?.lab_memberships || []).length})
                  </div>
                  {(dossier?.lab_memberships || []).length === 0 ? (
                    <p className="text-[11px] text-slate-400">Not a member of any Lab.</p>
                  ) : (
                    dossier.lab_memberships.map((lm) => (
                      <div key={lm.lab_id} className="text-[11px] bg-slate-50 rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-800 truncate">{lm.lab_name}</span>
                        <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[9px] font-black uppercase">{lm.plan_tier}</span>
                      </div>
                    ))
                  )}
                </div>

                <div className="p-3.5 rounded-2xl border border-slate-200 space-y-2">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <BookOpen size={13} className="text-blue-600" /> Recent Agent Sessions
                  </div>
                  {(dossier?.recent_sessions || []).length === 0 ? (
                    <p className="text-[11px] text-slate-400">No sessions yet.</p>
                  ) : (
                    dossier.recent_sessions.slice(0, 3).map((s) => (
                      <div key={s.id} className="text-[11px] text-slate-700 truncate bg-slate-50 rounded-lg px-2.5 py-1">
                        {s.title || 'Untitled session'}
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Mandatory Audit Reason */}
              <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-1.5">
                <label className="text-[10px] font-black uppercase tracking-wider text-indigo-900 block">
                  Mandatory Audit Reason Note *
                </label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Refunded failed synthesis run / Approved semester faculty extension"
                  className="w-full px-3 py-2 rounded-xl bg-white border border-indigo-200 text-xs text-slate-900 focus:outline-none focus:border-indigo-500"
                />
                <p className="text-[10px] text-indigo-700">Every change below is logged automatically to the immutable Admin Audit Log.</p>
              </div>

              {/* Adjust Credits / Zaps */}
              <div className="p-4 rounded-2xl border border-slate-200 space-y-3">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                  <Coins size={13} className="text-amber-600" /> Adjust Credits / Zaps
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={creditMode}
                    onChange={(e) => setCreditMode(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-800"
                  >
                    <option value="add">Add (+)</option>
                    <option value="subtract">Subtract (-)</option>
                    <option value="set">Set Exact</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    value={creditAmount}
                    onChange={(e) => setCreditAmount(Number(e.target.value))}
                    className="w-28 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono font-bold"
                  />
                  <button
                    type="button"
                    disabled={busyAction === 'credits'}
                    onClick={() => runAction({ action: 'adjust_credits', credit_mode: creditMode, credit_amount: creditAmount }, 'credits')}
                    className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer disabled:opacity-50"
                  >
                    {busyAction === 'credits' ? 'Saving...' : 'Apply Credits'}
                  </button>
                </div>
              </div>

              {/* Update Tier */}
              <div className="p-4 rounded-2xl border border-slate-200 space-y-3">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                  <ShieldCheck size={13} className="text-indigo-600" /> Change Personal Tier &amp; Expiry
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={targetTier}
                    onChange={(e) => setTargetTier(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-800"
                  >
                    <option value="free">FREE (500)</option>
                    <option value="starter">STARTER (1,500)</option>
                    <option value="pro">PRO (3,000)</option>
                    <option value="custom">CUSTOM (10,000)</option>
                  </select>
                  {targetTier !== 'free' && (
                    <input
                      type="number"
                      min={1}
                      max={1095}
                      value={durationDays}
                      onChange={(e) => setDurationDays(Number(e.target.value))}
                      className="w-24 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-mono"
                      title="Duration in days"
                    />
                  )}
                  <button
                    type="button"
                    disabled={busyAction === 'tier'}
                    onClick={() => runAction({ action: 'update_tier', tier: targetTier, duration_days: durationDays }, 'tier')}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer disabled:opacity-50"
                  >
                    {busyAction === 'tier' ? 'Updating...' : 'Save Tier'}
                  </button>
                </div>
              </div>

              {/* Retention Toggles & Tutorial Reset */}
              <div className="p-4 rounded-2xl border border-slate-200 space-y-3">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-600">
                  Preferences &amp; Onboarding Controls
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyAction === 'digest'}
                    onClick={() =>
                      runAction(
                        { action: 'toggle_retention', weekly_digest_enabled: !prefs.weekly_digest_enabled },
                        'digest'
                      )
                    }
                    className={`px-3 py-2 rounded-xl border font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                      prefs.weekly_digest_enabled
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}
                  >
                    <Mail size={13} />
                    <span>Weekly Digest: {prefs.weekly_digest_enabled ? 'ON' : 'OFF'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={busyAction === 'bell'}
                    onClick={() =>
                      runAction(
                        { action: 'toggle_retention', in_app_reminders_enabled: !prefs.in_app_reminders_enabled },
                        'bell'
                      )
                    }
                    className={`px-3 py-2 rounded-xl border font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                      prefs.in_app_reminders_enabled
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}
                  >
                    <Bell size={13} />
                    <span>Bell Reminders: {prefs.in_app_reminders_enabled ? 'ON' : 'OFF'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={busyAction === 'tutorials'}
                    onClick={() => runAction({ action: 'reset_tutorials' }, 'tutorials')}
                    className="px-3 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw size={13} />
                    <span>Reset Tutorials</span>
                  </button>
                </div>
              </div>

              {/* Account Status & Danger Zone */}
              <div className="p-4 rounded-2xl border border-rose-200/80 bg-rose-50/40 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={busyAction === 'suspend'}
                  onClick={() => runAction({ action: isSuspended ? 'unsuspend' : 'suspend' }, 'suspend')}
                  className={`px-4 py-2 rounded-xl font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                    isSuspended
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                  }`}
                >
                  {isSuspended ? <CheckCircle2 size={14} /> : <Ban size={14} />}
                  <span>{isSuspended ? 'Reactivate Account' : 'Suspend Account'}</span>
                </button>

                {onDeletePermanent && (
                  <button
                    type="button"
                    onClick={() => onDeletePermanent(user)}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 size={14} />
                    <span>Delete Permanently</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default UserInspectorDrawer;
