import { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Search, ArrowRight, CheckCircle2, X, ShieldCheck,
  PenTool, GraduationCap, Sparkles, Megaphone,
  ChevronDown, ExternalLink, Bookmark, Quote, Users, Clock
} from 'lucide-react'
import { supabase } from '../supabaseClient'
import { BASE_URL } from '../utils/api'
import Navbar from '../components/Navbar'
import Footer from '../Footer'
import SEOHead from '../components/SEOHead'

const SAMPLE_SEARCHES = [
  'Transformer quantization',
  'Renewable grid storage',
  'Carbon pricing policy',
]

const DISCIPLINES = [
  { name: 'Computer Science & AI', focus: 'arXiv, OpenAlex & model benchmarks' },
  { name: 'Energy & Environmental Sciences', focus: 'Renewable energy, climate modeling & Q1–Q4 journals' },
  { name: 'Engineering', focus: 'Materials, systems & IEEE/Crossref' },
  { name: 'Business & Economics', focus: 'Empirical policy, markets & finance' },
  { name: 'Law & Policy', focus: 'Governance, regulation & comparative studies' },
  { name: 'Humanities & Social Sciences', focus: 'Qualitative reviews & interdisciplinary work' },
]

const WORKFLOW_TABS = [
  {
    id: 'search',
    label: 'Find Verified Papers',
    icon: Search,
    headline: 'Search 9+ academic databases with Q1–Q4 journal rankings',
    description:
      'Every duplicate across OpenAlex, Crossref, arXiv, DOAJ, DataCite, and Zenodo is merged into one record with direct PDF, Full Text, and dataset links.',
  },
  {
    id: 'agent',
    label: 'Research Agent & PDF Chat',
    icon: Sparkles,
    headline: 'Move from rough idea to a cited evidence comparison table',
    description:
      'Use free topic coaching to refine your research angle, shortlist real papers before spending credits, upload PDFs up to 25 MB, and export to Word or BibTeX.',
  },
  {
    id: 'writing',
    label: 'Citation & Clarity Check',
    icon: PenTool,
    headline: 'Audit originality, verify citations, and check manuscript clarity',
    description:
      'Inspect sentence-level phrasing patterns and verify source alignment against open scholarly indexes while keeping every in-text citation and statistic intact.',
  },
  {
    id: 'explore',
    label: 'Scholarships, Datasets & Advisors',
    icon: GraduationCap,
    headline: 'Track verified funding deadlines, open datasets, and active advisors',
    description:
      'Follow real calls from Grants.gov, NSF, Scholars4Dev, and Opportunities Corners, explore 6 open dataset repositories, and find publishing faculty on OpenAlex.',
  },
]

const FAQ_ITEMS = [
  {
    q: 'How is ScholarHub AI different from general AI chatbots?',
    a: 'General chatbots generate plausible-sounding citations from memory. ScholarHub AI searches live academic indexes (OpenAlex, Crossref, arXiv, DOAJ, DataCite, and Zenodo), lets you inspect a free paper shortlist before synthesis, and ties every claim in your review to a real DOI or PDF passage.',
  },
  {
    q: 'How are Q1–Q4 journal rankings calculated?',
    a: 'We cross-reference over 31,000 peer-reviewed journals by ISSN and normalized venue name after merging records across databases, so Q1–Q4 quartile tags and citation counts appear directly on your search cards.',
  },
  {
    q: 'Are uploaded PDFs and draft manuscripts kept private?',
    a: 'Yes. Your uploaded PDFs, saved papers, Research Agent sessions, and Writing Studio drafts remain private to your account. When you choose to share a report or profile link, public pages hide your email and default author attribution to Anonymous Researcher unless you explicitly enable your display name.',
  },
  {
    q: 'What does the Free plan include without a credit card?',
    a: 'You get unlimited free paper searching (up to 20 ranked papers per query), weekly free AI credits for Research Agent reviews, PDF uploads up to 25 MB (3/day), 600-word Writing Studio checks, and full access to Scholarships, Public Datasets, Research News, and Research Guides.',
  },
  {
    q: 'Where do Scholarships & Grants come from?',
    a: 'Funding entries pull from live public feeds including Grants.gov, the National Science Foundation (NSF), Scholars4Dev, and Opportunities Corners, showing real application URLs and real deadlines (or "Rolling / Check Portal" when a funder sets no fixed closing date).',
  },
  {
    q: 'Does ScholarHub AI alter my citations during clarity and originality checks?',
    a: 'No. ScholarHub AI is strictly a software productivity tool for literature organization, citation management, and research auditing. Our citation-safe editorial checker locks every in-text reference (such as "(Vaswani et al., 2017)" or "[12]") and numerical result while highlighting clarity and originality indicators for your review.',
  },
]

