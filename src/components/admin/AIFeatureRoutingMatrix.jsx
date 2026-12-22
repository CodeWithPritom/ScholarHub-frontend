import { useState, useEffect, useCallback } from 'react'
import {
  GitBranch, RefreshCcw, Plus, Trash2, ArrowUp, ArrowDown,
  Play, RotateCcw, CheckCircle2, Loader2
} from 'lucide-react'
import { toast } from 'sonner'

const CATEGORY_TABS = [
  { id: 'research_agent', label: 'Research Agent (3 Tiers)' },
  { id: 'writing_studio', label: 'Writing Studio v2' },
  { id: 'discovery', label: 'Discovery & Explore' },
  { id: 'support_ops', label: 'Support & Admin Ops' },
]

export const AIFeatureRoutingMatrix = ({ apiFetch, providers = [] }) => {
  const [features, setFeatures] = useState([])
  const [formStates, setFormStates] = useState({})
  const [loading, setLoading] = useState(true)
  const [activeCat, setActiveCat] = useState('research_agent')
  const [savingId, setSavingId] = useState(null)
  const [testingId, setTestingId] = useState(null)
  const [testResults, setTestResults] = useState({})

  const providerOptions = providers.length > 0
    ? providers.map((p) => ({ value: p.provider_id, label: p.display_name || p.provider_id }))
    : [
        { value: 'groq', label: 'GroqCloud LPU' },
        { value: 'openrouter', label: 'OpenRouter' },
        { value: 'nvidia', label: 'NVIDIA NIM' },
        { value: 'mistral', label: 'Mistral AI' },
        { value: 'gemini', label: 'Google Gemini' },
        { value: 'cerebras', label: 'Cerebras Cloud' },
        { value: 'together', label: 'Together AI' },
        { value: 'radar_space', label: 'RADAR HF Space' },
        { value: 'serper', label: 'Serper.dev' },
      ]

  const fetchFeatures = useCallback(async () => {
    try {
      setLoading(true)
      const data = await apiFetch('/api/admin/ai-gateway/features')
      const list = Array.isArray(data) ? data : []
      setFeatures(list)
      const next = {}
      list.forEach((f) => {
        next[f.feature_id] = {
          current_provider: f.current_provider || 'groq',
          current_model: f.current_model || '',
          fallback_chain: f.fallback_chain || [],
          custom_fallback_configs: Array.isArray(f.custom_fallback_configs) ? f.custom_fallback_configs : [],
          is_overridden: Boolean(f.is_overridden),
          timeout_seconds: f.timeout_seconds ?? '',
          max_tokens: f.max_tokens ?? '',
          temperature: f.temperature ?? '',
          reasoning_effort: f.reasoning_effort || '',
          category: f.category || 'discovery',
        }
      })
      setFormStates(next)
    } catch (err) {
      toast.error(err?.message || 'Failed to load feature routes')
    } finally {
      setLoading(false)
    }
  }, [apiFetch])

  useEffect(() => {
    const id = setTimeout(() => {
      fetchFeatures()
    }, 0)
    return () => clearTimeout(id)
  }, [fetchFeatures])

  const patchField = (fid, field, val) => {
    setFormStates((prev) => ({
      ...prev,
      [fid]: { ...(prev[fid] || {}), [field]: val },
    }))
  }

  const addFallback = (fid) => {
    setFormStates((prev) => {
      const fbs = prev[fid]?.custom_fallback_configs || []
      const nextStep = {
        id: Math.random().toString(36).slice(2, 10),
        provider: 'openrouter',
        model_id: 'meta-llama/llama-3.1-8b-instruct',
        api_key: '',
        api_url: '',
        priority_index: fbs.length,
        timeout_seconds: null,
        reasoning_effort: null,
      }
      return {
        ...prev,
        [fid]: { ...(prev[fid] || {}), custom_fallback_configs: [...fbs, nextStep] },
      }
    })
  }

  const moveFallback = (fid, idx, delta) => {
    setFormStates((prev) => {
      const arr = [...(prev[fid]?.custom_fallback_configs || [])]
      const target = idx + delta
      if (target < 0 || target >= arr.length) return prev
      const [item] = arr.splice(idx, 1)
      arr.splice(target, 0, item)
      return {
        ...prev,
        [fid]: {
          ...(prev[fid] || {}),
          custom_fallback_configs: arr.map((s, i) => ({ ...s, priority_index: i })),
        },
      }
    })
  }

  const removeFallback = (fid, idx) => {
    setFormStates((prev) => {
      const arr = (prev[fid]?.custom_fallback_configs || [])
        .filter((_, i) => i !== idx)
        .map((s, i) => ({ ...s, priority_index: i }))
      return { ...prev, [fid]: { ...(prev[fid] || {}), custom_fallback_configs: arr } }
    })
  }

  const updateFallback = (fid, idx, field, val) => {
    setFormStates((prev) => {
      const arr = [...(prev[fid]?.custom_fallback_configs || [])]
      arr[idx] = { ...arr[idx], [field]: val }
      return { ...prev, [fid]: { ...(prev[fid] || {}), custom_fallback_configs: arr } }
    })
  }

  const handleSave = async (fid) => {
    const st = formStates[fid]
    if (!st) return
    setSavingId(fid)
    try {
      const cleanedFallbacks = (st.custom_fallback_configs || []).map((s, idx) => ({
        id: String(s.id || `fb-${idx}`),
        provider: s.provider || 'openrouter',
        model_id: s.model_id || '',
        api_key: s.api_key || '',
        api_url: s.api_url || '',
        priority_index: idx,
        timeout_seconds: s.timeout_seconds ? Number(s.timeout_seconds) : null,
        reasoning_effort: s.reasoning_effort || null,
      }))
      await apiFetch(`/api/admin/ai-gateway/features/${fid}`, {
        method: 'POST',
        body: JSON.stringify({
          current_provider: st.current_provider,
          current_model: st.current_model,
          fallback_chain: cleanedFallbacks.length > 0 ? cleanedFallbacks.map((x) => x.provider) : (st.fallback_chain || []),
          custom_fallback_configs: cleanedFallbacks,
          is_overridden: Boolean(st.is_overridden),
          override_api_key: '',
          custom_api_url: '',
          timeout_seconds: st.timeout_seconds !== '' ? Number(st.timeout_seconds) : null,
          max_tokens: st.max_tokens !== '' ? Number(st.max_tokens) : null,
          temperature: st.temperature !== '' ? Number(st.temperature) : null,
          reasoning_effort: st.reasoning_effort || null,
          category: st.category || 'discovery',
        }),
      })
      toast.success(`Saved route for ${fid}`)
      await fetchFeatures()
    } catch (err) {
      toast.error(err?.message || `Failed to save ${fid}`)
    } finally {
      setSavingId(null)
    }
  }

  const handleReset = async (fid) => {
    setSavingId(fid)
    try {
      await apiFetch(`/api/admin/ai-gateway/features/${fid}/reset`, { method: 'POST' })
      toast.success(`Reset ${fid} to default`)
      await fetchFeatures()
    } catch (err) {
      toast.error(err?.message || `Failed to reset ${fid}`)
    } finally {
      setSavingId(null)
    }
  }

  const handleTestRoute = async (fid) => {
    setTestingId(fid)
    try {
      const res = await apiFetch('/api/admin/ai-control/test-connection', {
        method: 'POST',
        body: JSON.stringify({ feature_id: fid }),
      })
      setTestResults((prev) => ({ ...prev, [fid]: res }))
      if (res.ok) toast.success(`${fid} OK via ${res.winner?.provider_id} (${res.latency_ms}ms)`)
      else toast.error(`${fid} test failed`)
    } catch (err) {
      toast.error(err?.message || 'Route test failed')
    } finally {
      setTestingId(null)
    }
  }

  const visibleFeatures = features.filter((f) => (f.category || 'discovery') === activeCat)

  if (loading && features.length === 0) {
    return (
      <div className="py-16 flex justify-center">
        <Loader2 className="animate-spin text-indigo-600" size={28} />
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* Header & Category Tabs */}
      <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
              <GitBranch size={18} className="text-indigo-600" /> Feature &amp; 3-Tier Research Agent Routing Matrix
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Override any feature independently (including Research Agent Standard / Advanced / Deep tiers) with ordered multi-fallback chains and 1-click live testing.
            </p>
          </div>
          <button
            type="button"
            onClick={fetchFeatures}
            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <RefreshCcw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {CATEGORY_TABS.map((ct) => {
            const cnt = features.filter((f) => (f.category || 'discovery') === ct.id).length
            const active = activeCat === ct.id
            return (
              <button
                key={ct.id}
                type="button"
                onClick={() => setActiveCat(ct.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-[#FAFAF8] text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {ct.label} ({cnt})
              </button>
            )
          })}
        </div>
      </div>

      {/* Feature Cards */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {visibleFeatures.map((f) => {
          const fid = f.feature_id
          const st = formStates[fid] || {}
          const fallbacks = st.custom_fallback_configs || []
          const testRes = testResults[fid]
          const isSaving = savingId === fid
          const isTesting = testingId === fid
          const isNonLlm = fid === 'writing_radar' || fid === 'originality_serper'

          return (
            <div key={fid} className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-black text-slate-900">{f.display_name || fid}</h3>
                  <code className="text-[10px] font-mono text-slate-500">{fid}</code>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                  <span className={st.is_overridden ? 'text-amber-700' : 'text-slate-500'}>
                    {st.is_overridden ? 'DB Override' : 'Default (.env)'}
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(st.is_overridden)}
                    onChange={(e) => patchField(fid, 'is_overridden', e.target.checked)}
                    className="w-4 h-4 accent-indigo-600"
                  />
                </label>
              </div>

              {/* Primary Provider / Model */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-500">Primary Provider</label>
                  <select
                    value={st.current_provider || 'groq'}
                    onChange={(e) => patchField(fid, 'current_provider', e.target.value)}
                    className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 font-semibold"
                  >
                    {providerOptions.map((po) => (
                      <option key={po.value} value={po.value}>{po.label}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-500">Primary Model</label>
                  <input
                    type="text"
                    value={st.current_model || ''}
                    onChange={(e) => patchField(fid, 'current_model', e.target.value)}
                    placeholder="Exact model ID (never clobbered)"
                    className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 font-mono text-[11px]"
                  />
                </div>
              </div>

              {/* Tuning Parameters */}
              {!isNonLlm && (
                <div className="grid grid-cols-3 gap-2.5 text-xs">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase text-slate-500">Reasoning</label>
                    <select
                      value={st.reasoning_effort || ''}
                      onChange={(e) => patchField(fid, 'reasoning_effort', e.target.value)}
                      className="w-full rounded-xl bg-slate-50 border border-slate-200 px-2.5 py-1.5 font-semibold"
                    >
                      <option value="">Default</option>
                      <option value="low">low</option>
                      <option value="medium">medium</option>
                      <option value="high">high</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase text-slate-500">Timeout (s)</label>
                    <input
                      type="number"
                      min={3}
                      max={180}
                      value={st.timeout_seconds ?? ''}
                      onChange={(e) => patchField(fid, 'timeout_seconds', e.target.value)}
                      className="w-full rounded-xl bg-slate-50 border border-slate-200 px-2.5 py-1.5 font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase text-slate-500">Max Tokens</label>
                    <input
                      type="number"
                      min={20}
                      max={16384}
                      value={st.max_tokens ?? ''}
                      onChange={(e) => patchField(fid, 'max_tokens', e.target.value)}
                      className="w-full rounded-xl bg-slate-50 border border-slate-200 px-2.5 py-1.5 font-mono"
                    />
                  </div>
                </div>
              )}

              {/* Ordered Multi-Step Fallback Chain */}
              {!isNonLlm && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                      Ordered Fallback Chain ({fallbacks.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => addFallback(fid)}
                      className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[10px] font-extrabold text-indigo-700 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus size={10} /> Add Fallback
                    </button>
                  </div>

                  {fallbacks.length > 0 && (
                    <div className="space-y-1.5">
                      {fallbacks.map((fb, idx) => (
                        <div key={fb.id || idx} className="p-2 rounded-xl bg-[#FAFAF8] border border-slate-200 flex flex-wrap items-center gap-2 text-xs">
                          <span className="w-5 h-5 rounded-md bg-slate-900 text-white text-[10px] font-black flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <select
                            value={fb.provider || 'openrouter'}
                            onChange={(e) => updateFallback(fid, idx, 'provider', e.target.value)}
                            className="rounded-lg bg-white border border-slate-200 px-2 py-1 text-[11px] font-semibold"
                          >
                            {providerOptions.map((po) => (
                              <option key={po.value} value={po.value}>{po.label}</option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={fb.model_id || ''}
                            onChange={(e) => updateFallback(fid, idx, 'model_id', e.target.value)}
                            placeholder="model id"
                            className="flex-1 min-w-[120px] rounded-lg bg-white border border-slate-200 px-2 py-1 font-mono text-[10px]"
                          />
                          <div className="flex items-center gap-1 shrink-0">
                            <button type="button" onClick={() => moveFallback(fid, idx, -1)} className="p-1 rounded hover:bg-slate-200 cursor-pointer"><ArrowUp size={12} /></button>
                            <button type="button" onClick={() => moveFallback(fid, idx, 1)} className="p-1 rounded hover:bg-slate-200 cursor-pointer"><ArrowDown size={12} /></button>
                            <button type="button" onClick={() => removeFallback(fid, idx)} className="p-1 rounded text-rose-600 hover:bg-rose-50 cursor-pointer"><Trash2 size={12} /></button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Footer Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => handleReset(fid)}
                  disabled={isSaving}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw size={12} /> Reset
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleTestRoute(fid)}
                    disabled={isTesting}
                    className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {isTesting ? <Loader2 size={12} className="animate-spin" /> : <Play size={12} />}
                    <span>Test Route</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSave(fid)}
                    disabled={isSaving}
                    className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {isSaving ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={12} />}
                    <span>Save</span>
                  </button>
                </div>
              </div>

              {testRes && (
                <div className={`p-3 rounded-xl border text-[10px] font-mono space-y-1 ${testRes.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-rose-50 border-rose-200 text-rose-900'}`}>
                  <div className="flex justify-between font-bold">
                    <span>{testRes.ok ? `OK · Winner: ${testRes.winner?.provider_id}/${testRes.winner?.model}` : `FAIL: ${testRes.error}`}</span>
                    <span>{testRes.latency_ms}ms</span>
                  </div>
                  {testRes.route_trace?.length > 1 && (
                    <div className="opacity-80">
                      Trace: {testRes.route_trace.map((t) => `${t.provider_id}:${t.ok ? 'OK' : t.http_status || 'ERR'}`).join(' → ')}
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
