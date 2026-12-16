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
    label: 'Academic Polisher',
    subtitle: 'Natural scholarly voice · 100% citations locked',
    icon: Wand2,
  },
];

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

  const runOriginalityCheck = async () => {
    if (countWords(draftText) < 12) {
      toast.warning('Please enter at least 12 words to check originality and citations.');
      return;
    }
    setLoadingOrig(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetchWithTimeout(`${BASE_URL}/api/writing-studio/originality-check`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ text: draftText, active_sources: activeSources }),
      }, 60000);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Could not run Originality & Citation check.');
      trackEvent('writing_check', 'writing_studio', 'originality', 1);
      setOrigResult(data);
      if (data.limits) setLimits(data.limits);
    } catch (err) {
      toast.error(err.message || 'Originality check failed.');
    } finally {
      setLoadingOrig(false);
    }
  };

  const runFullPolish = async () => {
    if (countWords(draftText) < 5) {
      toast.warning('Please enter at least a sentence or paragraph to polish.');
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
      if (!res.ok) throw new Error(data.detail || 'Could not polish writing right now.');
      trackEvent('writing_polish', 'writing_studio', 'full_section', 1);
      setPolishResult({ original: draftText, ...data });
      if (data.limits) setLimits(data.limits);
      toast.success('Polished draft ready — citations & numbers checked!');
    } catch (err) {
      toast.error(err.message || 'Polishing paused.');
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
      if (!res.ok) throw new Error(data.detail || 'Could not polish this sentence.');
      trackEvent('writing_polish', 'writing_studio', 'single_sentence', 1);
      setSentenceFixResult({
        index: sentenceObj.index,
        original: sentenceObj.text,
        raw_original: sentenceObj.raw_text || sentenceObj.text,
        ...data,
      });
      if (data.limits) setLimits(data.limits);
    } catch (err) {
      toast.error(err.message || 'Sentence polish failed.');
    } finally {
      setPolishingSentenceIdx(null);
    }
  };

  const applySentenceFixToDraft = () => {
    if (!sentenceFixResult?.original || !sentenceFixResult?.polished_text) return;
    const rawTarget = sentenceFixResult.raw_original || sentenceFixResult.original;
    const matchTarget = draftText.includes(sentenceFixResult.original)
      ? sentenceFixResult.original
      : (draftText.includes(rawTarget) ? rawTarget : null);
    if (!matchTarget) {
      toast.warning('Draft was modified; copy the polished sentence instead.');
      return;
    }
    const updated = draftText.replace(matchTarget, sentenceFixResult.polished_text);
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
          spacing: { after: 120 },
          children: [new TextRun({ text: `Estimated Open-Corpus Originality: ${origResult?.estimated_originality_pct ?? 100}%`, bold: true, size: 24 })],
        }),
      ];

      if (aiResult) {
        lines.push(
          new Paragraph({
            spacing: { after: 140 },
            children: [
              new TextRun({
                text: `AI Pattern Score: ${aiResult.ai_pattern_score}% (${aiResult.label}) · Naturalness: ${aiResult.naturalness_score}%`,
                size: 22,
              }),
            ],
          })
        );
      }

      if (origResult?.overlap_matches?.length) {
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
          onClick={runOriginalityCheck}
          disabled={loadingOrig || wordCount < 12}
          className="px-4 py-2.5 bg-[#315CFF] hover:bg-[#2547d0] disabled:opacity-50 text-white rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer shadow-xs"
        >
          {loadingOrig ? <Loader2 size={14} className="animate-spin" /> : <SearchCheck size={14} />}
          <span>{loadingOrig ? 'Scanning Open Papers...' : 'Check Originality & Citations · 0 Credits'}</span>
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
            ? 'Polishing Prose...'
            : isPaid
              ? 'Polish Academic Text · Included'
              : `Polish Paragraph (${limits?.polish_remaining ?? 2} free left)`}
        </span>
      </button>
    );
  };

  const activeWordCap =
    activeTab === 'polish' ? limits?.polish_max_words ?? 250 : limits?.check_max_words ?? 600;

  return (
    <WorkspaceLayout user={user} profile={profile} onLogout={onLogout}>
      <SEOHead
        title="Writing Studio | Academic Integrity & Natural Polish | ScholarHub AI"
        description="Analyze AI writing patterns, pre-check originality against open scholarly literature, and polish academic prose while locking 100% of citations and numbers."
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
              Check AI phrasing patterns, pre-screen originality &amp; citations against open literature, and polish stiff prose without ever altering your citations or data.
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
                  Checks up to {limits.check_max_words?.toLocaleString()} words · Polish {limits.polish_max_words?.toLocaleString()}w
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
            placeholder="Paste a paragraph, literature review section, or manuscript excerpt here — or click 'Check & Polish Writing' on any Research Agent report..."
            className="w-full p-3.5 rounded-xl bg-[#FAFAF8] border border-[#E5E5DF] text-sm text-[#171717] placeholder:text-slate-400 focus:outline-none focus:border-[#315CFF] focus:bg-white transition-colors leading-relaxed resize-y"
          />

          <div data-tour="writing-actions" className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-[11px] text-slate-500 font-medium">
              {activeTab === 'polish'
                ? isPaid
                  ? 'Paid Fair-Use included (0 credits deducted)'
                  : `Free tier: up to 250 words per paragraph polish (${limits?.polish_remaining ?? 2} left today)`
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

        {/* ════════════ TAB 1 RESULTS: AI PATTERN CHECK ════════════ */}
        {activeTab === 'ai_detect' && aiResult && (
          <div className="space-y-5">
            {/* Summary Metrics */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white border border-[#E5E5DF] rounded-2xl p-4">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                  AI Pattern Score
                </span>
                <div className="flex items-baseline gap-2 mt-1">
                  <span
                    className={`text-2xl font-black ${
                      aiResult.ai_pattern_score >= 70
                        ? 'text-rose-600'
                        : aiResult.ai_pattern_score >= 40
                          ? 'text-amber-600'
                          : 'text-emerald-600'
                    }`}
                  >
                    {aiResult.ai_pattern_score}%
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

            {/* Interactive Highlighted Sentences + Quick Sentence Polish */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
              <div className="lg:col-span-2 bg-white border border-[#E5E5DF] rounded-2xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                  <h2 className="text-sm font-extrabold text-[#171717]">
                    Sentence-by-Sentence Highlight (Click any flagged sentence to fix)
                  </h2>
                  <div className="flex items-center gap-3 text-[10px] font-bold">
                    <span className="inline-flex items-center gap-1 text-emerald-700">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" /> Natural
                    </span>
                    <span className="inline-flex items-center gap-1 text-amber-700">
                      <span className="w-2 h-2 rounded-full bg-amber-500" /> Moderate
                    </span>
                    <span className="inline-flex items-center gap-1 text-rose-700">
                      <span className="w-2 h-2 rounded-full bg-rose-500" /> High AI Pattern
                    </span>
                  </div>
                </div>

                <div className="space-y-2 leading-relaxed text-sm">
                  {(aiResult.sentences || []).map((s) => {
                    const isSelected = selectedSentence?.index === s.index;
                    const colorClasses =
                      s.level === 'high'
                        ? 'bg-rose-50/90 border-rose-200 hover:bg-rose-100/80 text-slate-900'
                        : s.level === 'moderate'
                          ? 'bg-amber-50/90 border-amber-200 hover:bg-amber-100/80 text-slate-900'
                          : 'bg-emerald-50/40 border-emerald-100 hover:bg-emerald-50 text-slate-800';
                    return (
                      <div
                        key={s.index}
                        onClick={() => {
                          setSelectedSentence(s);
                          setSentenceFixResult(null);
                        }}
                        className={`p-3 rounded-xl border transition-all cursor-pointer ${colorClasses} ${
                          isSelected ? 'ring-2 ring-[#315CFF]' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="flex-1">{s.text}</span>
                          {s.level !== 'low' && (
                            <span
                              className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full shrink-0 ${
                                s.level === 'high'
                                  ? 'bg-rose-100 text-rose-700'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {s.score}% AI
                            </span>
                          )}
                        </div>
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
                    Click any amber or rose sentence on the left to see why it triggered an AI pattern flag and rewrite it cleanly with one click.
                  </p>
                ) : (
                  <div className="space-y-3">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed">
                      &ldquo;{selectedSentence.text}&rdquo;
                    </div>

                    {selectedSentence.reasons?.length > 0 && (
                      <ul className="space-y-1 text-xs text-slate-600 list-disc pl-4">
                        {selectedSentence.reasons.map((r, i) => (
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
                          ? 'Polishing Sentence...'
                          : 'Polish this sentence'}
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
        )}

        {/* ════════════ TAB 2 RESULTS: ORIGINALITY & CITATIONS ════════════ */}
        {activeTab === 'originality' && origResult && (
          <div className="space-y-5">
            <div className="bg-white border border-[#E5E5DF] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                  Open-Corpus Originality Estimate
                </span>
                <div className="flex items-baseline gap-2.5">
                  <span className="text-3xl font-black text-emerald-600">
                    {origResult.estimated_originality_pct}%
                  </span>
                  <span className="text-xs font-semibold text-slate-500">
                    Screened against {origResult.sources_checked_count} open scholarly records &amp; Retraction Watch
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleExportIntegrityReportWord}
                disabled={exportingWord}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 shrink-0 cursor-pointer ${
                  isPaid
                    ? 'bg-[#171717] hover:bg-slate-800 text-white'
                    : 'bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200'
                }`}
              >
                {isPaid ? <FileDown size={14} /> : <Lock size={14} />}
                <span>Download Integrity Report (.docx)</span>
              </button>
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

            {/* Matched Overlap Excerpts */}
            <div className="bg-white border border-[#E5E5DF] rounded-2xl p-5 space-y-3">
              <h2 className="text-sm font-extrabold text-[#171717]">
                Potential Text Overlap ({origResult.overlap_matches?.length || 0})
              </h2>
              {(!origResult.overlap_matches || origResult.overlap_matches.length === 0) ? (
                <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 size={16} className="shrink-0" />
                  <span>No significant verbatim phrase overlap found across sampled open publications.</span>
                </div>
              ) : (
                <div className="space-y-3">
                  {origResult.overlap_matches.map((m, idx) => (
                    <div key={idx} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-black text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
                          {m.similarity_pct}% Phrase Similarity ({m.shared_word_span} consecutive words)
                        </span>
                        {m.matched_url && (
                          <a
                            href={m.matched_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-bold text-[#315CFF] hover:underline inline-flex items-center gap-1"
                          >
                            <span>View Matched Paper</span>
                            <ExternalLink size={12} />
                          </a>
                        )}
                      </div>
                      <p className="text-xs text-slate-800 font-medium">&ldquo;{m.draft_excerpt}&rdquo;</p>
                      <p className="text-[11px] text-slate-600">
                        <strong>Matched source:</strong> {m.matched_title} ({m.matched_journal}{m.matched_year ? `, ${m.matched_year}` : ''})
                      </p>
                      <p className="text-[11px] text-[#315CFF] font-semibold">{m.suggestion}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <p className="text-[11px] text-slate-500 font-medium flex items-start gap-1.5">
              <Info size={13} className="shrink-0 mt-0.5 text-slate-400" />
              <span>{origResult.disclaimer}</span>
            </p>
          </div>
        )}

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
                    toast.success('Polished draft copied to clipboard!');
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
                    toast.success('Applied polished version to editor.');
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
                  Polished Academic Voice ({polishResult.after_score}% AI pattern)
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
