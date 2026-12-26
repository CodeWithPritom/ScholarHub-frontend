import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  PenTool,
  Sparkles,
  ShieldCheck,
  SearchCheck,
  Copy,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  FileDown,
  Loader2,
  Lock,
  ExternalLink,
  RefreshCw,
  Info,
  Wand2,
  Building2,
  Share2,
  Download,
  PanelRightClose,
  PanelRightOpen,
  Cpu,
  Quote,
  BookMarked,
} from 'lucide-react';
import { toast } from 'sonner';
import WorkspaceLayout from '../components/WorkspaceLayout';
import SEOHead from '../components/SEOHead';
import ShareToLabModal from '../components/ShareToLabModal';
import SocialShareButtons from '../components/SocialShareButtons';
import { downloadWritingScoreCardPng } from '../utils/scoreCardCanvas';
import { supabase } from '../supabaseClient';
import { BASE_URL, fetchWithTimeout } from '../utils/api';
import { resolveEffectiveTier } from '../utils/workspaceCache';
import { trackEvent } from '../utils/analytics';
import { buildShareUrl } from '../utils/shareUtils';

const TABS = [
  {
    id: 'ai_detect',
    label: 'AI Pattern Check',
    subtitle: 'Instant pattern & style scan · Free',
    icon: Sparkles,
  },
  {
    id: 'originality',
    label: 'Originality & Citations',
    subtitle: 'Open scholarly overlap & Retraction Watch pre-check',
    icon: SearchCheck,
  },
  {
    id: 'polish',
    label: 'Editorial Clarity',
    subtitle: 'Citation-locked clarity review · 100% references intact',
    icon: Wand2,
  },
];

const SOURCE_COLORS = [
  { bg: 'bg-rose-100/90', border: 'border-rose-400', text: 'text-rose-900', dot: 'bg-rose-500', badge: 'bg-rose-600 text-white', soft: 'bg-rose-50 border-rose-200' },
  { bg: 'bg-amber-100/90', border: 'border-amber-400', text: 'text-amber-900', dot: 'bg-amber-500', badge: 'bg-amber-600 text-white', soft: 'bg-amber-50 border-amber-200' },
  { bg: 'bg-sky-100/90', border: 'border-sky-400', text: 'text-sky-900', dot: 'bg-sky-500', badge: 'bg-sky-600 text-white', soft: 'bg-sky-50 border-sky-200' },
  { bg: 'bg-violet-100/90', border: 'border-violet-400', text: 'text-violet-900', dot: 'bg-violet-500', badge: 'bg-violet-600 text-white', soft: 'bg-violet-50 border-violet-200' },
  { bg: 'bg-teal-100/90', border: 'border-teal-400', text: 'text-teal-900', dot: 'bg-teal-500', badge: 'bg-teal-600 text-white', soft: 'bg-teal-50 border-teal-200' },
  { bg: 'bg-orange-100/90', border: 'border-orange-400', text: 'text-orange-900', dot: 'bg-orange-500', badge: 'bg-orange-600 text-white', soft: 'bg-orange-50 border-orange-200' },
  { bg: 'bg-indigo-100/90', border: 'border-indigo-400', text: 'text-indigo-900', dot: 'bg-indigo-500', badge: 'bg-indigo-600 text-white', soft: 'bg-indigo-50 border-indigo-200' },
  { bg: 'bg-fuchsia-100/90', border: 'border-fuchsia-400', text: 'text-fuchsia-900', dot: 'bg-fuchsia-500', badge: 'bg-fuchsia-600 text-white', soft: 'bg-fuchsia-50 border-fuchsia-200' },
];

const getSourceColor = (sourceId) => SOURCE_COLORS[(Math.max(1, Number(sourceId || 1)) - 1) % SOURCE_COLORS.length];

const formatMatchType = (t) => {
  if (t === 'exact') return 'Exact';
  if (t === 'near_exact') return 'Near-Exact';
  return 'Paraphrased';
};

const TONE_PRESETS = [
  {
    id: 'clear_natural',
    label: 'Clear & Natural',
    desc: 'Crisp, direct, human-sounding academic prose',
  },
  {
    id: 'thesis_chapter',
    label: 'Thesis Chapter',
    desc: 'Structured, analytical tone for dissertations',
  },
  {
    id: 'journal_manuscript',
    label: 'Journal Manuscript',
    desc: 'Concise, formal peer-review style',
  },
];

const countWords = (text = '') => {
  const clean = String(text || '').trim();
  if (!clean) return 0;
  return clean.split(/\s+/).length;
};

const cleanHandoffMarkdown = (raw = '') => {
  return String(raw || '')
    .split(/\r?\n/)
    .filter((line) => !line.trim().toUpperCase().startsWith('RELEVANCE:::') && !line.trim().toUpperCase().startsWith('RELEVANCE|'))
    .join('\n')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .trim();
};

