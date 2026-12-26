import { useState, useEffect, useCallback, Component } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  BookOpen, ExternalLink, Sparkles, ArrowRight, FileDown, BookmarkPlus,
  Loader2, Lock, Send, ShieldCheck, Globe, User, X, Share2
} from 'lucide-react';
import { toast } from 'sonner';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { BASE_URL } from '../utils/api';
import { buildShareUrl, isBoilerplateGreeting } from '../utils/shareUtils';
import { supabase } from '../supabaseClient';
import SEOHead from '../components/SEOHead';
import SocialShareButtons from '../components/SocialShareButtons';
import { VisualDispatcher } from '../components/uve/VisualDispatcher';
import logo from '../assets/images/logo.png';

class VisualErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="my-4 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
          Interactive visualization preview could not be rendered on this device.
        </div>
      );
    }
    return this.props.children;
  }
}

const cleanProps = ({ style, ...rest }) => {
  const safeRest = { ...rest };
  delete safeRest.node;
  const validStyle = style && typeof style === 'object' && !Array.isArray(style) ? style : undefined;
  return validStyle ? { style: validStyle, ...safeRest } : safeRest;
};

const ReportMarkdown = ({ content, activePapers }) => {
  if (!content) return null;
  let mainContent = String(content)
    .replace(/(?:^|\n)\s*(?:\[Relevance Map\]|###\s*Relevance Map|\*\*Relevance Map\*\*)[\s\S]*?(?=(?:---SUGGESTIONS---|```uve-json|```mermaid|$))/gi, '')
    .replace(/(?:^|\n)\s*RELEVANCE[^\n]*/gi, '')
    .replace(/---SUGGESTIONS---[\s\S]*$/gi, '')
    .trim();

  mainContent = mainContent
    .replace(/\\\[([\s\S]*?)\\\]/g, (_, eq) => `\n\n$$\n${eq.trim()}\n$$\n\n`)
    .replace(/\\\(([\s\S]*?)\\\)/g, (_, eq) => `$${eq.trim()}$`)
    .replace(/(^|[^[])\[(\d+)\](?!\]|\()/g, '$1[[$2]](#src-$2)');

  return (
    <div className="prose prose-slate max-w-none text-[15px] leading-relaxed prose-headings:font-extrabold prose-headings:text-[#171717] prose-a:text-[#315CFF]">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          a: ({ href, children, ...props }) => {
            if (href && href.startsWith('#src-')) {
              const idx = Math.max(0, parseInt(href.replace('#src-', ''), 10) - 1);
              const paper = (activePapers || [])[idx];
              const targetUrl = paper?.url || (paper?.doi ? `https://doi.org/${paper.doi}` : '#sources-list');
              return (
                <a
                  href={targetUrl}
                  target={targetUrl.startsWith('http') ? '_blank' : undefined}
                  rel={targetUrl.startsWith('http') ? 'noopener noreferrer' : undefined}
                  className="inline-flex items-center px-1.5 py-0.5 mx-0.5 rounded bg-blue-50 text-[#315CFF] border border-blue-200 text-[11px] font-bold no-underline hover:bg-[#315CFF] hover:text-white"
                  title={paper?.title || 'View source'}
                >
                  {children}
                </a>
              );
            }
            return <a href={href} target="_blank" rel="noopener noreferrer" {...props}>{children}</a>;
          },
          code: ({ inline, className, children, ...props }) => {
            const match = /language-([\w-]+)/.exec(className || '');
            const lang = match ? match[1].toLowerCase() : '';
            const rawContent = String(children).replace(/\n$/, '').trim();
            if (!inline && (lang === 'mermaid' || lang === 'uve-json' || lang === 'uve' || rawContent.includes('{"engine"'))) {
              return (
                <VisualErrorBoundary>
                  <VisualDispatcher rawJson={rawContent} payload={rawContent} />
                </VisualErrorBoundary>
              );
            }
            return <code className={className} {...props}>{children}</code>;
          },
          table: (props) => (
            <div className="my-5 w-full overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
              <table className="w-full text-left text-xs border-collapse min-w-[640px]" {...cleanProps(props)} />
            </div>
          ),
          thead: (props) => <thead className="bg-slate-50 text-slate-800 font-extrabold uppercase tracking-wider text-[11px] border-b border-slate-200" {...cleanProps(props)} />,
          th: (props) => <th className="px-4 py-3 text-left font-black text-slate-700" {...cleanProps(props)} />,
          td: (props) => <td className="px-4 py-3 border-t border-slate-100 text-slate-700 align-top" {...cleanProps(props)} />,
        }}
      >
        {mainContent}
      </ReactMarkdown>
    </div>
  );
};

export default function PublicReportPage({ user: propUser }) {
  const { slug, shareToken } = useParams();
  const slugOrToken = slug || shareToken;
  const navigate = useNavigate();

  const [resolvedUser, setResolvedUser] = useState(null);
  const user = propUser || resolvedUser;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [report, setReport] = useState(null);
  const [followUpPrompt, setFollowUpPrompt] = useState('');
  const [continuing, setContinuing] = useState(false);
  const [savingLib, setSavingLib] = useState(false);
  const [exportingWord, setExportingWord] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [showShareBox, setShowShareBox] = useState(false);

  useEffect(() => {
    if (propUser) return;
    supabase.auth.getUser()
      .then(({ data }) => {
        if (data?.user) setResolvedUser(data.user);
      })
      .catch(() => {});
  }, [propUser]);

  const loadReport = useCallback(async () => {
    if (!slugOrToken) return;
    setLoading(true);
    setError(null);
    try {
      let token = '';
      try {
        const { data: { session } } = await supabase.auth.getSession();
        token = session?.access_token || '';
      } catch {
        token = '';
      }
      const res = await fetch(`${BASE_URL}/api/public/reports/${encodeURIComponent(slugOrToken)}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || 'This link is private or no longer available.');
      }
      const data = await res.json();
      setReport(data);
    } catch (err) {
      setError(err.message || 'This link is private or no longer available.');
    } finally {
      setLoading(false);
    }
  }, [slugOrToken]);

  useEffect(() => {
    const t = setTimeout(() => { loadReport(); }, 0);
    return () => clearTimeout(t);
  }, [loadReport]);

  const redirectToAuthWithAction = (promptText = '') => {
    const basePath = report?.public_slug ? `/r/${report.public_slug}` : `/r/${slugOrToken}`;
    const q = promptText ? `?prompt=${encodeURIComponent(promptText)}` : '';
    toast.info('Sign in or create a free account to continue or edit this research.');
    navigate(`/auth?redirect=${encodeURIComponent(`${basePath}${q}`)}`);
  };

  const handleContinueResearch = async (customPrompt = '') => {
    const promptVal = (customPrompt || followUpPrompt || '').trim();
    if (!user) {
      redirectToAuthWithAction(promptVal);
      return;
    }
    setContinuing(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(`${BASE_URL}/api/public/reports/${encodeURIComponent(slugOrToken)}/continue`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({ prompt: promptVal }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Could not open in Research Agent.');
      const targetSid = data.mode === 'collaborate' ? data.session_id : data.new_session_id;
      if (data.mode === 'collaborate') {
        toast.success('Opened shared collaborative session in Research Agent!');
      } else {
        toast.success('Cloned a fresh copy into your Research Agent workspace!');
      }
      const qPrompt = promptVal ? `&prompt=${encodeURIComponent(promptVal)}` : '';
      navigate(`/auditor?resume_session=${encodeURIComponent(targetSid)}${qPrompt}`);
    } catch (err) {
      toast.error(err.message || 'Could not launch Research Agent.');
    } finally {
      setContinuing(false);
    }
  };

  const handleSaveToLibrary = async () => {
    if (!user) {
      redirectToAuthWithAction();
      return;
    }
    const papers = report?.papers || [];
    if (!papers.length) {
      toast.info('This report has no external citations to save.');
      return;
    }
    setSavingLib(true);
    try {
      const rows = papers.slice(0, 20).map((p) => ({
        user_id: user.id,
        title: p.title,
        journal: p.journal || 'Peer-Reviewed Journal',
        year: p.year || '',
        doi: p.doi || '',
        url: p.url || '',
        abstract: p.abstract || '',
        authors: Array.isArray(p.authors) ? p.authors.join(', ') : (p.authors || ''),
        source: 'shared_report',
      }));
      const { error: insErr } = await supabase.from('bookmarks').insert(rows);
      if (insErr) throw insErr;
      toast.success(`Saved ${rows.length} paper(s) to your Saved Papers library!`);
    } catch (err) {
      toast.error(err.message || 'Could not save papers to library.');
    } finally {
      setSavingLib(false);
    }
  };

  const handleExportWord = async () => {
    if (!user) {
      redirectToAuthWithAction();
      return;
    }
    if (!report) return;
    setExportingWord(true);
    try {
      const { Document, Packer, Paragraph, TextRun, HeadingLevel } = await import('docx');
      const assistantMsgs = (report.chat_history || []).filter((m) => m.role === 'assistant');
      const mainBody = assistantMsgs[assistantMsgs.length - 1]?.content || report.summary || '';
      const blocks = mainBody
        .split(/\n{2,}/)
        .map((b) => b.trim())
        .filter(Boolean)
        .map((b) => new Paragraph({ spacing: { after: 160 }, children: [new TextRun({ text: b, size: 22 })] }));

      const doc = new Document({
        sections: [{
          children: [
            new Paragraph({
              heading: HeadingLevel.HEADING_1,
              spacing: { after: 200 },
              children: [new TextRun({ text: report.title || 'ScholarHub Research Report', bold: true, size: 30 })],
            }),
            new Paragraph({
              spacing: { after: 240 },
              children: [new TextRun({ text: `Discipline: ${report.discipline} | Sources: ${report.paper_count} | By: ${report.author_display_name}`, italics: true, size: 20 })],
            }),
            ...blocks,
          ],
        }],
      });
      const blob = await Packer.toBlob(doc);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(report.public_slug || 'ScholarHub_Report').slice(0, 48)}.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success('Exported Word (.docx) report!');
    } catch {
      toast.error('Failed to export Word file.');
    } finally {
      setExportingWord(false);
    }
  };

  const canonicalPath = report?.public_slug ? `/r/${report.public_slug}` : `/r/${slugOrToken}`;
  const canonicalUrl = `https://scholarhub-ai.com${canonicalPath}`;
  const activeShareUrl = buildShareUrl(canonicalPath);

  if (loading) {
    return (
      <div className="min-h-screen w-full overflow-x-hidden bg-[#FAFAF8] px-4 py-12">
        <div className="max-w-4xl mx-auto space-y-6 animate-pulse">
          <div className="h-10 bg-white border border-[#E5E5DF] rounded-2xl w-1/2" />
          <div className="bg-white border border-[#E5E5DF] rounded-3xl p-8 space-y-4">
            <div className="h-4 bg-slate-200 rounded w-1/3" />
            <div className="h-8 bg-slate-200 rounded w-3/4" />
            <div className="h-4 bg-slate-100 rounded w-full" />
            <div className="h-4 bg-slate-100 rounded w-5/6" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="min-h-screen w-full overflow-x-hidden bg-[#FAFAF8] flex items-center justify-center p-6">
        <SEOHead title="Link Unavailable | ScholarHub AI" robots="noindex, nofollow" />
        <div className="max-w-md w-full bg-white border border-[#E5E5DF] rounded-3xl p-8 text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-600 flex items-center justify-center mx-auto">
            <Lock size={22} />
          </div>
          <h1 className="text-xl font-black text-[#171717]">This link is private or no longer available</h1>
          <p className="text-sm text-slate-600 leading-relaxed">{error || 'This research report may be private, unpublished, or expired.'}</p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              to={`/auth?redirect=${encodeURIComponent(`/r/${slugOrToken}`)}`}
              className="px-5 py-2.5 bg-[#315CFF] hover:bg-[#2547d0] text-white rounded-xl text-xs font-bold"
            >
              Sign In
            </Link>
            <Link to="/research" className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold">
              Find Papers
            </Link>
            <Link to="/" className="px-4 py-2.5 bg-white border border-[#E5E5DF] text-slate-700 rounded-xl text-xs font-bold">
              Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const papers = report.papers || [];
  const rawAssistantTurns = (report.chat_history || []).filter((m) => m.role === 'assistant');
  const nonBoilerplateTurns = rawAssistantTurns.filter((m) => !isBoilerplateGreeting(m.content));
  const assistantTurns = nonBoilerplateTurns.length > 0 ? nonBoilerplateTurns : rawAssistantTurns;

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#FAFAF8] text-[#171717] pb-24">
      <SEOHead
        title={`${report.title} | ScholarHub AI`}
        description={report.summary}
        canonicalPath={canonicalPath}
        robots={report.robots_directive || 'noindex, nofollow'}
        ogType="article"
        ogImage={`https://scholarhub-ai.com/api/public/og-card/report/${report.public_slug || slugOrToken}`}
        schemaJson={{
          '@context': 'https://schema.org',
          '@type': 'ScholarlyArticle',
          headline: report.title,
          description: report.summary,
          about: report.discipline,
          author: { '@type': 'Person', name: report.author_display_name },
          publisher: { '@type': 'Organization', name: 'ScholarHub AI', url: 'https://scholarhub-ai.com' },
          datePublished: report.published_at,
          dateModified: report.updated_at,
          url: canonicalUrl,
        }}
      />

      {/* Top Executive Navigation */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#E5E5DF]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-2.5">
            <img src={logo} alt="ScholarHub AI" className="w-8 h-8 rounded-lg object-contain" />
            <span className="font-black text-sm tracking-tight text-[#171717]">ScholarHub AI</span>
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowShareBox((v) => !v)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Share2 size={14} />
              <span className="hidden sm:inline">Share</span>
            </button>
            <button
              type="button"
              onClick={() => handleContinueResearch()}
              disabled={continuing}
              className="px-4 py-2 rounded-xl bg-[#315CFF] hover:bg-[#2547d0] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              {continuing ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
              <span>{report.can_edit_in_place ? 'Continue in Agent' : 'Clone & Ask Follow-Up'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-8 space-y-8">
        {showShareBox && (
          <div className="bg-white border border-[#E5E5DF] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <span className="text-xs font-bold text-slate-700">Share this synthesis report:</span>
            <SocialShareButtons url={activeShareUrl} shareText={report.title} />
          </div>
        )}

        {/* Executive Publication Hero */}
        <section className="bg-white border border-[#E5E5DF] rounded-3xl p-6 sm:p-9 space-y-5 shadow-2xs">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <span className="px-3 py-1 rounded-full bg-blue-50 text-[#315CFF] border border-blue-200">
              {report.discipline || 'Academic Research'}
            </span>
            <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
              <ShieldCheck size={13} /> {papers.length} Verified Peer-Reviewed Sources
            </span>
            <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-600 inline-flex items-center gap-1">
              {report.is_public ? <Globe size={12} /> : <Lock size={12} />}
              {report.is_public ? 'Public Research Library' : 'Shared View'}
            </span>
          </div>

          <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-[#171717] leading-tight">
            {report.title}
          </h1>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100 text-xs text-slate-500 font-semibold">
            <div className="flex items-center gap-2">
              <User size={14} className="text-slate-400" />
              <span>Compiled by </span>
              {report.author_username ? (
                <Link to={`/researcher/${report.author_username}`} className="font-bold text-[#315CFF] hover:underline">
                  {report.author_display_name}
                </Link>
              ) : (
                <span className="font-bold text-slate-800">{report.author_display_name || 'Anonymous Researcher'}</span>
              )}
              {report.published_at && (
                <span> · {new Date(report.published_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</span>
              )}
            </div>

            {/* Interactive Product-Led Action Bar */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSaveToLibrary}
                disabled={savingLib}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {savingLib ? <Loader2 size={13} className="animate-spin" /> : <BookmarkPlus size={13} />}
                <span>Save Papers ({papers.length})</span>
              </button>
              <button
                type="button"
                onClick={handleExportWord}
                disabled={exportingWord}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {exportingWord ? <Loader2 size={13} className="animate-spin" /> : <FileDown size={13} />}
                <span>Export Word (.docx)</span>
              </button>
            </div>
          </div>
        </section>

        {/* Report Body & Evidence Comparison Synthesis */}
        <article className="bg-white border border-[#E5E5DF] rounded-3xl p-6 sm:p-9 space-y-8 shadow-2xs">
          {assistantTurns.length === 0 ? (
            <p className="text-sm text-slate-600">{report.summary}</p>
          ) : (
            assistantTurns.map((turn, idx) => (
              <div key={idx} className={idx > 0 ? 'pt-6 border-t border-slate-100' : ''}>
                <ReportMarkdown content={turn.content} activePapers={papers} />
              </div>
            ))
          )}
        </article>

        {/* Interactive Follow-Up Prompt Box (Zero Login Wall to Read -> Auth/Fork on Submit) */}
        <section className="bg-white border border-blue-200 rounded-3xl p-6 space-y-3 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-black text-[#171717]">
              {report.can_edit_in_place ? 'Continue or Edit in Collaborative Session' : 'Ask a Follow-Up Question in Research Agent'}
            </h2>
            <span className="text-[11px] font-bold text-slate-500">
              {report.can_edit_in_place ? 'Editor Access Enabled' : 'Opens safely in your own workspace'}
            </span>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleContinueResearch();
            }}
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <input
              type="text"
              value={followUpPrompt}
              onChange={(e) => setFollowUpPrompt(e.target.value)}
              placeholder="e.g., Compare dataset sample sizes across these studies or find recent 2025 benchmark validations..."
              className="flex-1 px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-medium outline-none focus:border-[#315CFF] focus:bg-white"
            />
            <button
              type="submit"
              disabled={continuing}
              className="px-5 py-3 rounded-xl bg-[#315CFF] hover:bg-[#2547d0] text-white text-xs font-bold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
            >
              {continuing ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
              <span>Ask Research Agent</span>
            </button>
          </form>
        </section>

        {/* Verified Peer-Reviewed Citations List */}
        {papers.length > 0 && (
          <section id="sources-list" className="bg-white border border-[#E5E5DF] rounded-3xl p-6 sm:p-8 space-y-4">
            <div className="flex items-center gap-2">
              <BookOpen size={18} className="text-[#315CFF]" />
              <h2 className="text-base font-black text-[#171717]">
                Verified Peer-Reviewed Sources ({papers.length})
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {papers.map((p, idx) => (
                <div key={p.id || idx} className="p-4 rounded-2xl bg-[#FAFAF8] border border-slate-200/80 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-500">
                    <span className="text-[#315CFF]">[{idx + 1}] {p.journal} ({p.year})</span>
                    {(p.url || p.doi) && (
                      <a
                        href={p.url || `https://doi.org/${p.doi}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#315CFF] hover:underline shrink-0"
                      >
                        <span>DOI / Source</span>
                        <ExternalLink size={11} />
                      </a>
                    )}
                  </div>
                  <h3 className="text-xs font-extrabold text-[#171717] leading-snug">{p.title}</h3>
                  {p.authors && (
                    <p className="text-[11px] text-slate-500 truncate">
                      {Array.isArray(p.authors) ? p.authors.join(', ') : p.authors}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Related Public Research (Internal SEO Linking) */}
        {report.is_public && Array.isArray(report.related_reports) && report.related_reports.length > 0 && (
          <section className="space-y-4">
            <h2 className="text-base font-black text-[#171717]">Related Public Research on ScholarHub AI</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {report.related_reports.map((rel) => (
                <Link
                  key={rel.public_slug}
                  to={`/r/${rel.public_slug}`}
                  className="p-5 bg-white border border-[#E5E5DF] hover:border-[#315CFF] rounded-2xl space-y-2 transition-all group"
                >
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="text-[#315CFF]">{rel.discipline}</span>
                    <span className="text-slate-400">{rel.paper_count} Sources</span>
                  </div>
                  <h3 className="text-sm font-extrabold text-[#171717] group-hover:text-[#315CFF] line-clamp-2">
                    {rel.title}
                  </h3>
                  {rel.summary && <p className="text-xs text-slate-500 line-clamp-2">{rel.summary}</p>}
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Calm Dismissible Bottom Banner */}
      {!bannerDismissed && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-2xl bg-[#171717] text-white rounded-2xl px-4 py-3 shadow-xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles size={16} className="text-emerald-400 shrink-0" />
            <p className="text-xs font-semibold truncate">
              Verify citations &amp; build your own literature review free on ScholarHub AI
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              to={user ? '/auditor' : `/auth?redirect=${encodeURIComponent(canonicalPath)}`}
              className="px-3.5 py-1.5 rounded-xl bg-[#315CFF] hover:bg-[#2547d0] text-white text-xs font-bold inline-flex items-center gap-1"
            >
              <span>Try Free</span>
              <ArrowRight size={12} />
            </Link>
            <button
              type="button"
              onClick={() => setBannerDismissed(true)}
              className="p-1 text-slate-400 hover:text-white cursor-pointer"
              aria-label="Dismiss banner"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
