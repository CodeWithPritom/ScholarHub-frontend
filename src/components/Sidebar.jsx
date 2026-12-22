import { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Home, Microscope, Library, BarChart3, Settings,
  ChevronLeft, ChevronRight, ChevronDown, X, Sparkles, History, Zap, Download,
  Newspaper, GraduationCap, BookOpen, MessageSquare, ShieldCheck, Dna, Clock, Database, Activity, Building2, PenTool, FileText, Users
} from 'lucide-react';
import { supabase } from '../supabaseClient';
import { toast } from 'sonner';
import logo from '../assets/images/logo.png';
import { getQuotaResetInfo } from '../utils/quotaUtils';
import { fetchLabAccess, fetchFamilyOverview, isActiveFamilyPro, clearWorkspaceCache } from '../utils/workspaceCache';
import { fetchActivePromo, isPromoEligibleForTier } from '../utils/promoOffers';

const EXPLORE_PATHS = ['/opportunities', '/datasets', '/news', '/academy', '/trials'];

const Sidebar = ({ mobileMenuOpen, setMobileMenuOpen, collapsed, setCollapsed, user, profile }) => {
  const location = useLocation();
  const navigate = useNavigate();

  const [historyHovered, setHistoryHovered] = useState(false);
  const [historySessions, setHistorySessions] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [popoverCoords, setPopoverCoords] = useState({ top: 0, left: 0 });
  const historyRef = useRef(null);
  const hoverTimeoutRef = useRef(null);
  const [computeCredits, setComputeCredits] = useState(500);
  const [totalCredits, setTotalCredits] = useState(500);
  const [savedPapersCount, setSavedPapersCount] = useState(0);
  const [exportCount, setExportCount] = useState(0);
  const [userTier, setUserTier] = useState('free');
  const [auditSessionCount, setAuditSessionCount] = useState(0);
  const [nextResetText, setNextResetText] = useState('');
  const [labPreviewAccess, setLabPreviewAccess] = useState(false);
  const [labProEntitlement, setLabProEntitlement] = useState(null);
  const [familyOverview, setFamilyOverview] = useState(null);
  const [activePromo, setActivePromo] = useState(null);
  const labProRef = useRef(false);
  const familyPoolRef = useRef(null);
  const prevUserIdRef = useRef(user?.id || null);

  useEffect(() => {
    let active = true;
    const loadPromo = async () => {
      const promo = await fetchActivePromo();
      if (active) setActivePromo(promo);
    };
    loadPromo();
    return () => {
      active = false;
    };
  }, []);

  const fetchCredits = useCallback(async () => {
    const uid = user?.id;
    const createdAt = user?.created_at;
    if (!uid) return;
    try {
      const { data } = await supabase
        .from('profiles')
        .select('compute_credits, total_credits, export_count, user_tier, last_reset_date, plan_expiry_date')
        .eq('id', uid)
        .maybeSingle();

      const { data: subData } = await supabase
        .from('subscriptions')
        .select('tier, expires_at')
        .eq('user_id', uid)
        .maybeSingle();

      let resolvedTier = (data?.user_tier || 'free').toLowerCase();

      if (subData) {
        if (subData.expires_at && new Date() > new Date(subData.expires_at)) {
          if (resolvedTier !== 'pro' && resolvedTier !== 'starter') {
            resolvedTier = 'free';
          }
        } else if (subData.tier && subData.tier !== 'free') {
          if (resolvedTier !== 'pro') {
            resolvedTier = subData.tier.toLowerCase();
          }
        }
      }

      const activeFamilyPool = familyPoolRef.current;
      const effectiveTier = resolvedTier === 'custom'
        ? 'custom'
        : (labProRef.current || activeFamilyPool)
        ? 'pro'
        : resolvedTier;
      const TIER_CREDIT_MAP = { free: 500, starter: 1500, pro: 3000, custom: 10000 };
      const maxCredits = Number(data?.total_credits) > 0 && effectiveTier === 'custom'
        ? Number(data.total_credits)
        : (Number(data?.total_credits) > 0 ? Number(data.total_credits) : (TIER_CREDIT_MAP[effectiveTier] || 500));

      if (activeFamilyPool?.pool) {
        setTotalCredits(Number(activeFamilyPool.pool.total_credits || 3000));
        setComputeCredits(Number(activeFamilyPool.pool.compute_credits ?? 0));
        setExportCount(Number(activeFamilyPool.pool.export_count ?? 0));
        const qInfo = getQuotaResetInfo(activeFamilyPool.pool.last_reset_date || createdAt);
        setNextResetText(qInfo.label);
      } else {
        setTotalCredits(maxCredits);

        if (data) {
          if (data.compute_credits !== null && data.compute_credits !== undefined) {
            setComputeCredits(Math.min(data.compute_credits, maxCredits));
          } else {
            setComputeCredits(maxCredits);
          }
          if (data.export_count !== null) setExportCount(data.export_count);
        }

        // Calculate Next Quota Refresh Date (Unified 7-day rolling cycle)
        const quotaInfo = getQuotaResetInfo(data?.last_reset_date || createdAt);
        setNextResetText(quotaInfo.label);
      }
      setUserTier(effectiveTier);

      const { count, error: countError } = await supabase
        .from('bookmarks')
        .select('id', { count: 'exact' })
        .eq('user_id', uid)
        .limit(1);
      if (!countError && count !== null) setSavedPapersCount(count);

      // Audit session count for quota meter
      const { count: auditCount, error: auditCountError } = await supabase
        .from('audit_history')
        .select('id', { count: 'exact' })
        .eq('user_id', uid)
        .limit(1);
      if (!auditCountError && auditCount !== null) setAuditSessionCount(auditCount);
    } catch (err) {
      console.error('Error fetching compute credits:', err);
    }
  }, [user?.id, user?.created_at]);

  const fetchCreditsRef = useRef(fetchCredits);
  useEffect(() => {
    fetchCreditsRef.current = fetchCredits;
  }, [fetchCredits]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) fetchCredits();
    });

    // Listen for custom window events triggered by API calls across the app
    const handleEvents = () => fetchCredits();
    const handleDirectCredits = (e) => {
      if (e?.detail?.remaining !== undefined && e.detail.remaining !== null) {
        setComputeCredits(e.detail.remaining);
      } else {
        fetchCredits();
      }
    };
    window.addEventListener('scholarhub:credits-updated', handleDirectCredits);
    window.addEventListener('credits_updated', handleDirectCredits);
    window.addEventListener('user-credits-updated', handleDirectCredits);
    window.addEventListener('zapsUpdated', handleDirectCredits);
    window.addEventListener('creditsUpdated', handleDirectCredits);
    window.addEventListener('bookmarkUpdated', handleEvents);
    window.addEventListener('exportUpdated', handleEvents);
    window.addEventListener('auditSessionDeleted', handleEvents);

    // 60-second background polling fallback (Realtime + events handle immediate sync)
    const interval = setInterval(fetchCredits, 60000);

    // Supabase Realtime Subscription for instantaneous DB updates
    let channel;
    const uid = user?.id;
    if (uid) {
      channel = supabase
        .channel(`sidebar_profile_${uid}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles', filter: `id=eq.${uid}` }, () => {
          fetchCredits();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'subscriptions', filter: `user_id=eq.${uid}` }, () => {
          fetchCredits();
        })
        .subscribe();
    }

    return () => {
      active = false;
      window.removeEventListener('scholarhub:credits-updated', handleDirectCredits);
      window.removeEventListener('credits_updated', handleDirectCredits);
      window.removeEventListener('user-credits-updated', handleDirectCredits);
      window.removeEventListener('zapsUpdated', handleDirectCredits);
      window.removeEventListener('creditsUpdated', handleDirectCredits);
      window.removeEventListener('bookmarkUpdated', handleEvents);
      window.removeEventListener('exportUpdated', handleEvents);
      window.removeEventListener('auditSessionDeleted', handleEvents);
      clearInterval(interval);
      if (channel) supabase.removeChannel(channel);
    };
  }, [user?.id, fetchCredits]);

  const fetchHistory = useCallback(async () => {
    const uid = user?.id;
    if (!uid) return;
    try {
      setLoadingHistory(true);
      const { data, error } = await supabase
        .from('audit_history')
        .select('id, title, workflow, papers, chat_history, created_at, updated_at')
        .eq('user_id', uid)
        .order('updated_at', { ascending: false })
        .limit(4);

      if (!error && data) {
        setHistorySessions(data);
      }
    } catch (err) {
      console.error('Error fetching sidebar history:', err);
    } finally {
      setLoadingHistory(false);
    }
  }, [user?.id]);

  useEffect(() => {
    let active = true;
    if (historyHovered && user?.id) {
      Promise.resolve().then(() => {
        if (active) fetchHistory();
      });
    }
    return () => { active = false; };
  }, [historyHovered, user?.id, fetchHistory]);

  const handleHistoryMouseEnter = () => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    setHistoryHovered(true);
    if (historyRef.current) {
      const rect = historyRef.current.getBoundingClientRect();
      setPopoverCoords({
        top: rect.top,
        left: rect.right + 12
      });
    }
  };

  const handleHistoryMouseLeave = () => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    hoverTimeoutRef.current = setTimeout(() => {
      setHistoryHovered(false);
    }, 200);
  };

  const handlePopoverMouseEnter = () => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    setHistoryHovered(true);
  };

  const handlePopoverMouseLeave = () => {
    setHistoryHovered(false);
  };

  const handleSessionClick = async (session) => {
    try {
      const loadingToast = toast.loading('Loading audit session...');
      const { data, error } = await supabase
        .from('audit_history')
        .select('id, user_id, title, papers, chat_history, workflow, created_at, updated_at')
        .eq('id', session.id)
        .single();

      toast.dismiss(loadingToast);
      if (error) throw error;

      setHistoryHovered(false);
      navigate('/auditor', { state: { reloadSession: data } });
      toast.success('Session loaded successfully');
    } catch (err) {
      toast.dismiss();
      console.error('Error reloading session:', err);
      toast.error('Failed to load session context.');
    }
  };

  const getRelativeTime = (timestamp) => {
    if (!timestamp) return '';
    const now = new Date();
    const then = new Date(timestamp);
    const diffMs = now - then;
    const diffMins = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffMins < 1) return 'just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    return `${diffDays}d ago`;
  };

  const isAdminUser = profile?.role === 'admin' || user?.email === 'arupbhowmikpritom@gmail.com';
  const userField = (profile?.academic_field || user?.user_metadata?.academic_field || '').toLowerCase();

  useEffect(() => {
    const uid = user?.id || null;
    // Immediately clear cross-account refs and cached entitlements whenever user changes or logs out
    familyPoolRef.current = null;
    labProRef.current = false;
    if (prevUserIdRef.current !== uid) {
      clearWorkspaceCache();
      prevUserIdRef.current = uid;
    }

    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      setFamilyOverview(null);
      setLabProEntitlement(null);
      setLabPreviewAccess(false);
      if (!uid) {
        setComputeCredits(500);
        setTotalCredits(500);
        setExportCount(0);
        setSavedPapersCount(0);
        setAuditSessionCount(0);
        setUserTier('free');
      }
    });

    if (!uid) {
      return () => {
        cancelled = true;
      };
    }

    const checkLabAndFamilyAccess = async ({ force = false } = {}) => {
      try {
        const [labRes, famRes] = await Promise.allSettled([
          fetchLabAccess(uid, { force }),
          fetchFamilyOverview(uid, { force }),
        ]);
        if (cancelled) return;
        if (labRes.status === 'fulfilled' && labRes.value) {
          const data = labRes.value;
          setLabPreviewAccess(Boolean(data.can_access));
          const entitlement = data.pro_entitlement || null;
          labProRef.current = Boolean(entitlement);
          setLabProEntitlement(entitlement);
        }
        if (famRes.status === 'fulfilled' && famRes.value) {
          const fData = famRes.value;
          setFamilyOverview(fData);
          const isActivePoolMember = isActiveFamilyPro(fData);
          familyPoolRef.current = isActivePoolMember ? fData : null;
        }
        fetchCreditsRef.current();
      } catch {
        // non-blocking
      }
    };
    checkLabAndFamilyAccess({ force: false });
    const onRefreshAccess = () => checkLabAndFamilyAccess({ force: true });
    window.addEventListener('scholarhub:lab-access-updated', onRefreshAccess);
    window.addEventListener('scholarhub:family-updated', onRefreshAccess);
    return () => {
      cancelled = true;
      window.removeEventListener('scholarhub:lab-access-updated', onRefreshAccess);
      window.removeEventListener('scholarhub:family-updated', onRefreshAccess);
    };
  }, [user?.id]);
  const isLifeScienceUser = /med|medic|clinic|bio|pharma|health|genet|nurs|neuro|immuno|onco|public health|life science|biochem|microbio|dent|vet/.test(userField);

  const [exploreOpen, setExploreOpen] = useState(() =>
    EXPLORE_PATHS.some((p) => location.pathname.startsWith(p))
  );
  const [moreToolsOpen, setMoreToolsOpen] = useState(() =>
    location.pathname.startsWith('/trials')
  );

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      if (EXPLORE_PATHS.some((p) => location.pathname.startsWith(p))) {
        setExploreOpen(true);
      }
      if (location.pathname.startsWith('/trials')) {
        setMoreToolsOpen(true);
      }
    });
    return () => { active = false; };
  }, [location.pathname]);

  const coreLinks = [
    { name: 'Home', path: '/', icon: <Home size={19} /> },
    { name: 'Find Papers', path: '/research', icon: <Microscope size={19} /> },
    { name: 'Research Agent', path: '/auditor', icon: <Sparkles size={19} /> },
    { name: 'Writing Studio', path: '/writing-studio', icon: <PenTool size={19} /> },
  ];

  const familyBadge = familyOverview?.in_group && familyOverview?.members?.length
    ? `${familyOverview.members.length}/${(familyOverview.group?.max_invited_members || 3) + 1}`
    : 'PRO';

  const workspaceLinks = [
    { name: 'Saved Papers', path: '/library', icon: <Library size={19} /> },
    { name: 'Recent Sessions', path: '/history', icon: <History size={19} /> },
    { name: 'Family Share', path: '/family-share', icon: <Users size={19} />, badge: familyBadge },
    { name: 'Research Lab', path: '/lab', icon: <Building2 size={19} />, comingSoon: !(labPreviewAccess || isAdminUser) },
    { name: 'Research Interests', path: '/research-dna', icon: <Dna size={19} /> },
  ];

  const exploreLinks = [
    { name: 'Scholarships & Grants', path: '/opportunities', icon: <GraduationCap size={19} /> },
    { name: 'Public Datasets', path: '/datasets', icon: <Database size={19} /> },
    { name: 'Research News', path: '/news', icon: <Newspaper size={19} /> },
    { name: 'Research Guides', path: '/academy', icon: <BookOpen size={19} /> },
    ...(isLifeScienceUser ? [{ name: 'Clinical Trials', path: '/trials', icon: <Activity size={19} /> }] : []),
  ];

  const renderNavLink = (item) => {
    const isActive = item.path === '/'
      ? location.pathname === '/'
      : location.pathname === item.path || (item.path === '/lab' && location.pathname.startsWith('/lab'));
    const isHistory = item.path === '/history';

    const linkClasses = `flex items-center ${collapsed ? 'lg:justify-center' : 'gap-3 px-3'} py-2 rounded-lg text-sm font-medium transition-colors group relative ${
      isActive
        ? 'bg-[#0F172A] text-white'
        : 'text-slate-700 hover:bg-slate-100/80 hover:text-[#0F172A]'
    }`;

    const linkContent = (
      <>
        <div
          className={`shrink-0 ${
            isActive
              ? 'text-white'
              : 'text-slate-500 group-hover:text-[#0F172A]'
          }`}
        >
          {item.icon}
        </div>
        <span className={`truncate whitespace-nowrap ${collapsed ? 'lg:hidden' : 'block'}`}>
          {item.name}
        </span>
        {item.comingSoon && !collapsed && (
          <span className="ml-auto px-1.5 py-0.5 text-[10px] font-medium rounded-md bg-slate-100 text-slate-500 border border-slate-200 shrink-0">
            Soon
          </span>
        )}
        {!item.comingSoon && item.badge && !collapsed && (
          <span className={`ml-auto px-1.5 py-0.5 text-[10px] font-semibold rounded-md shrink-0 tabular-nums ${
            isActive
              ? 'bg-white/15 text-white border border-white/25'
              : 'bg-indigo-50 text-[#315CFF] border border-indigo-200/80'
          }`}>
            {item.badge}
          </span>
        )}

        {collapsed && (
          <div className="hidden lg:block absolute left-16 bg-white text-[#0F172A] text-xs font-medium px-3 py-1.5 rounded-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-opacity whitespace-nowrap z-50 shadow-sm border border-slate-200">
            {item.comingSoon ? `${item.name} (Coming Soon)` : item.name}
          </div>
        )}
      </>
    );

    if (item.comingSoon) {
      return (
        <div
          key={item.path}
          title="Research Lab — Coming Soon"
          aria-disabled="true"
          className={`flex items-center ${collapsed ? 'lg:justify-center' : 'gap-3 px-3'} py-2 rounded-lg text-sm font-medium text-slate-400 cursor-not-allowed select-none group relative`}
        >
          {linkContent}
        </div>
      );
    }

    if (isHistory) {
      return (
        <Link
          key={item.path}
          to={item.path}
          ref={historyRef}
          onMouseEnter={handleHistoryMouseEnter}
          onMouseLeave={handleHistoryMouseLeave}
          onClick={() => setMobileMenuOpen(false)}
          className={linkClasses}
        >
          {linkContent}
        </Link>
      );
    }

    return (
      <Link
        key={item.path}
        to={item.path}
        data-tour={item.path === '/auditor' ? 'nav-auditor' : undefined}
        onClick={() => setMobileMenuOpen(false)}
        className={linkClasses}
      >
        {linkContent}
      </Link>
    );
  };

  const exportLimit = userTier === 'pro' ? 100 : userTier === 'starter' ? 50 : 10;

  return (
    <>
      {/* Mobile Backdrop */}
      <div
        className={`fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-[90] transition-opacity duration-200 lg:hidden ${mobileMenuOpen ? 'opacity-100 visible' : 'opacity-0 invisible'}`}
        onClick={() => setMobileMenuOpen(false)}
      />

      <div
        className={`fixed lg:relative top-0 left-0 bottom-0 z-[100] transition-[width,transform] duration-200 h-screen shrink-0 w-72 
          ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'} 
          ${collapsed ? 'lg:w-20' : 'lg:w-72'}
        `}
      >
        <aside className="w-full h-full bg-[#FAFAF8] border-r border-slate-200/80 flex flex-col overflow-x-hidden relative">

          {/* Header / Logo */}
          <div className={`h-16 flex items-center ${collapsed ? 'lg:justify-center' : 'justify-between px-5'} border-b border-slate-200/80 shrink-0`}>
            <Link to="/" className="flex items-center gap-2.5 overflow-hidden">
              <img src={logo} alt="ScholarHub AI" className="h-7 w-7 object-contain shrink-0" />
              <span className={`text-base font-semibold tracking-tight text-[#0F172A] whitespace-nowrap ${collapsed ? 'lg:hidden' : 'block'}`}>
                ScholarHub <span className="text-[#315CFF]">AI</span>
              </span>
            </Link>

            <button
              className={`lg:hidden p-2 text-slate-600 hover:text-[#0F172A] hover:bg-slate-100 rounded-lg transition-colors ${collapsed ? 'lg:hidden' : 'block'}`}
              onClick={() => setMobileMenuOpen(false)}
            >
              <X size={20} />
            </button>
          </div>

          {/* Navigation Links */}
          <div data-tour="sidebar-nav" className={`flex-1 overflow-y-auto py-4 ${collapsed ? 'lg:px-2' : 'px-3'} space-y-5 scrollbar-none`}>
            {/* Group 1: Core Research */}
            <div className="space-y-0.5">
              {!collapsed && (
                <div className="px-3 pb-1 text-xs font-semibold text-slate-400">
                  Core Research
                </div>
              )}
              {coreLinks.map(renderNavLink)}
            </div>

            {/* Group 2: My Workspace */}
            <div className={`space-y-0.5 ${collapsed ? 'pt-3 border-t border-slate-200/80' : ''}`}>
              {!collapsed && (
                <div className="px-3 pb-1 text-xs font-semibold text-slate-400">
                  My Workspace
                </div>
              )}
              {workspaceLinks.map(renderNavLink)}
            </div>

            {/* Group 3: Explore */}
            <div className={`space-y-0.5 ${collapsed ? 'pt-3 border-t border-slate-200/80' : ''}`}>
              {!collapsed ? (
                <button
                  type="button"
                  onClick={() => setExploreOpen((prev) => !prev)}
                  className="w-full flex items-center justify-between px-3 py-1.5 text-xs font-semibold text-slate-500 hover:text-[#0F172A] rounded-lg hover:bg-slate-100/80 transition-colors cursor-pointer"
                  aria-expanded={exploreOpen}
                >
                  <span>Explore</span>
                  <ChevronDown
                    size={14}
                    className={`transition-transform duration-150 ${exploreOpen ? 'rotate-180' : ''}`}
                  />
                </button>
              ) : null}

              {(collapsed || exploreOpen) && (
                <div className="space-y-0.5">
                  {exploreLinks.map(renderNavLink)}
                  {!isLifeScienceUser && !collapsed && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => setMoreToolsOpen((prev) => !prev)}
                        className="w-full flex items-center justify-between px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-[#0F172A] rounded-lg hover:bg-slate-100/80 transition-colors cursor-pointer"
                      >
                        <span>More Tools</span>
                        <ChevronDown
                          size={13}
                          className={`transition-transform duration-150 ${moreToolsOpen ? 'rotate-180' : ''}`}
                        />
                      </button>
                      {moreToolsOpen && (
                        <div className="mt-0.5 pl-1">
                          {renderNavLink({ name: 'Clinical Trials', path: '/trials', icon: <Activity size={18} /> })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Account & Utility */}
            <div className="pt-3 border-t border-slate-200/80 space-y-0.5">
              {renderNavLink({ name: 'Settings', path: '/settings', icon: <Settings size={19} /> })}
              {isAdminUser && renderNavLink({ name: 'Admin Panel', path: '/admin', icon: <ShieldCheck size={19} /> })}

              <button
                onClick={() => { setMobileMenuOpen(false); window.dispatchEvent(new Event('open-feedback-modal')); }}
                className={`w-full relative flex items-center ${collapsed ? 'lg:justify-center' : 'gap-3 px-3'} py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100/80 hover:text-[#0F172A] transition-colors group cursor-pointer`}
              >
                <div className="shrink-0 text-slate-500 group-hover:text-[#0F172A]">
                  <MessageSquare size={19} />
                </div>
                <span className={`truncate whitespace-nowrap ${collapsed ? 'lg:hidden' : 'block'}`}>
                  Feedback
                </span>
                {collapsed && (
                  <div className="hidden lg:block absolute left-16 bg-white text-[#0F172A] text-xs font-medium px-3 py-1.5 rounded-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-opacity whitespace-nowrap z-50 shadow-sm border border-slate-200">
                    Feedback
                  </div>
                )}
              </button>
            </div>

            {/* Quota Mini-Meter */}
            {user && (
              <div className={`mt-4 w-full pt-4 border-t border-slate-200/80 flex flex-col gap-3 ${collapsed ? 'items-center gap-4' : 'px-3'}`}>
                {!collapsed && (
                  <div className="flex flex-col gap-1 pb-1 border-b border-slate-100">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-600 truncate">
                        {isActiveFamilyPro(familyOverview)
                          ? 'Shared Family Pool'
                          : labProEntitlement
                          ? `Pro via ${labProEntitlement.lab_name}`
                          : 'Personal Credits'}
                      </span>
                      {nextResetText && (
                        <div
                          className="flex items-center gap-1 px-2 py-0.5 bg-indigo-50 border border-indigo-100 rounded-md text-[11px] font-medium text-indigo-700 cursor-help shrink-0"
                          title={`Your AI Credits and Export limits will automatically reset ${nextResetText.toLowerCase()}.`}
                        >
                          <Clock size={11} className="text-indigo-500 shrink-0" />
                          <span>{nextResetText}</span>
                        </div>
                      )}
                    </div>
                    {isActiveFamilyPro(familyOverview) && (
                      <span className="text-[10px] font-medium text-slate-500">
                        Shared across group{familyOverview?.members?.length ? ` · ${familyOverview.members.length} seats` : ''}
                      </span>
                    )}
                  </div>
                )}

                {/* AI Credits */}
                <div className="flex flex-col w-full">
                  <div className={`flex items-center justify-between mb-1 ${collapsed ? 'hidden' : 'flex'}`}>
                    <div className="flex items-center gap-1.5 text-slate-600">
                      <Zap size={13} className="text-indigo-600" />
                      <span className="text-xs font-medium text-slate-700">AI Credits</span>
                    </div>
                    <span className="text-xs font-medium text-slate-700 tabular-nums">{computeCredits} / {totalCredits}</span>
                  </div>
                  {collapsed ? (
                    <div className="text-indigo-600" title={`AI Credits: ${computeCredits} / ${totalCredits} Zaps (${nextResetText})`}>
                      <Zap size={18} />
                    </div>
                  ) : (
                    <div className="w-full h-1.5 bg-slate-200/70 rounded-full overflow-hidden" title={`AI Credits: ${computeCredits}/${totalCredits} Zaps - ${nextResetText}`}>
                      <div
                        className="h-full bg-[#315CFF] rounded-full transition-[width] duration-300"
                        style={{ width: `${Math.min(100, Math.max(0, (computeCredits / Math.max(1, totalCredits)) * 100))}%` }}
                      />
                    </div>
                  )}
                </div>

                {/* Exports Quota */}
                <div className="flex flex-col w-full">
                  <div className={`flex items-center justify-between mb-1 ${collapsed ? 'hidden' : 'flex'}`}>
                    <div className="flex items-center gap-1.5 text-slate-600">
                      <Download size={13} className="text-emerald-600" />
                      <span className="text-xs font-medium text-slate-700">Exports</span>
                    </div>
                    <span className="text-xs font-medium text-slate-700 tabular-nums">{exportCount} / {exportLimit}</span>
                  </div>
                  {collapsed ? (
                    <div className="text-emerald-600" title={`Exports Quota: ${exportCount} / ${exportLimit} (${nextResetText})`}>
                      <Download size={18} />
                    </div>
                  ) : (
                    <div className="w-full h-1.5 bg-slate-200/70 rounded-full overflow-hidden" title={`Exports Quota: ${exportCount}/${exportLimit} - ${nextResetText}`}>
                      <div
                        className="h-full bg-emerald-600 rounded-full transition-[width] duration-300"
                        style={{ width: `${Math.min(100, Math.max(0, (exportCount / Math.max(1, exportLimit)) * 100))}%` }}
                      />
                    </div>
                  )}
                </div>

                {/* Saved Papers */}
                <div className="flex flex-col w-full">
                  <div className={`flex items-center justify-between mb-1 ${collapsed ? 'hidden' : 'flex'}`}>
                    <div className="flex items-center gap-1.5 text-slate-600">
                      <Library size={13} className="text-amber-600" />
                      <span className="text-xs font-medium text-slate-700">Saved Papers</span>
                    </div>
                    <span className="text-xs font-medium text-slate-700 tabular-nums">{savedPapersCount} / 200</span>
                  </div>
                  {collapsed ? (
                    <div className="text-amber-600" title={`Saved Papers: ${savedPapersCount} / 200`}>
                      <Library size={18} />
                    </div>
                  ) : (
                    <div className="w-full h-1.5 bg-slate-200/70 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-amber-500 rounded-full transition-[width] duration-300"
                        style={{ width: `${Math.min(100, Math.max(0, (savedPapersCount / 200) * 100))}%` }}
                      />
                    </div>
                  )}
                </div>

                {/* Sessions Quota */}
                <div className="flex flex-col w-full">
                  <div className={`flex items-center justify-between mb-1 ${collapsed ? 'hidden' : 'flex'}`}>
                    <div className="flex items-center gap-1.5 text-slate-600">
                      <BarChart3 size={13} className="text-slate-600" />
                      <span className="text-xs font-medium text-slate-700">Sessions</span>
                    </div>
                    <span className={`text-xs font-medium tabular-nums ${auditSessionCount >= 100 ? 'text-amber-700' : 'text-slate-700'}`}>{auditSessionCount} / 100</span>
                  </div>
                  {collapsed ? (
                    <div className={auditSessionCount >= 100 ? 'text-amber-600' : 'text-slate-600'} title={`Sessions: ${auditSessionCount} / 100`}>
                      <BarChart3 size={18} />
                    </div>
                  ) : (
                    <div className="w-full h-1.5 bg-slate-200/70 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-[width] duration-300 ${auditSessionCount >= 100 ? 'bg-amber-500' : 'bg-slate-600'}`}
                        style={{ width: `${Math.min(100, Math.max(0, (auditSessionCount / 100) * 100))}%` }}
                      />
                    </div>
                  )}
                </div>

                {/* Persistent Upgrade Plan CTA for Free / Starter Users */}
                {!isAdminUser && !labProEntitlement && !isActiveFamilyPro(familyOverview) && (userTier === 'free' || userTier === 'starter') && (() => {
                  const isLowCredits = (computeCredits / Math.max(1, totalCredits)) <= 0.2;
                  const promoEligible = isPromoEligibleForTier(activePromo, userTier, isAdminUser);
                  const upgradeTo = promoEligible && activePromo?.code
                    ? `/pricing?coupon=${encodeURIComponent(activePromo.code)}`
                    : '/pricing';
                  const ctaLabel = userTier === 'starter' ? 'Upgrade to Pro' : 'Upgrade Plan';
                  const badgeText = promoEligible ? (activePromo?.badge_text || `${activePromo?.discount_percent}% Off`) : null;

                  if (collapsed) {
                    return (
                      <Link
                        to={upgradeTo}
                        onClick={() => setMobileMenuOpen(false)}
                        title={badgeText ? `${ctaLabel} (${badgeText})` : ctaLabel}
                        className={`p-2 rounded-lg transition-colors ${
                          isLowCredits
                            ? 'bg-[#315CFF] text-white hover:bg-[#2547d0]'
                            : 'bg-[#0F172A] text-white hover:bg-slate-800'
                        }`}
                      >
                        <Sparkles size={16} />
                      </Link>
                    );
                  }

                  return (
                    <Link
                      to={upgradeTo}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`mt-1 w-full py-2 px-3 rounded-lg text-xs font-semibold transition-colors flex items-center justify-between gap-2 ${
                        isLowCredits
                          ? 'bg-[#315CFF] hover:bg-[#2547d0] text-white'
                          : userTier === 'free'
                          ? 'bg-[#0F172A] hover:bg-slate-800 text-white'
                          : 'bg-white hover:bg-slate-100 text-[#0F172A] border border-slate-300'
                      }`}
                    >
                      <span className="truncate">{ctaLabel}</span>
                      {badgeText && (
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                          isLowCredits || userTier === 'free'
                            ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}>
                          {badgeText}
                        </span>
                      )}
                    </Link>
                  );
                })()}
              </div>
            )}
          </div>
        </aside>

        {/* Hover Popover Dropdown for Recent Sessions */}
        {historyHovered && (
          <div
            onMouseEnter={handlePopoverMouseEnter}
            onMouseLeave={handlePopoverMouseLeave}
            style={{
              position: 'fixed',
              top: popoverCoords.top,
              left: popoverCoords.left,
            }}
            className="z-[250] w-80 bg-white border border-slate-200 shadow-lg rounded-xl p-2 origin-left"
          >
            <div className="px-3 py-2 border-b border-slate-100 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">
                Recent Sessions
              </span>
              {loadingHistory && (
                <div className="w-3 h-3 border-2 border-[#315CFF] border-t-transparent rounded-full animate-spin" />
              )}
            </div>

            <div className="py-1 max-h-64 overflow-y-auto space-y-0.5">
              {!user ? (
                <div className="px-4 py-6 text-center text-xs text-slate-600 font-medium">
                  Log in to view sessions
                </div>
              ) : historySessions.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-slate-600 font-medium">
                  No sessions found
                </div>
              ) : (
                historySessions.map((session) => (
                  <button
                    key={session.id}
                    onClick={() => handleSessionClick(session)}
                    className="w-full flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-slate-100/80 transition-colors text-left group cursor-pointer"
                  >
                    <span className="text-slate-500 shrink-0">
                      {session.workflow === 'research' ? <Microscope size={15} /> : <FileText size={15} />}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-slate-800 group-hover:text-[#315CFF] transition-colors truncate">
                        {session.title || 'Untitled Session'}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                        {session.papers?.length || 0} papers · {getRelativeTime(session.updated_at || session.created_at)}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>

            <Link
              to="/history"
              onClick={() => setHistoryHovered(false)}
              className="flex items-center justify-center py-2 mt-1 border-t border-slate-100 text-xs font-semibold text-[#315CFF] hover:text-[#2547d0] bg-slate-50 hover:bg-slate-100/70 rounded-b-lg transition-colors"
            >
              View all sessions →
            </Link>
          </div>
        )}

        {/* Floating Desktop Collapse Toggle */}
        <button
          onClick={() => setCollapsed(!collapsed)}
          title={collapsed ? "Expand Menu" : "Collapse Menu"}
          className="hidden lg:flex absolute -right-3.5 top-1/2 -translate-y-1/2 z-[200] w-7 h-7 bg-white border border-slate-200 text-slate-600 hover:text-[#0F172A] rounded-full items-center justify-center shadow-xs transition-colors cursor-pointer"
        >
          {collapsed ? <ChevronRight size={14} strokeWidth={2.5} /> : <ChevronLeft size={14} strokeWidth={2.5} />}
        </button>
      </div>
    </>
  );
};

export default Sidebar;