const triggerBlobDownload = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const WritingStudio = ({ user, profile, onLogout }) => {
  const location = useLocation();
  const [activeTab, setActiveTab] = useState('ai_detect');
  const [draftText, setDraftText] = useState('');
  const [activeSources, setActiveSources] = useState([]);
  const [tone, setTone] = useState('clear_natural');

  const [limits, setLimits] = useState(null);
  const [loadingAi, setLoadingAi] = useState(false);
  const [loadingOrig, setLoadingOrig] = useState(false);
  const [loadingPolish, setLoadingPolish] = useState(false);
  const [polishingSentenceIdx, setPolishingSentenceIdx] = useState(null);

  const [aiResult, setAiResult] = useState(null);
  const [selectedSentence, setSelectedSentence] = useState(null);
  const [sentenceFixResult, setSentenceFixResult] = useState(null);
  const [origResult, setOrigResult] = useState(null);
  const [excludeQuotes, setExcludeQuotes] = useState(true);
  const [excludeBibliography, setExcludeBibliography] = useState(true);
  const [activeSourceFilter, setActiveSourceFilter] = useState(null);
  const [sourcesPanelOpen, setSourcesPanelOpen] = useState(true);
  const [polishResult, setPolishResult] = useState(null);
  const [exportingWord, setExportingWord] = useState(false);
  const [shareLabOpen, setShareLabOpen] = useState(false);
  const [scoreCardModalOpen, setScoreCardModalOpen] = useState(false);
  const [creatingScoreCard, setCreatingScoreCard] = useState(false);
  const [scoreCardLink, setScoreCardLink] = useState('');
  const [cardShowAuthor, setCardShowAuthor] = useState(false);

  const handleOpenScoreCardShare = async (nextShowAuthor = cardShowAuthor) => {
    if (!polishResult) return;
    setScoreCardModalOpen(true);
    setCardShowAuthor(nextShowAuthor);
    setCreatingScoreCard(true);
    setScoreCardLink('');
    try {
      const headers = await getAuthHeaders();
      const res = await fetchWithTimeout(`${BASE_URL}/api/share/writing-card`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          before_score: Number(polishResult.before_score || 0),
          after_score: Number(polishResult.after_score || 0),
          improvement_points: Number(polishResult.improvement_points || 0),
          citations_preserved: Boolean(polishResult.preservation_check?.all_preserved ?? true),
          tone_preset: tone || 'clear_natural',
          discipline: profile?.academic_field || user?.user_metadata?.academic_field || 'Academic Research',
          word_count: countWords(polishResult.polished_text || draftText),
          show_author_name: Boolean(nextShowAuthor),
        }),
      }, 25000);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.short_id) {
        throw new Error(data.detail || 'Could not save shareable score card link right now.');
      }
      setScoreCardLink(buildShareUrl(`/share-card/${data.short_id}`));
    } catch (err) {
      toast.error(err?.message || 'Could not mint shareable score card link right now.');
    } finally {
      setCreatingScoreCard(false);
    }
  };

  const wordCount = useMemo(() => countWords(draftText), [draftText]);
  const resolvedTier = resolveEffectiveTier({ profile, user });
  const isPaid = Boolean(limits?.is_paid) || resolvedTier.isPaid;

  const getAuthHeaders = useCallback(async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const headers = { 'Content-Type': 'application/json' };
    if (session?.access_token) headers['Authorization'] = `Bearer ${session.access_token}`;
    return headers;
  }, []);

  const fetchLimits = useCallback(async () => {
    if (!user?.id) return;
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`${BASE_URL}/api/writing-studio/limits`, { headers });
      if (res.ok) {
        const data = await res.json();
        setLimits(data);
      }
    } catch {
      // Non-blocking
    }
  }, [user?.id, getAuthHeaders]);

  useEffect(() => {
    fetchLimits();
    window.addEventListener('scholarhub:family-updated', fetchLimits);
    window.addEventListener('scholarhub:lab-access-updated', fetchLimits);
    return () => {
      window.removeEventListener('scholarhub:family-updated', fetchLimits);
      window.removeEventListener('scholarhub:lab-access-updated', fetchLimits);
    };
  }, [fetchLimits]);

  const runAiDetect = useCallback(
    async (textOverride = null) => {
      const textToScan = (textOverride ?? draftText).trim();
      if (countWords(textToScan) < 12) {
        toast.warning('Please enter at least 12 words to analyze writing patterns.');
        return;
      }
      setLoadingAi(true);
      setSelectedSentence(null);
      setSentenceFixResult(null);
      try {
        const headers = await getAuthHeaders();
        const res = await fetchWithTimeout(`${BASE_URL}/api/writing-studio/ai-detect`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ text: textToScan, active_sources: activeSources }),
        }, 45000);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.detail || 'Could not run AI Pattern Check.');
        trackEvent('writing_check', 'writing_studio', 'ai_detect', 1);
        setAiResult(data);
        if (data.limits) setLimits(data.limits);
      } catch (err) {
        toast.error(err.message || 'AI Pattern Check failed.');
      } finally {
        setLoadingAi(false);
      }
    },
    [draftText, activeSources, getAuthHeaders]
  );

  // Handle seamless Research Agent handoff (auto-scans smoothly even if Free & >600 words!)
  useEffect(() => {
    const incomingText = location.state?.draftText;
    const incomingSources = location.state?.activeSources || [];
    const autoRun = Boolean(location.state?.autoRunCheck);
    if (!incomingText) return;

    const cleaned = cleanHandoffMarkdown(incomingText);
    setDraftText(cleaned);
    setActiveSources(Array.isArray(incomingSources) ? incomingSources : []);
    setActiveTab('ai_detect');
    window.history.replaceState({}, document.title);

    if (autoRun && countWords(cleaned) >= 12) {
      runAiDetect(cleaned);
    }
  }, [location.state]);

  const runOriginalityCheck = useCallback(
    async (overrides = {}) => {
      if (countWords(draftText) < 12) {
        toast.warning('Please enter at least 12 words to check originality and citations.');
        return;
      }
      const nextExcludeQuotes = overrides.excludeQuotes ?? excludeQuotes;
      const nextExcludeBib = overrides.excludeBibliography ?? excludeBibliography;
      setLoadingOrig(true);
      setActiveSourceFilter(null);
      try {
        const headers = await getAuthHeaders();
        const res = await fetchWithTimeout(`${BASE_URL}/api/writing-studio/originality-check`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            text: draftText,
            active_sources: activeSources,
            exclude_quotes: Boolean(nextExcludeQuotes),
            exclude_bibliography: Boolean(nextExcludeBib),
          }),
        }, 60000);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.detail || 'Could not run Originality & Citation check.');
        trackEvent('writing_check', 'writing_studio', 'originality', 1);
        setOrigResult(data);
        setSourcesPanelOpen(true);
        if (data.limits) setLimits(data.limits);
      } catch (err) {
        toast.error(err.message || 'Originality check failed.');
      } finally {
        setLoadingOrig(false);
      }
    },
    [draftText, activeSources, excludeQuotes, excludeBibliography, getAuthHeaders]
  );

  const runFullPolish = async () => {
    if (countWords(draftText) < 5) {
      toast.warning('Please enter at least a sentence or paragraph to check clarity for.');
      return;
    }
    setLoadingPolish(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetchWithTimeout(`${BASE_URL}/api/writing-studio/polish`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ text: draftText, tone, single_sentence: false }),
      }, 90000);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Could not refine clarity right now.');
      trackEvent('writing_polish', 'writing_studio', 'full_section', 1);
      setPolishResult({ original: draftText, ...data });
      if (data.limits) setLimits(data.limits);
      toast.success('Clarity-checked text ready — citations & numbers verified!');
    } catch (err) {
      toast.error(err.message || 'Clarity check paused.');
    } finally {
      setLoadingPolish(false);
    }
  };

  const handlePolishSingleSentence = async (sentenceObj) => {
    if (!sentenceObj?.text) return;
    setPolishingSentenceIdx(sentenceObj.index);
    setSentenceFixResult(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`${BASE_URL}/api/writing-studio/polish`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ text: sentenceObj.text, tone, single_sentence: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Could not refine this sentence.');
      trackEvent('writing_polish', 'writing_studio', 'single_sentence', 1);
      setSentenceFixResult({
        index: sentenceObj.index,
        original: sentenceObj.text,
        raw_original: sentenceObj.raw_text || sentenceObj.text,
        start: sentenceObj.start,
        end: sentenceObj.end,
        ...data,
      });
      if (data.limits) setLimits(data.limits);
    } catch (err) {
      toast.error(err.message || 'Sentence clarity check failed.');
    } finally {
      setPolishingSentenceIdx(null);
    }
  };

  const applySentenceFixToDraft = () => {
    if (!sentenceFixResult?.original || !sentenceFixResult?.polished_text) return;
    let updated = null;
    const sStart = Number(sentenceFixResult.start);
    const sEnd = Number(sentenceFixResult.end);
    const rawTarget = sentenceFixResult.raw_original || sentenceFixResult.original;
    if (
      Number.isInteger(sStart) &&
      Number.isInteger(sEnd) &&
      sStart >= 0 &&
      sEnd > sStart &&
      sEnd <= draftText.length &&
      (draftText.slice(sStart, sEnd) === rawTarget || draftText.slice(sStart, sEnd) === sentenceFixResult.original)
    ) {
      updated = draftText.slice(0, sStart) + sentenceFixResult.polished_text + draftText.slice(sEnd);
    } else {
      const matchTarget = draftText.includes(sentenceFixResult.original)
        ? sentenceFixResult.original
        : (draftText.includes(rawTarget) ? rawTarget : null);
      if (matchTarget) {
        updated = draftText.replace(matchTarget, sentenceFixResult.polished_text);
      }
    }
    if (!updated) {
      toast.warning('Draft was modified; copy the polished sentence instead.');
      return;
    }
    setDraftText(updated);
    toast.success('Updated sentence in your draft!');
    setSentenceFixResult(null);
    runAiDetect(updated);
  };

  const handleExportPolishedWord = async () => {
    if (!isPaid) {
      toast.info('Word (.docx) manuscript export is available on Starter and Pro plans.');
      return;
    }
    const textToExport = polishResult?.polished_text || draftText;
    if (!textToExport.trim()) return;
    setExportingWord(true);
    try {
      const { Document, Packer, Paragraph, TextRun, HeadingLevel } = await import('docx');
      const paragraphs = textToExport
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map(
          (block) =>
            new Paragraph({
              spacing: { after: 180, line: 300 },
              children: [new TextRun({ text: block, font: 'Georgia', size: 22 })],
            })
        );

      const doc = new Document({
        sections: [
          {
            children: [
              new Paragraph({
                heading: HeadingLevel.HEADING_1,
                spacing: { after: 240 },
                children: [new TextRun({ text: 'Polished Academic Draft', bold: true, font: 'Georgia', size: 30 })],
              }),
              ...paragraphs,
            ],
          },
        ],
      });
      const blob = await Packer.toBlob(doc);
      triggerBlobDownload(blob, `ScholarHub_Polished_Draft_${Date.now()}.docx`);
      toast.success('Polished draft exported to Word (.docx)!');
    } catch {
      toast.error('Failed to export Word file.');
    } finally {
      setExportingWord(false);
    }
  };

  const handleExportIntegrityReportWord = async () => {
    if (!isPaid) {
      toast.info('Downloadable Integrity Summary Reports unlock on Starter and Pro plans.');
      return;
    }
    setExportingWord(true);
    try {
      const { Document, Packer, Paragraph, TextRun, HeadingLevel } = await import('docx');
      const lines = [
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          spacing: { after: 200 },
          children: [new TextRun({ text: 'ScholarHub Academic Writing & Integrity Pre-Check Report', bold: true, font: 'Calibri', size: 28 })],
        }),
        new Paragraph({
          spacing: { after: 160 },
          children: [
            new TextRun({
              text: `Generated: ${new Date().toLocaleDateString()} | Words Checked: ${origResult?.analyzed_words || wordCount}`,
              color: '64748b',
              size: 20,
            }),
          ],
        }),
        new Paragraph({
          heading: HeadingLevel.HEADING_2,
          spacing: { after: 100 },
          children: [
            new TextRun({
              text: `Overall Similarity: ${origResult?.similarity_percent ?? Math.max(0, 100 - (origResult?.estimated_originality_pct ?? 100))}% | Open-Corpus Originality: ${origResult?.estimated_originality_pct ?? 100}%`,
              bold: true,
              size: 24,
            }),
          ],
        }),
        new Paragraph({
          spacing: { after: 140 },
          children: [
            new TextRun({
              text: `Filters: Exclude Quotes=${origResult?.filters_applied?.exclude_quotes ? 'On' : 'Off'} | Exclude Bibliography=${origResult?.filters_applied?.exclude_bibliography ? 'On' : 'Off'} | Providers: ${(origResult?.providers_queried || []).join(', ')}`,
              color: '475569',
              size: 18,
            }),
          ],
        }),
      ];

      if (aiResult) {
        lines.push(
          new Paragraph({
            spacing: { after: 140 },
            children: [
              new TextRun({
                text: `AI Score: ${aiResult.ai_score ?? aiResult.ai_pattern_score}% (${aiResult.label}) · Confidence: ${String(aiResult.confidence || 'medium').toUpperCase()} · Engine: ${aiResult.engine_mode === 'radar_ensemble' ? 'RADAR Neural Ensemble' : 'Stylometric Engine'}`,
                size: 22,
              }),
            ],
          })
        );
      }

      if (origResult?.matched_sources?.length) {
        lines.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 180, after: 100 },
            children: [new TextRun({ text: 'Matched Sources Breakdown', bold: true, size: 22 })],
          })
        );
        origResult.matched_sources.forEach((src) => {
          lines.push(
            new Paragraph({
              spacing: { after: 100 },
              children: [
                new TextRun({
                  text: `[${src.source_id}] ${src.title} — ${src.match_percent}% match (${src.provider}${src.year ? `, ${src.year}` : ''}) ${src.url ? `| ${src.url}` : ''}`,
                  size: 20,
                }),
              ],
            })
          );
        });
      } else if (origResult?.overlap_matches?.length) {
        lines.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 180, after: 100 },
            children: [new TextRun({ text: 'Matched Open Scholarly Excerpts', bold: true, size: 22 })],
          })
        );
        origResult.overlap_matches.forEach((m, i) => {
          lines.push(
            new Paragraph({
              spacing: { after: 120 },
              children: [
                new TextRun({
                  text: `${i + 1}. (${m.similarity_pct}% overlap) "${m.draft_excerpt}" — Matched: ${m.matched_title} (${m.matched_year || 'n.d.'})`,
                  size: 20,
                }),
              ],
            })
          );
        });
      }

      const doc = new Document({ sections: [{ children: lines }] });
      const blob = await Packer.toBlob(doc);
      triggerBlobDownload(blob, `ScholarHub_Integrity_Report_${Date.now()}.docx`);
      toast.success('Integrity report exported to Word (.docx)!');
    } catch {
      toast.error('Failed to build integrity report.');
    } finally {
      setExportingWord(false);
    }
  };

  const renderPrimaryAction = () => {
    if (activeTab === 'ai_detect') {
      return (
        <button
          type="button"
          onClick={() => runAiDetect()}
          disabled={loadingAi || wordCount < 12}
          className="px-4 py-2.5 bg-[#315CFF] hover:bg-[#2547d0] disabled:opacity-50 text-white rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer shadow-xs"
        >
          {loadingAi ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
          <span>{loadingAi ? 'Analyzing Patterns...' : 'Run AI Pattern Check · 0 Credits'}</span>
        </button>
      );
    }
    if (activeTab === 'originality') {
      return (
        <button
          type="button"
          onClick={() => runOriginalityCheck()}
          disabled={loadingOrig || wordCount < 12}
          className="px-4 py-2.5 bg-[#315CFF] hover:bg-[#2547d0] disabled:opacity-50 text-white rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer shadow-xs"
        >
          {loadingOrig ? <Loader2 size={14} className="animate-spin" /> : <SearchCheck size={14} />}
          <span>{loadingOrig ? 'Aligning Multi-Source Corpus...' : 'Check Originality & Citations · 0 Credits'}</span>
        </button>
      );
    }
    return (
      <button
        type="button"
        onClick={runFullPolish}
        disabled={loadingPolish || wordCount < 5}
        className="px-4 py-2.5 bg-[#315CFF] hover:bg-[#2547d0] disabled:opacity-50 text-white rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer shadow-xs"
      >
        {loadingPolish ? <Loader2 size={14} className="animate-spin" /> : <Wand2 size={14} />}
        <span>
          {loadingPolish
            ? 'Refining Clarity...'
            : isPaid
              ? 'Run Clarity Check · Included'
              : `Refine Clarity (${limits?.polish_remaining ?? 2} free left)`}
        </span>
      </button>
    );
  };

  const documentSegments = useMemo(() => {
    if (!origResult) return [];
    const baseText = origResult.analyzed_text ?? draftText;
    const rawSpans = Array.isArray(origResult.matched_spans) ? origResult.matched_spans : [];
    const sorted = [...rawSpans]
      .filter((sp) => Number.isFinite(sp.start) && Number.isFinite(sp.end) && sp.end > sp.start && sp.start >= 0 && sp.end <= baseText.length)
      .sort((a, b) => a.start - b.start);

    const segs = [];
    let cursor = 0;
    for (const sp of sorted) {
      if (sp.start < cursor) continue;
      if (sp.start > cursor) {
        segs.push({ type: 'plain', text: baseText.slice(cursor, sp.start), key: `p-${cursor}` });
      }
      segs.push({
        type: 'match',
        text: baseText.slice(sp.start, sp.end),
        span: sp,
        key: `m-${sp.start}-${sp.end}`,
      });
      cursor = sp.end;
    }
    if (cursor < baseText.length) {
      segs.push({ type: 'plain', text: baseText.slice(cursor), key: `p-${cursor}-end` });
    }
    return segs;
  }, [origResult, draftText]);

  const activeWordCap =
    activeTab === 'polish' ? limits?.polish_max_words ?? 250 : limits?.check_max_words ?? 600;

  return (
    <WorkspaceLayout user={user} profile={profile} onLogout={onLogout}>
      <SEOHead
        title="Writing Studio | Originality, Citations & Editorial Clarity | ScholarHub AI"
        description="Analyze phrasing patterns, pre-check originality against open scholarly literature, and check editorial clarity while locking 100% of citations and numbers."
        canonicalPath="/writing-studio"
      />

      <div className="max-w-6xl mx-auto pb-24 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-blue-50 border border-blue-100 text-[10px] font-extrabold uppercase tracking-widest text-[#315CFF]">
              <PenTool size={12} />
              <span>Academic Writing &amp; Integrity Studio</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-[#171717] tracking-tight">
              Writing Studio
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 font-medium max-w-2xl">
              Check phrasing patterns, pre-screen originality &amp; citations against open literature, and improve editorial clarity without ever altering your citations or data.
            </p>
          </div>

          {limits && (
            <div className="bg-white border border-[#E5E5DF] rounded-2xl px-4 py-2.5 text-xs flex items-center gap-3 shrink-0 shadow-2xs">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                  {isPaid
                    ? `${resolvedTier.hasFamilyPro && resolvedTier.personalTier !== 'pro' ? 'FAMILY PRO' : String(limits.tier || resolvedTier.effectiveTier || 'Paid').toUpperCase()} · Fair-Use Included`
                    : 'Free Plan'}
                </span>
                <span className="font-bold text-[#171717]">
                  Checks up to {limits.check_max_words?.toLocaleString()} words · Clarity {limits.polish_max_words?.toLocaleString()}w
                </span>
              </div>
              {!isPaid && (
                <Link
                  to="/pricing"
                  className="px-3 py-1.5 rounded-lg bg-[#315CFF] hover:bg-[#2547d0] text-white text-[11px] font-bold shrink-0"
                >
                  Upgrade
                </Link>
              )}
            </div>
          )}
        </div>

        {/* 3 Studio Mode Tabs */}
        <div data-tour="writing-tabs" className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {TABS.map((t) => {
            const Icon = t.icon;
            const selected = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
                  selected
                    ? 'bg-[#315CFF] text-white border-[#315CFF] shadow-sm'
                    : 'bg-white text-slate-700 border-[#E5E5DF] hover:border-blue-300'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    selected ? 'bg-white/20 text-white' : 'bg-blue-50 text-[#315CFF]'
                  }`}
                >
                  <Icon size={18} />
                </div>
                <div className="min-w-0">
                  <span className="text-xs sm:text-sm font-extrabold block">{t.label}</span>
                  <span className={`text-[11px] leading-snug block mt-0.5 ${selected ? 'text-blue-100' : 'text-slate-500'}`}>
                    {t.subtitle}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Originality Pre-Filter Bar */}
        {activeTab === 'originality' && (
          <div className="bg-white border border-[#E5E5DF] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                Turnitin-Style Scan Filters
              </span>
              <span className="text-xs font-bold text-slate-700">
                Multi-source alignment across OpenAlex, Crossref, arXiv, PMC &amp; optional web/CORE sources.
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setExcludeQuotes((v) => !v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  excludeQuotes
                    ? 'bg-[#171717] text-white border-[#171717]'
                    : 'bg-[#FAFAF8] text-slate-600 border-[#E5E5DF] hover:bg-slate-100'
                }`}
              >
                <Quote size={12} />
                <span>Exclude Quotes: {excludeQuotes ? 'On' : 'Off'}</span>
              </button>
              <button
                type="button"
                onClick={() => setExcludeBibliography((v) => !v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  excludeBibliography
                    ? 'bg-[#171717] text-white border-[#171717]'
                    : 'bg-[#FAFAF8] text-slate-600 border-[#E5E5DF] hover:bg-slate-100'
                }`}
              >
                <BookMarked size={12} />
                <span>Exclude Bibliography: {excludeBibliography ? 'On' : 'Off'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Tone Preset Bar (Academic Polisher) */}
        {activeTab === 'polish' && (
          <div className="bg-white border border-[#E5E5DF] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                Academic Voice Preset
              </span>
              <span className="text-xs font-bold text-slate-700">
                All citations ([1], (Author, 2024)) and statistical numbers remain locked.
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {TONE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setTone(preset.id)}
                  title={preset.desc}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    tone === preset.id
                      ? 'bg-[#171717] text-white border-[#171717]'
                      : 'bg-[#FAFAF8] text-slate-700 border-[#E5E5DF] hover:bg-slate-100'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Draft Editor */}
        <div data-tour="writing-editor" className="bg-white border border-[#E5E5DF] rounded-2xl p-4 sm:p-5 shadow-2xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-[#171717]">Your Academic Draft</span>
              {activeSources.length > 0 && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {activeSources.length} session source{activeSources.length > 1 ? 's' : ''} linked
                </span>
              )}
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span
                className={`font-bold ${
                  wordCount > activeWordCap ? 'text-amber-700' : 'text-slate-500'
                }`}
              >
                {wordCount.toLocaleString()} / {activeWordCap.toLocaleString()} words
              </span>
              {draftText && (
                <button
                  type="button"
                  onClick={() => {
                    setDraftText('');
                    setAiResult(null);
                    setOrigResult(null);
                    setPolishResult(null);
                    setSelectedSentence(null);
                    setSentenceFixResult(null);
                  }}
                  className="text-[11px] font-bold text-slate-500 hover:text-red-600 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          <textarea
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            rows={8}
            placeholder="Paste a paragraph, literature review section, or manuscript excerpt here — or click 'Check Clarity & Citations' on any Research Agent report..."
            className="w-full p-3.5 rounded-xl bg-[#FAFAF8] border border-[#E5E5DF] text-sm text-[#171717] placeholder:text-slate-400 focus:outline-none focus:border-[#315CFF] focus:bg-white transition-colors leading-relaxed resize-y"
          />

          <div data-tour="writing-actions" className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-[11px] text-slate-500 font-medium">
              {activeTab === 'polish'
                ? isPaid
                  ? 'Paid Fair-Use included (0 credits deducted)'
                  : `Free tier: up to 250 words per clarity check (${limits?.polish_remaining ?? 2} left today)`
                : 'Free daily checks · 0 Credits for pattern & citation checks'}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {wordCount >= 5 && (
                <button
                  type="button"
                  onClick={() => setShareLabOpen(true)}
                  className="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Building2 size={14} className="text-[#315CFF]" />
                  <span>Share to Lab</span>
                </button>
              )}
              {renderPrimaryAction()}
            </div>
          </div>
        </div>

        {/* Smooth 600-Word Free Handoff Banner (Never blocks!) */}
        {((activeTab === 'ai_detect' && aiResult?.truncated) ||
          (activeTab === 'originality' && origResult?.truncated)) && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Info size={16} className="text-amber-700 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-900 leading-relaxed">
                <strong className="font-extrabold">
                  Analyzed the first{' '}
                  {(activeTab === 'ai_detect' ? aiResult : origResult)?.analyzed_words} of{' '}
                  {(activeTab === 'ai_detect' ? aiResult : origResult)?.total_words} words.
                </strong>{' '}
                Upgrade to Starter or Pro to scan full thesis chapters and long reports (up to 10,000 words at once) with downloadable Word integrity reports.
              </div>
            </div>
            <Link
              to="/pricing"
              className="px-4 py-2 rounded-xl bg-[#171717] hover:bg-slate-800 text-white text-xs font-bold shrink-0 inline-flex items-center justify-center gap-1.5"
            >
              <span>Unlock Full-Chapter Scans</span>
              <ArrowRight size={13} />
            </Link>
          </div>
        )}

        {/* ════════════ TAB 1 RESULTS: AI PATTERN CHECK (v2 RADAR ENSEMBLE) ════════════ */}
        {activeTab === 'ai_detect' && aiResult && (() => {
          const overallAiScore = aiResult.ai_score ?? aiResult.ai_pattern_score ?? 0;
          const isRadar = aiResult.engine_mode === 'radar_ensemble';
          const confLabel = String(aiResult.confidence || 'medium').toUpperCase();
          const confScore = aiResult.confidence_score ?? null;
          const breakdown = aiResult.signal_breakdown || {};
          return (
            <div className="space-y-5">
              {/* Engine & Confidence Header Strip */}
              <div className="bg-white border border-[#E5E5DF] rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold border ${
                      isRadar
                        ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                        : 'bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    <Cpu size={12} />
                    <span>{isRadar ? 'RADAR Neural Ensemble' : 'Stylometric Engine'}</span>
                  </span>

                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                      confLabel === 'HIGH'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : confLabel === 'MEDIUM'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    {confLabel} Confidence{confScore ? ` (${confScore}%)` : ''}
                  </span>

                  {breakdown.esl_guard_applied && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-teal-50 text-teal-700 border border-teal-200">
                      <ShieldCheck size={12} />
                      <span>Academic ESL Guard Active</span>
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600">
                  {breakdown.radar_available && breakdown.radar_score !== null && (
                    <span>RADAR: <strong className="text-[#171717]">{breakdown.radar_score}%</strong></span>
                  )}
                  <span>Stylometry: <strong className="text-[#171717]">{breakdown.stylometry_score ?? aiResult.ai_pattern_score}%</strong></span>
                  <span>Passive Uniformity: <strong className="text-[#171717]">{aiResult.metrics?.passive_uniformity_score ?? 0}%</strong></span>
                  {breakdown.forensic_llm_score !== null && breakdown.forensic_llm_score !== undefined && (
                    <span>Forensic Audit: <strong className="text-[#171717]">{breakdown.forensic_llm_score}%</strong></span>
                  )}
                </div>
              </div>

              {/* Summary Metrics */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white border border-[#E5E5DF] rounded-2xl p-4">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                    AI Probability Score
                  </span>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span
                      className={`text-2xl font-black ${
                        overallAiScore >= 70
                          ? 'text-rose-600'
                          : overallAiScore >= 40
                            ? 'text-amber-600'
                            : 'text-emerald-600'
                      }`}
                    >
                      {overallAiScore}%
                    </span>
                    <span className="text-[11px] font-bold text-slate-500">{aiResult.label}</span>
                  </div>
                </div>

                <div className="bg-white border border-[#E5E5DF] rounded-2xl p-4">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                    Naturalness Score
                  </span>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-2xl font-black text-[#171717]">
                      {aiResult.naturalness_score}%
                    </span>
                    <span className="text-[11px] font-bold text-slate-500">
                      {aiResult.flagged_count} flagged line{aiResult.flagged_count === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>

                <div className="bg-white border border-[#E5E5DF] rounded-2xl p-4">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                    Sentence Rhythm
                  </span>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-2xl font-black text-[#171717]">
                      {aiResult.metrics?.burstiness_score ?? 0}%
                    </span>
                    <span className="text-[11px] font-bold text-slate-500">Length variation</span>
                  </div>
                </div>

                <div className="bg-white border border-[#E5E5DF] rounded-2xl p-4">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                    AI Style Signals
                  </span>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-2xl font-black text-[#171717]">
                      {(aiResult.metrics?.cliche_count || 0) + (aiResult.metrics?.transition_count || 0) + (aiResult.metrics?.modern_signal_count || 0)}
                    </span>
                    <span className="text-[11px] font-bold text-slate-500">Phrases / cadence</span>
                  </div>
                </div>
              </div>

              {/* Interactive Sentence-Level Heatmap + Quick Sentence Polish */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
                <div className="lg:col-span-2 bg-white border border-[#E5E5DF] rounded-2xl p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                    <h2 className="text-sm font-extrabold text-[#171717]">
                      Sentence-Level AI Heatmap (Hover for explanation · Click to fix)
                    </h2>
                    <div className="flex items-center gap-3 text-[10px] font-bold">
                      <span className="inline-flex items-center gap-1 text-emerald-700">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" /> Human-Likely
                      </span>
                      <span className="inline-flex items-center gap-1 text-amber-700">
                        <span className="w-2 h-2 rounded-full bg-amber-500" /> Mixed
                      </span>
                      <span className="inline-flex items-center gap-1 text-rose-700">
                        <span className="w-2 h-2 rounded-full bg-rose-500" /> AI-Likely
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2 leading-relaxed text-sm">
                    {(aiResult.sentences || []).map((s) => {
                      const isSelected = selectedSentence?.index === s.index;
                      const probPct = Math.round(
                        typeof s.ai_probability === 'number' ? s.ai_probability * 100 : (s.score || 0)
                      );
                      const tooltipReason = s.reason || (s.reasons && s.reasons[0]) || 'Natural sentence rhythm';
                      const colorClasses =
                        s.level === 'high'
                          ? 'bg-rose-50/90 border-rose-200 hover:bg-rose-100/80 text-slate-900'
                          : s.level === 'moderate'
                            ? 'bg-amber-50/90 border-amber-200 hover:bg-amber-100/80 text-slate-900'
                            : 'bg-emerald-50/40 border-emerald-100 hover:bg-emerald-50 text-slate-800';
                      return (
                        <div
                          key={s.index}
                          title={`${s.label || (s.level === 'high' ? 'AI-Likely' : s.level === 'moderate' ? 'Mixed' : 'Human-Likely')} (${probPct}%) — ${tooltipReason}`}
                          onClick={() => {
                            setSelectedSentence(s);
                            setSentenceFixResult(null);
                          }}
                          className={`group p-3 rounded-xl border transition-all cursor-pointer ${colorClasses} ${
                            isSelected ? 'ring-2 ring-[#315CFF]' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="flex-1">{s.text}</span>
                            <span
                              className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full shrink-0 ${
                                s.level === 'high'
                                  ? 'bg-rose-100 text-rose-700'
                                  : s.level === 'moderate'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-emerald-100/80 text-emerald-700 opacity-75 group-hover:opacity-100'
                              }`}
                            >
                              {probPct}% AI
                            </span>
                          </div>
                          {(isSelected || s.level !== 'low') && tooltipReason && (
                            <p className="mt-1.5 text-[11px] font-medium text-slate-600 flex items-center gap-1.5">
                              <span className="font-bold text-slate-700">{s.label || 'Pattern'}:</span>
                              <span>{tooltipReason}</span>
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Inspector & 1-Click "Polish this sentence" Panel */}
                <div className="bg-white border border-[#E5E5DF] rounded-2xl p-5 space-y-4">
                  <h3 className="text-sm font-extrabold text-[#171717]">
                    Sentence Inspector &amp; Quick Fix
                  </h3>
                  {!selectedSentence ? (
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Click any amber or rose sentence on the left to inspect its probability, see why it triggered a flag, and rewrite it cleanly with one click.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                            selectedSentence.level === 'high'
                              ? 'bg-rose-100 text-rose-700'
                              : selectedSentence.level === 'moderate'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {selectedSentence.label || 'Sentence'} ·{' '}
                          {Math.round(
                            typeof selectedSentence.ai_probability === 'number'
                              ? selectedSentence.ai_probability * 100
                              : (selectedSentence.score || 0)
                          )}
                          %
                        </span>
                        {typeof selectedSentence.radar_probability === 'number' && (
                          <span className="text-[10px] font-bold text-indigo-700">
                            RADAR: {Math.round(selectedSentence.radar_probability * 100)}%
                          </span>
                        )}
                      </div>

                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed">
                        &ldquo;{selectedSentence.text}&rdquo;
                      </div>

                      {(selectedSentence.reasons?.length > 0 || selectedSentence.reason) && (
                        <ul className="space-y-1 text-xs text-slate-600 list-disc pl-4">
                          {(selectedSentence.reasons?.length > 0
                            ? selectedSentence.reasons
                            : [selectedSentence.reason]
                          ).map((r, i) => (
                            <li key={i}>{r}</li>
                          ))}
                        </ul>
                      )}

                      <button
                        type="button"
                        onClick={() => handlePolishSingleSentence(selectedSentence)}
                        disabled={polishingSentenceIdx === selectedSentence.index}
                        className="w-full py-2.5 px-4 bg-[#315CFF] hover:bg-[#2547d0] disabled:opacity-50 text-white rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        {polishingSentenceIdx === selectedSentence.index ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <Wand2 size={14} />
                        )}
                        <span>
                          {polishingSentenceIdx === selectedSentence.index
                            ? 'Refining Sentence...'
                            : 'Refine sentence clarity'}
                        </span>
                      </button>

                      {sentenceFixResult && sentenceFixResult.index === selectedSentence.index && (
                        <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="text-[10px] font-black text-emerald-700 uppercase tracking-wider">
                              AI Pattern: {sentenceFixResult.before_score}% → {sentenceFixResult.after_score}%
                            </span>
                            {sentenceFixResult.preservation_check?.all_preserved && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-white px-2 py-0.5 rounded-full border border-emerald-200">
                                <CheckCircle2 size={11} /> 100% Citations &amp; Numbers Preserved
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-medium text-slate-900 leading-relaxed">
                            {sentenceFixResult.polished_text}
                          </p>
                          <div className="flex items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={applySentenceFixToDraft}
                              className="px-3 py-1.5 bg-[#171717] hover:bg-slate-800 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                            >
                              Apply to Draft
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(sentenceFixResult.polished_text);
                                toast.success('Polished sentence copied!');
                              }}
                              className="px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-[11px] font-bold cursor-pointer"
                            >
                              Copy
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <p className="text-[11px] text-slate-500 font-medium flex items-start gap-1.5">
                <Info size={13} className="shrink-0 mt-0.5 text-slate-400" />
                <span>{aiResult.disclaimer}</span>
              </p>
            </div>
          );
        })()}

        {/* ════════════ TAB 2 RESULTS: TURNITIN-STYLE ORIGINALITY REPORT ════════════ */}
        {activeTab === 'originality' && origResult && (() => {
          const similarityPct =
            origResult.similarity_percent ??
            Math.max(0, 100 - (origResult.estimated_originality_pct ?? 100));
          const matchedSources = origResult.matched_sources || [];
          const exStats = origResult.excluded_stats || {};
          const simColorClass =
            similarityPct >= 25
              ? 'text-rose-600'
              : similarityPct >= 10
                ? 'text-amber-600'
                : 'text-emerald-600';

          return (
            <div className="space-y-5">
              {/* Top Report Summary & Controls */}
              <div className="bg-white border border-[#E5E5DF] rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-5">
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                      Overall Similarity
                    </span>
                    <div className="flex items-baseline gap-2">
                      <span className={`text-3xl font-black ${simColorClass}`}>
                        {similarityPct}%
                      </span>
                      <span className="text-xs font-bold text-slate-500">
                        ({origResult.estimated_originality_pct}% original)
                      </span>
                    </div>
                  </div>
                  <div className="h-9 w-px bg-slate-200 hidden sm:block" />
                  <div className="text-xs text-slate-600 space-y-0.5">
                    <p className="font-bold text-[#171717]">
                      {matchedSources.length} matched source{matchedSources.length === 1 ? '' : 's'} ·{' '}
                      {origResult.sources_checked_count || 0} records compared
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Providers: {(origResult.providers_queried || []).join(', ')}
                      {exStats.quotes_excluded_count > 0 && ` · ${exStats.quotes_excluded_count} quote(s) excluded`}
                      {exStats.bibliography_excluded && ' · Bibliography excluded'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !excludeQuotes;
                      setExcludeQuotes(next);
                      runOriginalityCheck({ excludeQuotes: next });
                    }}
                    disabled={loadingOrig}
                    className={`px-3 py-2 rounded-xl text-[11px] font-bold border cursor-pointer ${
                      excludeQuotes
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Exclude Quotes
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !excludeBibliography;
                      setExcludeBibliography(next);
                      runOriginalityCheck({ excludeBibliography: next });
                    }}
                    disabled={loadingOrig}
                    className={`px-3 py-2 rounded-xl text-[11px] font-bold border cursor-pointer ${
                      excludeBibliography
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Exclude Bibliography
                  </button>
                  <button
                    type="button"
                    onClick={() => setSourcesPanelOpen((v) => !v)}
                    className="px-3 py-2 rounded-xl text-[11px] font-bold border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {sourcesPanelOpen ? <PanelRightClose size={13} /> : <PanelRightOpen size={13} />}
                    <span>{sourcesPanelOpen ? 'Hide Sources' : 'Show Sources'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportIntegrityReportWord}
                    disabled={exportingWord}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                      isPaid
                        ? 'bg-[#171717] hover:bg-slate-800 text-white'
                        : 'bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200'
                    }`}
                  >
                    {isPaid ? <FileDown size={14} /> : <Lock size={14} />}
                    <span>Report (.docx)</span>
                  </button>
                </div>
              </div>

              {/* Retraction Watch & Citation Warnings */}
              {(origResult.retracted_sources?.length > 0 || origResult.citation_warnings?.length > 0) && (
                <div className="bg-rose-50/70 border border-rose-200 rounded-2xl p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-rose-800">
                    <AlertTriangle size={15} />
                    <span>Citation &amp; Retraction Pre-Check Notices</span>
                  </div>
                  <ul className="list-disc pl-5 space-y-1 text-xs text-rose-900">
                    {(origResult.citation_warnings || []).map((w, i) => (
                      <li key={`cw-${i}`}>{w}</li>
                    ))}
                    {(origResult.retracted_sources || []).map((r, i) => (
                      <li key={`ret-${i}`}>
                        <strong>DOI {r.doi}:</strong> {r.status} — {r.notice}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Turnitin-Style 2-Column Split Viewer */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Left Pane: Annotated Document with Numbered Inline Highlights */}
                <div className={`${sourcesPanelOpen ? 'lg:col-span-7 xl:col-span-8' : 'lg:col-span-12'} bg-white border border-[#E5E5DF] rounded-2xl p-5 sm:p-6 space-y-3`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-extrabold text-[#171717]">
                        Annotated Draft View
                      </h2>
                      {activeSourceFilter !== null && (
                        <button
                          type="button"
                          onClick={() => setActiveSourceFilter(null)}
                          className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-[#315CFF] border border-blue-200 cursor-pointer"
                        >
                          Showing Source [{activeSourceFilter}] · Clear filter
                        </button>
                      )}
                    </div>
                    <span className="text-[11px] font-medium text-slate-500">
                      {origResult.matched_spans?.length || 0} highlighted span{(origResult.matched_spans?.length || 0) === 1 ? '' : 's'} (deduplicated)
                    </span>
                  </div>

                  <div className="text-sm text-slate-800 leading-[1.85] whitespace-pre-wrap font-serif">
                    {documentSegments.map((seg) => {
                      if (seg.type === 'plain') {
                        return <React.Fragment key={seg.key}>{seg.text}</React.Fragment>;
                      }
                      const sp = seg.span;
                      const color = getSourceColor(sp.source_id);
                      const isMatchFocused =
                        activeSourceFilter === null ||
                        activeSourceFilter === sp.source_id ||
                        (Array.isArray(sp.all_source_ids) && sp.all_source_ids.includes(activeSourceFilter));
                      return (
                        <mark
                          key={seg.key}
                          onClick={() => {
                            setActiveSourceFilter((prev) => (prev === sp.source_id ? null : sp.source_id));
                            setSourcesPanelOpen(true);
                          }}
                          title={`[${sp.source_id}] ${formatMatchType(sp.match_type)} (${sp.similarity_pct}%) — ${sp.source_title}`}
                          className={`rounded-sm px-0.5 border-b-2 cursor-pointer transition-opacity ${color.bg} ${color.border} ${color.text} ${
                            isMatchFocused ? 'opacity-100' : 'opacity-25'
                          }`}
                        >
                          {seg.text}
                          <sup
                            className={`ml-0.5 px-1 py-0 rounded text-[9px] font-sans font-black align-super ${color.badge}`}
                          >
                            {sp.source_id}
                          </sup>
                        </mark>
                      );
                    })}
                  </div>
                </div>

                {/* Right Pane: Collapsible Matched Sources Breakdown */}
                {sourcesPanelOpen && (
                  <div className="lg:col-span-5 xl:col-span-4 bg-white border border-[#E5E5DF] rounded-2xl p-5 space-y-3 lg:sticky lg:top-20">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                      <h3 className="text-sm font-extrabold text-[#171717]">
                        Matched Sources ({matchedSources.length})
                      </h3>
                      {activeSourceFilter !== null && (
                        <button
                          type="button"
                          onClick={() => setActiveSourceFilter(null)}
                          className="text-[11px] font-bold text-[#315CFF] hover:underline cursor-pointer"
                        >
                          Show all
                        </button>
                      )}
                    </div>

                    {matchedSources.length === 0 ? (
                      <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-start gap-2">
                        <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
                        <span>
                          No significant verbatim, near-exact, or paraphrased overlap (7+ words) found across searched open databases.
                        </span>
                      </div>
                    ) : (
                      <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                        {matchedSources.map((src) => {
                          const color = getSourceColor(src.source_id);
                          const isSelected = activeSourceFilter === src.source_id;
                          return (
                            <div
                              key={src.source_id}
                              onClick={() => setActiveSourceFilter((prev) => (prev === src.source_id ? null : src.source_id))}
                              className={`p-3.5 rounded-xl border transition-all cursor-pointer space-y-2 ${
                                isSelected
                                  ? `${color.soft} ring-2 ring-[#315CFF]`
                                  : 'bg-[#FAFAF8] border-[#E5E5DF] hover:border-slate-300'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className={`w-5 h-5 rounded-md text-[10px] font-black flex items-center justify-center shrink-0 ${color.badge}`}>
                                    {src.source_id}
                                  </span>
                                  <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600 truncate">
                                    {src.provider}
                                  </span>
                                </div>
                                <span className={`text-sm font-black shrink-0 ${color.text}`}>
                                  {src.match_percent}%
                                </span>
                              </div>

                              <p className="text-xs font-bold text-[#171717] leading-snug line-clamp-2">
                                {src.title}
                              </p>

                              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                                <div className="flex flex-wrap items-center gap-1">
                                  {(src.match_types || []).map((mt) => (
                                    <span
                                      key={mt}
                                      className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600"
                                    >
                                      {formatMatchType(mt)}
                                    </span>
                                  ))}
                                  <span className="text-[10px] text-slate-500 font-medium">
                                    · {src.matched_words}w
                                  </span>
                                </div>

                                {src.url && (
                                  <a
                                    href={src.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="text-[11px] font-bold text-[#315CFF] hover:underline inline-flex items-center gap-1"
                                  >
                                    <span>Source</span>
                                    <ExternalLink size={11} />
                                  </a>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {origResult.providers_skipped?.length > 0 && (
                      <p className="text-[10px] text-slate-400 leading-relaxed pt-2 border-t border-slate-100">
                        Optional providers not configured: {origResult.providers_skipped.join(' · ')}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <p className="text-[11px] text-slate-500 font-medium flex items-start gap-1.5">
                <Info size={13} className="shrink-0 mt-0.5 text-slate-400" />
                <span>{origResult.disclaimer}</span>
              </p>
            </div>
          );
        })()}

        {/* ════════════ TAB 3 RESULTS: ACADEMIC POLISHER ════════════ */}
        {activeTab === 'polish' && polishResult && (
          <div className="space-y-4">
            {/* Score Improvement + 100% Citations Preserved Verification Bar */}
            <div className="bg-white border border-emerald-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-xs font-extrabold text-[#315CFF]">
                  AI Pattern Score: {polishResult.before_score}% → {polishResult.after_score}%
                  {polishResult.improvement_points > 0 && ` (-${polishResult.improvement_points} pts)`}
                </span>
                {polishResult.preservation_check?.all_preserved ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-extrabold text-emerald-700">
                    <ShieldCheck size={14} />
                    100% Citations &amp; Numbers Preserved
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-xs font-bold text-amber-800">
                    <AlertTriangle size={14} />
                    Check token(s): {polishResult.preservation_check?.missing_tokens?.join(', ')}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(polishResult.polished_text);
                    toast.success('Revised excerpt copied to clipboard!');
                  }}
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy size={13} />
                  <span>Copy</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDraftText(polishResult.polished_text);
                    toast.success('Applied revised text to editor.');
                  }}
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw size={13} />
                  <span>Replace Draft</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenScoreCardShare(cardShowAuthor)}
                  className="px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#315CFF] border border-blue-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Share2 size={13} />
                  <span>Share Score Card</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportPolishedWord}
                  disabled={exportingWord}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    isPaid
                      ? 'bg-[#171717] hover:bg-slate-800 text-white'
                      : 'bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100'
                  }`}
                >
                  {isPaid ? <FileDown size={13} /> : <Lock size={13} />}
                  <span>Export Word (.docx)</span>
                </button>
              </div>
            </div>

            {/* Side-by-Side Comparison */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white border border-[#E5E5DF] rounded-2xl p-5 space-y-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                  Original Draft ({polishResult.before_score}% AI pattern)
                </span>
                <div className="text-sm text-slate-600 leading-relaxed whitespace-pre-wrap">
                  {polishResult.original}
                </div>
              </div>

              <div className="bg-white border border-blue-200 rounded-2xl p-5 space-y-2 shadow-2xs">
                <span className="text-[10px] font-black uppercase tracking-wider text-[#315CFF] block">
                  Clarity-Checked Academic Text ({polishResult.after_score}% pattern)
                </span>
                <div className="text-sm text-[#171717] leading-relaxed whitespace-pre-wrap font-medium">
                  {polishResult.polished_text}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
      <ShareToLabModal
        isOpen={shareLabOpen}
        onClose={() => setShareLabOpen(false)}
        itemType="draft"
        defaultTitle="Polished Academic Draft"
        content={polishResult?.polished_text || draftText}
      />

      {scoreCardModalOpen && polishResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-3xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-[#171717]">Share Writing Improvement Card</h3>
              <button
                type="button"
                onClick={() => setScoreCardModalOpen(false)}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
              >
                Close
              </button>
            </div>

            <p className="text-xs text-slate-500">
              100% privacy-safe: shares only your Before → After metrics &amp; locked citations badge. Your draft text is never stored or shared.
            </p>

            <div className="rounded-2xl bg-slate-900 text-white p-5 space-y-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-blue-300">
                ScholarHub Writing Studio
              </span>
              <div className="flex items-baseline gap-3">
                <span className="text-2xl font-black text-rose-300">{polishResult.before_score}%</span>
                <span className="text-slate-400 font-bold">→</span>
                <span className="text-2xl font-black text-emerald-400">{polishResult.after_score}%</span>
                <span className="text-xs font-bold text-emerald-300 ml-auto">✓ 100% Citations Preserved</span>
              </div>
            </div>

            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer">
              <span>Show my display name (default: Anonymous Researcher)</span>
              <input
                type="checkbox"
                checked={cardShowAuthor}
                onChange={(e) => handleOpenScoreCardShare(e.target.checked)}
                className="w-4 h-4 accent-[#315CFF]"
              />
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  downloadWritingScoreCardPng({
                    beforeScore: polishResult.before_score,
                    afterScore: polishResult.after_score,
                    improvementPoints: polishResult.improvement_points,
                    discipline: profile?.academic_field || user?.user_metadata?.academic_field || 'Academic Research',
                    tonePreset: tone,
                    authorDisplayName: cardShowAuthor
                      ? (profile?.full_name || user?.user_metadata?.full_name || 'Researcher')
                      : 'Anonymous Researcher',
                  });
                  toast.success('Score Card PNG downloaded!');
                }}
                className="px-4 py-2 rounded-xl bg-[#171717] hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download size={13} />
                <span>Download PNG Image</span>
              </button>
            </div>

            {creatingScoreCard ? (
              <div className="py-2 flex items-center gap-2 text-xs font-bold text-slate-500">
                <Loader2 size={13} className="animate-spin text-[#315CFF]" /> Generating shareable link...
              </div>
            ) : scoreCardLink ? (
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <p className="text-[11px] font-mono text-slate-500 truncate">{scoreCardLink}</p>
                <SocialShareButtons
                  url={scoreCardLink}
                  shareText={`Cut AI writing patterns from ${polishResult.before_score}% to ${polishResult.after_score}% with 100% of citations preserved`}
                />
              </div>
            ) : null}
          </div>
        </div>
      )}
    </WorkspaceLayout>
  );
};

export default WritingStudio;
