import { useState, useEffect, useCallback } from 'react'
import {
  KeyRound, Plus, Trash2, CheckCircle2, AlertTriangle, Loader2,
  Play, RefreshCcw, ShieldCheck, Server, X
} from 'lucide-react'
import { toast } from 'sonner'

const ADAPTER_OPTIONS = [
  { value: 'openai_compatible', label: 'OpenAI-Compatible (/chat/completions)' },
  { value: 'gemini_native', label: 'Google Gemini Native REST' },
  { value: 'radar_http', label: 'RADAR Microservice (/predict)' },
  { value: 'serper_http', label: 'Serper.dev Search API' },
]

export const AIProviderVaultPanel = ({ apiFetch, onProvidersChanged }) => {
  const [providers, setProviders] = useState([])
  const [encryptionReady, setEncryptionReady] = useState(true)
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState(null)
  const [testingId, setTestingId] = useState(null)
  const [testResults, setTestResults] = useState({})
  const [draftEdits, setDraftEdits] = useState({})
  const [newKeyInputs, setNewKeyInputs] = useState({})
  const [showAddModal, setShowAddModal] = useState(false)
  const [customProv, setCustomProv] = useState({
    provider_id: '',
    display_name: '',
    adapter_type: 'openai_compatible',
    base_url: '',
    default_model: '',
    available_models: '',
    api_key: '',
    label: 'Primary Key',
  })

  const loadProviders = useCallback(async () => {
    try {
      setLoading(true)
      const data = await apiFetch('/api/admin/ai-control/providers')
      setEncryptionReady(Boolean(data?.vault_encryption_ready))
      const list = data?.providers || []
      setProviders(list)
      const nextDrafts = {}
      list.forEach((p) => {
        nextDrafts[p.provider_id] = {
          base_url: p.base_url || '',
          default_model: p.default_model || '',
          available_models: (p.available_models || []).join(', '),
          is_enabled: Boolean(p.is_enabled),
          use_env_fallback: Boolean(p.use_env_fallback),
          free_query_cap: p.extra_config?.free_query_cap ?? 4,
          paid_query_cap: p.extra_config?.paid_query_cap ?? 6,
        }
      })
      setDraftEdits(nextDrafts)
      if (onProvidersChanged) onProvidersChanged(list)
    } catch (err) {
      toast.error(err?.message || 'Failed to load Provider Vault')
    } finally {
      setLoading(false)
    }
  }, [apiFetch, onProvidersChanged])

  useEffect(() => {
    loadProviders()
  }, [loadProviders])

  const updateDraft = (pid, field, val) => {
    setDraftEdits((prev) => ({
      ...prev,
      [pid]: { ...(prev[pid] || {}), [field]: val },
    }))
  }

  const handleSaveProvider = async (p, extraOps = {}) => {
    const pid = p.provider_id
    const d = draftEdits[pid] || {}
    setSavingId(pid)
    try {
      const payload = {
        provider_id: pid,
        display_name: p.display_name,
        adapter_type: p.adapter_type,
        base_url: d.base_url,
        default_model: d.default_model,
        available_models: String(d.available_models || '')
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
        is_enabled: Boolean(d.is_enabled),
        use_env_fallback: Boolean(d.use_env_fallback),
        ...(pid === 'serper'
          ? {
              extra_config: {
                free_query_cap: Number(d.free_query_cap ?? 4),
                paid_query_cap: Number(d.paid_query_cap ?? 6),
              },
            }
          : {}),
        ...extraOps,
      }
      await apiFetch('/api/admin/ai-control/providers', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
      toast.success(`Saved ${p.display_name}`)
      setNewKeyInputs((prev) => ({ ...prev, [pid]: { label: '', api_key: '' } }))
      await loadProviders()
    } catch (err) {
      toast.error(err?.message || `Failed to save ${pid}`)
    } finally {
      setSavingId(null)
    }
  }

  const handleAddKey = async (p) => {
    const pid = p.provider_id
    const inp = newKeyInputs[pid] || {}
    if (!inp.api_key || !inp.api_key.trim()) {
      toast.warning('Paste an API key or token first.')
      return
    }
    await handleSaveProvider(p, {
      add_keys: [{ label: (inp.label || 'Vault Key').trim(), api_key: inp.api_key.trim() }],
    })
  }

  const handleTestProvider = async (p, keyId = null) => {
    const pid = p.provider_id
    const d = draftEdits[pid] || {}
    setTestingId(keyId ? `${pid}:${keyId}` : pid)
    try {
      const res = await apiFetch('/api/admin/ai-control/test-connection', {
        method: 'POST',
        body: JSON.stringify({
          provider_id: pid,
          model: d.default_model || p.default_model || null,
          key_id: keyId || null,
        }),
      })
      setTestResults((prev) => ({ ...prev, [pid]: res }))
      if (res.ok) toast.success(`${p.display_name} OK (${res.latency_ms}ms)`)
      else toast.error(`${p.display_name} failed (${res.http_status || 'err'})`)
    } catch (err) {
      setTestResults((prev) => ({
        ...prev,
        [pid]: { ok: false, error: err?.message || 'Test request failed' },
      }))
      toast.error(err?.message || 'Test request failed')
    } finally {
      setTestingId(null)
    }
  }

  const handleCreateCustomProvider = async (e) => {
    e.preventDefault()
    const slug = customProv.provider_id.trim().toLowerCase()
    if (!slug || !customProv.base_url.trim()) {
      toast.warning('Provider ID slug and Endpoint URL are required.')
      return
    }
    setSavingId('__custom__')
    try {
      const payload = {
        provider_id: slug,
        display_name: customProv.display_name.trim() || slug,
        adapter_type: customProv.adapter_type,
        base_url: customProv.base_url.trim(),
        default_model: customProv.default_model.trim(),
        available_models: customProv.available_models
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
        is_enabled: true,
        use_env_fallback: false,
        ...(customProv.api_key.trim()
          ? { add_keys: [{ label: customProv.label.trim() || 'Primary Key', api_key: customProv.api_key.trim() }] }
          : {}),
      }
      await apiFetch('/api/admin/ai-control/providers', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
      toast.success(`Added custom provider '${slug}'`)
      setShowAddModal(false)
      setCustomProv({
        provider_id: '',
        display_name: '',
        adapter_type: 'openai_compatible',
        base_url: '',
        default_model: '',
        available_models: '',
        api_key: '',
        label: 'Primary Key',
      })
      loadProviders()
    } catch (err) {
      toast.error(err?.message || 'Could not add custom provider')
    } finally {
      setSavingId(null)
    }
  }

  if (loading && providers.length === 0) {
    return (
      <div className="py-16 flex justify-center">
        <Loader2 className="animate-spin text-indigo-600" size={28} />
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs">
        <div>
          <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
            <KeyRound size={18} className="text-indigo-600" /> Encrypted Provider Vault &amp; 1-Click Test
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            All keys added here are Fernet-AES encrypted at rest. Zero plaintext keys are ever returned by the API.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadProviders}
            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCcw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus size={14} /> Add Custom Provider
          </button>
        </div>
      </div>

      {/* Vault Encryption Readiness Banner */}
      {!encryptionReady && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-900">
          <AlertTriangle size={16} className="text-amber-700 shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <strong>Read-only .env fallback active:</strong> <code className="font-mono">API_VAULT_MASTER_KEY</code> is not set in <code className="font-mono">backend/.env</code> yet. All existing <code className="font-mono">.env</code> keys keep working normally — generate and set a Fernet master key before saving new encrypted keys in the Vault.
          </div>
        </div>
      )}

      {/* Provider Cards Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {providers.map((p) => {
          const pid = p.provider_id
          const d = draftEdits[pid] || {}
          const inp = newKeyInputs[pid] || { label: '', api_key: '' }
          const testRes = testResults[pid]
          const isSaving = savingId === pid
          const isTesting = testingId === pid

          return (
            <div key={pid} className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs space-y-4">
              {/* Top Row */}
              <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Server size={15} className="text-indigo-600" />
                    <h3 className="text-sm font-black text-slate-900">{p.display_name}</h3>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                      {pid}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">{p.notes || p.adapter_type}</p>
                </div>

                <div className="flex items-center gap-1.5">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                      p.source === 'db_vault'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : p.source === 'env_fallback'
                          ? 'bg-blue-50 text-blue-700 border-blue-200'
                          : 'bg-slate-100 text-slate-500 border-slate-200'
                    }`}
                  >
                    {p.source === 'db_vault'
                      ? `Vault (${p.active_vault_keys_count})`
                      : p.source === 'env_fallback'
                        ? `.env (${p.env_keys_count})`
                        : 'Unconfigured'}
                  </span>
                </div>
              </div>

              {/* Endpoint & Model Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                    {pid === 'radar_space' ? 'HF CPU Space Endpoint URL' : 'Base / Completions URL'}
                  </label>
                  <input
                    type="text"
                    value={d.base_url || ''}
                    onChange={(e) => updateDraft(pid, 'base_url', e.target.value)}
                    placeholder={pid === 'radar_space' ? 'https://your-username-radar-space.hf.space (blank = .env)' : 'https://api.provider.com/v1/chat/completions'}
                    className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 font-mono text-[11px] text-slate-800 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Default Model
                  </label>
                  <input
                    type="text"
                    value={d.default_model || ''}
                    onChange={(e) => updateDraft(pid, 'default_model', e.target.value)}
                    className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 font-mono text-[11px] text-slate-800 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Models List (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={d.available_models || ''}
                    onChange={(e) => updateDraft(pid, 'available_models', e.target.value)}
                    className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 font-mono text-[11px] text-slate-800 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              {/* Dynamic Serper Query Cap Controls */}
              {pid === 'serper' && (
                <div className="p-3.5 rounded-2xl bg-indigo-50/50 border border-indigo-100 grid grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase tracking-wider text-indigo-800">
                      Free Query Cap / Scan
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={12}
                      value={d.free_query_cap ?? 4}
                      onChange={(e) => updateDraft(pid, 'free_query_cap', e.target.value)}
                      className="w-full rounded-xl bg-white border border-indigo-200 px-3 py-1.5 font-mono font-bold text-slate-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase tracking-wider text-indigo-800">
                      Paid Query Cap / Scan
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={16}
                      value={d.paid_query_cap ?? 6}
                      onChange={(e) => updateDraft(pid, 'paid_query_cap', e.target.value)}
                      className="w-full rounded-xl bg-white border border-indigo-200 px-3 py-1.5 font-mono font-bold text-slate-900"
                    />
                  </div>
                </div>
              )}

              {/* Masked Encrypted Keys List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-500">
                  <span>Encrypted Vault Keys ({(p.vault_keys || []).length})</span>
                  {p.env_keys_count > 0 && (
                    <span className="text-blue-600">.env pool: {p.env_keys_count} key(s)</span>
                  )}
                </div>

                {(p.vault_keys || []).length > 0 && (
                  <div className="space-y-1.5">
                    {p.vault_keys.map((vk) => (
                      <div key={vk.id} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <ShieldCheck size={13} className={vk.is_active ? 'text-emerald-600' : 'text-slate-400'} />
                          <span className="font-bold text-slate-800 truncate">{vk.label}</span>
                          <code className="font-mono text-[10px] text-slate-500">{vk.mask}</code>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleTestProvider(p, vk.id)}
                            className="px-2 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-[10px] font-bold text-slate-700 cursor-pointer"
                          >
                            Test
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveProvider(p, { toggle_keys: [{ id: vk.id, is_active: !vk.is_active }] })}
                            className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                              vk.is_active
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-slate-100 text-slate-500 border-slate-200'
                            }`}
                          >
                            {vk.is_active ? 'On' : 'Off'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveProvider(p, { remove_key_ids: [vk.id] })}
                            className="p-1 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="Delete key"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Add New Encrypted Key Row */}
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    placeholder="Label (e.g. Key A)"
                    value={inp.label}
                    onChange={(e) => setNewKeyInputs((prev) => ({ ...prev, [pid]: { ...inp, label: e.target.value } }))}
                    className="sm:w-32 rounded-xl bg-slate-50 border border-slate-200 px-3 py-1.5 text-xs"
                  />
                  <input
                    type="password"
                    placeholder={pid === 'radar_space' ? 'Optional Bearer token...' : 'Paste API key to encrypt & add...'}
                    value={inp.api_key}
                    onChange={(e) => setNewKeyInputs((prev) => ({ ...prev, [pid]: { ...inp, api_key: e.target.value } }))}
                    className="flex-1 rounded-xl bg-slate-50 border border-slate-200 px-3 py-1.5 text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddKey(p)}
                    disabled={isSaving || !encryptionReady}
                    title={!encryptionReady ? 'Set API_VAULT_MASTER_KEY in backend/.env first' : 'Encrypt & save key'}
                    className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Plus size={13} /> Add Key
                  </button>
                </div>
              </div>

              {/* Footer Toggles & Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
                <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-700">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(d.is_enabled)}
                      onChange={(e) => updateDraft(pid, 'is_enabled', e.target.checked)}
                      className="accent-indigo-600"
                    />
                    <span>Enabled</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(d.use_env_fallback)}
                      onChange={(e) => updateDraft(pid, 'use_env_fallback', e.target.checked)}
                      className="accent-indigo-600"
                    />
                    <span>.env Fallback</span>
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleTestProvider(p)}
                    disabled={isTesting}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {isTesting ? <Loader2 size={13} className="animate-spin" /> : <Play size={12} />}
                    <span>Test Connection</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveProvider(p)}
                    disabled={isSaving}
                    className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {isSaving ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
                    <span>Save</span>
                  </button>
                </div>
              </div>

              {/* Inline 1-Click Test Result */}
              {testRes && (
                <div
                  className={`p-3 rounded-xl border text-[11px] space-y-1 ${
                    testRes.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 font-extrabold">
                    <span>{testRes.ok ? `PASS · HTTP ${testRes.http_status}` : `FAIL · HTTP ${testRes.http_status || 'err'}`}</span>
                    <span className="font-mono">{testRes.latency_ms}ms</span>
                  </div>
                  {testRes.sample_output && <div className="font-mono text-[10px]">Reply: {testRes.sample_output}</div>}
                  {testRes.error && <div className="font-mono text-[10px] break-all">{testRes.error}</div>}
                  {testRes.rate_limit_headers && Object.keys(testRes.rate_limit_headers).length > 0 && (
                    <div className="text-[10px] font-mono opacity-80">
                      Headers: {Object.entries(testRes.rate_limit_headers).map(([k, v]) => `${k.replace('x-ratelimit-', '')}=${v}`).join(' · ')}
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* Add Custom Provider Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleCreateCustomProvider} className="w-full max-w-lg bg-white rounded-3xl p-6 space-y-4 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900">Add Custom OpenAI-Compatible Provider</h3>
              <button type="button" onClick={() => setShowAddModal(false)} className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase text-slate-500">Provider ID (slug)</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. deepseek"
                  value={customProv.provider_id}
                  onChange={(e) => setCustomProv((p) => ({ ...p, provider_id: e.target.value }))}
                  className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase text-slate-500">Display Name</label>
                <input
                  type="text"
                  placeholder="e.g. DeepSeek Cloud"
                  value={customProv.display_name}
                  onChange={(e) => setCustomProv((p) => ({ ...p, display_name: e.target.value }))}
                  className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-[10px] font-black uppercase text-slate-500">Adapter Type</label>
                <select
                  value={customProv.adapter_type}
                  onChange={(e) => setCustomProv((p) => ({ ...p, adapter_type: e.target.value }))}
                  className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 font-semibold"
                >
                  {ADAPTER_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-[10px] font-black uppercase text-slate-500">Endpoint URL</label>
                <input
                  type="text"
                  required
                  placeholder="https://api.deepseek.com/v1/chat/completions"
                  value={customProv.base_url}
                  onChange={(e) => setCustomProv((p) => ({ ...p, base_url: e.target.value }))}
                  className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase text-slate-500">Default Model</label>
                <input
                  type="text"
                  placeholder="deepseek-chat"
                  value={customProv.default_model}
                  onChange={(e) => setCustomProv((p) => ({ ...p, default_model: e.target.value }))}
                  className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase text-slate-500">Models (comma-sep)</label>
                <input
                  type="text"
                  placeholder="deepseek-chat, deepseek-reasoner"
                  value={customProv.available_models}
                  onChange={(e) => setCustomProv((p) => ({ ...p, available_models: e.target.value }))}
                  className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 font-mono"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-[10px] font-black uppercase text-slate-500">Initial API Key (Encrypted with Fernet)</label>
                <input
                  type="password"
                  placeholder="Optional — paste key to store encrypted"
                  value={customProv.api_key}
                  onChange={(e) => setCustomProv((p) => ({ ...p, api_key: e.target.value }))}
                  className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 font-mono"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={savingId === '__custom__'} className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer">
                {savingId === '__custom__' && <Loader2 size={13} className="animate-spin" />}
                Create Provider
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
