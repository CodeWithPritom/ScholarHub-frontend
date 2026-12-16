import { useState, useEffect, useRef } from 'react'
import { useParams, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import {
  generateCitationPlain,
  generateBibTeX,
  generateRIS,
  copyFormattedCitation,
  copyToClipboard,
  downloadFile,
  getPreferredCitationStyle
} from '../utils/citationUtils'
import { formatAbstract } from '../utils/formatters'
import { BASE_URL, apiFetch } from '../utils/api'
import { buildShareUrl } from '../utils/shareUtils'
import {
  isSafeHttpUrl,
  normalizeSourceEntries,
  getAssetFlags,
  getPrimaryIdentifier,
  getDisplayJournal,
  parseJournalDisplay,
  getBookmarkPmid,
  normalizeQuartile,
  getQuartileBadgeClasses
} from '../utils/urlSafety'
import CopyButton from './CopyButton'

import Footer from '../Footer'
import SEOHead from './SEOHead'
import { trackEvent } from '../utils/analytics'
import { supabase } from '../supabaseClient'
import {
  ArrowLeft, ExternalLink, ArrowUpRight, Quote,
  Tag, Globe, BookOpen, Calendar, Users, Activity, Database,
  ChevronDown, ChevronUp, Lock, Mail, Search, Sparkles, Copy, Check, CheckCircle, FileText, ImageOff, AlertTriangle,
  MessageSquare, Bookmark, Share2, Download, X, Layers
} from 'lucide-react'

const FigureLoader = ({ fig, idx, pmcid, isLightbox = false, onImageClick }) => {
  const rawUrls = fig.urls || (fig.url ? [fig.url] : []);
  const urls = rawUrls.filter((u) => isSafeHttpUrl(u));
  const safeFigUrl = isSafeHttpUrl(fig.url) ? fig.url : '';
  const normalizedUrls = [];
  
  if (urls.length === 0) {
    if (pmcid) {
      const pmcidClean = pmcid.toUpperCase().startsWith("PMC") ? pmcid.toUpperCase() : `PMC${pmcid}`;
      normalizedUrls.push(`https://www.ncbi.nlm.nih.gov/pmc/articles/${pmcidClean}/bin/${fig.file}`);
      normalizedUrls.push(`https://europepmc.org/articles/${pmcidClean}/bin/${fig.file}`);
    } else if (safeFigUrl) {
      normalizedUrls.push(safeFigUrl);
    }
  } else {
    const ncbiUrl = urls.find(u => u.includes('ncbi.nlm.nih.gov')) || safeFigUrl || urls[0];
    const epUrl = urls.find(u => u.includes('europepmc.org'));
    if (ncbiUrl) normalizedUrls.push(ncbiUrl);
    if (epUrl && !normalizedUrls.includes(epUrl)) normalizedUrls.push(epUrl);
    for (const u of urls) {
      if (!normalizedUrls.includes(u)) normalizedUrls.push(u);
    }
  }

  const [currentUrlIndex, setCurrentUrlIndex] = useState(0);
  const [failed, setFailed] = useState(normalizedUrls.length === 0);

  const currentUrl = normalizedUrls[currentUrlIndex];

  const handleImageError = () => {
    if (currentUrlIndex + 1 < normalizedUrls.length) {
      setCurrentUrlIndex(prev => prev + 1);
    } else {
      setFailed(true);
    }
  };

  const pmcidClean = pmcid ? (pmcid.toUpperCase().startsWith("PMC") ? pmcid.toUpperCase() : `PMC${pmcid}`) : "";
  let figAnchor = "";
  if (fig.id) {
    const match = fig.id.match(/\d+/);
    figAnchor = match ? `#F${match[0]}` : `#${fig.id}`;
  }
  const originalFigureUrl = pmcidClean 
    ? `https://www.ncbi.nlm.nih.gov/pmc/articles/${pmcidClean}/${figAnchor}` 
    : (fig.url || "");

  if (failed) {
    return (
      <div className={`flex flex-col items-center justify-center p-6 bg-[#FAFAF8] text-slate-400 rounded-xl border border-dashed border-slate-200/80 w-full ${isLightbox ? 'min-h-[300px]' : 'h-full'}`}>
        <ImageOff size={32} className="text-slate-350 mb-3" />
        <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">Image Not Available</span>
        <a 
          href={originalFigureUrl} 
          target="_blank" 
          rel="noopener noreferrer" 
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-800 text-[11px] font-bold rounded-lg transition-colors border border-slate-300 shadow-sm"
          onClick={(e) => e.stopPropagation()}
        >
          View Figure on PMC ↗
        </a>
      </div>
    );
  }

  return (
    <img 
      src={currentUrl} 
      alt={fig.caption || `Figure ${fig.id || idx + 1}`}
      className={isLightbox ? "max-w-full max-h-[60vh] object-contain cursor-zoom-out" : "max-w-full max-h-full object-contain transition-transform duration-300 group-hover:scale-105"}
      onError={handleImageError}
      onClick={onImageClick}
    />
  );
};

const PaperDetail = ({ user, profile }) => {
  const params = useParams()
  const pmid = params['*'] || params.pmid || ''
  return <PaperDetailContent key={pmid} pmid={pmid} user={user} profile={profile} />
}

const PaperDetailContent = ({ pmid, user, profile }) => {
  const location = useLocation()
  const navigate = useNavigate()

  const [article, setArticle] = useState(location.state?.article || null)
  const [related, setRelated] = useState([])
  const [relatedLoading, setRelatedLoading] = useState(false)
  const [relatedLoaded, setRelatedLoaded] = useState(false)
  const [loading, setLoading] = useState(!location.state?.article)
  const [isMergingSources, setIsMergingSources] = useState(true)

  const [showAllAuthors, setShowAllAuthors] = useState(false)
  const [selectedImage, setSelectedImage] = useState(null)

  // Researcher Hub action states
  const [showCiteModal, setShowCiteModal] = useState(false)
  const [copiedStyle, setCopiedStyle] = useState('')
  const [showShareMenu, setShowShareMenu] = useState(false)
  const [linkCopied, setLinkCopied] = useState(false)
  const shareMenuRef = useRef(null)

  const [isSaved, setIsSaved] = useState(false)
  const [bookmarkRowId, setBookmarkRowId] = useState(null)
  const [savingBookmark, setSavingBookmark] = useState(false)
  const trackedOpenRef = useRef('')

  useEffect(() => {
    if (article?.title && pmid && trackedOpenRef.current !== pmid) {
      trackedOpenRef.current = pmid
      trackEvent('paper_open', 'research', article.source || 'scholar', Number(article.citationCount ?? article.citation_count ?? 1) || 1)
    }
  }, [article?.title, article?.source, article?.citationCount, article?.citation_count, pmid])

  // On-demand 30-Second AI Breakdown state
  const [breakdown, setBreakdown] = useState(null)
  const [breakdownLoading, setBreakdownLoading] = useState(false)
  const [breakdownError, setBreakdownError] = useState('')
  const [breakdownOpen, setBreakdownOpen] = useState(true)

  const rawTier = (
    profile?.effective_tier ||
    profile?.user_tier ||
    profile?.tier ||
    'free'
  ).toLowerCase()
  const userTier = (profile?.lab_pro_active || profile?.lab_pro_entitlement?.active) ? 'pro' : rawTier
  const isFreeTier = userTier === 'free'

  // Close Share dropdown on outside click or Escape
  useEffect(() => {
    if (!showShareMenu) return undefined
    const handleClickOutside = (e) => {
      if (shareMenuRef.current && !shareMenuRef.current.contains(e.target)) {
        setShowShareMenu(false)
      }
    }
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setShowShareMenu(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [showShareMenu])

  // Check if current paper is already saved in Supabase bookmarks
  useEffect(() => {
    let active = true
    const checkSavedStatus = async () => {
      if (!user || !article) {
        if (active) {
          setIsSaved(false)
          setBookmarkRowId(null)
        }
        return
      }
      const targetPmid = getBookmarkPmid(article)
      try {
        const { data } = await supabase
          .from('bookmarks')
          .select('id')
          .eq('user_id', user.id)
          .eq('pmid', targetPmid)
          .maybeSingle()
        if (active) {
          setIsSaved(Boolean(data?.id))
          setBookmarkRowId(data?.id || null)
        }
      } catch {
        // Non-fatal bookmark status check
      }
    }
    checkSavedStatus()
    return () => {
      active = false
    }
  }, [user, article])

  const handleToggleSaveToLibrary = async () => {
    if (!article || savingBookmark) return
    if (!user) {
      toast.info('Please sign in to save papers to your Library.')
      navigate(`/auth?redirect=${encodeURIComponent(location.pathname)}`)
      return
    }
    setSavingBookmark(true)
    try {
      const targetPmid = getBookmarkPmid(article)
      if (isSaved && bookmarkRowId) {
        const { error } = await supabase
          .from('bookmarks')
          .delete()
          .eq('id', bookmarkRowId)
          .eq('user_id', user.id)
        if (error) throw error
        setIsSaved(false)
        setBookmarkRowId(null)
        toast.info('Removed from Saved Library.')
      } else {
        const { count, error: countErr } = await supabase
          .from('bookmarks')
          .select('id', { count: 'exact' })
          .eq('user_id', user.id)
          .limit(1)
        if (countErr) throw countErr
        if ((count || 0) >= 200) {
          toast.warning('Library limit reached (200 papers). Remove a paper before saving more.')
          return
        }

        const { data: existing } = await supabase
          .from('bookmarks')
          .select('id')
          .eq('user_id', user.id)
          .eq('pmid', targetPmid)
          .maybeSingle()

        if (existing?.id) {
          setIsSaved(true)
          setBookmarkRowId(existing.id)
          toast.info('This paper is already in your Saved Library.')
          return
        }

        const cleanJournal = getDisplayJournal(article) || ''
        let finalSource = article.source
        if (!finalSource) {
          if (targetPmid.startsWith('W') || targetPmid.startsWith('10.')) finalSource = 'openalex'
          else if (cleanJournal.toLowerCase().includes('arxiv') || String(targetPmid).includes('.')) finalSource = 'arxiv'
          else finalSource = 'ncbi'
        }
        const finalUrl = article.redirection_url || article.url || (article.doi ? `https://doi.org/${article.doi}` : `https://pubmed.ncbi.nlm.nih.gov/${targetPmid}/`)

        const { data: inserted, error } = await supabase
          .from('bookmarks')
          .insert({
            user_id: user.id,
            pmid: targetPmid,
            title: article.title || 'Untitled Paper',
            journal: cleanJournal,
            source: finalSource,
            url: finalUrl,
            full_metadata: article,
          })
          .select('id')
          .single()
        if (error) throw error
        setIsSaved(true)
        setBookmarkRowId(inserted?.id || null)
        trackEvent('bookmark', 'library', finalSource || 'scholar', 1)
        toast.success('Saved paper to your Library!')
      }
    } catch (err) {
      console.error('Bookmark toggle failed:', err)
      toast.error('Could not update Saved Library. Please try again.')
    } finally {
      setSavingBookmark(false)
    }
  }

  const handleChatWithPaper = () => {
    if (!article) return
    try {
      sessionStorage.removeItem('auditor_messages')
      sessionStorage.removeItem('auditor_sessionId')
      sessionStorage.setItem('auditor_activePapers', JSON.stringify([article]))
      sessionStorage.setItem('auditor_activeWorkflow', 'chat')
      sessionStorage.setItem('auditor_autoTrigger', 'chat')
      sessionStorage.setItem('auditor_chatInitiated', 'true')
    } catch {
      // Ignore storage restrictions
    }
    if (!user) {
      toast.info('Please sign in to chat with this paper in Research Agent.')
      navigate('/auth?redirect=%2Fauditor')
      return
    }
    navigate('/auditor')
  }

  const getCanonicalShareUrl = () => {
    if (typeof window === 'undefined') return ''
    return buildShareUrl(`/paper/${encodeURIComponent(pmid)}`)
  }

  const handleCopyShareLink = async () => {
    const shareUrl = getCanonicalShareUrl()
    await copyToClipboard(shareUrl)
    setLinkCopied(true)
    toast.success('Paper link copied!')
    setTimeout(() => {
      setLinkCopied(false)
      setShowShareMenu(false)
    }, 1200)
  }

  const handleCopyStyle = async (styleKey, isBibtex = false) => {
    if (!article) return
    try {
      if (isBibtex) {
        await copyToClipboard(generateBibTeX([article]))
      } else {
        await copyFormattedCitation(article, styleKey)
      }
      setCopiedStyle(styleKey)
      setTimeout(() => setCopiedStyle(''), 1800)
    } catch (err) {
      console.error('Failed to copy citation:', err)
    }
  }

  const handleDownloadRIS = () => {
    if (!article) return
    const ris = generateRIS([article])
    const safeId = String(pmid || 'paper').replace(/[^a-zA-Z0-9._-]/g, '_')
    downloadFile(ris, `${safeId}.ris`, 'application/x-research-info-systems;charset=utf-8;')
    toast.success('Downloaded .ris reference file!')
  }

  const handleGenerateBreakdown = async () => {
    if (!article || breakdownLoading) return
    if (!user) {
      toast.info('Please sign in to generate a 30-Second AI Breakdown.')
      navigate(`/auth?redirect=${encodeURIComponent(location.pathname)}`)
      return
    }
    setBreakdownLoading(true)
    setBreakdownError('')
    setBreakdownOpen(true)
    try {
      const fullExcerpt = Array.isArray(article.full_contents) && article.full_contents.length > 0
        ? article.full_contents.slice(0, 3).map((s) => `${s.section}: ${s.text}`).join('\n\n').slice(0, 2400)
        : ''
      const authorsList = Array.isArray(article.full_authors) && article.full_authors.length > 0
        ? article.full_authors.slice(0, 6).join(', ')
        : (article.authors || '')
      const parsedJ = parseJournalDisplay(article)
      const data = await apiFetch('/ai/paper-breakdown', {
        method: 'POST',
        body: JSON.stringify({
          paper_id: String(article.doi || article.pmid || pmid || ''),
          title: article.title || '',
          abstract: article.abstract || '',
          journal: parsedJ.journalName || '',
          year: parsedJ.year || article.year || '',
          authors: authorsList,
          full_text_excerpt: fullExcerpt,
        }),
      })
      setBreakdown(data)
    } catch (err) {
      setBreakdownError(err?.message || 'Unable to generate AI breakdown right now.')
    } finally {
      setBreakdownLoading(false)
    }
  }

  const handleFetchRelatedFallback = async () => {
    if (!article || relatedLoading) return
    setRelatedLoading(true)
    try {
      const res = await fetch(
        `${BASE_URL}/paper/${encodeURIComponent(pmid)}/related?title=${encodeURIComponent(article.title || '')}&doi=${encodeURIComponent(article.doi || '')}`
      )
      if (res.ok) {
        const data = await res.json()
        const validData = Array.isArray(data) ? data : []
        setRelated(validData)
        setRelatedLoaded(true)
        const cacheKey = `paper_detail_v3_${pmid}`
        try {
          const prev = JSON.parse(sessionStorage.getItem(cacheKey) || '{}')
          sessionStorage.setItem(cacheKey, JSON.stringify({ ...prev, main_article: article, similar_articles: validData }))
        } catch {
          // Ignore storage error
        }
      }
    } catch (err) {
      console.error('Error fetching related papers:', err)
    } finally {
      setRelatedLoading(false)
    }
  }

  useEffect(() => {
    window.scrollTo(0, 0)
    let cancelled = false
    const initialStateArticle = location.state?.article || null

    const mergeArticleWithState = (incomingMain, prevArt) => {
      if (!incomingMain) return prevArt
      if (!prevArt) return incomingMain
      const prevAbs = String(prevArt.abstract || '').trim()
      const incAbs = String(incomingMain.abstract || '').trim()
      const bestAbstract =
        incAbs && incAbs !== 'No abstract available.' && (prevAbs === 'No abstract available.' || incAbs.length >= prevAbs.length)
          ? incAbs
          : (prevAbs || incAbs || 'No abstract available.')
      const mergedCitation = Math.max(
        Number(prevArt.citationCount ?? 0),
        Number(incomingMain.citationCount ?? 0)
      )
      const prevSources = Array.isArray(prevArt.sources) ? prevArt.sources : []
      const incSources = Array.isArray(incomingMain.sources) ? incomingMain.sources : []
      const mergedSources = incSources.length >= prevSources.length ? incSources : prevSources
      const prevJournal = getDisplayJournal(prevArt)
      const incJournal = getDisplayJournal(incomingMain)

      return {
        ...prevArt,
        ...incomingMain,
        journal: incJournal || prevJournal || '',
        journal_quartile: incomingMain.journal_quartile || prevArt.journal_quartile || null,
        abstract: bestAbstract,
        citationCount: mergedCitation > 0 ? mergedCitation : (incomingMain.citationCount ?? prevArt.citationCount ?? 0),
        pdf_url: incomingMain.pdf_url || prevArt.pdf_url || null,
        pdf_sources: (Array.isArray(incomingMain.pdf_sources) && incomingMain.pdf_sources.length > 0)
          ? incomingMain.pdf_sources
          : (prevArt.pdf_sources || []),
        full_text_url: incomingMain.full_text_url || prevArt.full_text_url || null,
        figures: (Array.isArray(incomingMain.figures) && incomingMain.figures.length > 0)
          ? incomingMain.figures
          : (prevArt.figures || []),
        full_contents: (Array.isArray(incomingMain.full_contents) && incomingMain.full_contents.length > 0)
          ? incomingMain.full_contents
          : (prevArt.full_contents || []),
        datasets: (Array.isArray(prevArt.datasets) && prevArt.datasets.length > 0)
          ? prevArt.datasets
          : (incomingMain.datasets || []),
        sources: mergedSources,
        is_oa: Boolean(incomingMain.is_oa || prevArt.is_oa || incomingMain.pdf_url || prevArt.pdf_url),
        oa_status: incomingMain.oa_status || prevArt.oa_status || null,
      }
    }

    const saveToViewedHistory = (art) => {
      if (!art?.pmid) return
      try {
        const currentArchive = JSON.parse(sessionStorage.getItem('viewedHistory') || '[]')
        if (!currentArchive.some((p) => p.pmid === art.pmid)) {
          let finalUrl = art.url
          const finalSource = art.source || 'ncbi'
          if (!finalUrl) {
            if (finalSource === 'arxiv') finalUrl = `https://arxiv.org/abs/${art.pmid}`
            else if (finalSource === 'scholar') finalUrl = `https://semanticscholar.org/paper/${art.pmid}`
            else if (finalSource === 'openalex') finalUrl = `https://openalex.org/${art.pmid}`
            else if (finalSource === 'europepmc') finalUrl = `https://europepmc.org/article/MED/${art.pmid}`
            else finalUrl = `https://pubmed.ncbi.nlm.nih.gov/${art.pmid}`
          }
          const articleToSave = { ...art, url: finalUrl, source: finalSource }
          sessionStorage.setItem('viewedHistory', JSON.stringify([articleToSave, ...currentArchive].slice(0, 50)))
        }
      } catch {
        // Ignore storage quota issues
      }
    }

    const fetchPaperDetail = async () => {
      const cacheKey = `paper_detail_v3_${pmid}`
      try {
        const cachedData = sessionStorage.getItem(cacheKey)
        if (cachedData) {
          const data = JSON.parse(cachedData)
          if (data?.main_article) {
            const hydratedMain = mergeArticleWithState(data.main_article, initialStateArticle)
            const hydratedRelated = Array.isArray(data.similar_articles) ? data.similar_articles : []
            if (!cancelled) {
              setArticle(hydratedMain)
              setRelated(hydratedRelated)
              setRelatedLoaded(true)
              saveToViewedHistory(hydratedMain)
              setLoading(false)
              setIsMergingSources(false)
            }
            return
          }
        }
      } catch {
        // Ignore corrupt session cache
      }

      const controller = new AbortController()
      const safetyTimer = setTimeout(() => controller.abort(), 5500)

      try {
        const res = await fetch(`${BASE_URL}/paper/${encodeURIComponent(pmid)}`, {
          signal: controller.signal
        })
        if (res.ok) {
          const data = await res.json()
          const mergedArticle = mergeArticleWithState(data.main_article, initialStateArticle)
          const similarList = Array.isArray(data.similar_articles) ? data.similar_articles : []

          if (mergedArticle && !cancelled) {
            // Single atomic reveal: main article + sources + figures + related papers arrive together
            setArticle(mergedArticle)
            setRelated(similarList)
            setRelatedLoaded(true)
            saveToViewedHistory(mergedArticle)

            try {
              sessionStorage.setItem(cacheKey, JSON.stringify({
                main_article: mergedArticle,
                similar_articles: similarList,
              }))
              const currentArticles = JSON.parse(sessionStorage.getItem('articles') || '[]')
              const updatedArticles = currentArticles.map((p) =>
                p.pmid === mergedArticle.pmid ? { ...p, ...mergedArticle } : p
              )
              sessionStorage.setItem('articles', JSON.stringify(updatedArticles))
            } catch {
              // Ignore storage quota issues
            }
          } else if (!initialStateArticle && !cancelled) {
            navigate('/')
          }
        } else if (!initialStateArticle && !cancelled) {
          navigate('/')
        }
      } catch (err) {
        if (err?.name !== 'AbortError') {
          console.error('Failed to fetch paper detail', err)
        }
        if (!initialStateArticle && !cancelled) {
          navigate('/')
        }
      } finally {
        clearTimeout(safetyTimer)
        if (!cancelled) {
          setLoading(false)
          setIsMergingSources(false)
        }
      }
    }

    fetchPaperDetail()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pmid, navigate])



  if (isMergingSources || (loading && !article)) {
    return (
      <div className="min-h-screen bg-[#FAFAF8] pt-24 pb-20 px-6">
        <div className="max-w-5xl mx-auto space-y-8">
          <div className="p-5 rounded-2xl bg-white border border-indigo-100 shadow-xs flex items-center gap-4">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <div className="w-5 h-5 border-2 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
            </div>
            <div>
              <p className="text-xs font-black text-indigo-700 uppercase tracking-widest">
                Syncing &amp; Merging Multi-Source Data
              </p>
              <p className="text-xs font-medium text-slate-600 mt-0.5">
                Combining PDFs, figures, full text, metadata &amp; citations across scholarly sources...
              </p>
            </div>
          </div>

          {article?.title && (
            <div className="p-6 rounded-2xl bg-white border border-slate-200/70 shadow-2xs">
              <h1 className="text-xl md:text-2xl font-bold text-[#171717] leading-snug">{article.title}</h1>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-10 gap-8 animate-pulse">
            <div className="lg:col-span-7 space-y-4 bg-white p-8 rounded-3xl border border-slate-100">
              <div className="h-5 bg-slate-200 rounded w-1/3"></div>
              <div className="h-4 bg-slate-200 rounded w-full"></div>
              <div className="h-4 bg-slate-200 rounded w-11/12"></div>
              <div className="h-4 bg-slate-200 rounded w-4/5"></div>
              <div className="h-28 bg-slate-100 rounded-2xl w-full mt-4"></div>
            </div>
            <div className="lg:col-span-3 space-y-4 bg-white p-6 rounded-2xl border border-slate-100 h-64">
              <div className="h-4 bg-slate-200 rounded w-1/2"></div>
              <div className="h-5 bg-slate-200 rounded w-3/4"></div>
              <div className="h-4 bg-slate-200 rounded w-1/3 mt-4"></div>
              <div className="h-4 bg-slate-200 rounded w-2/3"></div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (!article) return null

  const sources = normalizeSourceEntries(article);
  const assets = getAssetFlags(article);
  const idInfo = getPrimaryIdentifier(article);
  const parsedJournal = parseJournalDisplay(article);
  const displayJournal = parsedJournal.journalName;
  const displayVolume = parsedJournal.volume || article.volume || '';
  const displayIssue = parsedJournal.issue || article.issue || '';
  const displayPages = parsedJournal.pages || article.pages || '';
  const displayYear = parsedJournal.year || article.year || '';
  const displayQuartile = normalizeQuartile(article);
  const citationCountNum = Number(article.citationCount ?? article.citation_count ?? 0);
  const isOpenAccess = Boolean(assets.hasPdf || article.is_oa);
  const canonicalUrl = getCanonicalShareUrl();
  const shareTitle = article.title || 'Research Paper on ScholarHub AI';
  const canonicalPaperPath = `/paper/${encodeURIComponent(pmid)}`;
  const abstractText = typeof article.abstract === 'string'
    ? article.abstract
    : (Array.isArray(article.abstract) ? article.abstract.map((s) => s?.text || s || '').join(' ') : '');
  const cleanDescription = (abstractText || `${shareTitle} — View full metadata, journal quartile, and AI analysis on ScholarHub AI.`).trim().slice(0, 160);
  const schemaAuthors = Array.isArray(article.authors) && article.authors.length > 0
    ? article.authors.slice(0, 10).map((a) => ({
        '@type': 'Person',
        name: typeof a === 'string' ? a : (a?.name || a?.full_name || 'Researcher'),
      }))
    : undefined;
  const paperSchemaJson = {
    '@context': 'https://schema.org',
    '@type': 'ScholarlyArticle',
    headline: shareTitle,
    name: shareTitle,
    description: cleanDescription,
    url: `https://scholarhub-ai.com${canonicalPaperPath}`,
    ...(displayYear ? { datePublished: String(displayYear) } : {}),
    ...(article.doi ? { sameAs: `https://doi.org/${article.doi}` } : {}),
    ...(displayJournal ? { isPartOf: { '@type': 'Periodical', name: displayJournal } } : {}),
    ...(schemaAuthors ? { author: schemaAuthors } : {}),
  };

  return (
    <div className="min-h-screen bg-[#FAFAF8] selection:bg-blue-100 selection:text-blue-700 font-sans">
      <SEOHead
        title={`${shareTitle} | ScholarHub AI`}
        description={cleanDescription}
        canonicalPath={canonicalPaperPath}
        ogType="article"
        schemaJson={paperSchemaJson}
      />

      {/* Multi-Format Citation Modal */}
      {showCiteModal && (
        <div
          className="fixed inset-0 z-[105] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
          onClick={() => setShowCiteModal(false)}
        >
          <div
            className="relative bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-2xl w-full max-h-[88vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-[#FAFAF8]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100">
                  <Quote size={15} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-[#171717]">Cite This Paper</h3>
                  <p className="text-[11px] font-medium text-slate-500">One-click academic citation formats &amp; reference export</p>
                </div>
              </div>
              <button
                onClick={() => setShowCiteModal(false)}
                className="p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                aria-label="Close citation modal"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              {(() => {
                const bibtexText = generateBibTeX([article]);
                const prefStyle = getPreferredCitationStyle();
                const baseStyles = [
                  { key: 'apa', label: 'APA 7th', text: generateCitationPlain(article, 'apa'), isBibtex: false },
                  { key: 'ieee', label: 'IEEE', text: generateCitationPlain(article, 'ieee'), isBibtex: false },
                  { key: 'mla', label: 'MLA 9th', text: generateCitationPlain(article, 'mla'), isBibtex: false },
                  { key: 'chicago', label: 'Chicago', text: generateCitationPlain(article, 'chicago'), isBibtex: false },
                  { key: 'harvard', label: 'Harvard', text: generateCitationPlain(article, 'harvard'), isBibtex: false },
                  { key: 'bibtex', label: 'BibTeX', text: bibtexText, isBibtex: true },
                ];
                const styles = [
                  ...baseStyles.filter((s) => s.key === prefStyle),
                  ...baseStyles.filter((s) => s.key !== prefStyle),
                ];
                return styles.map((st) => (
                  <div key={st.key} className={`p-4 rounded-2xl border space-y-2 ${st.key === prefStyle ? 'bg-blue-50/40 border-blue-200' : 'bg-[#FAFAF8] border-slate-200/80'}`}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">{st.label}</span>
                        {st.key === prefStyle && (
                          <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 text-[9px] font-black uppercase tracking-wider">Default</span>
                        )}
                      </div>
                      <button
                        onClick={() => handleCopyStyle(st.key, st.isBibtex)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                          copiedStyle === st.key
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-white hover:bg-slate-100 text-[#171717] border-slate-200'
                        }`}
                      >
                        {copiedStyle === st.key ? <Check size={12} /> : <Copy size={12} />}
                        {copiedStyle === st.key ? 'Copied!' : 'Copy'}
                      </button>
                    </div>
                    <p className={`text-xs text-slate-700 leading-relaxed break-words ${st.isBibtex ? 'font-mono whitespace-pre-wrap text-[11px] bg-white p-3 rounded-xl border border-slate-100' : ''}`}>
                      {st.text}
                    </p>
                  </div>
                ));
              })()}
            </div>

            <div className="px-6 py-4 border-t border-slate-100 bg-[#FAFAF8] flex flex-wrap items-center justify-between gap-3">
              <span className="text-[11px] font-medium text-slate-500">Import directly into Zotero, Mendeley, or EndNote</span>
              <button
                onClick={handleDownloadRIS}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#171717] hover:bg-[#262626] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                <Download size={14} />
                Download .ris
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top Action Bar (Sticky Header) */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-[#FAFAF8]/95 backdrop-blur-md border-b border-slate-200/70 shadow-2xs">
        <div className="w-full 2xl:px-12 mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <button 
            onClick={() => navigate(-1)}
            className="flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-blue-600 transition-colors cursor-pointer"
          >
            <ArrowLeft size={16} />
            <span className="hidden sm:inline">Back to Results</span>
            <span className="sm:hidden">Back</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {!user && (
              <>
                <button
                  type="button"
                  onClick={() => navigate(`/auth?redirect=${encodeURIComponent(`${location.pathname}${location.search || ''}`)}`)}
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 transition-colors cursor-pointer"
                >
                  Log In
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/auth?mode=register&redirect=${encodeURIComponent(`${location.pathname}${location.search || ''}`)}`)}
                  className="px-3 py-2 text-xs font-medium rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white transition-colors cursor-pointer"
                >
                  Sign Up Free
                </button>
              </>
            )}

            {/* Chat with Paper */}
            <button
              onClick={handleChatWithPaper}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition-all shadow-xs cursor-pointer"
            >
              <MessageSquare size={14} />
              <span>Chat with Paper</span>
            </button>

            {/* Save to Library */}
            <button
              onClick={handleToggleSaveToLibrary}
              disabled={savingBookmark}
              className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg border transition-all shadow-2xs cursor-pointer ${
                isSaved
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                  : 'bg-white hover:bg-slate-100 text-[#171717] border-slate-200'
              }`}
            >
              <Bookmark size={14} className={isSaved ? 'fill-emerald-600 text-emerald-600' : ''} />
              <span>{savingBookmark ? 'Saving...' : (isSaved ? 'Saved' : 'Save to Library')}</span>
            </button>

            {/* Cite Modal Trigger */}
            <button
              onClick={() => setShowCiteModal(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg border bg-white hover:bg-slate-100 text-[#171717] border-slate-200 transition-all shadow-2xs cursor-pointer"
            >
              <Quote size={14} />
              <span>Cite</span>
            </button>

            {/* Share Menu */}
            <div className="relative" ref={shareMenuRef}>
              <button
                onClick={() => setShowShareMenu((prev) => !prev)}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg border bg-white hover:bg-slate-100 text-[#171717] border-slate-200 transition-all shadow-2xs cursor-pointer"
              >
                <Share2 size={14} />
                <span className="hidden sm:inline">Share</span>
              </button>
              {showShareMenu && (
                <div className="absolute right-0 mt-2 w-52 bg-white rounded-2xl shadow-xl border border-slate-200 py-1.5 z-50">
                  <button
                    onClick={handleCopyShareLink}
                    className="w-full px-4 py-2 text-left text-xs font-semibold text-[#171717] hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                  >
                    {linkCopied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} className="text-slate-500" />}
                    <span>{linkCopied ? 'Link Copied!' : 'Copy Paper Link'}</span>
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(`${shareTitle} — ${canonicalUrl}`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setShowShareMenu(false)}
                    className="w-full px-4 py-2 text-left text-xs font-semibold text-[#171717] hover:bg-slate-50 flex items-center justify-between"
                  >
                    <span>Share on WhatsApp</span>
                    <ArrowUpRight size={13} className="text-slate-400" />
                  </a>
                  <a
                    href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(canonicalUrl)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setShowShareMenu(false)}
                    className="w-full px-4 py-2 text-left text-xs font-semibold text-[#171717] hover:bg-slate-50 flex items-center justify-between"
                  >
                    <span>Share on LinkedIn</span>
                    <ArrowUpRight size={13} className="text-slate-400" />
                  </a>
                  <a
                    href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareTitle)}&url=${encodeURIComponent(canonicalUrl)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setShowShareMenu(false)}
                    className="w-full px-4 py-2 text-left text-xs font-semibold text-[#171717] hover:bg-slate-50 flex items-center justify-between"
                  >
                    <span>Share on X</span>
                    <ArrowUpRight size={13} className="text-slate-400" />
                  </a>
                </div>
              )}
            </div>

            {(() => {
              const doi = article.doi || article.full_metadata?.doi || ''
              const url = article.redirection_url || article.url || (doi ? `https://doi.org/${doi.replace(/^doi:/i, '').trim()}` : '')
              const urlLower = (url || '').toLowerCase()
              const isPreprint = article.is_preprint || article.full_metadata?.is_preprint || urlLower.includes('biorxiv') || urlLower.includes('medrxiv') || urlLower.includes('chemrxiv') || urlLower.includes('researchsquare')
              
              let label;
              let color;
              
              if (isPreprint || urlLower.includes('biorxiv') || urlLower.includes('medrxiv')) {
                const serverName = article.preprint_server || article.full_metadata?.preprint_server || 'bioRxiv / medRxiv'
                label = `View on ${serverName}`
                color = 'bg-amber-600 hover:bg-amber-700 text-white'
              } else if (urlLower.includes('arxiv.org') || /^\d{4}\.\d{4,5}/.test(pmid)) {
                label = 'View on arXiv'
                color = 'bg-indigo-600 hover:bg-indigo-700 text-white'
              } else if (urlLower.includes('semanticscholar.org')) {
                label = 'View on Scholar'
                color = 'bg-amber-600 hover:bg-amber-700 text-white'
              } else if (urlLower.includes('openalex.org')) {
                label = 'View on OpenAlex'
                color = 'bg-orange-600 hover:bg-orange-700 text-white'
              } else if (urlLower.includes('europepmc.org')) {
                label = 'View on Europe PMC'
                color = 'bg-emerald-600 hover:bg-emerald-700 text-white'
              } else if (urlLower.includes('pubmed') || urlLower.includes('ncbi.nlm.nih.gov') || (pmid && !pmid.startsWith('ppr_') && !pmid.startsWith('doi_') && /^\d+$/.test(pmid))) {
                label = 'View on PubMed'
                color = 'bg-blue-600 hover:bg-blue-700 text-white'
              } else if (doi) {
                label = 'View Publisher Article'
                color = 'bg-blue-600 hover:bg-blue-700 text-white'
              } else {
                label = 'View Original Source'
                color = 'bg-slate-900 hover:bg-slate-800 text-white'
              }

              const finalUrl = url || (pmid && /^\d+$/.test(pmid) ? `https://pubmed.ncbi.nlm.nih.gov/${pmid}/` : '')

              if (!isSafeHttpUrl(finalUrl)) return null;

              return (
                <a
                  href={finalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`flex items-center gap-1.5 px-3.5 py-2 ${color} text-xs font-bold rounded-lg transition-all shadow-xs`}
                >
                  <span>{label}</span>
                  <ExternalLink size={14} />
                </a>
              )
            })()}
          </div>
        </div>
      </nav>

      <main className="pt-24 pb-32 w-full 2xl:px-12 mx-auto px-6">
        <div className="flex flex-col lg:grid lg:grid-cols-10 gap-10">
          
          {/* Left Column (70%) */}
          <div className="lg:col-span-7">
            <div className="mb-8">
              <div className="flex items-center gap-2 mb-4 flex-wrap">
                <span className="px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-[10px] font-black uppercase tracking-[0.2em] border border-blue-100">
                  Academic Abstract
                </span>
                {(article.verified_metadata || article.full_metadata?.verified_metadata || (article.sources && article.sources.length > 1) || (article.full_metadata?.sources && article.full_metadata.sources.length > 1)) && (
                  <span className="px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-750 text-[10px] font-black uppercase tracking-wider shadow-sm flex items-center gap-1 animate-fadeIn">
                    <CheckCircle size={10} className="text-indigo-500" />
                    Verified Metadata
                  </span>
                )}
                {displayQuartile && (
                  <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${getQuartileBadgeClasses(displayQuartile)}`}>
                    SJR {displayQuartile}
                  </span>
                )}
                {article.pub_type && (
                  <span className="px-3 py-1 rounded-full bg-indigo-50 text-indigo-600 text-[10px] font-black uppercase tracking-[0.15em] border border-indigo-100">
                    {article.pub_type.split(',')[0]}
                  </span>
                )}
              </div>

              {(article.is_retracted || article.integrity?.is_retracted) && (
                <div className="w-full mb-6 p-4 rounded-xl bg-rose-50 border-2 border-rose-300 text-rose-900 flex items-start gap-3 shadow-xs animate-fadeIn">
                  <AlertTriangle className="text-rose-600 shrink-0 mt-0.5" size={20} />
                  <div>
                    <div className="font-bold text-sm tracking-wide text-rose-950 uppercase flex items-center gap-2">
                      <span>Publisher Retraction Notice</span>
                      <span className="px-2 py-0.5 rounded text-[10px] bg-rose-600 text-white font-black">RETRACTED</span>
                    </div>
                    <p className="text-xs text-rose-800 mt-1 leading-relaxed font-medium">
                      {article.integrity?.warning || "This academic paper has been officially retracted by the issuing journal or publisher. Citing this study as valid scientific evidence is strongly discouraged."}
                    </p>
                    {article.integrity?.notice_doi && (
                      <a 
                        href={`https://doi.org/${article.integrity.notice_doi}`} 
                        target="_blank" 
                        rel="noopener noreferrer" 
                        className="inline-flex items-center gap-1 text-xs font-bold text-rose-700 underline mt-2 hover:text-rose-900"
                      >
                        View Official Retraction Notice <ExternalLink size={12} />
                      </a>
                    )}
                  </div>
                </div>
              )}

              <h1 className="text-2xl md:text-4xl font-bold font-sds-content text-[#171717] leading-snug md:leading-tight tracking-tight mb-4 break-words overflow-wrap-anywhere">
                {article.title}
              </h1>
            </div>

            {/* Keywords */}
            {article.keywords && article.keywords.length > 0 && (
              <div className="mb-10 flex flex-wrap gap-2">
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5 mr-2 py-1">
                  <Tag size={12} className="text-blue-500" /> Keywords
                </span>
                {article.keywords.map((kw, i) => (
                  <span key={i} className="px-3 py-1 bg-[#FAFAF8] text-slate-500 text-[10px] font-bold rounded-lg border border-slate-100">
                    {kw}
                  </span>
                ))}
              </div>
            )}

            {/* Full Manuscript Reader vs Abstract */}
            {article.full_contents && article.full_contents.length > 0 ? (
              <div className="mb-12">
                {/* Table of Contents Header Navigation */}
                <div className="mb-8 p-5 bg-[#FAFAF8] border border-slate-200/80 rounded-3xl shadow-sm">
                  <div className="flex items-center gap-2 text-xs font-black text-[#171717] uppercase tracking-widest mb-3">
                    <BookOpen size={14} className="text-blue-600" />
                    <span>Table of Contents (Full Manuscript)</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {article.full_contents.map((item, idx) => (
                      <button
                        key={idx}
                        onClick={() => {
                          const el = document.getElementById(`section-${idx}`);
                          if (el) el.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className="px-3.5 py-1.5 bg-[#FAFAF8] hover:bg-blue-50 text-[#171717] hover:text-blue-700 text-xs font-bold rounded-xl border border-slate-200 hover:border-blue-200 transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
                        {item.section}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Structured Full-Text Sections */}
                <div className="space-y-10">
                  {article.full_contents.map((item, idx) => (
                    <section 
                      key={idx} 
                      id={`section-${idx}`}
                      className="p-6 md:p-8 bg-[#FAFAF8] rounded-3xl border border-slate-200/80 shadow-sm scroll-mt-28"
                    >
                      <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-6">
                        <h3 className="text-lg md:text-xl font-black font-sds-content text-[#171717] tracking-tight flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-blue-600"></span>
                          {item.section}
                        </h3>
                        <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 bg-[#FAFAF8] px-2.5 py-1 rounded-lg border border-slate-100">
                          Section {idx + 1}
                        </span>
                      </div>
                      <div 
                        className="font-serif text-base md:text-lg text-[#171717] leading-loose break-words whitespace-pre-line"
                        style={{ fontFamily: "'Merriweather', 'Georgia', serif" }}
                      >
                        {item.text}
                      </div>
                    </section>
                  ))}
                </div>
              </div>
            ) : (
              /* Standard Abstract View */
              <article className="prose prose-slate font-sds-content leading-[1.75] max-w-none mb-10">
                <div className="font-serif text-base md:text-lg text-[#171717] leading-[1.75] font-sds-content break-words" style={{ fontFamily: "'Merriweather', serif" }}>
                  {formatAbstract(article.abstract)}
                </div>
              </article>
            )}

            {/* On-Demand 30-Second AI Breakdown Card */}
            <div className="mb-10 bg-white border border-indigo-200/70 rounded-2xl shadow-2xs overflow-hidden">
              <div className="px-5 py-4 bg-gradient-to-r from-indigo-50/70 via-white to-blue-50/40 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <Sparkles size={16} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-black text-[#171717]">AI Key Takeaways</h3>
                      {breakdown?.cached && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                          Instant Cache
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-medium text-slate-500">
                      TL;DR · Methodology · Key Findings · Limitations
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {!breakdown ? (
                    <button
                      onClick={handleGenerateBreakdown}
                      disabled={breakdownLoading}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#171717] hover:bg-[#262626] disabled:bg-slate-400 text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      {breakdownLoading ? (
                        <>
                          <span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                          <span>Summarizing...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles size={13} />
                          <span>Generate 30-Second Breakdown</span>
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      onClick={() => setBreakdownOpen((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-bold transition-colors cursor-pointer"
                    >
                      {breakdownOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                      <span>{breakdownOpen ? 'Collapse' : 'Expand'}</span>
                    </button>
                  )}
                </div>
              </div>

              {breakdownError && (
                <div className="px-5 py-3 border-t border-rose-100 bg-rose-50/70 flex items-center justify-between gap-3">
                  <p className="text-xs font-medium text-rose-700">{breakdownError}</p>
                  <button
                    onClick={handleGenerateBreakdown}
                    className="text-xs font-bold text-rose-800 underline shrink-0 cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              )}

              {breakdown && breakdownOpen && (
                <div className="p-5 border-t border-slate-100 space-y-4">
                  <div className="p-4 rounded-xl bg-indigo-50/50 border border-indigo-100">
                    <div className="text-[10px] font-black uppercase tracking-widest text-indigo-700 mb-1">TL;DR</div>
                    <p className="text-sm font-medium text-[#171717] leading-relaxed">{breakdown.tldr}</p>
                  </div>

                  <div>
                    <div className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1">Methodology</div>
                    <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">{breakdown.methodology}</p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                    {Array.isArray(breakdown.key_findings) && breakdown.key_findings.length > 0 && (
                      <div className="p-4 rounded-xl bg-emerald-50/40 border border-emerald-100">
                        <div className="text-[10px] font-black uppercase tracking-widest text-emerald-700 mb-2">Key Findings</div>
                        <ul className="space-y-1.5 list-disc list-inside text-xs text-slate-700 leading-relaxed">
                          {breakdown.key_findings.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {Array.isArray(breakdown.limitations) && breakdown.limitations.length > 0 && (
                      <div className="p-4 rounded-xl bg-amber-50/40 border border-amber-100">
                        <div className="text-[10px] font-black uppercase tracking-widest text-amber-700 mb-2">Limitations</div>
                        <ul className="space-y-1.5 list-disc list-inside text-xs text-slate-700 leading-relaxed">
                          {breakdown.limitations.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Multi-Source Provenance Card */}
            {sources.length > 0 && (
              <div className="mb-10 p-5 bg-[#FAFAF8] border border-slate-200/80 rounded-2xl shadow-xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] font-black text-[#171717] uppercase tracking-widest flex items-center gap-2">
                    <Database size={14} className="text-indigo-600" />
                    <span>
                      {sources.length > 1
                        ? `Found Across ${sources.length} Academic Sources`
                        : 'Verified Source Attribution'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {assets.hasPdf && (
                      <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-black uppercase tracking-wider">
                        PDF Available
                      </span>
                    )}
                    {assets.hasFullText && (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black uppercase tracking-wider">
                        Full Text
                      </span>
                    )}
                    {assets.hasFigures && (
                      <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-black uppercase tracking-wider">
                        Figures ({assets.figureCount})
                      </span>
                    )}
                    {assets.hasDataset && (
                      <span className="px-2 py-0.5 rounded-md bg-violet-50 text-violet-700 border border-violet-200 text-[10px] font-black uppercase tracking-wider">
                        Dataset ({assets.datasets.length})
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {sources.map((src, sIdx) => {
                    const suffix = src.key === 'unpaywall' && src.has_pdf ? ' PDF' : (src.has_dataset ? ' Dataset' : '');
                    return isSafeHttpUrl(src.url) ? (
                      <a
                        key={sIdx}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-blue-50 text-[#171717] hover:text-blue-700 border border-slate-200 text-xs font-bold transition-colors shadow-2xs"
                      >
                        <span>{src.name}{suffix}</span>
                        <ArrowUpRight size={12} />
                      </a>
                    ) : (
                      <span
                        key={sIdx}
                        className="inline-flex items-center px-3 py-1.5 rounded-xl bg-white text-slate-600 border border-slate-200 text-xs font-bold"
                      >
                        {src.name}{suffix}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {/* PDF & Full Text Assets Card */}
            {(assets.hasPdf || (assets.fullTextUrl && !(article.full_contents && article.full_contents.length > 0))) && (
              <div className="mb-12 p-6 bg-[#FAFAF8] border border-slate-200/60 rounded-[2rem] shadow-sm space-y-4 animate-fadeIn">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-[1.2rem] bg-rose-500/10 flex items-center justify-center shrink-0 border border-rose-500/20 shadow-sm">
                      <FileText size={24} className="text-rose-500" />
                    </div>
                    <div>
                      <h4 className="text-sm font-black font-sds-content text-[#171717] mb-1 break-words">{article.title}</h4>
                      <p className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">
                        {assets.hasPdf ? 'Open-Access PDF Manuscript' : 'Full-Text Reader Available'}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2.5 shrink-0">
                    {assets.hasPdf && (
                      <a
                        href={assets.pdfUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-6 py-3 bg-[#171717] hover:bg-[#262626] text-white text-xs font-black uppercase tracking-widest rounded-xl transition-all shadow-md shadow-slate-900/15 text-center flex items-center justify-center gap-2 border border-slate-950"
                      >
                        View PDF
                        <ExternalLink size={14} />
                      </a>
                    )}
                    {assets.fullTextUrl && !(article.full_contents && article.full_contents.length > 0) && (
                      <a
                        href={assets.fullTextUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-5 py-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-widest rounded-xl transition-all shadow-sm text-center flex items-center justify-center gap-2"
                      >
                        Open Full Text
                        <ExternalLink size={14} />
                      </a>
                    )}
                  </div>
                </div>
                {assets.pdfSources.length > 1 && (
                  <div className="pt-3 border-t border-slate-200/60 flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider">PDF Mirrors:</span>
                    {assets.pdfSources.map((mirror, mIdx) => (
                      <a
                        key={mIdx}
                        href={mirror.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-200 text-[11px] font-bold transition-colors"
                      >
                        <span>{mirror.label}</span>
                        <ArrowUpRight size={11} />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Linked Datasets & Code */}
            {assets.hasDataset && (
              <div className="mb-12 p-6 bg-violet-50/50 border border-violet-200/70 rounded-2xl space-y-3">
                <h4 className="text-xs font-black font-sds-content text-violet-900 uppercase tracking-widest flex items-center gap-2">
                  <Database size={14} className="text-violet-600" />
                  Linked Datasets & Code ({assets.datasets.length})
                </h4>
                <div className="grid grid-cols-1 gap-2.5">
                  {assets.datasets.map((ds, dIdx) => (
                    <a
                      key={dIdx}
                      href={ds.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-white hover:bg-violet-50 border border-violet-100 transition-colors shadow-2xs"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-black text-[#171717] truncate">{ds.title}</div>
                        <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mt-0.5">
                          {ds.source} · {ds.type}{ds.doi ? ` · DOI: ${ds.doi}` : ''}
                        </div>
                      </div>
                      <ExternalLink size={14} className="text-violet-600 shrink-0" />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Affiliations */}
            {article.affiliations && article.affiliations.length > 0 && (
              <div className="p-6 bg-[#FAFAF8]/50 rounded-2xl border border-slate-100 mb-12">
                <h4 className="text-[10px] font-black font-sds-content text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                  <Globe size={12} className="text-blue-500" /> Affiliations
                </h4>
                <div className="space-y-2">
                  {article.affiliations.map((aff, i) => (
                    <p key={i} className="text-xs font-medium text-slate-500 leading-[1.75] font-sds-content">{aff}</p>
                  ))}
                </div>
              </div>
            )}

            {/* Supporting Data & Figures Gallery */}
            {article.figures && article.figures.length > 0 && (
              <div className="mb-12">
                <h3 className="text-sm font-black font-sds-content text-[#171717] uppercase tracking-widest mb-6 flex items-center gap-2 border-b border-slate-200/60 pb-3">
                  <Activity size={14} className="text-blue-600" /> Supporting Data (Figures & Graphics)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  {article.figures.map((fig, idx) => (
                    <div 
                      key={idx}
                      onClick={() => setSelectedImage(fig)}
                      className="group bg-[#FAFAF8] hover:bg-slate-100/85 rounded-2xl p-4 border border-slate-200/60 cursor-pointer transition-all hover:shadow-md flex flex-col justify-between"
                    >
                      <div className="w-full h-48 bg-[#FAFAF8] rounded-xl overflow-hidden mb-3 border border-slate-100 flex items-center justify-center relative">
                        <FigureLoader 
                          fig={fig} 
                          idx={idx} 
                          pmcid={article.pmcid || article.full_metadata?.pmcid} 
                        />
                        <div className="absolute top-2 right-2 bg-[#171717]/80 backdrop-blur-sm text-white text-[9px] font-black px-2 py-0.5 rounded uppercase tracking-wider">
                          {fig.id || `Fig ${idx + 1}`}
                        </div>
                      </div>
                      <p className="text-xs font-semibold text-[#171717] line-clamp-3 font-sds-content leading-[1.75] font-sds-content px-1">
                        {fig.caption || "No description available."}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

          </div>

          {/* Right Column - Info Sidebar (30%) */}
          <aside className="lg:col-span-3">
            <div className="sticky top-24 bg-[#FAFAF8] rounded-2xl p-6 border border-slate-200/70 shadow-sm space-y-6">

              {/* Paper Impact & Metadata Block */}
              <div className="pb-4 border-b border-slate-200/60 space-y-3">
                <h5 className="text-[10px] font-black font-sds-content text-slate-400 uppercase tracking-widest flex items-center gap-2">
                  <Layers size={12} className="text-indigo-500" /> Paper Impact &amp; Metadata
                </h5>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border ${
                    isOpenAccess
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}>
                    {isOpenAccess ? 'Open Access' : 'Publisher Access'}
                  </span>
                  {displayQuartile && (
                    <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border ${getQuartileBadgeClasses(displayQuartile)}`}>
                      SJR {displayQuartile}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <div className="p-2.5 rounded-xl bg-white border border-slate-100">
                    <div className="text-[9px] font-black uppercase tracking-wider text-slate-400">Citations</div>
                    <div className="text-sm font-black text-[#171717] mt-0.5">
                      {citationCountNum > 0 ? citationCountNum.toLocaleString() : '—'}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-100">
                    <div className="text-[9px] font-black uppercase tracking-wider text-slate-400">Sources</div>
                    <div className="text-sm font-black text-[#171717] mt-0.5">
                      {Math.max(1, sources.length)} Indexed
                    </div>
                  </div>
                </div>
              </div>

              {/* Journal Info */}
              {(displayJournal || displayQuartile) && (
                <div>
                  <h5 className="text-[10px] font-black font-sds-content text-slate-400 uppercase tracking-widest mb-1.5 flex items-center gap-2">
                    <BookOpen size={12} className="text-blue-500" /> Journal / Venue
                  </h5>
                  <div className="flex flex-wrap items-center gap-2">
                    {displayJournal && (
                      <p className="text-sm font-bold text-[#171717] leading-snug break-words overflow-wrap-anywhere">{displayJournal}</p>
                    )}
                    {displayQuartile && (
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider border ${getQuartileBadgeClasses(displayQuartile)}`}>
                        {displayQuartile}
                      </span>
                    )}
                  </div>
                  {(displayVolume || displayIssue || displayPages) && (
                    <p className="text-xs font-medium text-slate-500 mt-1">
                      {[
                        displayVolume ? `Vol. ${displayVolume}` : '',
                        displayIssue ? `Issue ${displayIssue}` : '',
                        displayPages ? (/\bpages\b/i.test(displayPages) ? displayPages : `pp. ${displayPages}`) : ''
                      ].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </div>
              )}

              {/* Date */}
              <div>
                <h5 className="text-[10px] font-black font-sds-content text-slate-400 uppercase tracking-widest mb-1.5 flex items-center gap-2">
                  <Calendar size={12} className="text-blue-500" /> Publication Date
                </h5>
                <p className="text-sm font-bold text-[#171717]">
                  {(article.date && article.date !== 'Unknown') ? article.date : (displayYear || 'Unknown')}
                </p>
              </div>

              {/* Authors */}
              <div>
                <h5 className="text-[10px] font-black font-sds-content text-slate-400 uppercase tracking-widest mb-2 flex items-center gap-2">
                  <Users size={12} className="text-blue-500" /> Authors
                </h5>
                <div className="text-xs font-semibold text-[#171717] leading-[1.75] font-sds-content space-y-1">
                  {(() => {
                    const authorList = article.full_authors && article.full_authors.length > 0 
                      ? article.full_authors 
                      : (article.authors ? article.authors.split(', ') : [])
                    
                    if (!authorList || authorList.length === 0) return <p>Unknown</p>

                    const displayedAuthors = showAllAuthors ? authorList : authorList.slice(0, 3)

                    return (
                      <>
                        {displayedAuthors.map((a, i) => <div key={i} className="break-words overflow-wrap-anywhere">{a}</div>)}
                        {authorList.length > 3 && (
                          <button 
                            onClick={() => setShowAllAuthors(!showAllAuthors)}
                            className="text-[10px] font-black text-blue-600 hover:text-blue-700 uppercase tracking-widest mt-2 flex items-center gap-1 cursor-pointer"
                          >
                            {showAllAuthors ? (
                              <><ChevronUp size={12}/> Show Less</>
                            ) : (
                              <><ChevronDown size={12}/> +{authorList.length - 3} More</>
                            )}
                          </button>
                        )}
                      </>
                    )
                  })()}
                </div>
              </div>

              {/* Mentorship & Contact */}
              <div className="pt-4 border-t border-slate-200/60">
                <h5 className="text-[10px] font-black font-sds-content text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-2">
                  Research Mentorship &amp; Contact
                </h5>
                <div className="space-y-2 relative">
                  <button 
                    disabled={isFreeTier}
                    onClick={() => {
                      if (!isFreeTier) {
                        if (article.corresponding_email) {
                          window.location.href = `mailto:${article.corresponding_email}`
                        } else {
                          const authorQuery = article.full_authors?.[0] || article.authors?.split(',')[0] || ''
                          window.open(`https://google.com/search?q=${encodeURIComponent(authorQuery + ' university email contact')}`, '_blank')
                        }
                      }
                    }}
                    className={`w-full flex items-center justify-center gap-2 py-3 md:py-2.5 rounded-xl text-xs font-bold transition-all ${
                      isFreeTier 
                        ? 'bg-slate-100 text-slate-400 cursor-not-allowed blur-[2px] select-none' 
                        : 'bg-blue-600 hover:bg-blue-700 text-white shadow-sm cursor-pointer'
                    }`}
                  >
                    {isFreeTier ? (
                      <><Lock size={14} /> Contact Professor</>
                    ) : article.corresponding_email ? (
                      <><Mail size={14} /> Contact Professor</>
                    ) : (
                      <><Search size={14} /> Find Professor on Google</>
                    )}
                  </button>
                  <button 
                    disabled={isFreeTier}
                    onClick={() => {
                      if (!isFreeTier && article.author_orcid) {
                        window.open(`https://orcid.org/${article.author_orcid}`, '_blank')
                      }
                    }}
                    className={`w-full flex items-center justify-center gap-2 py-3 md:py-2.5 rounded-xl text-xs font-bold transition-all ${
                      isFreeTier 
                        ? 'bg-slate-100 text-slate-400 cursor-not-allowed blur-[2px] select-none' 
                        : (!article.author_orcid ? 'hidden' : 'bg-[#F3F3EF] hover:bg-[#E5E5DF] text-slate-800 border border-slate-300/40 shadow-sm cursor-pointer')
                    }`}
                  >
                    {isFreeTier ? (
                      <><Lock size={14} /> View Detailed Profile</>
                    ) : (
                      <><Globe size={14} /> View Detailed Profile (ORCID)</>
                    )}
                  </button>
                  
                  {isFreeTier && (
                    <div className="absolute inset-0 z-10 flex items-center justify-center p-2">
                      <button
                        onClick={() => navigate('/pricing')}
                        className="px-3.5 py-2 rounded-xl bg-white/95 hover:bg-blue-50 text-[#171717] hover:text-blue-700 border border-blue-200 shadow-md text-[11px] font-bold text-center leading-snug transition-colors cursor-pointer flex items-center gap-1.5"
                      >
                        <Lock size={12} className="text-blue-600 shrink-0" />
                        <span>Upgrade to Pro to unlock author contact &amp; outreach draft</span>
                      </button>
                    </div>
                  )}
                </div>
                <p className="text-[9px] font-medium text-slate-400 mt-3 text-center px-2">
                  Emails are extracted from publicly available metadata in the original publication.
                </p>
              </div>

              {/* Identifiers */}
              <div className="pt-4 border-t border-slate-200/60 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black text-slate-400 uppercase">{idInfo.label}</span>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-xs font-bold text-[#171717] truncate max-w-[130px]">{idInfo.value}</span>
                    <CopyButton text={idInfo.value} label={idInfo.label} />
                  </div>
                </div>

                {article.pmcid && idInfo.label !== 'PMCID' && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-black text-slate-400 uppercase">PMCID</span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-[#171717]">{article.pmcid}</span>
                      <CopyButton text={article.pmcid} label="PMCID" />
                    </div>
                  </div>
                )}

                {article.arxiv_id && idInfo.label !== 'arXiv' && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-black text-slate-400 uppercase">arXiv</span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-[#171717]">{article.arxiv_id}</span>
                      <CopyButton text={article.arxiv_id} label="arXiv ID" />
                      <a
                        href={`https://arxiv.org/abs/${encodeURIComponent(article.arxiv_id)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-500 hover:text-blue-700"
                        title="Open arXiv"
                      >
                        <ArrowUpRight size={14} />
                      </a>
                    </div>
                  </div>
                )}

                {article.doi && idInfo.label !== 'DOI' && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-black text-slate-400 uppercase">DOI</span>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-bold text-[#171717] truncate max-w-[115px]">{article.doi}</span>
                      <CopyButton text={article.doi} label="DOI" />
                      <a href={`https://doi.org/${encodeURIComponent(article.doi)}`} target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:text-blue-700" title="Open DOI">
                        <ArrowUpRight size={14} />
                      </a>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>
      </main>

      {/* Related & Similar Papers Discovery Grid */}
      <section id="related-research" className="w-full 2xl:px-12 mx-auto px-6 pb-24 scroll-mt-24">
        <div className="pt-14 border-t border-slate-200/60">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-8">
            <h3 className="text-xl font-black font-sds-content text-[#171717] tracking-tight flex items-center gap-3">
              <Activity className="text-blue-600" size={22} />
              Related &amp; Similar Papers
            </h3>
            {related.length > 0 && (
              <span className="text-xs font-semibold text-slate-500">
                {related.length} peer-reviewed discoveries via OpenAlex
              </span>
            )}
          </div>

          {relatedLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3].map((i) => (
                <div key={i} className="bg-white rounded-3xl p-6 border border-slate-100 shadow-sm animate-pulse">
                  <div className="h-4 bg-slate-200 rounded-md w-1/3 mb-4" />
                  <div className="h-5 bg-slate-200 rounded-md w-full mb-2" />
                  <div className="h-5 bg-slate-200 rounded-md w-4/5 mb-6" />
                  <div className="h-3 bg-slate-200 rounded-md w-1/4" />
                </div>
              ))}
            </div>
          ) : related.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {related.map((paper, idx) => {
                const relJournal = getDisplayJournal(paper) || 'Peer-Reviewed Journal';
                const relQuartile = normalizeQuartile(paper);
                const relCitations = Number(paper.citationCount ?? paper.citation_count ?? 0);
                const relYear = paper.year || (String(paper.date || '').match(/\b(19|20)\d{2}\b/)?.[0]) || paper.date || '';
                return (
                  <div
                    key={paper.pmid || idx}
                    onClick={() => navigate(`/paper/${encodeURIComponent(paper.pmid)}`, { state: { article: paper } })}
                    className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs hover:shadow-xl hover:shadow-blue-500/10 hover:border-blue-300 transition-all cursor-pointer group flex flex-col h-full"
                  >
                    <div className="flex items-center justify-between gap-2 mb-3.5">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-black bg-blue-50 text-blue-700 border border-blue-100 uppercase tracking-wider truncate max-w-[200px]">
                        <BookOpen size={10} className="shrink-0" />
                        <span className="truncate">{relJournal}</span>
                      </span>
                      {relQuartile && (
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider border shrink-0 ${getQuartileBadgeClasses(relQuartile)}`}>
                          {relQuartile}
                        </span>
                      )}
                    </div>
                    <h4 className="text-sm font-bold font-sds-content text-[#171717] leading-snug mb-4 group-hover:text-blue-600 transition-colors line-clamp-3">
                      {paper.title}
                    </h4>
                    <div className="mt-auto pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-500">
                        {relYear && (
                          <span className="flex items-center gap-1">
                            <Calendar size={12} className="text-slate-400" /> {relYear}
                          </span>
                        )}
                        {relCitations > 0 && (
                          <span>{relCitations.toLocaleString()} cites</span>
                        )}
                      </div>
                      <ArrowUpRight size={15} className="text-slate-400 group-hover:text-blue-600 transition-colors shrink-0" />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-white rounded-3xl p-8 border border-slate-200/70 text-center text-slate-500 text-sm font-medium flex flex-col items-center justify-center gap-3">
              <Activity size={24} className="text-slate-300" />
              <p>No related OpenAlex papers matched for this record yet.</p>
              {relatedLoaded && (
                <button
                  onClick={handleFetchRelatedFallback}
                  className="px-4 py-2 rounded-xl bg-[#FAFAF8] hover:bg-slate-100 text-[#171717] border border-slate-200 text-xs font-bold transition-colors cursor-pointer"
                >
                  Retry Related Paper Lookup
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Lightbox / Modal for selected figure */}
      {selectedImage && (
        <div 
          className="fixed inset-0 z-[110] overflow-y-auto bg-slate-900/80 backdrop-blur-md p-3 sm:p-6 flex min-h-full items-center justify-center animate-in fade-in duration-200"
          onClick={() => setSelectedImage(null)}
        >
          <div 
            className="relative bg-white rounded-3xl shadow-2xl p-4 sm:p-6 max-w-4xl w-full max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto border border-slate-100 flex flex-col my-auto overscroll-contain"
            onClick={(e) => e.stopPropagation()}
          >
            <button 
              onClick={() => setSelectedImage(null)}
              className="absolute top-4 right-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold p-2 rounded-xl transition-colors z-20 w-8 h-8 flex items-center justify-center cursor-pointer"
              aria-label="Close figure modal"
            >
              ✕
            </button>
            <div className="flex-1 flex items-center justify-center bg-slate-50 rounded-2xl border border-slate-100 p-4 min-h-[250px] max-h-[60vh] overflow-hidden mb-4 mt-6">
              <FigureLoader 
                fig={selectedImage} 
                idx={0} 
                pmcid={article.pmcid || article.full_metadata?.pmcid} 
                isLightbox={true} 
              />
            </div>
            <div className="px-2 flex flex-col gap-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="inline-block bg-blue-50 text-blue-700 text-[10px] font-black px-2.5 py-1 rounded-lg uppercase tracking-wider border border-blue-100">
                  {selectedImage.id || "Figure details"}
                </span>
                {(() => {
                  const pmcid = article.pmcid || article.full_metadata?.pmcid;
                  const pmcidClean = pmcid ? (pmcid.toUpperCase().startsWith("PMC") ? pmcid.toUpperCase() : `PMC${pmcid}`) : "";
                  let figAnchor = "";
                  if (selectedImage.id) {
                    const match = selectedImage.id.match(/\d+/);
                    figAnchor = match ? `#F${match[0]}` : `#${selectedImage.id}`;
                  }
                  const originalFigureUrl = pmcidClean 
                    ? `https://www.ncbi.nlm.nih.gov/pmc/articles/${pmcidClean}/${figAnchor}` 
                    : (selectedImage.url || "");
                  return (
                    <a
                      href={originalFigureUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-100 hover:bg-slate-200 text-[10px] font-black text-[#171717] hover:text-[#171717] rounded-lg border border-slate-200 transition-all shadow-sm"
                    >
                      View Original High-Res Figure ↗
                    </a>
                  );
                })()}
              </div>
              <p className="text-sm font-medium text-[#171717] leading-[1.75] font-sds-content max-h-[150px] overflow-y-auto scrollbar-thin scrollbar-thumb-slate-200">
                {selectedImage.caption || "No description available for this figure."}
              </p>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  )
}

export default PaperDetail
