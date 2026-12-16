import { useState, useEffect, useCallback } from 'react';
import { ShieldCheck, Search, RefreshCcw, Download, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

export const AdminAuditLogPanel = ({ apiFetch, onExportCsv }) => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [targetType, setTargetType] = useState('all');
  const [search, setSearch] = useState('');

  const loadLogs = useCallback(async (showSpin = true) => {
    if (showSpin) setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('limit', '150');
      if (targetType && targetType !== 'all') params.set('target_type', targetType);
      if (search.trim()) params.set('search', search.trim());
      const res = await apiFetch(`/api/admin/command/audit-logs?${params.toString()}`);
      setLogs(res.logs || []);
    } catch (err) {
      toast.error(err.message || 'Could not load Admin Audit Log.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, targetType, search]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadLogs(false);
    }, 0);
    return () => clearTimeout(t);
  }, [loadLogs]);

  return (
    <div className="bg-white border border-slate-200/90 rounded-3xl p-6 shadow-xs space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-slate-900 text-white flex items-center justify-center">
            <ShieldCheck size={19} />
          </div>
          <div>
            <h2 className="text-sm font-black uppercase tracking-wider text-slate-900">
              Immutable Admin Audit Log
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              Automatic accountability record for credit adjustments, tier overrides, Partner Labs, suspensions &amp; digest runs
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter actor, target, reason..."
              className="pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs w-48"
            />
          </div>

          <select
            value={targetType}
            onChange={(e) => setTargetType(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700"
          >
            <option value="all">All Targets</option>
            <option value="user">Users</option>
            <option value="lab">Labs</option>
            <option value="digest">Weekly Digest</option>
            <option value="system">System</option>
          </select>

          <button
            type="button"
            onClick={() => onExportCsv && onExportCsv('audit_logs')}
            className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download size={13} /> Export CSV
          </button>

          <button
            type="button"
            onClick={() => loadLogs(true)}
            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCcw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {loading && logs.length === 0 ? (
        <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500 font-bold">
          <Loader2 size={16} className="animate-spin text-indigo-600" /> Loading audit trail...
        </div>
      ) : logs.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-500">
          No audited admin actions recorded yet. Changes applied through User Inspector or Partner Labs will appear here automatically.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-black uppercase tracking-wider text-slate-500">
                <th className="py-3 px-3">Timestamp</th>
                <th className="py-3 px-3">Admin</th>
                <th className="py-3 px-3">Action</th>
                <th className="py-3 px-3">Target</th>
                <th className="py-3 px-3">Reason &amp; State Change</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                    {row.created_at ? new Date(row.created_at).toLocaleString() : '—'}
                  </td>
                  <td className="py-3 px-3 font-semibold text-slate-800">{row.admin_email || 'Admin'}</td>
                  <td className="py-3 px-3">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 font-mono text-[10px] font-bold text-slate-800">
                      {row.action}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-bold text-slate-900">{row.target_label || row.target_id || '—'}</div>
                    <div className="text-[10px] text-slate-400 uppercase font-bold">{row.target_type}</div>
                  </td>
                  <td className="py-3 px-3 max-w-md">
                    <div className="font-semibold text-slate-800">{row.reason || '—'}</div>
                    {row.after_state && Object.keys(row.after_state).length > 0 && (
                      <div className="text-[10px] font-mono text-slate-500 truncate mt-0.5">
                        After: {JSON.stringify(row.after_state)}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default AdminAuditLogPanel;
