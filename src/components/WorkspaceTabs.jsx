import { memo, useState, useEffect } from 'react';
import { useLocation, Link, useNavigate } from 'react-router-dom';
import { User, Menu, ChevronDown, ShieldAlert, MessageCircle, LogOut, HelpCircle, ArrowUpRight, ShieldCheck } from 'lucide-react';
import NotificationBell from './NotificationBell';
import GiftOfferPopover from './GiftOfferPopover';
import { fetchActivePromo, isPromoEligibleForTier } from '../utils/promoOffers';
import { fetchWorkspaceEntitlements, resolveEffectiveTier } from '../utils/workspaceCache';

const WorkspaceTabs = memo(({ user, profile, onLogout, toggleMobileMenu, hasPageGuide = false, onOpenPageGuide }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [activePromo, setActivePromo] = useState(null);
  const [entitlements, setEntitlements] = useState({ labAccess: null, familyOverview: null });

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

  useEffect(() => {
    const uid = user?.id;
    if (!uid) return undefined;
    let cancelled = false;
    const syncEntitlements = async ({ force = false } = {}) => {
      try {
        const res = await fetchWorkspaceEntitlements(uid, { force });
        if (!cancelled && res) {
          setEntitlements({
            labAccess: res.labAccess || null,
            familyOverview: res.familyOverview || null,
          });
        }
      } catch {
        // non-blocking
      }
    };
    syncEntitlements({ force: false });
    const onRefresh = () => syncEntitlements({ force: true });
    window.addEventListener('scholarhub:lab-access-updated', onRefresh);
    window.addEventListener('scholarhub:family-updated', onRefresh);
    return () => {
      cancelled = true;
      window.removeEventListener('scholarhub:lab-access-updated', onRefresh);
      window.removeEventListener('scholarhub:family-updated', onRefresh);
    };
  }, [user?.id]);

  // Clean breadcrumb aligned with unified Sidebar labels
  const getBreadcrumb = () => {
    const path = location.pathname;
    if (path === '/') return 'Home';
    if (path.startsWith('/research-dna')) return 'Research Interests';
    if (path.startsWith('/research')) return 'Find Papers';
    if (path.startsWith('/auditor')) return 'Research Agent';
    if (path.startsWith('/writing-studio')) return 'Writing Studio';
    if (path.startsWith('/library')) return 'Saved Papers';
    if (path.startsWith('/history')) return 'Recent Sessions';
    if (path.startsWith('/lab')) return 'Research Lab';
    if (path.startsWith('/opportunities')) return 'Scholarships & Grants';
    if (path.startsWith('/datasets')) return 'Public Datasets';
    if (path.startsWith('/news')) return 'Research News';
    if (path.startsWith('/academy')) return 'Research Guides';
    if (path.startsWith('/trials')) return 'Clinical Trials';
    if (path.startsWith('/profile')) return 'Profile';
    if (path.startsWith('/settings')) return 'Settings';
    if (path.startsWith('/admin')) return 'Admin Panel';
    return 'Workspace';
  };

  const redirectParam = encodeURIComponent(`${location.pathname}${location.search || ''}`);
  const {
    personalTier,
    effectiveTier,
    hasFamilyPro,
    hasLabPro,
    isAdmin,
  } = resolveEffectiveTier({
    profile,
    user,
    labAccess: entitlements.labAccess,
    familyOverview: entitlements.familyOverview,
  });
  const showGiftPill = Boolean(user) && isPromoEligibleForTier(activePromo, effectiveTier, isAdmin);
  const pricingHref = showGiftPill && activePromo?.code
    ? `/pricing?coupon=${encodeURIComponent(activePromo.code)}`
    : '/pricing';

  return (
    <div className="w-full bg-[#FAFAF8] border-b border-[#E5E5DF] h-16 shrink-0 flex items-center justify-between px-4 md:px-8 z-50">
      {/* Left: Mobile Toggle & Breadcrumb */}
      <div className="flex items-center gap-2 sm:gap-4 min-w-0">
        <button
          data-tour="mobile-menu-btn"
          onClick={toggleMobileMenu}
          className="lg:hidden p-2.5 -ml-2 text-slate-700 hover:text-[#0F172A] hover:bg-[#F3F3EF] rounded-xl transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
          aria-label="Toggle mobile menu"
        >
          <Menu size={20} />
        </button>
        <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A] tracking-tight truncate">
          <Link to="/" className="text-slate-500 hover:text-[#0F172A] transition-colors">ScholarHub</Link>
          <span className="text-slate-400">/</span>
          <span className="truncate">{getBreadcrumb()}</span>
        </div>
      </div>

      {/* Right: Gift Offer Pill + Upgrade / Tier Status + Bell + Guide + Profile */}
      <div className="flex items-center justify-end gap-2 shrink-0">
        {showGiftPill && <GiftOfferPopover promo={activePromo} />}

        {user && !isAdmin && effectiveTier === 'free' && (
          <Link
            to={pricingHref}
            className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[34px] rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-medium transition-colors"
          >
            <span>Upgrade</span>
            <ArrowUpRight size={13} className="hidden sm:inline" />
          </Link>
        )}

        {user && !isAdmin && effectiveTier === 'starter' && (
          <Link
            to={pricingHref}
            className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[34px] rounded-lg bg-white hover:bg-slate-100 text-[#0F172A] border border-slate-300 text-xs font-medium transition-colors"
          >
            <span className="hidden sm:inline">Upgrade to Pro</span>
            <span className="sm:hidden">Pro</span>
          </Link>
        )}

        {user && (isAdmin || effectiveTier === 'pro') && (
          <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
            <ShieldCheck size={13} />
            <span>
              {hasFamilyPro && personalTier !== 'pro'
                ? 'Family Pro'
                : hasLabPro
                ? 'Lab Pro'
                : isAdmin
                ? 'Admin'
                : 'Pro'}
            </span>
          </span>
        )}

        {user && <NotificationBell user={user} />}
        {user && hasPageGuide && onOpenPageGuide && (
          <button
            type="button"
            onClick={onOpenPageGuide}
            title="Page Guide — Replay quick walkthrough"
            aria-label="Open page guide"
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 min-h-[34px] min-w-[34px] rounded-lg border border-[#E5E5DF] bg-white hover:bg-[#F3F3EF] text-slate-600 hover:text-[#315CFF] text-xs font-medium transition-colors cursor-pointer"
          >
            <HelpCircle size={15} />
            <span className="hidden sm:inline">Guide</span>
          </button>
        )}
        {user ? (
          <div className="relative" onMouseEnter={() => setDropdownOpen(true)} onMouseLeave={() => setDropdownOpen(false)}>
            <div className="flex items-center gap-2 px-3 py-1.5 bg-[#F3F3EF] hover:bg-[#E5E5DF] rounded-lg border border-[#E5E5DF] transition-colors cursor-pointer">
              <User size={15} className="text-[#0F172A]" />
              <span className="text-xs font-medium text-[#0F172A] max-w-[80px] lg:max-w-[120px] truncate hidden sm:block">
                {user.email?.split('@')[0]}
              </span>
              <ChevronDown size={14} className="text-slate-600 ml-0.5" />
            </div>

            {/* Dropdown Menu */}
            <div className={`absolute right-0 top-full mt-1.5 w-60 bg-white border border-[#E5E5DF] shadow-md rounded-xl p-2 transition-[opacity,transform] duration-150 ${dropdownOpen ? 'opacity-100 visible translate-y-0' : 'opacity-0 invisible translate-y-1 pointer-events-none'}`}>
              <div className="px-3 py-2.5 border-b border-slate-100 mb-1.5">
                <p className="text-xs font-medium text-slate-600 truncate">{user.email}</p>
              </div>
              <Link to="/profile" onClick={() => setDropdownOpen(false)} className="flex items-center gap-3 px-3 py-2 text-xs font-medium text-[#0F172A] hover:text-[#315CFF] hover:bg-slate-50 rounded-lg transition-colors">
                <User size={16} className="text-slate-600" /> Account
              </Link>
              {isAdmin && (
                <Link to="/admin" onClick={() => setDropdownOpen(false)} className="flex items-center gap-3 px-3 py-2 text-xs font-medium text-amber-700 hover:bg-amber-50 rounded-lg transition-colors">
                  <ShieldAlert size={16} /> Admin Panel
                </Link>
              )}
              <a href="https://wa.me/8801853343176" target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 px-3 py-2 text-xs font-medium text-[#0F172A] hover:text-[#315CFF] hover:bg-slate-50 rounded-lg transition-colors">
                <MessageCircle size={16} className="text-slate-600" /> Support
              </a>
              <button
                type="button"
                onClick={onLogout}
                className="w-full flex items-center gap-3 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 rounded-lg transition-colors text-left mt-1 border-t border-slate-100 pt-2.5 cursor-pointer"
              >
                <LogOut size={16} /> Log Out
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate(`/auth?redirect=${redirectParam}`)}
              className="px-3.5 py-1.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-medium rounded-lg transition-colors cursor-pointer"
            >
              Log In
            </button>
            <button
              type="button"
              onClick={() => navigate(`/auth?mode=register&redirect=${redirectParam}`)}
              className="px-3.5 py-1.5 bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-medium rounded-lg transition-colors cursor-pointer"
            >
              Sign Up Free
            </button>
          </div>
        )}
      </div>
    </div>
  );
});

export default WorkspaceTabs;
