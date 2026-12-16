import { useState, useEffect, useCallback } from 'react'
import { toast } from 'sonner'
import {
  Award, BookOpen, Newspaper, Plus, Pencil, Trash2, Star,
  RefreshCw, Loader2, CheckCircle2, XCircle, X, Eye, EyeOff, Radio, Sparkles, PlayCircle, Save
} from 'lucide-react'
import { extractYoutubeVideoId, invalidateWelcomeTutorialCache } from '../../utils/welcomeTutorial'

const TRACK_OPTIONS = [
  { id: 'literature-review', label: 'Literature Review Mastery' },
  { id: 'systematic-screening', label: 'Systematic Screening & PRISMA' },
  { id: 'academic-writing', label: 'Academic Writing & Citation Integrity' },
  { id: 'professor-outreach', label: 'Contacting Professors & Cold Emails' },
  { id: 'funding-publishing', label: 'Scholarships, Grants & Publishing' },
]

const OPP_TYPES = ['scholarship', 'fellowship', 'grant', 'phd', 'postdoc', 'ra', 'faculty']
const DIFFICULTIES = ['beginner', 'intermediate', 'advanced']

export const ContentStudioManager = ({ apiFetch }) => {
  const [studioTab, setStudioTab] = useState('opportunities') // 'opportunities' | 'lessons' | 'news'

  // Opportunities state
  const [oppFilter, setOppFilter] = useState('all')
  const [opps, setOpps] = useState([])
  const [loadingOpps, setLoadingOpps] = useState(false)
  const [fetchingLive, setFetchingLive] = useState(false)
  const [purgingLegacy, setPurgingLegacy] = useState(false)

  // Lessons state
  const [trackFilter, setTrackFilter] = useState('all')
  const [lessons, setLessons] = useState([])
  const [loadingLessons, setLoadingLessons] = useState(false)

  // News moderation state
  const [newsList, setNewsList] = useState([])
  const [loadingNews, setLoadingNews] = useState(false)
  const [busyId, setBusyId] = useState(null)

  // Tutorial Video / Founder Welcome Card state
  const [loadingTutorial, setLoadingTutorial] = useState(false)
  const [savingTutorial, setSavingTutorial] = useState(false)
  const [tutorialForm, setTutorialForm] = useState({
    is_enabled: false,
    youtube_url: '',
    title: 'Welcome to ScholarHub AI',
    founder_name: '',
    founder_role: 'Founder, ScholarHub AI',
    welcome_message: '',
  })

  // Opportunity Modal state
  const [oppModalOpen, setOppModalOpen] = useState(false)
  const [editingOppId, setEditingOppId] = useState(null)
  const [savingOpp, setSavingOpp] = useState(false)
  const [oppForm, setOppForm] = useState({
    title: '',
    organization: '',
    opportunity_type: 'scholarship',
    discipline: 'multidisciplinary',
    location: 'Global',
    funding: 'Funded',
    deadline: '',
    apply_url: '',
    description: '',
    eligibility: '',
    is_featured: false,
    is_expired: false,
  })

  // Guide/Lesson Modal state
  const [lessonModalOpen, setLessonModalOpen] = useState(false)
  const [editingLessonId, setEditingLessonId] = useState(null)
  const [savingLesson, setSavingLesson] = useState(false)
  const [lessonForm, setLessonForm] = useState({
    module_id: 'literature-review',
    lesson_order: 1,
    title: '',
    description: '',
    content_md: '',
    difficulty: 'beginner',
    estimated_minutes: 8,
    tags_text: '',
    is_free: true,
    is_published: true,
  })

  const loadOpportunities = useCallback(async () => {
    setLoadingOpps(true)
    try {
      const res = await apiFetch(`/api/admin/content/opportunities?status_filter=${oppFilter}&limit=120`)
      setOpps(res.opportunities || [])
    } catch (err) {
      toast.error(err.message || 'Failed to load opportunities.')
    } finally {
      setLoadingOpps(false)
    }
  }, [apiFetch, oppFilter])

  const loadLessons = useCallback(async () => {
    setLoadingLessons(true)
    try {
      const res = await apiFetch('/api/admin/content/lessons')
      setLessons(res.lessons || [])
    } catch (err) {
      toast.error(err.message || 'Failed to load research guides.')
    } finally {
      setLoadingLessons(false)
    }
  }, [apiFetch])

  const loadNews = useCallback(async () => {
    setLoadingNews(true)
    try {
      const res = await apiFetch('/api/intelligence/news?limit=40')
      setNewsList(res.articles || [])
    } catch (err) {
      toast.error(err.message || 'Failed to load news articles.')
    } finally {
      setLoadingNews(false)
    }
  }, [apiFetch])

  const loadTutorialConfig = useCallback(async () => {
    setLoadingTutorial(true)
    try {
      const res = await apiFetch('/api/admin/content/welcome-tutorial')
      const cfg = res?.config || {}
      setTutorialForm({
        is_enabled: Boolean(cfg.is_enabled),
        youtube_url: cfg.youtube_url || (cfg.youtube_video_id ? `https://www.youtube.com/watch?v=${cfg.youtube_video_id}` : ''),
        title: cfg.title || 'Welcome to ScholarHub AI',
        founder_name: cfg.founder_name || '',
        founder_role: cfg.founder_role || 'Founder, ScholarHub AI',
        welcome_message: cfg.welcome_message || '',
      })
    } catch (err) {
      toast.error(err.message || 'Failed to load welcome tutorial config.')
    } finally {
      setLoadingTutorial(false)
    }
  }, [apiFetch])

  const handleSaveTutorial = async (e) => {
    e.preventDefault()
    const rawUrl = (tutorialForm.youtube_url || '').trim()
    const parsedId = rawUrl ? extractYoutubeVideoId(rawUrl) : null
    if (rawUrl && !parsedId) {
      return toast.error('Enter a valid YouTube link (youtube.com/watch?v=..., youtu.be/..., /embed/..., or /shorts/...).')
    }
    if (tutorialForm.is_enabled && !parsedId) {
      return toast.error('Add a valid YouTube video URL before turning the Welcome Card ON.')
    }
    setSavingTutorial(true)
    try {
      await apiFetch('/api/admin/content/welcome-tutorial', {
        method: 'PUT',
        body: JSON.stringify({
          is_enabled: Boolean(tutorialForm.is_enabled),
          youtube_url: rawUrl,
          title: tutorialForm.title.trim() || 'Welcome to ScholarHub AI',
          founder_name: tutorialForm.founder_name.trim(),
          founder_role: tutorialForm.founder_role.trim() || 'Founder, ScholarHub AI',
          welcome_message: tutorialForm.welcome_message.trim(),
        }),
      })
      invalidateWelcomeTutorialCache()
      toast.success(
        tutorialForm.is_enabled
          ? 'Founder Welcome Card saved and LIVE for new users!'
          : 'Founder Welcome Card saved (currently OFF).'
      )
    } catch (err) {
      toast.error(err.message || 'Failed to save tutorial video settings.')
    } finally {
      setSavingTutorial(false)
    }
  }

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (!active) return
      if (studioTab === 'opportunities') loadOpportunities()
      else if (studioTab === 'lessons') loadLessons()
      else if (studioTab === 'news') loadNews()
      else if (studioTab === 'tutorial') loadTutorialConfig()
    })
    return () => { active = false }
  }, [studioTab, loadOpportunities, loadLessons, loadNews, loadTutorialConfig])

  // ─── Opportunities Actions ───
  const openCreateOpp = () => {
    setEditingOppId(null)
    setOppForm({
      title: '',
      organization: '',
      opportunity_type: 'scholarship',
      discipline: 'multidisciplinary',
      location: 'Global',
      funding: 'Funded',
      deadline: '',
      apply_url: '',
      description: '',
      eligibility: '',
      is_featured: false,
      is_expired: false,
    })
    setOppModalOpen(true)
  }

  const openEditOpp = (opp) => {
    setEditingOppId(opp.id)
    setOppForm({
      title: opp.title || '',
      organization: opp.organization || '',
      opportunity_type: opp.opportunity_type || 'scholarship',
      discipline: opp.discipline || 'multidisciplinary',
      location: opp.location || 'Global',
      funding: opp.funding || '',
      deadline: opp.deadline ? String(opp.deadline).slice(0, 10) : '',
      apply_url: opp.apply_url || '',
      description: opp.description || '',
      eligibility: opp.eligibility || '',
      is_featured: Boolean(opp.is_featured),
      is_expired: Boolean(opp.is_expired),
    })
    setOppModalOpen(true)
  }

  const handleSaveOpp = async (e) => {
    e.preventDefault()
    if (!oppForm.title.trim()) return toast.error('Title is required')
    setSavingOpp(true)
    try {
      const payload = {
        ...oppForm,
        deadline: oppForm.deadline.trim() || null,
      }
      if (editingOppId) {
        await apiFetch(`/api/admin/content/opportunities/${editingOppId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        })
        toast.success('Opportunity updated!')
      } else {
        await apiFetch('/api/admin/content/opportunities', {
          method: 'POST',
          body: JSON.stringify(payload),
        })
        toast.success('Opportunity created!')
      }
      setOppModalOpen(false)
      loadOpportunities()
    } catch (err) {
      toast.error(err.message || 'Could not save opportunity.')
    } finally {
      setSavingOpp(false)
    }
  }

  const handleQuickPatchOpp = async (oppId, patchObj, okMsg) => {
    setBusyId(oppId)
    try {
      await apiFetch(`/api/admin/content/opportunities/${oppId}`, {
        method: 'PATCH',
        body: JSON.stringify(patchObj),
      })
      toast.success(okMsg)
      loadOpportunities()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusyId(null)
    }
  }

  const handleDeleteOpp = async (oppId) => {
    setBusyId(oppId)
    try {
      await apiFetch(`/api/admin/content/opportunities/${oppId}`, { method: 'DELETE' })
      toast.success('Opportunity deleted')
      setOpps((prev) => prev.filter((o) => o.id !== oppId))
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusyId(null)
    }
  }

  const handleFetchLiveOpps = async () => {
    setFetchingLive(true)
    try {
      const res = await apiFetch('/api/admin/content/opportunities/fetch-live', { method: 'POST' })
      toast.success(`Live fetch synced ${res.total_inserted || 0} opportunities!`)
      loadOpportunities()
    } catch (err) {
      toast.error(err.message || 'Live opportunity fetch failed.')
    } finally {
      setFetchingLive(false)
    }
  }

  const handlePurgeOpenAlex = async () => {
    setPurgingLegacy(true)
    try {
      const res = await apiFetch('/api/admin/content/opportunities/purge-openalex', { method: 'POST' })
      toast.success(`Purged ${res.purged_openalex_rows || 0} legacy OpenAlex rows!`)
      loadOpportunities()
    } catch (err) {
      toast.error(err.message || 'Purge failed.')
    } finally {
      setPurgingLegacy(false)
    }
  }

  // ─── Research Guides Actions ───
  const openCreateLesson = () => {
    setEditingLessonId(null)
    setLessonForm({
      module_id: trackFilter !== 'all' ? trackFilter : 'literature-review',
      lesson_order: lessons.length + 1,
      title: '',
      description: '',
      content_md: '# Guide Title\n\n### Action Checklist\n- Step 1\n- Step 2',
      difficulty: 'beginner',
      estimated_minutes: 8,
      tags_text: '',
      is_free: true,
      is_published: true,
    })
    setLessonModalOpen(true)
  }

  const openEditLesson = (les) => {
    setEditingLessonId(les.id)
    setLessonForm({
      module_id: les.module_id || 'literature-review',
      lesson_order: les.lesson_order || 1,
      title: les.title || '',
      description: les.description || '',
      content_md: les.content_md || '',
      difficulty: les.difficulty || 'beginner',
      estimated_minutes: les.estimated_minutes || 8,
      tags_text: Array.isArray(les.tags) ? les.tags.join(', ') : '',
      is_free: les.is_free !== false,
      is_published: les.is_published !== false,
    })
    setLessonModalOpen(true)
  }

  const handleSaveLesson = async (e) => {
    e.preventDefault()
    if (!lessonForm.title.trim()) return toast.error('Guide title is required')
    setSavingLesson(true)
    try {
      const payload = {
        module_id: lessonForm.module_id,
        lesson_order: Number(lessonForm.lesson_order) || 1,
        title: lessonForm.title.trim(),
        description: lessonForm.description.trim(),
        content_md: lessonForm.content_md,
        difficulty: lessonForm.difficulty,
        estimated_minutes: Number(lessonForm.estimated_minutes) || 8,
        tags: lessonForm.tags_text.split(',').map((s) => s.trim()).filter(Boolean),
        is_free: Boolean(lessonForm.is_free),
        is_published: Boolean(lessonForm.is_published),
      }
      if (editingLessonId) {
        await apiFetch(`/api/admin/content/lessons/${editingLessonId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        })
        toast.success('Research Guide updated!')
      } else {
        await apiFetch('/api/admin/content/lessons', {
          method: 'POST',
          body: JSON.stringify(payload),
        })
        toast.success('Research Guide created!')
      }
      setLessonModalOpen(false)
      loadLessons()
    } catch (err) {
      toast.error(err.message || 'Could not save guide.')
    } finally {
      setSavingLesson(false)
    }
  }

  const handleToggleLessonPublish = async (les) => {
    const nextPub = les.is_published === false
    setBusyId(les.id)
    try {
      await apiFetch(`/api/admin/content/lessons/${les.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_published: nextPub }),
      })
      toast.success(nextPub ? 'Guide published!' : 'Guide moved to draft')
      loadLessons()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusyId(null)
    }
  }

  const handleDeleteLesson = async (lessonId) => {
    setBusyId(lessonId)
    try {
      await apiFetch(`/api/admin/content/lessons/${lessonId}`, { method: 'DELETE' })
      toast.success('Guide deleted')
      setLessons((prev) => prev.filter((l) => l.id !== lessonId))
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusyId(null)
    }
  }

  // ─── News Moderation Actions ───
  const handleToggleFeatureNews = async (newsId, curr) => {
    setBusyId(newsId)
    try {
      await apiFetch('/api/admin/intelligence/feature-news', {
        method: 'POST',
        body: JSON.stringify({ news_id: newsId, is_featured: !curr }),
      })
      toast.success(!curr ? 'Article featured' : 'Removed from featured')
      setNewsList((prev) => prev.map((n) => (n.id === newsId ? { ...n, is_featured: !curr } : n)))
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusyId(null)
    }
  }

  const handleDeleteNews = async (newsId) => {
    setBusyId(newsId)
    try {
      await apiFetch(`/api/admin/content/news/${newsId}`, { method: 'DELETE' })
      toast.success('News article deleted')
      setNewsList((prev) => prev.filter((n) => n.id !== newsId))
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusyId(null)
    }
  }

  const filteredLessons = trackFilter === 'all'
    ? lessons
    : lessons.filter((l) => l.module_id === trackFilter)

  return (
    <div className="bg-white border border-slate-200/90 rounded-3xl p-6 shadow-xs space-y-6">
      {/* Studio Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-sm font-black uppercase tracking-wider text-slate-900 flex items-center gap-2">
            <Radio size={16} className="text-indigo-600" />
            <span>Admin Content Studio CMS</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Create, edit, publish, expire, or moderate Scholarships &amp; Grants, Research Guides, and News articles.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 p-1 bg-slate-100 rounded-xl">
          <button
            onClick={() => setStudioTab('opportunities')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${studioTab === 'opportunities' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'}`}
          >
            <Award size={13} /> Scholarships &amp; Grants
          </button>
          <button
            onClick={() => setStudioTab('lessons')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${studioTab === 'lessons' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'}`}
          >
            <BookOpen size={13} /> Research Guides
          </button>
          <button
            onClick={() => setStudioTab('news')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${studioTab === 'news' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'}`}
          >
            <Newspaper size={13} /> News Moderation
          </button>
          <button
            onClick={() => setStudioTab('tutorial')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${studioTab === 'tutorial' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'}`}
          >
            <PlayCircle size={13} /> Tutorial Video
          </button>
        </div>
      </div>

      {/* ══════════════ TAB 1: SCHOLARSHIPS & GRANTS CMS ══════════════ */}
      {studioTab === 'opportunities' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {['all', 'active', 'expired', 'featured'].map((st) => (
                <button
                  key={st}
                  onClick={() => setOppFilter(st)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize cursor-pointer border ${oppFilter === st ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'}`}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={handlePurgeOpenAlex}
                disabled={purgingLegacy}
                className="px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {purgingLegacy ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                <span>Purge Legacy OpenAlex Rows</span>
              </button>
              <button
                onClick={handleFetchLiveOpps}
                disabled={fetchingLive}
                className="px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {fetchingLive ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
                <span>Fetch Live Opportunities Now</span>
              </button>
              <button
                onClick={openCreateOpp}
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus size={14} /> Create Scholarship / Grant
              </button>
            </div>
          </div>

          {loadingOpps ? (
            <div className="py-12 flex justify-center"><Loader2 size={24} className="animate-spin text-indigo-600" /></div>
          ) : opps.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-2xl">
              No opportunities found under &ldquo;{oppFilter}&rdquo;. Click <strong>Fetch Live Opportunities Now</strong> or create one manually.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-black uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-3">Title &amp; Org</th>
                    <th className="py-3 px-3">Type / Source</th>
                    <th className="py-3 px-3">Deadline</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {opps.map((o) => (
                    <tr key={o.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-3 max-w-xs">
                        <div className="font-bold text-slate-900 truncate">{o.title}</div>
                        <div className="text-[11px] text-slate-500 truncate">{o.organization || '—'} • {o.location || 'Global'}</div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-bold uppercase mr-1">{o.opportunity_type}</span>
                        <span className="text-[10px] text-slate-400 font-mono">{o.source_name}</span>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px]">{o.deadline || 'Rolling'}</td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap gap-1">
                          {o.is_featured && <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold">FEATURED</span>}
                          {o.is_expired ? (
                            <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">EXPIRED</span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">ACTIVE</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => openEditOpp(o)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                            title="Edit"
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            onClick={() => handleQuickPatchOpp(o.id, { is_featured: !o.is_featured }, !o.is_featured ? 'Opportunity featured' : 'Unfeatured')}
                            disabled={busyId === o.id}
                            className={`p-1.5 rounded-lg cursor-pointer ${o.is_featured ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                            title={o.is_featured ? 'Unfeature' : 'Feature'}
                          >
                            <Star size={13} />
                          </button>
                          <button
                            onClick={() => handleQuickPatchOpp(o.id, { is_expired: !o.is_expired }, o.is_expired ? 'Reactivated' : 'Marked expired')}
                            disabled={busyId === o.id}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                            title={o.is_expired ? 'Reactivate' : 'Mark Expired'}
                          >
                            {o.is_expired ? <CheckCircle2 size={13} className="text-emerald-600" /> : <XCircle size={13} className="text-amber-600" />}
                          </button>
                          <button
                            onClick={() => handleDeleteOpp(o.id)}
                            disabled={busyId === o.id}
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ══════════════ TAB 2: RESEARCH GUIDES CMS ══════════════ */}
      {studioTab === 'lessons' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <select
              value={trackFilter}
              onChange={(e) => setTrackFilter(e.target.value)}
              className="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none"
            >
              <option value="all">All Guide Tracks ({lessons.length})</option>
              {TRACK_OPTIONS.map((t) => (
                <option key={t.id} value={t.id}>{t.label}</option>
              ))}
            </select>

            <button
              onClick={openCreateLesson}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus size={14} /> Create Research Guide
            </button>
          </div>

          {loadingLessons ? (
            <div className="py-12 flex justify-center"><Loader2 size={24} className="animate-spin text-indigo-600" /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-black uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-3">Order &amp; Title</th>
                    <th className="py-3 px-3">Track</th>
                    <th className="py-3 px-3">Tier &amp; Status</th>
                    <th className="py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLessons.map((les) => (
                    <tr key={les.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-3 max-w-sm">
                        <div className="font-bold text-slate-900 truncate">#{les.lesson_order} {les.title}</div>
                        <div className="text-[11px] text-slate-500 truncate">{les.description}</div>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px]">{les.module_id}</td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap gap-1">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${les.is_free !== false ? 'bg-emerald-50 text-emerald-700' : 'bg-indigo-50 text-indigo-700'}`}>
                            {les.is_free !== false ? 'FREE' : 'STARTER/PRO'}
                          </span>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${les.is_published !== false ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-600'}`}>
                            {les.is_published !== false ? 'PUBLISHED' : 'DRAFT'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => openEditLesson(les)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                            title="Edit guide & markdown"
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            onClick={() => handleToggleLessonPublish(les)}
                            disabled={busyId === les.id}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                            title={les.is_published !== false ? 'Unpublish' : 'Publish'}
                          >
                            {les.is_published !== false ? <Eye size={13} className="text-emerald-600" /> : <EyeOff size={13} className="text-slate-500" />}
                          </button>
                          <button
                            onClick={() => handleDeleteLesson(les.id)}
                            disabled={busyId === les.id}
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                            title="Delete guide"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ══════════════ TAB 3: NEWS MODERATION ══════════════ */}
      {studioTab === 'news' && (
        <div className="space-y-4">
          {loadingNews ? (
            <div className="py-12 flex justify-center"><Loader2 size={24} className="animate-spin text-indigo-600" /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-black uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-3">Article Title</th>
                    <th className="py-3 px-3">Source</th>
                    <th className="py-3 px-3">Category</th>
                    <th className="py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {newsList.map((n) => (
                    <tr key={n.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-3 max-w-md font-bold text-slate-900 truncate">{n.title}</td>
                      <td className="py-3 px-3 text-slate-500 font-semibold">{n.source_name || 'Feed'}</td>
                      <td className="py-3 px-3"><span className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-bold uppercase">{n.category}</span></td>
                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => handleToggleFeatureNews(n.id, n.is_featured)}
                            disabled={busyId === n.id}
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${n.is_featured ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
                          >
                            {n.is_featured ? 'Featured' : 'Feature'}
                          </button>
                          <button
                            onClick={() => handleDeleteNews(n.id)}
                            disabled={busyId === n.id}
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                            title="Delete article"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ══════════════ TAB 4: TUTORIAL VIDEO / FOUNDER WELCOME CARD ══════════════ */}
      {studioTab === 'tutorial' && (
        <form onSubmit={handleSaveTutorial} className="space-y-5">
          {loadingTutorial ? (
            <div className="py-12 text-center text-xs text-slate-400">
              <Loader2 className="animate-spin mx-auto mb-2" size={18} /> Loading Founder Welcome Video settings...
            </div>
          ) : (
            (() => {
              const trimmedUrl = (tutorialForm.youtube_url || '').trim()
              const previewVideoId = trimmedUrl ? extractYoutubeVideoId(trimmedUrl) : null
              const urlInvalid = Boolean(trimmedUrl) && !previewVideoId

              return (
                <>
                  {/* Master Toggle Card */}
                  <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 bg-slate-50/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-black text-slate-900">Show Welcome Card to New Users</h3>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                            tutorialForm.is_enabled
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-200/80 text-slate-600 border-slate-300'
                          }`}
                        >
                          {tutorialForm.is_enabled ? 'LIVE' : 'OFF'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        Automatically presents this Founder Walkthrough card once per new user after completing profile onboarding.
                      </p>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={tutorialForm.is_enabled}
                      onClick={() => setTutorialForm((prev) => ({ ...prev, is_enabled: !prev.is_enabled }))}
                      className={`relative inline-flex h-7 w-13 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                        tutorialForm.is_enabled ? 'bg-emerald-600' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-sm transition duration-200 ${
                          tutorialForm.is_enabled ? 'translate-x-6' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Form + Live 16:9 Preview Grid */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="space-y-3.5 text-xs">
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">YouTube Video Link *</label>
                        <input
                          type="url"
                          placeholder="https://www.youtube.com/watch?v=..."
                          value={tutorialForm.youtube_url}
                          onChange={(e) => setTutorialForm({ ...tutorialForm, youtube_url: e.target.value })}
                          className={`w-full px-3.5 py-2.5 rounded-xl border bg-slate-50 font-medium ${
                            urlInvalid ? 'border-rose-400 focus:outline-rose-500' : 'border-slate-200'
                          }`}
                        />
                        {urlInvalid ? (
                          <p className="text-[11px] font-bold text-rose-600 mt-1">
                            Invalid YouTube URL. Supported: youtube.com/watch?v=..., youtu.be/..., /shorts/..., /embed/...
                          </p>
                        ) : previewVideoId ? (
                          <p className="text-[11px] font-semibold text-emerald-700 mt-1">
                            Verified Video ID: <code className="font-mono">{previewVideoId}</code>
                          </p>
                        ) : (
                          <p className="text-[11px] text-slate-400 mt-1">
                            Accepts standard YouTube watch, share, embed, or Shorts links.
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Welcome Headline / Title</label>
                        <input
                          type="text"
                          maxLength={140}
                          value={tutorialForm.title}
                          onChange={(e) => setTutorialForm({ ...tutorialForm, title: e.target.value })}
                          placeholder="Welcome to ScholarHub AI"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="font-bold text-slate-700 block mb-1">Founder Name</label>
                          <input
                            type="text"
                            maxLength={100}
                            value={tutorialForm.founder_name}
                            onChange={(e) => setTutorialForm({ ...tutorialForm, founder_name: e.target.value })}
                            placeholder="Your Name"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50"
                          />
                        </div>
                        <div>
                          <label className="font-bold text-slate-700 block mb-1">Founder Role</label>
                          <input
                            type="text"
                            maxLength={120}
                            value={tutorialForm.founder_role}
                            onChange={(e) => setTutorialForm({ ...tutorialForm, founder_role: e.target.value })}
                            placeholder="Founder, ScholarHub AI"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Founder Welcome Note</label>
                        <textarea
                          rows={4}
                          maxLength={600}
                          value={tutorialForm.welcome_message}
                          onChange={(e) => setTutorialForm({ ...tutorialForm, welcome_message: e.target.value })}
                          placeholder="A brief warm note explaining how this 2-minute walkthrough helps students and faculty start cleanly."
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 leading-relaxed"
                        />
                      </div>

                      <div className="pt-1 flex justify-end">
                        <button
                          type="submit"
                          disabled={savingTutorial || urlInvalid}
                          className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                        >
                          {savingTutorial ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                          <span>Save Changes</span>
                        </button>
                      </div>
                    </div>

                    {/* Live Privacy-Enhanced Preview */}
                    <div className="p-4 rounded-2xl border border-slate-200 bg-[#FAFAF8] space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                          Live 16:9 Privacy-Enhanced Preview
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">youtube-nocookie.com</span>
                      </div>

                      {previewVideoId ? (
                        <div className="w-full aspect-video rounded-xl overflow-hidden border border-slate-200 bg-slate-950 shadow-xs">
                          <iframe
                            src={`https://www.youtube-nocookie.com/embed/${previewVideoId}?rel=0&modestbranding=1`}
                            title="Founder Welcome Preview"
                            referrerPolicy="strict-origin-when-cross-origin"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                            className="w-full h-full border-0"
                          />
                        </div>
                      ) : (
                        <div className="w-full aspect-video rounded-xl border-2 border-dashed border-slate-200 bg-white flex flex-col items-center justify-center text-center p-6 text-slate-400 gap-2">
                          <PlayCircle size={28} />
                          <p className="text-xs font-semibold text-slate-500">
                            Paste a valid YouTube link on the left to test the embedded player live before turning it ON.
                          </p>
                        </div>
                      )}

                      <div className="bg-white border border-slate-200/80 rounded-xl p-3 space-y-1">
                        <p className="text-xs font-black text-slate-900 truncate">
                          {tutorialForm.title || 'Welcome to ScholarHub AI'}
                        </p>
                        {(tutorialForm.founder_name || tutorialForm.founder_role) && (
                          <p className="text-[11px] font-semibold text-slate-500 truncate">
                            {tutorialForm.founder_name}
                            {tutorialForm.founder_name && tutorialForm.founder_role ? ' · ' : ''}
                            {tutorialForm.founder_role}
                          </p>
                        )}
                        {tutorialForm.welcome_message && (
                          <p className="text-[11px] text-slate-600 line-clamp-2 pt-0.5">
                            {tutorialForm.welcome_message}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </>
              )
            })()
          )}
        </form>
      )}

      {/* ─── CREATE / EDIT OPPORTUNITY MODAL ─── */}
      {oppModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setOppModalOpen(false)}>
          <form onSubmit={handleSaveOpp} onClick={(e) => e.stopPropagation()} className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-slate-900">{editingOppId ? 'Edit Scholarship / Grant' : 'Create Scholarship / Grant'}</h3>
              <button type="button" onClick={() => setOppModalOpen(false)} className="p-1.5 rounded-full hover:bg-slate-100"><X size={16} /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="font-bold text-slate-700 block mb-1">Title *</label>
                <input type="text" required value={oppForm.title} onChange={(e) => setOppForm({ ...oppForm, title: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Organization / Funder</label>
                <input type="text" value={oppForm.organization} onChange={(e) => setOppForm({ ...oppForm, organization: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Type</label>
                <select value={oppForm.opportunity_type} onChange={(e) => setOppForm({ ...oppForm, opportunity_type: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50">
                  {OPP_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Location</label>
                <input type="text" value={oppForm.location} onChange={(e) => setOppForm({ ...oppForm, location: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Deadline (YYYY-MM-DD or blank for Rolling)</label>
                <input type="date" value={oppForm.deadline} onChange={(e) => setOppForm({ ...oppForm, deadline: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Funding Summary</label>
                <input type="text" value={oppForm.funding} onChange={(e) => setOppForm({ ...oppForm, funding: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Official Portal URL</label>
                <input type="url" value={oppForm.apply_url} onChange={(e) => setOppForm({ ...oppForm, apply_url: e.target.value })} placeholder="https://..." className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
              </div>
              <div className="sm:col-span-2">
                <label className="font-bold text-slate-700 block mb-1">Description</label>
                <textarea rows={3} value={oppForm.description} onChange={(e) => setOppForm({ ...oppForm, description: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
              </div>
              <div className="sm:col-span-2 flex items-center gap-6">
                <label className="inline-flex items-center gap-2 font-bold"><input type="checkbox" checked={oppForm.is_featured} onChange={(e) => setOppForm({ ...oppForm, is_featured: e.target.checked })} /> Featured</label>
                <label className="inline-flex items-center gap-2 font-bold"><input type="checkbox" checked={oppForm.is_expired} onChange={(e) => setOppForm({ ...oppForm, is_expired: e.target.checked })} /> Mark Expired</label>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setOppModalOpen(false)} className="px-4 py-2 rounded-xl bg-slate-100 text-xs font-bold">Cancel</button>
              <button type="submit" disabled={savingOpp} className="px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                {savingOpp && <Loader2 size={13} className="animate-spin" />}
                <span>Save Opportunity</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ─── CREATE / EDIT RESEARCH GUIDE MODAL ─── */}
      {lessonModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setLessonModalOpen(false)}>
          <form onSubmit={handleSaveLesson} onClick={(e) => e.stopPropagation()} className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-3xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-slate-900 inline-flex items-center gap-2">
                <Sparkles size={16} className="text-indigo-600" />
                {editingLessonId ? 'Edit Research Guide' : 'Create Research Guide'}
              </h3>
              <button type="button" onClick={() => setLessonModalOpen(false)} className="p-1.5 rounded-full hover:bg-slate-100"><X size={16} /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Track / Module</label>
                <select value={lessonForm.module_id} onChange={(e) => setLessonForm({ ...lessonForm, module_id: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50">
                  {TRACK_OPTIONS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Order</label>
                  <input type="number" min={1} value={lessonForm.lesson_order} onChange={(e) => setLessonForm({ ...lessonForm, lesson_order: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Minutes</label>
                  <input type="number" min={1} value={lessonForm.estimated_minutes} onChange={(e) => setLessonForm({ ...lessonForm, estimated_minutes: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="font-bold text-slate-700 block mb-1">Title *</label>
                <input type="text" required value={lessonForm.title} onChange={(e) => setLessonForm({ ...lessonForm, title: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
              </div>
              <div className="sm:col-span-2">
                <label className="font-bold text-slate-700 block mb-1">Short Description</label>
                <input type="text" value={lessonForm.description} onChange={(e) => setLessonForm({ ...lessonForm, description: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Difficulty</label>
                <select value={lessonForm.difficulty} onChange={(e) => setLessonForm({ ...lessonForm, difficulty: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50">
                  {DIFFICULTIES.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Tags (comma separated)</label>
                <input type="text" value={lessonForm.tags_text} onChange={(e) => setLessonForm({ ...lessonForm, tags_text: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
              </div>
              <div className="sm:col-span-2">
                <label className="font-bold text-slate-700 block mb-1">Markdown Content</label>
                <textarea rows={9} value={lessonForm.content_md} onChange={(e) => setLessonForm({ ...lessonForm, content_md: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-mono text-[11px]" />
              </div>
              <div className="sm:col-span-2 flex items-center gap-6">
                <label className="inline-flex items-center gap-2 font-bold"><input type="checkbox" checked={lessonForm.is_free} onChange={(e) => setLessonForm({ ...lessonForm, is_free: e.target.checked })} /> Free Access</label>
                <label className="inline-flex items-center gap-2 font-bold"><input type="checkbox" checked={lessonForm.is_published} onChange={(e) => setLessonForm({ ...lessonForm, is_published: e.target.checked })} /> Published</label>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setLessonModalOpen(false)} className="px-4 py-2 rounded-xl bg-slate-100 text-xs font-bold">Cancel</button>
              <button type="submit" disabled={savingLesson} className="px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                {savingLesson && <Loader2 size={13} className="animate-spin" />}
                <span>Save Guide</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
