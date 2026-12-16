import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  Library, Copy, ExternalLink, Sparkles, ArrowRight, FileDown,
  Lock, User, Globe, BookOpen, Share2
} from 'lucide-react';
import { toast } from 'sonner';
import { BASE_URL } from '../utils/api';
import { buildShareUrl } from '../utils/shareUtils';
import { supabase } from '../supabaseClient';
import SEOHead from '../components/SEOHead';
import SocialShareButtons from '../components/SocialShareButtons';
import { copyFormattedCitation, generateBibTeX, generateRIS, downloadFile } from '../utils/citationUtils';
import logo from '../assets/images/logo.png';

export default function PublicCollectionPage({ user: propUser }) {
  const { slug } = useParams();
  const navigate = useNavigate();

  const [resolvedUser, setResolvedUser] = useState(null);
  const user = propUser || resolvedUser;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [collection, setCollection] = useState(null);
  const [showShare, setShowShare] = useState(false);

  useEffect(() => {
    if (propUser) return;
    supabase.auth.getUser()
      .then(({ data }) => {
        if (data?.user) setResolvedUser(data.user);
      })
      .catch(() => {});
  }, [propUser]);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    (async () => {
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
        const res = await fetch(`${BASE_URL}/api/public/collections/${encodeURIComponent(slug)}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.detail || 'This link is private or no longer available.');
        }
        const data = await res.json();
        if (active) setCollection(data);
      } catch (err) {
        if (active) setError(err.message || 'This link is private or no longer available.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [slug]);

  const handleOpenInAgent = () => {
    const papers = collection?.papers || [];
    const targetPath = `/collections/${collection?.public_slug || slug}`;
    if (!user) {
      toast.info('Sign in or register free to analyze these papers in Research Agent.');
      navigate(`/auth?redirect=${encodeURIComponent(`/auditor?collection=${encodeURIComponent(collection?.public_slug || slug)}`)}`);
      return;
    }
    try {
      sessionStorage.removeItem('auditor_messages');
      sessionStorage.removeItem('auditor_sessionId');
      sessionStorage.removeItem('auditor_autoTrigger');
      sessionStorage.setItem('auditor_activePapers', JSON.stringify(papers));
      sessionStorage.setItem('auditor_activeWorkflow', 'chat');
    } catch {
      // ignore storage errors
    }
    toast.success(`Loaded ${papers.length} papers into Research Agent!`);
    navigate(`/auditor?collection=${encodeURIComponent(collection?.public_slug || slug)}`, { state: { source: targetPath } });
  };

  if (loading) {
    return (
      <div className="min-h-screen w-full overflow-x-hidden bg-[#FAFAF8] px-4 py-12">
        <div className="max-w-4xl mx-auto space-y-6 animate-pulse">
          <div className="h-10 bg-white border border-[#E5E5DF] rounded-2xl w-1/2" />
          <div className="bg-white border border-[#E5E5DF] rounded-3xl p-8 space-y-4">
            <div className="h-4 bg-slate-200 rounded w-1/3" />
            <div className="h-8 bg-slate-200 rounded w-2/3" />
            <div className="h-4 bg-slate-100 rounded w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !collection) {
    return (
      <div className="min-h-screen w-full overflow-x-hidden bg-[#FAFAF8] flex items-center justify-center p-6">
        <SEOHead title="Collection Unavailable | ScholarHub AI" robots="noindex, nofollow" />
        <div className="max-w-md w-full bg-white border border-[#E5E5DF] rounded-3xl p-8 text-center space-y-4">
          <Lock size={26} className="mx-auto text-slate-400" />
          <h1 className="text-xl font-black text-[#171717]">This link is private or no longer available</h1>
          <p className="text-sm text-slate-600">{error || 'This curated paper collection is private or removed.'}</p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <Link to="/research" className="inline-flex px-5 py-2.5 bg-[#315CFF] text-white rounded-xl text-xs font-bold">
              Find Papers
            </Link>
            <Link to="/" className="inline-flex px-4 py-2.5 bg-slate-100 text-slate-700 rounded-xl text-xs font-bold">
              Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const papers = collection.papers || [];
  const canonicalPath = `/collections/${collection.public_slug || slug}`;
  const canonicalUrl = `https://scholarhub-ai.com${canonicalPath}`;
  const activeShareUrl = buildShareUrl(canonicalPath);

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#FAFAF8] text-[#171717] pb-20">
      <SEOHead
        title={`${collection.title} — Curated Paper Collection | ScholarHub AI`}
        description={collection.description}
        canonicalPath={canonicalPath}
        robots={collection.robots_directive || 'noindex, nofollow'}
        ogImage={`https://scholarhub-ai.com/api/public/og-card/collection/${collection.public_slug || slug}`}
        schemaJson={{
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: collection.title,
          description: collection.description,
          about: collection.discipline,
          url: canonicalUrl,
          publisher: { '@type': 'Organization', name: 'ScholarHub AI' },
        }}
      />

      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#E5E5DF]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-2.5">
            <img src={logo} alt="ScholarHub AI" className="w-8 h-8 rounded-lg object-contain" />
            <span className="font-black text-sm tracking-tight">ScholarHub AI</span>
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowShare((v) => !v)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Share2 size={14} />
              <span className="hidden sm:inline">Share</span>
            </button>
            <button
              type="button"
              onClick={handleOpenInAgent}
              className="px-4 py-2 rounded-xl bg-[#315CFF] hover:bg-[#2547d0] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles size={14} />
              <span>Open Collection in Research Agent</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-8 space-y-8">
        {showShare && (
          <div className="bg-white border border-[#E5E5DF] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span className="text-xs font-bold text-slate-700">Share this curated reading list:</span>
            <SocialShareButtons url={activeShareUrl} shareText={`${collection.title} (${papers.length} papers)`} />
          </div>
        )}

        <section className="bg-white border border-[#E5E5DF] rounded-3xl p-6 sm:p-8 space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1.5">
              <Library size={13} /> Curated Reading List ({papers.length} Papers)
            </span>
            <span className="px-3 py-1 rounded-full bg-blue-50 text-[#315CFF] border border-blue-200">
              {collection.discipline}
            </span>
            {collection.is_public && (
              <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-600 inline-flex items-center gap-1">
                <Globe size={12} /> Public Library
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-[#171717]">
            {collection.title}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">{collection.description}</p>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
              <User size={14} />
              <span>Curated by </span>
              {collection.author_username ? (
                <Link to={`/researcher/${collection.author_username}`} className="font-bold text-[#315CFF] hover:underline">
                  {collection.author_display_name}
                </Link>
              ) : (
                <span className="font-bold text-slate-800">{collection.author_display_name || 'Anonymous Researcher'}</span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(generateBibTeX(papers));
                  toast.success('Copied all BibTeX citations!');
                }}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Copy size={13} />
                <span>Copy BibTeX ({papers.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  downloadFile(generateRIS(papers), `${collection.public_slug || 'collection'}.ris`, 'application/x-research-info-systems');
                  toast.success('Downloaded Zotero / Mendeley (.ris) file!');
                }}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileDown size={13} />
                <span>Export .RIS</span>
              </button>
            </div>
          </div>
        </section>

        <section className="space-y-3">
          {papers.map((paper, idx) => (
            <div key={paper.id || idx} className="bg-white border border-[#E5E5DF] rounded-2xl p-5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-500">
                <span className="text-[#315CFF]">[{idx + 1}] {paper.journal} ({paper.year})</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await copyFormattedCitation(paper, 'apa');
                      toast.success('Copied APA citation!');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-700 cursor-pointer"
                  >
                    Copy APA
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await copyFormattedCitation(paper, 'bibtex');
                      toast.success('Copied BibTeX entry!');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-700 cursor-pointer"
                  >
                    Copy BibTeX
                  </button>
                  {(paper.url || paper.doi) && (
                    <a
                      href={paper.url || `https://doi.org/${paper.doi}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#315CFF] hover:underline"
                    >
                      <span>Open Paper</span>
                      <ExternalLink size={12} />
                    </a>
                  )}
                </div>
              </div>
              <h2 className="text-base font-extrabold text-[#171717]">{paper.title}</h2>
              {paper.authors && (
                <p className="text-xs font-medium text-slate-500">
                  {Array.isArray(paper.authors) ? paper.authors.join(', ') : paper.authors}
                </p>
              )}
              {paper.abstract && <p className="text-xs text-slate-600 leading-relaxed">{paper.abstract}</p>}
            </div>
          ))}
        </section>

        {collection.is_public && Array.isArray(collection.related_collections) && collection.related_collections.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-base font-black text-[#171717]">Related Public Collections</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {collection.related_collections.map((rel) => (
                <Link
                  key={rel.public_slug}
                  to={`/collections/${rel.public_slug}`}
                  className="p-4 bg-white border border-[#E5E5DF] hover:border-[#315CFF] rounded-2xl flex items-center justify-between gap-3 group"
                >
                  <div>
                    <span className="text-[11px] font-bold text-[#315CFF]">{rel.discipline || 'Academic Reading List'}</span>
                    <h3 className="text-sm font-extrabold text-[#171717] group-hover:text-[#315CFF]">{rel.title}</h3>
                    <span className="text-[11px] text-slate-400 inline-flex items-center gap-1 mt-1">
                      <BookOpen size={11} /> {rel.paper_count} Papers
                    </span>
                  </div>
                  <ArrowRight size={16} className="text-slate-400 group-hover:text-[#315CFF] shrink-0" />
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
