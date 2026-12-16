import { useState, useEffect, useCallback } from 'react';
import {
  Activity,
  Server,
  RefreshCcw,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  HardDrive,
  Database,
  ShieldCheck,
  Cpu,
} from 'lucide-react';

const statusStyle = (status = 'unknown') => {
  const s = String(status || '').toLowerCase();
  if (s === 'operational' || s === 'healthy') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (s === 'warning' || s === 'degraded') return 'bg-amber-50 text-amber-800 border-amber-200';
  return 'bg-rose-50 text-rose-700 border-rose-200';
};

const StatusIcon = ({ status }) => {
  const s = String(status || '').toLowerCase();
  if (s === 'operational' || s === 'healthy') return <CheckCircle2 size={14} className="text-emerald-600" />;
  if (s === 'warning' || s === 'degraded') return <AlertTriangle size={14} className="text-amber-600" />;
  return <XCircle size={14} className="text-rose-600" />;
};

export const LiveSystemHealthPanel = ({
  apiFetch,
  onFlushCache,
  onReindexVector,
  onResetCircuitBreakers,
  opLoading,
}) => {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errMsg, setErrMsg] = useState('');

  const loadHealth = useCallback(async (showSpin = true) => {
    if (showSpin) setLoading(true);
    setErrMsg('');
    try {
      const res = await apiFetch('/api/admin/command/system-health');
      setHealth(res);
    } catch (err) {
      setErrMsg(err.message || 'Could not probe backend services.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadHealth(false);
    }, 0);
    return () => clearTimeout(t);
  }, [loadHealth]);

  const node = health?.answering_node || {};

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200/90 rounded-3xl p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Activity size={20} />
            </div>
            <div>
              <h2 className="text-sm font-black uppercase tracking-wider text-slate-900">
                Genuine Live System Probes
              </h2>
              <p className="text-xs text-slate-500 font-medium">
                Real-time connectivity checks across Supabase DB, private <code className="text-[11px]">lab-pdfs</code> Storage, Upstash Redis, Resend &amp; AI pools
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {node.node_name && (
              <span className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1.5">
                <Server size={13} className="text-emerald-400" />
                <span>Served by: {node.node_name}</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => loadHealth(true)}
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCcw size={13} className={loading ? 'animate-spin' : ''} /> Run Probes
            </button>
          </div>
        </div>

        {errMsg && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">{errMsg}</div>
        )}

        {loading && !health ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500 font-bold">
            <Loader2 size={18} className="animate-spin text-indigo-600" /> Running live service probes...
          </div>
        ) : (
          <>
            {/* Infrastructure Probes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {(health?.probes || []).map((probe) => (
                <div key={probe.service} className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 font-black text-xs text-slate-900">
                      <StatusIcon status={probe.status} />
                      <span>{probe.service}</span>
                    </div>
                    <p className="text-[11px] text-slate-600 font-medium mt-1">{probe.detail}</p>
                  </div>
                  <div className="text-right shrink-0 space-y-1">
                    <span className={`px-2 py-0.5 rounded-lg text-[9px] font-black uppercase border ${statusStyle(probe.status)}`}>
                      {probe.status}
                    </span>
                    <div className="text-[10px] font-mono text-slate-400">{probe.latency_ms}ms</div>
                  </div>
                </div>
              ))}
            </div>

            {/* AI Provider 24h Live Matrix */}
            {(health?.ai_providers || []).length > 0 && (
              <div className="space-y-3 pt-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <Cpu size={14} className="text-indigo-600" /> AI Provider Pool Telemetry (Today)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {health.ai_providers.map((ap) => (
                    <div key={ap.name} className="p-3.5 rounded-2xl border border-slate-200 bg-white space-y-1 text-xs">
                      <div className="flex items-center justify-between font-bold text-slate-900">
                        <span className="truncate">{ap.name}</span>
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase border ${statusStyle(ap.status)}`}>
                          {ap.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {ap.requests_today} req · {ap.errors_today} err · <strong>{ap.success_rate_pct}%</strong>
                      </div>
                      <div className="text-[10px] font-mono text-slate-400">Est. ${ap.cost_today_usd} today</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Safe Runtime Flag Visibility */}
            <div className="space-y-2 pt-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">
                Active Server Environment Flags (Read-Only)
              </h3>
              <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] font-black uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">Flag</th>
                      <th className="py-2.5 px-3">Active Value</th>
                      <th className="py-2.5 px-3">Operational Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(health?.runtime_flags || []).map((f) => (
                      <tr key={f.key}>
                        <td className="py-2 px-3 font-mono font-bold text-slate-800">{f.key}</td>
                        <td className="py-2 px-3">
                          <span className={`px-2 py-0.5 rounded-md font-mono text-[11px] font-bold ${
                            f.value === 'true' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                            f.value === 'false' ? 'bg-amber-50 text-amber-800 border border-amber-200' :
                            'bg-slate-100 text-slate-700'
                          }`}>
                            {f.value}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-slate-500">{f.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Operational Maintenance Buttons */}
            <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-3">
              <span className="text-xs font-black uppercase text-slate-500">Maintenance:</span>
              {onFlushCache && (
                <button
                  type="button"
                  onClick={onFlushCache}
                  disabled={opLoading === 'flush'}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {opLoading === 'flush' ? <Loader2 size={13} className="animate-spin" /> : <HardDrive size={13} />} Flush Redis Cache
                </button>
              )}
              {onReindexVector && (
                <button
                  type="button"
                  onClick={onReindexVector}
                  disabled={opLoading === 'reindex'}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {opLoading === 'reindex' ? <Loader2 size={13} className="animate-spin" /> : <Database size={13} />} Re-index Vector DB
                </button>
              )}
              {onResetCircuitBreakers && (
                <button
                  type="button"
                  onClick={onResetCircuitBreakers}
                  disabled={opLoading === 'breakers'}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {opLoading === 'breakers' ? <Loader2 size={13} className="animate-spin" /> : <ShieldCheck size={13} />} Reset Circuit Breakers
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default LiveSystemHealthPanel;
