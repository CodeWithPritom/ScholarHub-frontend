import { useState, useEffect, useCallback } from 'react'
import {
  Sparkles, RefreshCcw, ShieldAlert, CheckCircle2, AlertTriangle,
  Gauge, Unlock, Loader2, Search, Wallet, Clock, Activity
} from 'lucide-react'
import { toast } from 'sonner'
import { APICostObservability } from './APICostObservability'

const pctRemaining = (rem, lim) => {
  if (rem === null || rem === undefined || !lim || lim <= 0) return null
  return Math.max(0, Math.min(100, Math.round((Number(rem) / Number(lim)) * 100)))
}

const barTone = (pct) => {
  if (pct === null) return 'bg-slate-300'
  if (pct >= 45) return 'bg-emerald-500'
  if (pct >= 15) return 'bg-amber-500'
  return 'bg-rose-500'
}

export const AILiveQuotasAndOpsBrief = ({ apiFetch }) => {
  const [quotas, setQuotas] = useState(null)
  const [loadingQuotas, setLoadingQuotas] = useState(true)
  const [clearingKey, setClearingKey] = useState(null)

  // On-demand AI Ops Brief (ZERO background auto-run!)
  const [brief, setBrief] = useState(null)
  const [runningBrief, setRunningBrief] = useState(false)

  const loadQuotas = useCallback(async () => {
    try {
      const data = await apiFetch('/api/admin/ai-control/quotas-and-health')
      setQuotas(data)
    } catch {
      // Non-blocking
    } finally {
      setLoadingQuotas(false)
    }
  }, [apiFetch])

  useEffect(() => {
    const id = setTimeout(() => {
      loadQuotas()
    }, 0)
    return () => clearTimeout(id)
  }, [loadQuotas])

  const handleRunOpsBrief = async () => {
    setRunningBrief(true)
    try {
      const res = await apiFetch('/api/admin/ai-control/ai-ops-brief', {
        method: 'POST',
      })
      setBrief(res)
      toast.success(`AI Ops Brief generated in ${res.latency_ms}ms`)
    } catch (err) {
      toast.error(err?.message || 'Could not generate AI Ops Brief right now.')
    } finally {
      setRunningBrief(false)
    }
  }

  const handleClearCooldown = async (provider, fingerprint) => {
    const id = fingerprint || provider || 'all'
    setClearingKey(id)
    try {
      await apiFetch('/api/admin/ai-control/cooldowns/clear', {
        method: 'POST',
        body: JSON.stringify({ provider: provider || null, fingerprint: fingerprint || null }),
      })
      toast.success(`Cleared cooldown (${id})`)
      loadQuotas()
    } catch (err) {
      toast.error(err?.message || 'Failed to clear cooldown')
    } finally {
      setClearingKey(null)
    }
  }

  const rateLimits = quotas?.rate_limits || []
  const cooldowns = quotas?.cooldowns || []
  const serper = quotas?.serper_usage || null
  const orCredits = quotas?.openrouter_credits || null
  const roll24 = quotas?.usage_rollups?.last_24h || {}
  const roll7 = quotas?.usage_rollups?.last_7d || {}

  return (
    <div className="space-y-6">
      {/* ─── On-Demand Founder AI Ops Brief Card (Zero Background Burn) ─── */}
      <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-slate-900 text-white flex items-center justify-center shrink-0">
              <Sparkles size={18} />
            </div>
            <div>
              <h2 className="text-sm font-black uppercase tracking-wider text-slate-900">
                On-Demand AI Ops Brief
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Reads live key cooldowns, rate-limit headers, OpenRouter balance, Serper usage &amp; 24h/7d reliability on click — zero background token burn.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRunOpsBrief}
            disabled={runningBrief}
            className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer shadow-xs"
          >
            {runningBrief ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
            <span>{runningBrief ? 'Analyzing Telemetry...' : 'Run AI Ops Brief (GPT-OSS-20B)'}</span>
          </button>
        </div>

        {brief && (
          <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-slate-500">
              <span className="inline-flex items-center gap-1.5 text-slate-700">
                <CheckCircle2 size={13} className="text-emerald-600" />
                {brief.provider_used} / <code className="font-mono">{brief.model_used}</code>
              </span>
              <span className="inline-flex items-center gap-2 font-mono">
                <Clock size={12} /> {brief.latency_ms}ms
                <span>·</span>
                {new Date(brief.generated_at).toLocaleTimeString()}
              </span>
            </div>
            <ul className="space-y-2 text-xs sm:text-sm text-slate-800 leading-relaxed list-disc pl-5">
              {(brief.brief_bullets || []).map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* ─── Live Rate-Limit Headroom, Cooldowns, OpenRouter & Serper Strip ─── */}
      <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 flex items-center gap-2">
              <Gauge size={16} className="text-indigo-600" /> Live Rate-Limit Headers &amp; Key Quarantine
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Captured automatically from provider HTTP response headers (0 extra cost) and synced over Upstash Redis
            </p>
          </div>
          <div className="flex items-center gap-2">
            {cooldowns.length > 0 && (
              <button
                type="button"
                onClick={() => handleClearCooldown(null, null)}
                disabled={clearingKey === 'all'}
                className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Unlock size={13} /> Clear All Cooldowns
              </button>
            )}
            <button
              type="button"
              onClick={loadQuotas}
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCcw size={13} className={loadingQuotas ? 'animate-spin' : ''} /> Sync
            </button>
          </div>
        </div>

        {/* Summary Mini-KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Search size={12} className="text-indigo-600" /> Serper Web Usage
            </span>
            <div className="text-lg font-black text-slate-900 font-mono">
              {serper?.today_queries ?? 0} today
            </div>
            <span className="text-[11px] font-semibold text-slate-500 block">
              {serper?.last_7d_queries ?? 0} / 7d · Caps: {serper?.free_query_cap ?? 4} Free / {serper?.paid_query_cap ?? 6} Paid
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Wallet size={12} className="text-emerald-600" /> OpenRouter Key Status
            </span>
            <div className="text-lg font-black text-slate-900 font-mono">
              {orCredits?.status === 'ok'
                ? `$${Number(orCredits.usage_usd || 0).toFixed(3)} used`
                : 'Unchecked / N/A'}
            </div>
            <span className="text-[11px] font-semibold text-slate-500 block">
              {orCredits?.status === 'ok'
                ? `Limit: ${orCredits.limit_usd ? `$${orCredits.limit_usd}` : 'Flexible'} · ${orCredits.is_free_tier ? 'Free tier' : 'Paid'}`
                : (orCredits?.status || 'No active OpenRouter key')}
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Activity size={12} className="text-blue-600" /> 24h / 7d Reliability
            </span>
            <div className="text-lg font-black text-slate-900 font-mono">
              {roll24.success_rate_pct ?? 100}% / {roll7.success_rate_pct ?? 100}%
            </div>
            <span className="text-[11px] font-semibold text-slate-500 block">
              {roll24.total ?? 0} calls (24h) · {roll24.errors ?? 0} errs · {roll24.fallbacks ?? 0} fallbacks
            </span>
          </div>

          <div className={`p-4 rounded-2xl border space-y-1 ${cooldowns.length > 0 ? 'bg-amber-50/70 border-amber-200' : 'bg-emerald-50/60 border-emerald-200'}`}>
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              {cooldowns.length > 0 ? <ShieldAlert size={12} className="text-amber-700" /> : <CheckCircle2 size={12} className="text-emerald-600" />}
              Quarantined Keys
            </span>
            <div className="text-lg font-black text-slate-900 font-mono">
              {cooldowns.length} active
            </div>
            <span className="text-[11px] font-semibold text-slate-600 block">
              {cooldowns.length > 0 ? 'Auto-rotated to healthy pool keys' : 'All tested pool keys clear'}
            </span>
          </div>
        </div>

        {/* Active Cooldown Badges */}
        {cooldowns.length > 0 && (
          <div className="space-y-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-amber-800 block">
              Active Key Cooldowns &amp; Dead-Key Quarantine
            </span>
            <div className="flex flex-wrap gap-2">
              {cooldowns.map((cd) => (
                <div
                  key={cd.fingerprint}
                  className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 flex items-center gap-2.5 text-xs"
                >
                  <AlertTriangle size={13} className="text-amber-700 shrink-0" />
                  <div>
                    <code className="font-mono font-bold text-slate-900">{cd.fingerprint}</code>
                    <span className="text-[11px] text-amber-900 ml-2">
                      {cd.reason} · {cd.remaining_seconds}s left
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleClearCooldown(cd.provider, cd.fingerprint)}
                    disabled={clearingKey === cd.fingerprint}
                    className="px-2 py-0.5 rounded-lg bg-white border border-amber-300 hover:bg-amber-100 text-[10px] font-extrabold text-amber-900 cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Captured Live Rate-Limit Bars */}
        {rateLimits.length === 0 ? (
          <p className="text-xs text-slate-500 font-medium bg-slate-50 border border-dashed border-slate-200 rounded-2xl p-4">
            No live <code className="font-mono">x-ratelimit-*</code> snapshots captured yet. Click <strong>Test Connection</strong> inside the Provider Vault tab or run an AI call to populate real-time headroom bars.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {rateLimits.map((rl) => {
              const reqPct = pctRemaining(rl.remaining_requests, rl.limit_requests)
              const tokPct = pctRemaining(rl.remaining_tokens, rl.limit_tokens)
              return (
                <div key={rl.fingerprint} className="p-4 rounded-2xl bg-[#FAFAF8] border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-extrabold text-slate-900 font-mono">{rl.fingerprint}</span>
                    <span className="text-[10px] font-bold text-slate-500">{rl.model}</span>
                  </div>

                  {reqPct !== null && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] font-semibold text-slate-600">
                        <span>Requests Remaining</span>
                        <span className="font-mono">{rl.remaining_requests} / {rl.limit_requests} ({reqPct}%)</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                        <div className={`h-full transition-all ${barTone(reqPct)}`} style={{ width: `${reqPct}%` }} />
                      </div>
                    </div>
                  )}

                  {tokPct !== null && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] font-semibold text-slate-600">
                        <span>Tokens Remaining</span>
                        <span className="font-mono">{rl.remaining_tokens} / {rl.limit_tokens} ({tokPct}%)</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                        <div className={`h-full transition-all ${barTone(tokPct)}`} style={{ width: `${tokPct}%` }} />
                      </div>
                    </div>
                  )}

                  {(rl.reset_requests || rl.reset_tokens) && (
                    <div className="text-[10px] text-slate-500 font-mono">
                      {rl.reset_requests ? `Req reset: ${rl.reset_requests}` : ''}
                      {rl.reset_requests && rl.reset_tokens ? ' · ' : ''}
                      {rl.reset_tokens ? `Tok reset: ${rl.reset_tokens}` : ''}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Existing Financial & Cost Telemetry Matrix preserved underneath */}
      <APICostObservability apiFetch={apiFetch} />
    </div>
  )
}
