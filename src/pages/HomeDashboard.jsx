import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search,
  History,
  Library,
  ArrowRight,
  Clock,
  Sparkles,
  PenTool,
  GraduationCap,
  Newspaper,
  CheckCircle2,
  Circle,
  MessageSquare,
  Zap,
  ShieldCheck,
  ExternalLink,
} from 'lucide-react';
import WorkspaceLayout from '../components/WorkspaceLayout';
import DeadlineCountdown from '../components/intelligence/DeadlineCountdown';
import SEOHead from '../components/SEOHead';
import { supabase } from '../supabaseClient';
import { BASE_URL } from '../utils/api';
import { fetchLabAccess, fetchFamilyOverview, resolveEffectiveTier } from '../utils/workspaceCache';
import { getQuotaResetInfo } from '../utils/quotaUtils';

const HomeDashboard = ({ user, profile, onLogout }) => {
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState('');
  const [searchMode, setSearchMode] = useState('papers'); // 'papers' | 'agent'

  const [recentSessions, setRecentSessions] = useState([]);
  const [savedPapers, setSavedPapers] = useState([]);
  const [sessionCount, setSessionCount] = useState(0);
  const [savedCount, setSavedCount] = useState(0);
  const [profileSnapshot, setProfileSnapshot] = useState(null);
  const [labEntitlement, setLabEntitlement] = useState(null);
  const [familyOverview, setFamilyOverview] = useState(null);

  const [newsItems, setNewsItems] = useState([]);
  const [opportunityItems, setOpportunityItems] = useState([]);

  const [loadingWorkspace, setLoadingWorkspace] = useState(() => Boolean(user?.id));
  const [loadingPulse, setLoadingPulse] = useState(true);
  const [nowTs] = useState(() => Date.now());

  const activeProfile = profileSnapshot || profile;
  const rawName =
    activeProfile?.full_name ||
    user?.user_metadata?.full_name ||
    user?.email?.split('@')[0] ||
    'Researcher';
  const firstName = rawName.trim().split(/\s+/)[0];
  const academicField =
    activeProfile?.academic_field || user?.user_metadata?.academic_field || '';

  useEffect(() => {
    let cancelled = false;

    const loadAllData = async () => {
      try {
        let authHeader = {};
        if (user?.id) {
          try {
            const { data: { session } } = await supabase.auth.getSession();
            if (session?.access_token) {
              authHeader = { Authorization: `Bearer ${session.access_token}` };
            }
          } catch {
            // non-blocking
          }
        }

        const supaPromise = user?.id
          ? Promise.allSettled([
              supabase
                .from('audit_history')
                .select('id, user_id, title, workflow, papers, chat_history, created_at, updated_at', { count: 'exact' })
                .eq('user_id', user.id)
                .order('updated_at', { ascending: false })
                .limit(4),
              supabase
                .from('bookmarks')
                .select('id, pmid, title, journal, year, authors, category, created_at', { count: 'exact' })
                .eq('user_id', user.id)
                .or('category.is.null,category.neq.opportunity')
                .order('created_at', { ascending: false })
                .limit(6),
              supabase
                .from('profiles')
                .select('compute_credits, total_credits, user_tier, last_reset_date, full_name, academic_field, role')
                .eq('id', user.id)
                .maybeSingle(),
            ])
          : Promise.resolve([]);

        const apiPromise = Promise.allSettled([
          user?.id
            ? fetchLabAccess(user.id).catch(() => null)
            : Promise.resolve(null),
          user?.id
            ? fetchFamilyOverview(user.id).catch(() => null)
            : Promise.resolve(null),
          fetch(`${BASE_URL}/api/intelligence/news?limit=3`, { headers: authHeader }).then((r) => (r.ok ? r.json() : null)),
          fetch(`${BASE_URL}/api/intelligence/opportunities?limit=3`, { headers: authHeader }).then((r) => (r.ok ? r.json() : null)),
        ]);

        const [supaResults, apiResults] = await Promise.all([supaPromise, apiPromise]);
        if (cancelled) return;

        if (Array.isArray(supaResults) && supaResults.length === 3) {
          const [sessionsRes, bookmarksRes, profRes] = supaResults;
          if (sessionsRes.status === 'fulfilled' && !sessionsRes.value.error) {
            setRecentSessions(sessionsRes.value.data || []);
            if (sessionsRes.value.count !== null) {
              setSessionCount(sessionsRes.value.count);
            } else {
              setSessionCount((sessionsRes.value.data || []).length);
            }
          }
          if (bookmarksRes.status === 'fulfilled' && !bookmarksRes.value.error) {
            const papersOnly = (bookmarksRes.value.data || [])
              .filter((row) => row.category !== 'opportunity' && !String(row.pmid || '').startsWith('opp:'))
              .slice(0, 4);
            setSavedPapers(papersOnly);
            if (bookmarksRes.value.count !== null) {
              setSavedCount(bookmarksRes.value.count);
            } else {
              setSavedCount(papersOnly.length);
            }
          }
          if (profRes.status === 'fulfilled' && !profRes.value.error && profRes.value.data) {
            setProfileSnapshot(profRes.value.data);
          }
        }

        if (Array.isArray(apiResults) && apiResults.length === 4) {
          const [labRes, famRes, newsRes, oppRes] = apiResults;
          if (labRes.status === 'fulfilled' && labRes.value?.pro_entitlement) {
            setLabEntitlement(labRes.value.pro_entitlement);
          }
          if (famRes.status === 'fulfilled' && famRes.value) {
            setFamilyOverview(famRes.value);
          }
          if (newsRes.status === 'fulfilled' && Array.isArray(newsRes.value?.articles)) {
            setNewsItems(newsRes.value.articles.slice(0, 3));
          }
          if (oppRes.status === 'fulfilled' && Array.isArray(oppRes.value?.opportunities)) {
            setOpportunityItems(oppRes.value.opportunities.slice(0, 3));
          }
        }
      } catch (err) {
        console.error('[HomeDashboard] Error loading home overview:', err);
      } finally {
        if (!cancelled) {
          setLoadingWorkspace(false);
          setLoadingPulse(false);
        }
      }
    };

    loadAllData();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const handleQuickStartSubmit = (e) => {
    e.preventDefault();
    const q = searchInput.trim();
    if (searchMode === 'agent') {
      try {
        sessionStorage.removeItem('auditor_autoTrigger');
      } catch {
        // ignore storage restrictions
      }
      navigate(q ? `/auditor?q=${encodeURIComponent(q)}` : '/auditor', q ? { state: { prefillQuery: q } } : undefined);
      return;
    }
    navigate(q ? `/research?q=${encodeURIComponent(q)}` : '/research');
  };

  const handlePrefillAgent = (promptText) => {
    try {
      sessionStorage.removeItem('auditor_autoTrigger');
    } catch {
      // ignore
    }
    navigate('/auditor', { state: { prefillQuery: promptText } });
  };

  const handleChatWithPaper = (paper) => {
    try {
      sessionStorage.removeItem('auditor_autoTrigger');
    } catch {
      // ignore
    }
    navigate('/auditor', { state: { selectedPapers: [paper] } });
  };

  const formatRelativeTime = (ts) => {
    if (!ts) return '';
    const diffMs = Math.max(0, nowTs - new Date(ts).getTime());
    const mins = Math.floor(diffMs / 60000);
    const hrs = Math.floor(diffMs / 3600000);
    const days = Math.floor(diffMs / 86400000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    if (hrs < 24) return `${hrs}h ago`;
    return `${days}d ago`;
  };

  const {
    personalTier,
    effectiveTier,
    hasFamilyPro,
    isPaid: isPaidOrLab,
    familyPool,
  } = resolveEffectiveTier({
    profile: activeProfile,
    user,
    labAccess: labEntitlement ? { pro_entitlement: labEntitlement } : undefined,
    familyOverview: familyOverview ?? undefined,
  });

  const tierMaxCredits = familyPool
    ? Number(familyPool.total_credits || 3000)
    : effectiveTier === 'pro'
    ? 3000
    : effectiveTier === 'starter'
    ? 1500
    : 500;
  const computeCredits = familyPool
    ? Number(familyPool.compute_credits ?? 0)
    : Math.min(
        tierMaxCredits,
        Number(activeProfile?.compute_credits ?? tierMaxCredits)
      );
  const quotaInfo = getQuotaResetInfo(
    familyPool?.last_reset_date || activeProfile?.last_reset_date || user?.created_at
  );

  const starterSearchTopic = academicField || 'systematic literature review';
  const starterAgentPrompt = `Summarize recent methodologies and open research gaps in ${academicField || 'my primary research area'}.`;

  const hasReturningWork = recentSessions.length > 0 || savedPapers.length > 0;

  return (
    <WorkspaceLayout user={user} profile={profile} onLogout={onLogout}>
      <SEOHead
        title="Home | ScholarHub AI"
        description="Your academic research home: search verified papers, launch Research Agent, audit citations and clarity, and track scholarships."
        canonicalPath="/"
      />

      <div className="max-w-6xl mx-auto pt-2 pb-24 md:py-6 space-y-8">
        {/* 1. Personal Greeting + Universal Quick-Start Bar */}
        <section className="bg-white border border-[#E5E5DF] rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-sm font-medium text-slate-600">
                  Welcome back, {firstName}
                </span>
                <Link
                  to="/settings"
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FAFAF8] hover:bg-slate-100 border border-[#E5E5DF] text-xs font-medium text-slate-700 transition-colors"
                >
                  <span>{academicField || 'Set research field'}</span>
                </Link>
              </div>
              <h1 className="text-2xl sm:text-3xl font-semibold text-[#0F172A] tracking-tight">
                What would you like to research today?
              </h1>
            </div>
          </div>

          <form
            data-tour="home-search-form"
            onSubmit={handleQuickStartSubmit}
            className="bg-[#FAFAF8] border border-slate-300/80 rounded-xl p-1.5 flex flex-col md:flex-row items-stretch md:items-center gap-2 focus-within:border-[#315CFF] transition-colors"
          >
            {/* Segmented Mode Toggle */}
            <div className="inline-flex bg-white border border-[#E5E5DF] rounded-lg p-0.5 shrink-0">
              <button
                type="button"
                onClick={() => setSearchMode('papers')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  searchMode === 'papers'
                    ? 'bg-[#0F172A] text-white'
                    : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                Find Papers
              </button>
              <button
                type="button"
                onClick={() => setSearchMode('agent')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  searchMode === 'agent'
                    ? 'bg-[#315CFF] text-white'
                    : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                Ask Research Agent
              </button>
            </div>

            <div className="flex items-center gap-2.5 px-2 flex-1 min-w-0">
              <Search size={16} className="text-slate-400 shrink-0" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={
                  searchMode === 'agent'
                    ? 'Enter a research question to pre-fill Research Agent (0 credits until you confirm)...'
                    : 'Search verified papers by topic, method, author, or DOI...'
                }
                className="w-full py-2 text-sm text-[#0F172A] placeholder:text-slate-400 bg-transparent focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="px-5 py-2.5 bg-[#0F172A] hover:bg-slate-800 text-white text-xs sm:text-sm font-medium rounded-lg transition-colors inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
            >
              <span>{searchMode === 'agent' ? 'Open Research Agent' : 'Search Papers'}</span>
              <ArrowRight size={15} />
            </button>
          </form>
        </section>

        {/* 2. 4 Clear "What Would You Like to Do?" Workflow Cards */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-700">Core Workflows</h2>
          <div data-tour="home-cards" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <Link
              to="/research"
              className="bg-white border border-[#E5E5DF] hover:border-slate-300 rounded-xl p-5 flex flex-col justify-between gap-4 transition-colors group"
            >
              <div className="space-y-3">
                <div className="w-10 h-10 rounded-lg bg-blue-50 border border-blue-100 text-[#315CFF] flex items-center justify-center">
                  <Search size={18} />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-[#0F172A] group-hover:text-[#315CFF] transition-colors">
                    Find Verified Papers
                  </h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Search 9+ databases with Q1–Q4 rankings and direct PDF links.
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#315CFF]">
                <span>Search Free</span>
                <ArrowRight size={13} />
              </span>
            </Link>

            <Link
              to="/auditor"
              className="bg-white border border-[#E5E5DF] hover:border-slate-300 rounded-xl p-5 flex flex-col justify-between gap-4 transition-colors group"
            >
              <div className="space-y-3">
                <div className="w-10 h-10 rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center">
                  <Sparkles size={18} />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-[#0F172A] group-hover:text-[#315CFF] transition-colors">
                    Research Agent &amp; PDF Chat
                  </h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Refine your research angle, inspect paper shortlists, and build evidence tables.
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#315CFF]">
                <span>Open Agent</span>
                <ArrowRight size={13} />
              </span>
            </Link>

            <Link
              to="/writing-studio"
              className="bg-white border border-[#E5E5DF] hover:border-slate-300 rounded-xl p-5 flex flex-col justify-between gap-4 transition-colors group"
            >
              <div className="space-y-3">
                <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-700 flex items-center justify-center">
                  <PenTool size={18} />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-[#0F172A] group-hover:text-[#315CFF] transition-colors">
                    Writing Studio
                  </h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Check originality and manuscript clarity without breaking citations.
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#315CFF]">
                <span>Check Clarity</span>
                <ArrowRight size={13} />
              </span>
            </Link>

            <Link
              to="/opportunities"
              className="bg-white border border-[#E5E5DF] hover:border-slate-300 rounded-xl p-5 flex flex-col justify-between gap-4 transition-colors group"
            >
              <div className="space-y-3">
                <div className="w-10 h-10 rounded-lg bg-amber-50 border border-amber-100 text-amber-700 flex items-center justify-center">
                  <GraduationCap size={18} />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-[#0F172A] group-hover:text-[#315CFF] transition-colors">
                    Scholarships, Grants &amp; Advisors
                  </h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Track live funding deadlines and discover active OpenAlex faculty.
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#315CFF]">
                <span>Browse Calls</span>
                <ArrowRight size={13} />
              </span>
            </Link>
          </div>
        </section>

        {/* 3. Continue Your Work (Returning Users) OR 3-Step New-User Checklist */}
        <section>
          {loadingWorkspace ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-[#E5E5DF] rounded-xl p-6 space-y-3">
                <div className="h-4 w-40 bg-slate-100 rounded" />
                <div className="h-12 bg-slate-100 rounded-lg" />
                <div className="h-12 bg-slate-100 rounded-lg" />
              </div>
              <div className="bg-white border border-[#E5E5DF] rounded-xl p-6 space-y-3">
                <div className="h-4 w-40 bg-slate-100 rounded" />
                <div className="h-12 bg-slate-100 rounded-lg" />
                <div className="h-12 bg-slate-100 rounded-lg" />
              </div>
            </div>
          ) : hasReturningWork ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Recent Research Sessions */}
              <div className="bg-white border border-[#E5E5DF] rounded-xl p-6 flex flex-col justify-between gap-4">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <History size={16} className="text-slate-600" />
                      <h2 className="text-base font-semibold text-[#0F172A]">Recent Research Sessions</h2>
                    </div>
                    <Link to="/history" className="text-xs font-medium text-[#315CFF] hover:underline">
                      View all
                    </Link>
                  </div>

                  {recentSessions.length > 0 ? (
                    <div className="space-y-2">
                      {recentSessions.map((session) => (
                        <button
                          key={session.id}
                          type="button"
                          onClick={() => navigate('/auditor', { state: { reloadSession: session } })}
                          className="w-full text-left p-3 rounded-lg bg-[#FAFAF8] hover:bg-slate-100 border border-[#E5E5DF] transition-colors flex items-center justify-between gap-3 group cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-medium text-[#0F172A] group-hover:text-[#315CFF] truncate">
                              {session.title || 'Untitled Research Session'}
                            </p>
                            <p className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5 tabular-nums">
                              <Clock size={11} />
                              <span>{session.papers?.length || 0} papers</span>
                              <span>·</span>
                              <span>{formatRelativeTime(session.updated_at || session.created_at)}</span>
                            </p>
                          </div>
                          <ArrowRight size={14} className="text-slate-400 group-hover:text-[#315CFF] shrink-0" />
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="p-4 rounded-lg bg-[#FAFAF8] border border-[#E5E5DF] text-xs text-slate-600 space-y-2">
                      <p>No literature review sessions yet.</p>
                      <button
                        type="button"
                        onClick={() => handlePrefillAgent(starterAgentPrompt)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#315CFF] hover:underline cursor-pointer"
                      >
                        <span>Pre-fill a guided starter prompt</span>
                        <ArrowRight size={12} />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Recently Saved Papers */}
              <div className="bg-white border border-[#E5E5DF] rounded-xl p-6 flex flex-col justify-between gap-4">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Library size={16} className="text-slate-600" />
                      <h2 className="text-base font-semibold text-[#0F172A]">Recently Saved Papers</h2>
                    </div>
                    <Link to="/library" className="text-xs font-medium text-[#315CFF] hover:underline">
                      Open library
                    </Link>
                  </div>

                  {savedPapers.length > 0 ? (
                    <div className="space-y-2">
                      {savedPapers.map((paper) => (
                        <div
                          key={paper.id}
                          className="p-3 rounded-lg bg-[#FAFAF8] border border-[#E5E5DF] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                        >
                          <div className="min-w-0">
                            <Link
                              to={`/paper/${encodeURIComponent(paper.pmid)}`}
                              className="text-xs sm:text-sm font-medium text-[#0F172A] hover:text-[#315CFF] line-clamp-1 transition-colors"
                            >
                              {paper.title || 'Saved Paper'}
                            </Link>
                            <p className="text-[11px] text-slate-500 mt-0.5 truncate tabular-nums">
                              {paper.journal || 'Peer-Reviewed Journal'}{paper.year ? ` · ${paper.year}` : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <Link
                              to={`/paper/${encodeURIComponent(paper.pmid)}`}
                              className="px-2.5 py-1 rounded-md bg-white hover:bg-slate-100 border border-slate-200 text-[11px] font-medium text-slate-700 transition-colors"
                            >
                              Open
                            </Link>
                            <button
                              type="button"
                              onClick={() => handleChatWithPaper(paper)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#0F172A] hover:bg-slate-800 text-white text-[11px] font-medium transition-colors cursor-pointer"
                            >
                              <MessageSquare size={11} />
                              <span>Chat</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-4 rounded-lg bg-[#FAFAF8] border border-[#E5E5DF] text-xs text-slate-600 space-y-2">
                      <p>No papers saved yet.</p>
                      <Link
                        to={`/research?q=${encodeURIComponent(starterSearchTopic)}`}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#315CFF] hover:underline"
                      >
                        <span>Search papers in {starterSearchTopic}</span>
                        <ArrowRight size={12} />
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* Friendly 3-Step Quick-Start Guide for First-Time Users */
            <div className="bg-white border border-[#E5E5DF] rounded-2xl p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-[#0F172A]">Quick-Start Checklist</h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Three fast steps to get the most out of your workspace without spending unnecessary credits.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Link
                  to="/settings"
                  className="p-4 rounded-xl bg-[#FAFAF8] hover:bg-slate-100/80 border border-[#E5E5DF] transition-colors flex items-start gap-3"
                >
                  {academicField ? (
                    <CheckCircle2 size={18} className="text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <Circle size={18} className="text-slate-400 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-[#0F172A]">
                      1. {academicField ? `Field set: ${academicField}` : 'Set your research field'}
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      Personalize your news digest, paper suggestions, and OpenAlex advisor matches.
                    </p>
                  </div>
                </Link>

                <Link
                  to={`/research?q=${encodeURIComponent(starterSearchTopic)}`}
                  className="p-4 rounded-xl bg-[#FAFAF8] hover:bg-slate-100/80 border border-[#E5E5DF] transition-colors flex items-start gap-3"
                >
                  <Circle size={18} className="text-[#315CFF] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-[#0F172A]">
                      2. Search &amp; save a verified paper
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      Unlimited free searches across 9+ academic databases with Q1–Q4 tags.
                    </p>
                  </div>
                </Link>

                <div className="p-4 rounded-xl bg-[#FAFAF8] border border-[#E5E5DF] flex items-start gap-3">
                  <Circle size={18} className="text-slate-500 shrink-0 mt-0.5" />
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-[#0F172A]">
                      3. Try Research Agent or Writing Studio
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handlePrefillAgent(starterAgentPrompt)}
                        className="text-[11px] font-semibold text-[#315CFF] hover:underline cursor-pointer"
                      >
                        Pre-fill Agent (0 Zaps)
                      </button>
                      <span className="text-slate-300">·</span>
                      <Link
                        to="/writing-studio"
                        className="text-[11px] font-semibold text-[#0F172A] hover:underline"
                      >
                        Open Writing Studio
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* 4. Live Daily Research Pulse (Real News + Active Grants) */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Latest News in Your Field */}
          <div className="bg-white border border-[#E5E5DF] rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Newspaper size={16} className="text-slate-600" />
                <h2 className="text-base font-semibold text-[#0F172A]">Latest News in Your Field</h2>
              </div>
              <Link to="/news" className="text-xs font-medium text-[#315CFF] hover:underline">
                Read more
              </Link>
            </div>

            {loadingPulse ? (
              <div className="space-y-2.5">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-14 rounded-lg bg-slate-100" />
                ))}
              </div>
            ) : newsItems.length > 0 ? (
              <div className="divide-y divide-slate-100">
                {newsItems.map((article) => (
                  <Link
                    key={article.id || article.url}
                    to="/news"
                    className="block py-3 first:pt-0 last:pb-0 group"
                  >
                    <div className="text-xs sm:text-sm font-medium text-[#0F172A] group-hover:text-[#315CFF] line-clamp-1 transition-colors">
                      {article.title}
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500">
                      <span className="font-medium text-slate-600">{article.source_name || 'Academic Feed'}</span>
                      {article.published_at && (
                        <>
                          <span>·</span>
                          <span className="tabular-nums">
                            {new Date(article.published_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                          </span>
                        </>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="p-4 rounded-lg bg-[#FAFAF8] border border-[#E5E5DF] text-xs text-slate-600">
                Browse curated academic updates in <Link to="/news" className="font-semibold text-[#315CFF] hover:underline">Research News</Link>.
              </div>
            )}
          </div>

          {/* Upcoming Scholarships & Grants */}
          <div className="bg-white border border-[#E5E5DF] rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <GraduationCap size={16} className="text-slate-600" />
                <h2 className="text-base font-semibold text-[#0F172A]">Upcoming Scholarships &amp; Grants</h2>
              </div>
              <Link to="/opportunities" className="text-xs font-medium text-[#315CFF] hover:underline">
                View all
              </Link>
            </div>

            {loadingPulse ? (
              <div className="space-y-2.5">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-14 rounded-lg bg-slate-100" />
                ))}
              </div>
            ) : opportunityItems.length > 0 ? (
              <div className="divide-y divide-slate-100">
                {opportunityItems.map((opp) => (
                  <Link
                    key={opp.id}
                    to="/opportunities"
                    className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3 group"
                  >
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-medium text-[#0F172A] group-hover:text-[#315CFF] line-clamp-1 transition-colors">
                        {opp.title}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-500 flex items-center gap-1.5 truncate">
                        <span className="truncate">{opp.organization || 'Official Funder'}</span>
                        {opp.apply_url && <ExternalLink size={11} className="shrink-0 text-slate-400" />}
                      </div>
                    </div>
                    <div className="shrink-0">
                      <DeadlineCountdown deadline={opp.deadline} />
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="p-4 rounded-lg bg-[#FAFAF8] border border-[#E5E5DF] text-xs text-slate-600">
                Explore live calls from Grants.gov, NSF, and Scholars4Dev in{' '}
                <Link to="/opportunities" className="font-semibold text-[#315CFF] hover:underline">
                  Scholarships &amp; Grants
                </Link>.
              </div>
            )}
          </div>
        </section>

        {/* 5. Contextual Weekly Usage & Respectful Upgrade Card */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-7 bg-white border border-[#E5E5DF] rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Zap size={16} className="text-[#315CFF]" />
                <h2 className="text-base font-semibold text-[#0F172A]">Your Workspace Quota</h2>
              </div>
              <span className="text-xs font-medium text-slate-500">{quotaInfo.label}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
              <div className="p-3.5 rounded-lg bg-[#FAFAF8] border border-[#E5E5DF]">
                <div className="text-xs text-slate-500">Weekly Credits</div>
                <div className="text-lg font-semibold text-[#0F172A] mt-1 tabular-nums">
                  {computeCredits.toLocaleString('en-US')} / {tierMaxCredits.toLocaleString('en-US')}
                </div>
                <div className="mt-2 w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#315CFF] rounded-full"
                    style={{ width: `${Math.min(100, Math.max(0, (computeCredits / Math.max(1, tierMaxCredits)) * 100))}%` }}
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-lg bg-[#FAFAF8] border border-[#E5E5DF]">
                <div className="text-xs text-slate-500">Saved Papers</div>
                <div className="text-lg font-semibold text-[#0F172A] mt-1 tabular-nums">
                  {savedCount} / 200
                </div>
                <div className="mt-2 w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-amber-500 rounded-full"
                    style={{ width: `${Math.min(100, Math.max(0, (savedCount / 200) * 100))}%` }}
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-lg bg-[#FAFAF8] border border-[#E5E5DF]">
                <div className="text-xs text-slate-500">Research Sessions</div>
                <div className="text-lg font-semibold text-[#0F172A] mt-1 tabular-nums">
                  {sessionCount} / 100
                </div>
                <div className="mt-2 w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-slate-700 rounded-full"
                    style={{ width: `${Math.min(100, Math.max(0, (sessionCount / 100) * 100))}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {!isPaidOrLab ? (
            <div className="lg:col-span-5 bg-white border border-slate-300 rounded-xl p-6 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-[#0F172A]">Need higher research volume?</h2>
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-medium">
                    Free Plan
                  </span>
                </div>
                <ul className="space-y-1.5 text-xs text-slate-600">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                    <span className="tabular-nums">100 ranked papers per search &amp; 15 PDFs/day</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                    <span className="tabular-nums">10,000-word originality &amp; editorial clarity checks</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                    <span>Deep Effort synthesis &amp; Faculty Outreach drafting</span>
                  </li>
                </ul>
              </div>
              <Link
                to="/pricing"
                className="w-full py-2.5 px-4 bg-[#0F172A] hover:bg-slate-800 text-white text-xs sm:text-sm font-medium rounded-lg transition-colors inline-flex items-center justify-center gap-2"
              >
                <span>View Plans</span>
                <ArrowRight size={14} />
              </Link>
            </div>
          ) : (
            <div className="lg:col-span-5 bg-white border border-[#E5E5DF] rounded-xl p-6 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
                  <ShieldCheck size={14} />
                  <span>
                    {labEntitlement
                      ? `Pro Active via ${labEntitlement.lab_name}`
                      : hasFamilyPro && personalTier !== 'pro'
                      ? 'Family Pro Active'
                      : effectiveTier === 'pro'
                      ? 'Pro Plan Active'
                      : effectiveTier === 'starter'
                      ? 'Starter Plan Active'
                      : 'Admin Access Active'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed pt-1">
                  Your expanded search quota, 10,000-word Writing Studio integrity scans, and Deep Effort review options are active.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to="/research-dna"
                  className="px-3.5 py-2 rounded-lg bg-[#FAFAF8] hover:bg-slate-100 border border-[#E5E5DF] text-xs font-medium text-[#0F172A] transition-colors"
                >
                  Research Interests
                </Link>
                <Link
                  to="/settings"
                  className="px-3.5 py-2 rounded-lg bg-[#FAFAF8] hover:bg-slate-100 border border-[#E5E5DF] text-xs font-medium text-[#0F172A] transition-colors"
                >
                  Account Settings
                </Link>
              </div>
            </div>
          )}
        </section>
      </div>
    </WorkspaceLayout>
  );
};

export default HomeDashboard;