const DEFAULT_TIERS = {
  free: {
    title: 'Free',
    monthly_price_bdt: 0,
    monthly_credits: 500,
    daily_pdf_upload_limit: 3,
    description: 'Essential toolkit for students and early literature exploration.',
  },
  starter: {
    title: 'Starter',
    monthly_price_bdt: 199,
    monthly_credits: 1500,
    daily_pdf_upload_limit: 9,
    description: 'Expanded search and Writing Studio for active thesis writers.',
  },
  pro: {
    title: 'Pro',
    monthly_price_bdt: 499,
    monthly_credits: 3000,
    daily_pdf_upload_limit: 15,
    description: 'Deep multi-paper synthesis, Faculty Outreach, and Lab collaboration.',
  },
}

const LandingPage = ({ user, profile, onLogout }) => {
  const navigate = useNavigate()
  const [heroQuery, setHeroQuery] = useState('')
  const [activeTab, setActiveTab] = useState('search')
  const [openFaq, setOpenFaq] = useState(0)
  const [announcement, setAnnouncement] = useState(null)
  const [showPopup, setShowPopup] = useState(false)
  const [tierMap, setTierMap] = useState({})

  useEffect(() => {
    let active = true

    const fetchAnnouncement = async () => {
      try {
        const { data, error } = await supabase
          .from('announcements')
          .select('*')
          .eq('active', true)
          .order('created_at', { ascending: false })
          .limit(1)

        if (active && !error && data && data.length > 0) {
          const ann = data[0]
          const dismissedId = sessionStorage.getItem('dismissed_announcement')
          if (dismissedId !== String(ann.id)) {
            setAnnouncement(ann)
            const hasSeenPopup = sessionStorage.getItem(`has_seen_popup_${ann.id}`)
            if (!hasSeenPopup) {
              setShowPopup(true)
            }
          }
        }
      } catch {
        // Non-blocking announcement fetch
      }
    }

    const fetchPublicTiers = async () => {
      try {
        const res = await fetch(`${BASE_URL}/api/tiers/public-config`)
        if (!res.ok) return
        const data = await res.json()
        if (active && Array.isArray(data?.tiers)) {
          const map = {}
          data.tiers.forEach((t) => {
            if (t?.tier_id) map[String(t.tier_id).toLowerCase()] = t
          })
          setTierMap(map)
        }
      } catch {
        // Fallback to DEFAULT_TIERS gracefully
      }
    }

    fetchAnnouncement()
    fetchPublicTiers()
    return () => {
      active = false
    }
  }, [])

  const freeTier = tierMap.free || DEFAULT_TIERS.free
  const starterTier = tierMap.starter || DEFAULT_TIERS.starter
  const proTier = tierMap.pro || DEFAULT_TIERS.pro

  const schemaJson = useMemo(
    () => ({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Organization',
          name: 'ScholarHub AI',
          url: 'https://scholarhub-ai.com',
          logo: 'https://scholarhub-ai.com/logo.png',
          email: 'admin@scholarhub-ai.com',
          description:
            'Academic research discovery, citation-grounded literature review, manuscript checking, and scholarship tracking platform.',
        },
        {
          '@type': 'SoftwareApplication',
          name: 'ScholarHub AI',
          applicationCategory: 'EducationalApplication',
          operatingSystem: 'Web',
          url: 'https://scholarhub-ai.com',
          description:
            'Search peer-reviewed papers with Q1–Q4 rankings, build cited literature reviews, manage citations, audit research originality, and track live funding.',
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        },
      ],
    }),
    []
  )

  const handleHeroSearch = (e) => {
    e.preventDefault()
    const trimmed = heroQuery.trim()
    navigate(trimmed ? `/research?q=${encodeURIComponent(trimmed)}` : '/research')
  }

  const renderTextWithLinks = (text, type) => {
    if (!text) return null
    const urlRegex = /(https?:\/\/[^\s]+)/g
    const parts = text.split(urlRegex)
    const linkClass =
      type === 'warning'
        ? 'underline font-semibold text-amber-800 break-all'
        : type === 'success'
        ? 'underline font-semibold text-emerald-800 break-all'
        : 'underline font-semibold text-[#315CFF] break-all'

    return parts.map((part, i) => {
      if (part.match(urlRegex)) {
        return (
          <a
            key={i}
            href={part}
            target="_blank"
            rel="noopener noreferrer"
            className={linkClass}
            onClick={(e) => e.stopPropagation()}
          >
            {part}
          </a>
        )
      }
      if (part && part.includes('**')) {
        const boldParts = part.split(/\*\*([^*]+)\*\*/g)
        return boldParts.map((sub, j) =>
          j % 2 === 1 ? (
            <strong key={`${i}-${j}`} className="font-semibold text-[#0F172A]">
              {sub}
            </strong>
          ) : (
            sub
          )
        )
      }
      return part
    })
  }

  const activeTabMeta = WORKFLOW_TABS.find((t) => t.id === activeTab) || WORKFLOW_TABS[0]

  return (
    <div className="min-h-screen bg-[#FAFAF8] text-[#0F172A] font-sans selection:bg-blue-500/20">
      <SEOHead
        title="ScholarHub AI | Verified Paper Search, Literature Reviews & Citation Tools"
        description="Search verified peer-reviewed papers with Q1–Q4 journal rankings, run citation-backed literature reviews, audit citations and originality, organize research workflows, and track live funding."
        canonicalPath="/"
        schemaJson={schemaJson}
      />

      <Navbar user={user} profile={profile} onLogout={onLogout} transparent={true} />

      {/* Subtle Announcement Bar */}
      {announcement && !showPopup && (
        <div
          onClick={() => setShowPopup(true)}
          className={`fixed top-16 left-0 right-0 z-[80] py-2.5 px-4 flex items-center justify-between gap-3 text-xs sm:text-sm font-medium border-b cursor-pointer transition-colors ${
            announcement.type === 'warning'
              ? 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100/80'
              : announcement.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100/80'
              : 'bg-blue-50 text-slate-800 border-blue-200 hover:bg-blue-100/70'
          }`}
        >
          <div className="max-w-7xl mx-auto flex items-center gap-2.5 flex-1 min-w-0 justify-center">
            <Megaphone size={15} className="shrink-0" />
            <span className="truncate">
              {announcement.title ? <strong className="mr-1.5 font-semibold">{announcement.title}:</strong> : null}
              {renderTextWithLinks(announcement.message, announcement.type)}
            </span>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              sessionStorage.setItem('dismissed_announcement', String(announcement.id))
              setAnnouncement(null)
            }}
            aria-label="Dismiss announcement"
            className="p-1 rounded-md hover:bg-black/5 transition-colors cursor-pointer shrink-0"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* Announcement Modal */}
      {announcement && showPopup && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
          onClick={() => {
            setShowPopup(false)
            sessionStorage.setItem(`has_seen_popup_${announcement.id}`, 'true')
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative bg-white border border-slate-200 rounded-2xl w-full max-w-lg p-6 sm:p-8 shadow-xl"
          >
            <button
              type="button"
              onClick={() => {
                setShowPopup(false)
                sessionStorage.setItem(`has_seen_popup_${announcement.id}`, 'true')
              }}
              aria-label="Close notice"
              className="absolute top-5 right-5 p-2 rounded-lg text-slate-500 hover:text-[#0F172A] hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
            <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-100 text-[#315CFF] flex items-center justify-center mb-4">
              <Megaphone size={20} />
            </div>
            <h3 className="text-xl font-semibold text-[#0F172A] mb-3">
              {announcement.title || 'Platform Notice'}
            </h3>
            <div className="text-sm text-slate-600 leading-relaxed whitespace-pre-wrap max-h-[50vh] overflow-y-auto mb-6">
              {renderTextWithLinks(announcement.message, announcement.type)}
            </div>
            <button
              type="button"
              onClick={() => {
                setShowPopup(false)
                sessionStorage.setItem(`has_seen_popup_${announcement.id}`, 'true')
              }}
              className="w-full py-2.5 bg-[#0F172A] hover:bg-slate-800 text-white rounded-lg text-sm font-medium transition-colors cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}

      {/* 1. Hero Section with Live Working Quick-Search Bar */}
      <section className={`${announcement && !showPopup ? 'pt-36 sm:pt-44' : 'pt-28 sm:pt-36'} pb-16 px-4 sm:px-6 lg:px-8`}>
        <div className="max-w-5xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#E5E5DF] text-xs font-medium text-slate-700 mb-6">
            <ShieldCheck size={14} className="text-emerald-600" />
            <span>Peer-reviewed discovery, cited literature reviews, and research workflow management</span>
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-tight text-[#0F172A] leading-[1.12] max-w-4xl mx-auto">
            Academic research, grounded in real papers
          </h1>

          <p className="mt-5 text-base sm:text-lg text-slate-600 max-w-3xl mx-auto leading-relaxed">
            Search verified peer-reviewed papers with Q1–Q4 rankings, run literature reviews with real citations, audit citations and manuscript clarity, and track live funding — all in one place.
          </p>

          {/* Working Hero Search Bar */}
          <form
            onSubmit={handleHeroSearch}
            className="mt-8 max-w-2xl mx-auto bg-white border border-slate-300/90 rounded-xl p-1.5 shadow-sm flex flex-col sm:flex-row items-stretch sm:items-center gap-2 focus-within:border-[#315CFF] transition-colors"
          >
            <div className="flex items-center gap-2.5 px-3 flex-1 min-w-0">
              <Search size={18} className="text-slate-400 shrink-0" />
              <input
                type="text"
                value={heroQuery}
                onChange={(e) => setHeroQuery(e.target.value)}
                placeholder="Search papers, topics, methods, or DOIs..."
                aria-label="Search academic papers"
                className="w-full py-2 text-sm text-[#0F172A] placeholder:text-slate-400 bg-transparent focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 bg-[#0F172A] hover:bg-slate-800 text-white text-sm font-medium rounded-lg transition-colors inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
            >
              <span>Search Papers</span>
              <ArrowRight size={15} />
            </button>
          </form>

          {/* 3 Clickable Cross-Discipline Samples */}
          <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-500">
            <span>Try a sample topic:</span>
            {SAMPLE_SEARCHES.map((topic) => (
              <button
                key={topic}
                type="button"
                onClick={() => navigate(`/research?q=${encodeURIComponent(topic)}`)}
                className="px-3 py-1 rounded-full bg-white hover:bg-slate-100 border border-[#E5E5DF] text-slate-700 font-medium transition-colors cursor-pointer"
              >
                {topic}
              </button>
            ))}
          </div>

          {/* Primary & Secondary CTAs */}
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => navigate(user ? '/research' : '/auth?mode=register')}
              className="w-full sm:w-auto px-6 py-3 bg-[#315CFF] hover:bg-[#2547d0] text-white text-sm font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{user ? 'Open Workspace' : 'Create Free Account'}</span>
              <ArrowRight size={16} />
            </button>
            <button
              type="button"
              onClick={() => navigate('/pricing')}
              className="w-full sm:w-auto px-6 py-3 bg-white hover:bg-slate-100 text-[#0F172A] border border-slate-300 text-sm font-medium rounded-lg transition-colors cursor-pointer"
            >
              See Pricing
            </button>
          </div>
        </div>

        {/* Verified Capabilities Strip (100% Real Facts Only) */}
        <div className="max-w-6xl mx-auto mt-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-[#E5E5DF] rounded-xl p-5">
            <div className="text-lg font-semibold text-[#0F172A] tabular-nums">31,000+ Q1–Q4 Ranked Journals</div>
            <p className="text-xs text-slate-600 mt-1">
              Quartile badges and citation metrics resolved cleanly across disciplines
            </p>
          </div>
          <div className="bg-white border border-[#E5E5DF] rounded-xl p-5">
            <div className="text-lg font-semibold text-[#0F172A]">9+ Live Sources</div>
            <p className="text-xs text-slate-600 mt-1">
              OpenAlex, Crossref, arXiv, DOAJ, DataCite, Zenodo, Semantic Scholar &amp; Open Preprints
            </p>
          </div>
          <div className="bg-white border border-[#E5E5DF] rounded-xl p-5">
            <div className="text-lg font-semibold text-[#0F172A]">Zero Fabricated Citations</div>
            <p className="text-xs text-slate-600 mt-1">
              Claims link directly to real papers, DOIs, and uploaded PDF sections
            </p>
          </div>
          <div className="bg-white border border-[#E5E5DF] rounded-xl p-5">
            <div className="text-lg font-semibold text-[#0F172A]">Free Weekly Credits</div>
            <p className="text-xs text-slate-600 mt-1">
              Unlimited free paper search and weekly Research Agent credits — no card needed
            </p>
          </div>
        </div>
      </section>

      {/* 2. Interactive 4-Tab Workspace Showcase */}
      <section id="features" className="py-16 sm:py-20 border-t border-[#E5E5DF] bg-white px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto">
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-semibold text-[#315CFF] mb-2">Interactive Workspace Preview</p>
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#0F172A]">
              Built for real academic workflows
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
              Explore the four core tools researchers use from literature search through literature organization and grant applications.
            </p>
          </div>

          {/* Segmented Tabs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 mb-8">
            {WORKFLOW_TABS.map((tab) => {
              const Icon = tab.icon
              const selected = tab.id === activeTab
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2.5 px-4 py-3 rounded-xl text-left border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#0F172A] text-white border-[#0F172A]'
                      : 'bg-[#FAFAF8] text-slate-700 border-[#E5E5DF] hover:bg-slate-100'
                  }`}
                >
                  <Icon size={16} className={selected ? 'text-blue-300 shrink-0' : 'text-slate-500 shrink-0'} />
                  <span className="text-xs sm:text-sm font-medium truncate">{tab.label}</span>
                </button>
              )
            })}
          </div>

          {/* Showcase Canvas */}
          <div className="bg-[#FAFAF8] border border-[#E5E5DF] rounded-2xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5 space-y-4">
              <h3 className="text-xl sm:text-2xl font-semibold text-[#0F172A] leading-snug">
                {activeTabMeta.headline}
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                {activeTabMeta.description}
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() =>
                    navigate(
                      activeTab === 'search'
                        ? '/research'
                        : activeTab === 'agent'
                        ? '/auditor'
                        : activeTab === 'writing'
                        ? '/writing-studio'
                        : '/opportunities'
                    )
                  }
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg text-xs font-semibold text-[#0F172A] transition-colors cursor-pointer"
                >
                  <span>Open {activeTabMeta.label.split(' ')[0]} Workspace</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            </div>

            <div className="lg:col-span-7">
              {activeTab === 'search' && (
                <div className="bg-white border border-slate-200/90 rounded-xl p-5 shadow-xs space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <span className="text-xs font-medium text-slate-500">Merged Multi-Source Record · 2024</span>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
                        Q1 Journal
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-medium tabular-nums">
                        142 Citations
                      </span>
                    </div>
                  </div>
                  <div>
                    <h4 className="text-base font-semibold text-[#0F172A] leading-snug">
                      Low-Bit Post-Training Quantization for Edge Vision Transformers
                    </h4>
                    <p className="text-xs text-slate-600 mt-1.5">
                      L. Chen, R. Patel, M. Lindqvist · IEEE Transactions on Pattern Analysis and Machine Intelligence
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="px-2.5 py-1 rounded-md bg-blue-50 text-[#315CFF] font-medium">OpenAlex</span>
                    <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 font-medium">Crossref</span>
                    <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 font-medium">arXiv</span>
                    <span className="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 font-medium">Direct PDF</span>
                    <span className="px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 font-medium">Dataset Linked</span>
                  </div>
                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FAFAF8] border border-slate-200 text-xs font-medium text-slate-700">
                        <Bookmark size={13} /> Save Paper
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FAFAF8] border border-slate-200 text-xs font-medium text-slate-700">
                        <Quote size={13} /> Copy APA / BibTeX
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#315CFF]">
                      <ExternalLink size={13} /> DOI Verified
                    </span>
                  </div>
                </div>
              )}

              {activeTab === 'agent' && (
                <div className="bg-white border border-slate-200/90 rounded-xl p-5 shadow-xs space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-1 rounded-md bg-[#0F172A] text-white text-xs font-medium">Research Agent</span>
                      <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 text-xs font-medium">Guided Mentor · 0 Credits</span>
                    </div>
                    <span className="text-xs font-medium text-slate-600">Export: Word / PDF / BibTeX</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-2 pr-3 font-semibold">Study</th>
                          <th className="py-2 pr-3 font-semibold">Method</th>
                          <th className="py-2 pr-3 font-semibold">Sample / Scope</th>
                          <th className="py-2 font-semibold">Verified Source</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-700">
                        <tr>
                          <td className="py-2.5 pr-3 font-medium text-[#0F172A]">Zhang et al. (2024)</td>
                          <td className="py-2.5 pr-3">Mixed-precision INT4/INT8</td>
                          <td className="py-2.5 pr-3 tabular-nums">12 edge benchmarks</td>
                          <td className="py-2.5 text-[#315CFF] font-medium">DOI · p. 6</td>
                        </tr>
                        <tr>
                          <td className="py-2.5 pr-3 font-medium text-[#0F172A]">Alvarez et al. (2023)</td>
                          <td className="py-2.5 pr-3">Grid-scale battery dispatch</td>
                          <td className="py-2.5 pr-3 tabular-nums">14 regional energy grids</td>
                          <td className="py-2.5 text-[#315CFF] font-medium">DOI · p. 11</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {activeTab === 'writing' && (
                <div className="bg-white border border-slate-200/90 rounded-xl p-5 shadow-xs space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <span className="text-xs font-semibold text-[#0F172A]">Editorial Clarity &amp; Citation Integrity</span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
                      <CheckCircle2 size={13} /> 100% Citations &amp; Numbers Preserved
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3.5 rounded-lg bg-amber-50/70 border border-amber-200/80 space-y-1.5">
                      <div className="font-semibold text-amber-900">Flagged · Repetitive Phrasing Detected</div>
                      <p className="text-slate-700 leading-relaxed">
                        &ldquo;In today&apos;s landscape, attention mechanisms play a pivotal role{' '}
                        <span className="font-semibold text-[#0F172A]">(Vaswani et al., 2017)</span> and achieved{' '}
                        <span className="font-semibold text-[#0F172A]">p &lt; 0.001</span>.&rdquo;
                      </p>
                    </div>
                    <div className="p-3.5 rounded-lg bg-emerald-50/60 border border-emerald-200/80 space-y-1.5">
                      <div className="font-semibold text-emerald-900">Suggested Clarity Edit · Citations Locked</div>
                      <p className="text-slate-700 leading-relaxed">
                        &ldquo;Self-attention layers anchor modern sequence modeling{' '}
                        <span className="font-semibold text-emerald-800">(Vaswani et al., 2017)</span>, yielding statistically significant gains (
                        <span className="font-semibold text-emerald-800">p &lt; 0.001</span>).&rdquo;
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'explore' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="bg-white border border-slate-200/90 rounded-xl p-4 shadow-xs space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                        NSF / Grants.gov
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-amber-700 font-medium">
                        <Clock size={12} /> Live Deadline
                      </span>
                    </div>
                    <h4 className="text-sm font-semibold text-[#0F172A] leading-snug">
                      Graduate &amp; Postdoctoral Research Fellowship Call
                    </h4>
                    <p className="text-xs text-slate-600">
                      Official portal link, verified eligibility, and 1-click bookmarking.
                    </p>
                  </div>

                  <div className="bg-white border border-slate-200/90 rounded-xl p-4 shadow-xs space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#315CFF]">
                        <Users size={13} /> OpenAlex Advisor Match
                      </span>
                      <span className="text-[11px] font-medium text-slate-600 tabular-nums">Real h-index</span>
                    </div>
                    <h4 className="text-sm font-semibold text-[#0F172A] leading-snug">
                      Active Publishing Faculty in Your Discipline
                    </h4>
                    <p className="text-xs text-slate-600">
                      View institution, verified citation metrics, and 6 open dataset repositories (Zenodo, OpenML, Figshare, Dataverse, Dryad, Kaggle).
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 3. Why Researchers Switch Comparison Block */}
      <section className="py-16 sm:py-20 border-t border-[#E5E5DF] px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto">
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-semibold text-[#315CFF] mb-2">6 Tabs vs. 1 Workspace</p>
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#0F172A]">
              Why researchers switch from disconnected tools
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-[#E5E5DF] rounded-2xl p-6 sm:p-8 space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-[#0F172A]">Fragmented Tool Stack</h3>
                <span className="text-xs font-medium text-slate-500">Manual stitching</span>
              </div>
              <ul className="space-y-3.5 text-sm text-slate-600">
                <li className="flex items-start gap-3">
                  <X size={16} className="text-red-500 shrink-0 mt-0.5" />
                  <span>Switching between multiple search portals and hunting manually for open PDFs and Q1–Q4 rankings.</span>
                </li>
                <li className="flex items-start gap-3">
                  <X size={16} className="text-red-500 shrink-0 mt-0.5" />
                  <span>Generic chatbots that invent references or pull unverified summaries from outdated web caches.</span>
                </li>
                <li className="flex items-start gap-3">
                  <X size={16} className="text-red-500 shrink-0 mt-0.5" />
                  <span>Generic editing tools that corrupt APA citations, percentages, and statistical p-values.</span>
                </li>
                <li className="flex items-start gap-3">
                  <X size={16} className="text-red-500 shrink-0 mt-0.5" />
                  <span>Outdated scholarship aggregators packed with expired fellowships and synthetic dates.</span>
                </li>
              </ul>
            </div>

            <div className="bg-white border border-slate-300 rounded-2xl p-6 sm:p-8 space-y-5 shadow-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-[#0F172A]">One Workspace on ScholarHub AI</h3>
                <span className="px-2.5 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
                  Verified pipeline
                </span>
              </div>
              <ul className="space-y-3.5 text-sm text-slate-700">
                <li className="flex items-start gap-3">
                  <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                  <span>Deduplicated search across 9+ indexes with normalized Q1–Q4 quartile tags and direct PDF links.</span>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                  <span>Free Research Mentor coaching and inspectable paper shortlists before any credit is deducted.</span>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                  <span>Citation-locked originality and clarity checker that preserves every in-text reference and numeric result.</span>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                  <span>Live funding streams, 6 dataset repositories, and real OpenAlex advisor matching in one place.</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* 4. All-Disciplines Clarity Strip */}
      <section className="py-14 border-t border-[#E5E5DF] bg-white px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-xs font-semibold text-[#315CFF] mb-1.5">Built for Every Department</p>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#0F172A]">
                Adapts to your exact research field
              </h2>
            </div>
            <p className="text-sm text-slate-600 max-w-md">
              Select a broad discipline or enter a custom niche during setup to tailor paper prompts, news, and advisor discovery.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {DISCIPLINES.map((item) => (
              <button
                key={item.name}
                type="button"
                onClick={() => navigate(`/research?q=${encodeURIComponent(item.name)}`)}
                className="text-left p-4 rounded-xl bg-[#FAFAF8] hover:bg-slate-100/80 border border-[#E5E5DF] transition-colors flex items-start justify-between gap-3 group cursor-pointer"
              >
                <div>
                  <div className="text-sm font-semibold text-[#0F172A] group-hover:text-[#315CFF] transition-colors">
                    {item.name}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">{item.focus}</div>
                </div>
                <ArrowRight size={15} className="text-slate-400 group-hover:text-[#315CFF] shrink-0 mt-0.5" />
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Transparent Free vs. Paid Value Snapshot */}
      <section className="py-16 sm:py-20 border-t border-[#E5E5DF] px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-semibold text-[#315CFF] mb-2">Transparent Plans</p>
              <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#0F172A]">
                Start free, upgrade when your thesis or lab grows
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/pricing')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#315CFF] hover:text-[#2547d0] transition-colors cursor-pointer shrink-0"
            >
              <span>Compare All Plans</span>
              <ArrowRight size={15} />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Free Plan */}
            <div className="bg-white border border-[#E5E5DF] rounded-2xl p-6 sm:p-7 flex flex-col justify-between">
              <div>
                <div className="text-sm font-semibold text-[#0F172A]">Free</div>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="text-3xl font-semibold text-[#0F172A] tabular-nums">
                    ৳{Number(freeTier.monthly_price_bdt || 0).toLocaleString('en-US')}
                  </span>
                  <span className="text-xs text-slate-500">/ forever</span>
                </div>
                <p className="text-xs text-slate-600 mt-2">{freeTier.description}</p>
                <ul className="mt-6 space-y-3 text-xs sm:text-sm text-slate-700">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                    <span className="tabular-nums">20 ranked papers per search across 9+ databases</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                    <span className="tabular-nums">{freeTier.monthly_credits || 500} weekly credits + unlimited free coaching</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                    <span className="tabular-nums">PDF uploads up to 25 MB ({freeTier.daily_pdf_upload_limit || 3}/day)</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                    <span className="tabular-nums">Originality &amp; citation clarity checks up to 600 words</span>
                  </li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => navigate(user ? '/research' : '/auth?mode=register')}
                className="mt-8 w-full py-2.5 px-4 bg-[#FAFAF8] hover:bg-slate-100 border border-slate-300 text-[#0F172A] text-sm font-medium rounded-lg transition-colors cursor-pointer"
              >
                {user ? 'Open Workspace' : 'Get Started Free'}
              </button>
            </div>

            {/* Starter Plan */}
            <div className="bg-white border-2 border-[#315CFF] rounded-2xl p-6 sm:p-7 flex flex-col justify-between shadow-sm">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#0F172A]">Starter</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-[#315CFF] text-xs font-semibold">
                    Popular
                  </span>
                </div>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="text-3xl font-semibold text-[#0F172A] tabular-nums">
                    ৳{Number(starterTier.monthly_price_bdt ?? 199).toLocaleString('en-US')}
                  </span>
                  <span className="text-xs text-slate-500">/ month</span>
                </div>
                <p className="text-xs text-slate-600 mt-2">{starterTier.description}</p>
                <ul className="mt-6 space-y-3 text-xs sm:text-sm text-slate-700">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 size={16} className="text-[#315CFF] shrink-0 mt-0.5" />
                    <span className="tabular-nums">100 ranked papers per search + full Q1–Q4 filters</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 size={16} className="text-[#315CFF] shrink-0 mt-0.5" />
                    <span className="tabular-nums">{(starterTier.monthly_credits || 1500).toLocaleString('en-US')} weekly credits + {starterTier.daily_pdf_upload_limit || 9} PDFs/day</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 size={16} className="text-[#315CFF] shrink-0 mt-0.5" />
                    <span className="tabular-nums">10,000-word originality &amp; editorial clarity checks</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 size={16} className="text-[#315CFF] shrink-0 mt-0.5" />
                    <span>Word, PDF, and BibTeX research report exports</span>
                  </li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => navigate('/pricing')}
                className="mt-8 w-full py-2.5 px-4 bg-[#315CFF] hover:bg-[#2547d0] text-white text-sm font-medium rounded-lg transition-colors cursor-pointer"
              >
                Choose Starter
              </button>
            </div>

            {/* Pro Plan */}
            <div className="bg-white border border-[#E5E5DF] rounded-2xl p-6 sm:p-7 flex flex-col justify-between">
              <div>
                <div className="text-sm font-semibold text-[#0F172A]">Pro</div>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="text-3xl font-semibold text-[#0F172A] tabular-nums">
                    ৳{Number(proTier.monthly_price_bdt ?? 499).toLocaleString('en-US')}
                  </span>
                  <span className="text-xs text-slate-500">/ month</span>
                </div>
                <p className="text-xs text-slate-600 mt-2">{proTier.description}</p>
                <ul className="mt-6 space-y-3 text-xs sm:text-sm text-slate-700">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                    <span className="tabular-nums">{(proTier.monthly_credits || 3000).toLocaleString('en-US')} weekly credits + {proTier.daily_pdf_upload_limit || 15} PDFs/day</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                    <span>Deep Effort multi-paper synthesis &amp; systematic evidence matrices</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                    <span>Full originality, citation verification &amp; clarity checks (10,000w)</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                    <span>Includes Family / Study Share (Add up to 3 members)</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                    <span>Advisor outreach drafting &amp; Research Lab Pro inheritance</span>
                  </li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => navigate('/pricing')}
                className="mt-8 w-full py-2.5 px-4 bg-[#0F172A] hover:bg-slate-800 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer"
              >
                Choose Pro
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Concise FAQ Section */}
      <section className="py-16 sm:py-20 border-t border-[#E5E5DF] bg-white px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto">
          <div className="mb-10">
            <p className="text-xs font-semibold text-[#315CFF] mb-2">Common Questions</p>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#0F172A]">
              Frequently asked questions
            </h2>
          </div>

          <div className="divide-y divide-[#E5E5DF] border border-[#E5E5DF] rounded-2xl bg-[#FAFAF8]">
            {FAQ_ITEMS.map((item, i) => {
              const isOpen = openFaq === i
              return (
                <div key={item.q} className="px-5 sm:px-6">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : i)}
                    aria-expanded={isOpen}
                    className="w-full py-4 sm:py-5 flex items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <span className="text-sm sm:text-base font-medium text-[#0F172A]">{item.q}</span>
                    <ChevronDown
                      size={16}
                      className={`text-slate-500 shrink-0 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {isOpen && (
                    <p className="pb-5 text-sm text-slate-600 leading-relaxed pr-6">{item.a}</p>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* 7. Calm Closing CTA */}
      <section className="py-16 border-t border-[#E5E5DF] px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto bg-[#0F172A] text-white rounded-2xl p-8 sm:p-12 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
              Start your next literature review in minutes — free forever to begin.
            </h2>
            <p className="text-sm sm:text-base text-slate-300">
              Join with weekly free credits, search verified journals immediately, and upgrade only when your work requires higher volume.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate(user ? '/research' : '/auth?mode=register')}
              className="px-6 py-3 bg-[#315CFF] hover:bg-[#2547d0] text-white text-sm font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{user ? 'Go to Find Papers' : 'Sign Up Free'}</span>
              <ArrowRight size={15} />
            </button>
            <button
              type="button"
              onClick={() => navigate('/opportunities')}
              className="px-6 py-3 bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 text-sm font-medium rounded-lg transition-colors cursor-pointer"
            >
              Browse Scholarships
            </button>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  )
}

export default LandingPage
