/**
 * App.jsx — Routing Shell & Global State
 * All business components live in components/ and pages/.
 * This file only manages: Auth state, Presence, and Route definitions.
 */

import React, { useState, useEffect, useCallback, Suspense, useRef } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useSearchParams, useLocation } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { supabase } from './supabaseClient'
import { ensureDeviceIsRegistered, handlePasswordResetDeviceOverride, resetDeviceSyncCache } from './utils/deviceSync'
import {
  clearWorkspaceCache,
  fetchWorkspaceEntitlements,
  resolveEffectiveTier,
} from './utils/workspaceCache'
import { SESSION_EXPIRED_EVENT, apiFetch } from './utils/api'
import { 
  Dna, X, CreditCard, 
  GraduationCap, Sparkles, AlertCircle, Loader2, ArrowRight
} from 'lucide-react'
import { Toaster } from 'sonner'

// Pages
import Auth from './Auth'
import LandingPage from './pages/LandingPage'
import PrivacyPolicy from './pages/PrivacyPolicy'
import TermsOfService from './pages/TermsOfService'
import RefundPolicy from './pages/RefundPolicy'
import { lazyWithRetry } from './utils/lazyWithRetry'

const AgentFeature = lazyWithRetry(() => import('./pages/features/AgentFeature'))
const VisionRagFeature = lazyWithRetry(() => import('./pages/features/VisionRagFeature'))
const DiscoveryFeature = lazyWithRetry(() => import('./pages/features/DiscoveryFeature'))
const HubFeature = lazyWithRetry(() => import('./pages/features/HubFeature'))
const AcademyFeature = lazyWithRetry(() => import('./pages/features/AcademyFeature'))
const AuditorFeature = lazyWithRetry(() => import('./pages/features/AuditorFeature'))
const ResearchPage = lazyWithRetry(() => import('./ResearchPage'))
const HomeDashboard = lazyWithRetry(() => import('./pages/HomeDashboard'))
const SuccessStories3D = lazyWithRetry(() => import('./pages/SuccessStories3D'))
const Auditor = lazyWithRetry(() => import('./pages/Auditor'))
const HistoryExplorer = lazyWithRetry(() => import('./pages/HistoryExplorer'))
const NewsHub = lazyWithRetry(() => import('./pages/NewsHub'))
const OpportunityHub = lazyWithRetry(() => import('./pages/OpportunityHub'))
const AcademyHub = lazyWithRetry(() => import('./pages/AcademyHub'))
const ResearchDNAPage = lazyWithRetry(() => import('./pages/ResearchDNAPage'))
const PublicResearchDNAPage = lazyWithRetry(() => import('./pages/PublicResearchDNAPage'))
const PublicReportPage = lazyWithRetry(() => import('./pages/PublicReportPage'))
const PublicCollectionPage = lazyWithRetry(() => import('./pages/PublicCollectionPage'))
const WritingScoreCardPage = lazyWithRetry(() => import('./pages/WritingScoreCardPage'))
const PublicResearcherProfile = lazyWithRetry(() => import('./pages/PublicResearcherProfile'))
const Press = lazyWithRetry(() => import('./pages/Press'))
const PressReleaseDetail = lazyWithRetry(() => import('./pages/PressReleaseDetail'))
const DataHub = lazyWithRetry(() => import('./pages/DataHub'))
const TrialsHub = lazyWithRetry(() => import('./pages/TrialsHub'))
const UnsubscribePage = lazyWithRetry(() => import('./pages/UnsubscribePage'))
const WritingStudio = lazyWithRetry(() => import('./pages/WritingStudio'))
const ResearchLab = lazyWithRetry(() => import('./pages/ResearchLab'))
const FamilySharePage = lazyWithRetry(() => import('./pages/FamilySharePage'))
const MyLibrary = lazyWithRetry(() => import('./MyLibrary'))
const Settings = lazyWithRetry(() => import('./Settings'))
const VerifyEmail = lazyWithRetry(() => import('./VerifyEmail'))
const Archive = lazyWithRetry(() => import('./pages/Archive'))
const Resources = lazyWithRetry(() => import('./pages/Resources'))
const Pricing = lazyWithRetry(() => import('./pages/Pricing'))
const Cart = lazyWithRetry(() => import('./pages/Cart'))
const AdminPanel = lazyWithRetry(() => import('./pages/AdminPanel'))
const Profile = lazyWithRetry(() => import('./pages/Profile'))
const About = lazyWithRetry(() => import('./pages/About'))

// Components
import PaperDetail from './components/PaperDetail'
import AIReport from './components/AIReport'
import SupportBot from './components/SupportBot'
import CookieBanner from './components/CookieBanner'
import FounderWelcomeModal from './components/FounderWelcomeModal'
import MobileBottomNav from './components/MobileBottomNav'
import { GoogleAnalyticsTracker } from './utils/analytics'

class AppRootErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(error, errorInfo) {
    console.error("[AppRootErrorBoundary] Caught unhandled error:", error, errorInfo);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center">
          <div className="w-16 h-16 bg-indigo-600/20 text-indigo-400 rounded-2xl flex items-center justify-center mb-4 border border-indigo-500/30">
            <Sparkles size={28} />
          </div>
          <h2 className="text-xl font-black mb-2">ScholarHub Workspace Refresh</h2>
          <p className="text-xs text-slate-400 max-w-sm mb-6 leading-relaxed">
            A new application version or update was deployed. Please reload to sync the latest modules.
          </p>
          <button
            onClick={() => {
              window.sessionStorage.clear();
              window.location.reload();
            }}
            className="px-6 py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-lg cursor-pointer"
          >
            Reload Workspace
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function SessionExpiryRedirector({ sessionExpired }) {
  const navigate = useNavigate();
  useEffect(() => {
    if (sessionExpired) {
      navigate('/pricing', { replace: true });
    }
  }, [sessionExpired, navigate]);
  return null;
}

function AuthRouteHandler({ user }) {
  const [searchParams] = useSearchParams();
  const rawRedirect = searchParams.get('redirect');
  const redirectTo = rawRedirect && rawRedirect.startsWith('/') && !rawRedirect.startsWith('//') ? rawRedirect : null;

  if (user) {
    if (redirectTo) {
      return <Navigate to={redirectTo} replace />;
    }
    return <Navigate to="/" replace />;
  }

  return <Auth />;
}

const ProfileSetupModal = ({ isOpen, user, onClose }) => {
  const [fullName, setFullName] = useState(user?.user_metadata?.full_name || '');
  const [academicField, setAcademicField] = useState(user?.user_metadata?.academic_field || '');
  const [customField, setCustomField] = useState('');
  const [academicStatus, setAcademicStatus] = useState(user?.user_metadata?.academic_status || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!fullName || !fullName.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (!academicField) {
      setError('Please select your research discipline.');
      return;
    }
    if (academicField === 'Others' && !customField.trim()) {
      setError('Please specify your domain.');
      return;
    }
    if (!academicStatus) {
      setError('Please select your academic status.');
      return;
    }
    setLoading(true);
    setError(null);

    const finalField = academicField === 'Others' ? customField.trim() : academicField;
    const trimmedName = fullName.trim();

    try {
      // 1. Persist directly via Backend Onboarding Endpoint (Service Role bypasses all RLS)
      try {
        await apiFetch('/api/auth/onboarding', {
          method: 'POST',
          body: JSON.stringify({
            full_name: trimmedName,
            academic_field: finalField,
            academic_status: academicStatus
          })
        });
      } catch (beErr) {
        console.warn('[ProfileSetupModal] Backend onboarding API notice:', beErr);
      }

      // 2. Double assurance: Supabase Auth & Database Upsert
      try {
        await supabase.auth.updateUser({
          data: {
            full_name: trimmedName,
            academic_field: finalField,
            academic_status: academicStatus
          }
        });
      } catch (authErr) {
        console.warn('[ProfileSetupModal] Auth updateUser notice:', authErr);
      }

      if (user) {
        try {
          await supabase.from('profiles').update({
            full_name: trimmedName,
            academic_field: finalField,
            academic_status: academicStatus
          }).eq('id', user.id);
        } catch (dbErr) {
          console.warn('[ProfileSetupModal] Supabase DB update notice:', dbErr);
        }
      }

      onClose({
        full_name: trimmedName,
        academic_field: finalField,
        academic_status: academicStatus,
        status: 'active'
      });
    } catch (err) {
      setError(err.message || 'Failed to save profile. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      <div 
        className="fixed inset-0 z-[99999] overflow-y-auto bg-slate-950/70 backdrop-blur-md p-4 sm:p-6 flex min-h-full items-center justify-center animate-in fade-in duration-200"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className="bg-white rounded-3xl shadow-[0_25px_70px_-15px_rgba(15,23,42,0.35)] border border-slate-200/80 p-6 sm:p-8 max-w-md w-full relative z-10 my-auto max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto overscroll-contain"
        >
          {/* Header Badge & Title */}
          <div className="text-center mb-6">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-500 text-white shadow-lg shadow-blue-500/30 mb-4 ring-4 ring-blue-50">
              <GraduationCap size={28} className="animate-pulse" />
            </div>
            <h2 className="text-2xl sm:text-[26px] font-black text-slate-900 tracking-tight">
              Set Up Research Identity
            </h2>
            <p className="text-xs sm:text-sm font-medium text-slate-500 mt-2 leading-relaxed max-w-xs mx-auto">
              Personalize your literature discovery feeds, AI synthesize tools, and compute workspace.
            </p>
          </div>

          {error && (
            <motion.div 
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-3.5 bg-red-50 border border-red-200/80 text-red-700 rounded-2xl text-xs sm:text-sm font-bold mb-5 flex items-center gap-2.5"
            >
              <AlertCircle size={16} className="shrink-0 text-red-600" />
              <span>{error}</span>
            </motion.div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Full Name */}
            <div>
              <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider mb-1.5">
                Full Name <span className="text-blue-600">*</span>
              </label>
              <input 
                type="text" 
                required 
                placeholder="e.g. Dr. Alex Morgan" 
                value={fullName} 
                onChange={e => setFullName(e.target.value)} 
                disabled={loading}
                className="w-full bg-slate-50/80 border border-slate-200 rounded-xl px-4 py-3 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 outline-none transition-all"
              />
            </div>

            {/* Academic Field */}
            <div>
              <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider mb-1.5">
                Primary Research Discipline <span className="text-blue-600">*</span>
              </label>
              <select 
                value={academicField} 
                onChange={e => setAcademicField(e.target.value)} 
                disabled={loading}
                className="w-full bg-slate-50/80 border border-slate-200 rounded-xl px-4 py-3 text-sm font-semibold text-slate-900 focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 outline-none transition-all cursor-pointer"
              >
                <option value="" disabled>Select your research discipline...</option>
                <option value="Genetic Eng. & Biotech (GEB)">Genetic Eng. & Biotech (GEB)</option>
                <option value="Pharmacy & Pharmacology">Pharmacy & Pharmacology</option>
                <option value="Engineering/CS">Engineering / Computer Science</option>
                <option value="Physics">Physics & Quantum Science</option>
                <option value="Mathematics">Mathematics & Computation</option>
                <option value="Social Sciences">Social Sciences & Humanities</option>
                <option value="Law / Legal Studies">Law / Legal Studies</option>
                <option value="Chemistry / Pharmacy">Chemistry / Pharmacy</option>
                <option value="Others">Others (Custom Domain)</option>
              </select>
            </div>

            {/* Custom Field Input */}
            {academicField === 'Others' && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
              >
                <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider mb-1.5">
                  Specify Your Domain <span className="text-blue-600">*</span>
                </label>
                <input 
                  type="text" 
                  required 
                  placeholder="e.g. Neuroscience, Botany, Astrophysics" 
                  value={customField} 
                  onChange={e => setCustomField(e.target.value)} 
                  disabled={loading}
                  className="w-full bg-slate-50/80 border border-slate-200 rounded-xl px-4 py-3 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 outline-none transition-all"
                />
              </motion.div>
            )}

            {/* Academic Status */}
            <div>
              <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider mb-1.5">
                Academic Role / Status <span className="text-blue-600">*</span>
              </label>
              <select 
                value={academicStatus} 
                onChange={e => setAcademicStatus(e.target.value)} 
                disabled={loading}
                className="w-full bg-slate-50/80 border border-slate-200 rounded-xl px-4 py-3 text-sm font-semibold text-slate-900 focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 outline-none transition-all cursor-pointer"
              >
                <option value="" disabled>Select your academic status...</option>
                <option value="Undergrad">Undergraduate Student</option>
                <option value="Masters">Graduate / Master's Researcher</option>
                <option value="PhD / Postdoc">PhD Candidate / Postdoctoral Fellow</option>
                <option value="Faculty">Faculty / Professor / Lab PI</option>
                <option value="Independent">Independent Scholar / Industry Scientist</option>
              </select>
            </div>

            {/* Submit Button */}
            <div className="pt-2">
              <button 
                type="submit" 
                disabled={loading}
                className="w-full py-3.5 px-6 bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl text-sm font-black tracking-wide transition-all shadow-lg shadow-blue-600/25 hover:shadow-blue-600/40 hover:scale-[1.01] active:scale-[0.99] flex justify-center items-center gap-2 cursor-pointer disabled:opacity-70 disabled:pointer-events-none"
              >
                {loading ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    <span>Configuring Workspace...</span>
                  </>
                ) : (
                  <>
                    <span>Enter Research Hub</span>
                    <ArrowRight size={16} />
                  </>
                )}
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

const ProtectedRoute = React.memo(({ user, children }) => {
  const location = useLocation();
  if (!user) {
    const target = `${location.pathname || ''}${location.search || ''}`;
    const hasFamilyInvite = location.pathname === '/family-share' && Boolean(new URLSearchParams(location.search || '').get('invite'));
    const modePrefix = hasFamilyInvite ? 'mode=register&' : '';
    const redirectParam = target && target !== '/' && !target.startsWith('/auth')
      ? `?${modePrefix}redirect=${encodeURIComponent(target)}`
      : (hasFamilyInvite ? '?mode=register' : '');
    return <Navigate to={`/auth${redirectParam}`} replace />;
  }
  if (user && !user.email_confirmed_at) return <Navigate to="/verify-email" replace />;
  return <>{children}</>;
});

function App() {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [isInitializing, setIsInitializing] = useState(true)
  const [liveUsersCount, setLiveUsersCount] = useState(1)
  const [totalMembersCount, setTotalMembersCount] = useState(0) // Real count via RPC
  const [sessionExpired, setSessionExpired] = useState(false)
  const [expiryMessage, setExpiryMessage] = useState('')
  const [needsOnboarding, setNeedsOnboarding] = useState(false)
  const isFirstLoad = useRef(true)
  const isFirstMount = useRef(true)
  const initialLoadComplete = useRef(false)
  const isInitialLoad = useRef(true)
  const userRef = useRef(user)
  const entitlementsRef = useRef({ labAccess: null, familyOverview: null })

  const applyEntitlementsToProfile = useCallback((baseProfile, userObj, ent = entitlementsRef.current) => {
    if (!baseProfile) return baseProfile
    const resolved = resolveEffectiveTier({
      profile: { ...baseProfile, personal_tier: baseProfile.user_tier || baseProfile.tier || 'free' },
      user: userObj,
      labAccess: ent?.labAccess,
      familyOverview: ent?.familyOverview,
    })
    return {
      ...baseProfile,
      personal_tier: resolved.personalTier,
      effective_tier: resolved.effectiveTier,
      has_family_pro: resolved.hasFamilyPro,
      family_group_name: resolved.familyGroupName,
      family_is_owner: resolved.familyIsOwner,
      family_pool: resolved.familyPool,
      has_lab_pro: resolved.hasLabPro,
      lab_pro_active: resolved.hasLabPro,
      lab_pro_entitlement: ent?.labAccess?.pro_entitlement || null,
    }
  }, [])

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  // ─── Global 402 Session Expiry Handler ───
  const handleSessionExpiry = useCallback((e) => {
    const detail = e.detail || 'Your premium plan has expired.';
    setExpiryMessage(detail);
    setSessionExpired(true);

    setProfile(prev => {
      if (!prev) return prev;
      return { ...prev, user_tier: 'free', tier: 'free' };
    });

    setTimeout(() => setSessionExpired(false), 8000);
  }, []);

  useEffect(() => {
    window.addEventListener(SESSION_EXPIRED_EVENT, handleSessionExpiry);
    return () => {
      window.removeEventListener(SESSION_EXPIRED_EVENT, handleSessionExpiry);
    };
  }, [handleSessionExpiry]);

  // ─── Fetch Total Members ───
  useEffect(() => {
    const fetchTotalMembers = async () => {
      try {
        const { data, error } = await supabase.rpc('get_total_user_count')
        if (!error && data !== null) setTotalMembersCount(data)
      } catch (e) { /* ignore */ }
    }
    fetchTotalMembers()
  }, [])

  const setUserIfChanged = useCallback((nextUser) => {
    setUser((prev) => {
      if (!nextUser && !prev) return prev;
      if (
        prev &&
        nextUser &&
        prev.id === nextUser.id &&
        prev.email === nextUser.email &&
        prev.email_confirmed_at === nextUser.email_confirmed_at &&
        prev.updated_at === nextUser.updated_at
      ) {
        return prev;
      }
      return nextUser;
    });
  }, []);

  // ─── Automatic Device Registration Sync (Silently evicts oldest when needed) ───
  useEffect(() => {
    if (user?.id) {
      ensureDeviceIsRegistered(user.id).catch((err) => {
        console.warn('[App] Silent background device sync failed:', err);
      });
    }
  }, [user?.id]);

  // ─── Global Shared Family / Lab Pro Parity Enrichment (Zero extra requests via workspaceCache) ───
  useEffect(() => {
    const uid = user?.id;
    if (!uid) {
      entitlementsRef.current = { labAccess: null, familyOverview: null };
      return undefined;
    }
    let cancelled = false;
    const syncEntitlements = async ({ force = false } = {}) => {
      try {
        const ent = await fetchWorkspaceEntitlements(uid, { force });
        if (cancelled) return;
        entitlementsRef.current = {
          labAccess: ent.labAccess,
          familyOverview: ent.familyOverview,
        };
        setProfile((prev) => (prev ? applyEntitlementsToProfile(prev, userRef.current, entitlementsRef.current) : prev));
      } catch {
        // Non-blocking
      }
    };
    syncEntitlements({ force: false });
    const onEntitlementUpdate = () => syncEntitlements({ force: true });
    window.addEventListener('scholarhub:family-updated', onEntitlementUpdate);
    window.addEventListener('scholarhub:lab-access-updated', onEntitlementUpdate);
    return () => {
      cancelled = true;
      window.removeEventListener('scholarhub:family-updated', onEntitlementUpdate);
      window.removeEventListener('scholarhub:lab-access-updated', onEntitlementUpdate);
    };
  }, [user?.id, applyEntitlementsToProfile]);

  // ─── Auth State Listener & Profile Fetcher ───

  useEffect(() => {
    let isMounted = true;

    const fetchAndSetProfile = async (sessionUser) => {
      if (!sessionUser) {
        if (isMounted) {
          setUser(null);
          setProfile(null);
          setIsAdmin(false);
          setNeedsOnboarding(false);
          setIsInitializing(false);
          initialLoadComplete.current = true;
          isInitialLoad.current = false;
        }
        return;
      }

      const isFounder = sessionUser.email === 'arupbhowmikpritom@gmail.com';

      try {
        // 1. Validate active user existence directly with Supabase Auth backend
        const { data: authUserData, error: authUserError } = await supabase.auth.getUser();
        if (authUserError || !authUserData?.user) {
          console.warn('[App] Stale session for purged/deleted user. Clearing auth state.');
          await supabase.auth.signOut().catch(() => {});
          localStorage.removeItem('scholarhub_device_id');
          if (isMounted) {
            setUser(null);
            setProfile(null);
            setIsAdmin(false);
            setNeedsOnboarding(false);
          }
          return;
        }

        const validUser = authUserData.user;
        if (isMounted) setUserIfChanged(validUser);

        // 2. Fetch profile from database (with pre-023 column fallback)
        let { data, error } = await supabase
          .from('profiles')
          .select('role, full_name, academic_field, academic_status, institution, orcid_id, google_scholar_url, plan_expiry_date, status, user_tier, welcome_tutorial_acknowledged')
          .eq('id', validUser.id)
          .maybeSingle();

        if (error && String(error.message || '').includes('welcome_tutorial_acknowledged')) {
          const fallbackRes = await supabase
            .from('profiles')
            .select('role, full_name, academic_field, academic_status, institution, orcid_id, google_scholar_url, plan_expiry_date, status, user_tier')
            .eq('id', validUser.id)
            .maybeSingle();
          data = fallbackRes.data;
          error = fallbackRes.error;
        }

        const { data: subData } = await supabase
          .from('subscriptions')
          .select('tier, expires_at')
          .eq('user_id', validUser.id)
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

        const isMissing = (val) => !val || !String(val).trim() || val === 'Scholar' || val === 'Not Specified' || val === 'Academic User';
        let profileIsValid = false;

        if (!error && data) {
          if (!isMissing(data.full_name) && !isMissing(data.academic_field)) {
            profileIsValid = true;
          }
        }

        if (isMounted) {
          const finalProfile = applyEntitlementsToProfile({
            ...(data || {}),
            user_tier: resolvedTier,
            tier: resolvedTier,
            role: data?.role || 'user',
            full_name: data?.full_name || validUser?.user_metadata?.full_name || '',
            academic_field: data?.academic_field || validUser?.user_metadata?.academic_field || '',
            academic_status: data?.academic_status || validUser?.user_metadata?.academic_status || '',
            institution: data?.institution || validUser?.user_metadata?.institution || '',
            orcid_id: data?.orcid_id || validUser?.user_metadata?.orcid_id || '',
            google_scholar_url: data?.google_scholar_url || validUser?.user_metadata?.google_scholar_url || '',
            status: data?.status || 'active'
          }, validUser);

          setNeedsOnboarding(!profileIsValid);
          setProfile(finalProfile);
          setIsAdmin(data?.role === 'admin' || isFounder);
        }
      } catch (err) {
        console.error('[App] Profile fetch error:', err);
        if (isMounted) {
          setUser(null);
          setProfile(null);
          setNeedsOnboarding(false);
          setIsAdmin(false);
        }
      } finally {
        if (isMounted) {
          setIsInitializing(false);
          initialLoadComplete.current = true;
          isInitialLoad.current = false;
          isFirstMount.current = false;
          isFirstLoad.current = false;
        }
      }
    };

    // Password Recovery Device Session Override helper
    const checkPasswordRecoveryOverride = async (sess, evt) => {
      const isRecovery = evt === 'PASSWORD_RECOVERY' || 
                         window.location.hash.includes('type=recovery') || 
                         window.location.search.includes('type=recovery');
      if (isRecovery && sess?.user?.id) {
        console.log('[App] Password Recovery detected! Overriding device locks for user:', sess.user.id);
        await handlePasswordResetDeviceOverride(sess.user.id);
      }
    };

    // Initial session check with stale refresh token cleanup guard
    supabase.auth.getSession().then(({ data: { session }, error }) => {
      if (error && (error.message?.includes('Refresh Token') || error.status === 400)) {
        console.warn('[App] Stale or invalid refresh token detected. Cleaning local auth state.');
        supabase.auth.signOut().catch(() => {});
        fetchAndSetProfile(null);
        return;
      }
      fetchAndSetProfile(session?.user ?? null);
      if (session?.user) {
        checkPasswordRecoveryOverride(session, null);
      }
    }).catch(err => {
      if (err?.message?.includes('Refresh Token') || err?.status === 400) {
        supabase.auth.signOut().catch(() => {});
        fetchAndSetProfile(null);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (_event === 'SIGNED_OUT') {
        clearWorkspaceCache();
        resetDeviceSyncCache();
        entitlementsRef.current = { labAccess: null, familyOverview: null };
        if (isMounted) {
          setUser(null);
          setProfile(null);
          setIsAdmin(false);
          setNeedsOnboarding(false);
        }
        return;
      }

      if (_event === 'SIGNED_IN' || _event === 'USER_UPDATED' || _event === 'PASSWORD_RECOVERY') {
        if (session?.user) {
          // Defer Supabase client/profile calls out of onAuthStateChange callback to avoid navigator.locks deadlock
          setTimeout(() => {
            if (!isMounted) return;
            if (_event === 'PASSWORD_RECOVERY') {
              checkPasswordRecoveryOverride(session, _event);
            }
            fetchAndSetProfile(session.user);
            const isRecovery = window.location.hash.includes('type=recovery') || window.location.search.includes('type=recovery');
            if (isRecovery) {
              handlePasswordResetDeviceOverride(session.user.id).catch((err) => {
                console.warn('[App] Password reset device override notice:', err);
              });
            }
          }, 0);
        }
        return;
      }

      if (_event === 'TOKEN_REFRESHED' || _event === 'INITIAL_SESSION') {
        if (isMounted && session?.user) {
          setUserIfChanged(session.user);
        }
        return;
      }
    });

    // Global listener for immediate on-demand profile sync (e.g. tier upgrade, credit recharge)
    const handleProfileUpdatedEvent = () => {
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (session?.user && isMounted) {
          fetchAndSetProfile(session.user);
        }
      });
    };
    window.addEventListener('profileUpdated', handleProfileUpdatedEvent);

    // Background profile re-sync every 5 minutes (silent — no loading spinner)
    const intervalId = setInterval(() => {
      supabase.auth.getSession().then(async ({ data: { session } }) => {
        if (session?.user) {
          const sessionUser = session.user;
          const isFounder = sessionUser.email === 'arupbhowmikpritom@gmail.com';
          try {
            let { data, error } = await supabase
              .from('profiles')
              .select('role, full_name, academic_field, academic_status, institution, orcid_id, google_scholar_url, plan_expiry_date, status, user_tier, welcome_tutorial_acknowledged')
              .eq('id', sessionUser.id)
              .maybeSingle();

            if (error && String(error.message || '').includes('welcome_tutorial_acknowledged')) {
              const fallbackRes = await supabase
                .from('profiles')
                .select('role, full_name, academic_field, academic_status, institution, orcid_id, google_scholar_url, plan_expiry_date, status, user_tier')
                .eq('id', sessionUser.id)
                .maybeSingle();
              data = fallbackRes.data;
              error = fallbackRes.error;
            }

            const { data: subData } = await supabase
              .from('subscriptions')
              .select('tier, expires_at')
              .eq('user_id', sessionUser.id)
              .maybeSingle();

            if (!isMounted) return;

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

            const isMissing = (val) => !val || val === 'Scholar' || val === 'Not Specified' || val === 'Academic User';
            const profileIsValid = !error && data && !isMissing(data.full_name) && !isMissing(data.academic_field);

            setNeedsOnboarding(!profileIsValid);
            setProfile(applyEntitlementsToProfile({
              ...(data || {}),
              user_tier: resolvedTier,
              tier: resolvedTier
            }, sessionUser));
            setIsAdmin(data?.role === 'admin' || isFounder);
          } catch (e) {
            console.error('[App] Background profile re-sync error:', e);
          }
        }
      });
    }, 5 * 60 * 1000);


    return () => {
      isMounted = false;
      subscription.unsubscribe();
      clearInterval(intervalId);
      window.removeEventListener('profileUpdated', handleProfileUpdatedEvent);
    };
  }, [setUserIfChanged])

  useEffect(() => {
    let presenceKey = user?.id;
    if (!presenceKey) {
      presenceKey = sessionStorage.getItem('scholarhub_presence_guest_id');
      if (!presenceKey) {
        presenceKey = 'guest-' + Math.random().toString(36).substring(2, 9);
        sessionStorage.setItem('scholarhub_presence_guest_id', presenceKey);
      }
    }

    const channel = supabase.channel('online-users', {
      config: { presence: { key: presenceKey } },
    });

    let isSubscribed = true;

    channel
      .on('presence', { event: 'sync' }, () => {
        if (!isSubscribed) return;
        const count = Object.keys(channel.presenceState()).length;
        setLiveUsersCount(count === 0 ? 1 : count);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED' && isSubscribed) {
          try {
            await channel.track({ online_at: new Date().toISOString() });
          } catch (e) {
            // Ignore tracking abort on rapid unmount
          }
        }
      });

    return () => {
      isSubscribed = false;
      try {
        supabase.removeChannel(channel);
      } catch (e) {}
    };
  }, [user?.id]);



  const handleLogout = async () => {
    try {
      await supabase.auth.signOut();
    } catch (e) {}
    setUser(null);
    setProfile(null);
    setIsAdmin(false);
    setNeedsOnboarding(false);
    sessionStorage.clear();
    localStorage.removeItem('scholarhub_device_id');
    localStorage.removeItem('sb-access-token');
    localStorage.removeItem('scholarhub_welcome_tutorial_ack');
    window.location.href = '/';
  }

  // ─── Auth Loading Screen ───
  if (isInitializing) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center relative overflow-hidden">
        <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-blue-600/20 blur-[120px] rounded-full pointer-events-none" />
        <div className="absolute bottom-0 right-1/4 w-[400px] h-[400px] bg-indigo-600/20 blur-[120px] rounded-full pointer-events-none" />
        <div className="flex flex-col items-center gap-8 relative z-10">
          <div className="relative flex items-center justify-center">
            <div className="w-24 h-24 border-4 border-slate-800 border-t-blue-500 border-r-indigo-500 rounded-full animate-spin shadow-[0_0_40px_rgba(59,130,246,0.5)]"></div>
            <div className="absolute inset-0 flex items-center justify-center">
              <Dna size={32} className="text-blue-400 animate-pulse" />
            </div>
          </div>
          <div className="text-center space-y-2">
            <h3 className="text-xl font-black text-white tracking-widest uppercase shadow-blue-500/50 drop-shadow-lg">
              Authenticating <span className="text-blue-500">Researcher...</span>
            </h3>
            <p className="text-xs font-bold text-slate-400 uppercase tracking-[0.3em] animate-pulse">
              Synchronizing Secure Session
            </p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <BrowserRouter>
      <GoogleAnalyticsTracker />
      <Toaster position="top-right" richColors />
      {needsOnboarding && user ? (
        <ProfileSetupModal 
          isOpen={true} 
          user={user} 
          onClose={(newProf) => {
            setNeedsOnboarding(false);
            if (newProf) {
              setProfile(prev => ({
                ...(prev || {}),
                ...newProf,
                user_tier: prev?.user_tier || 'free',
                tier: prev?.tier || 'free'
              }));
            }
          }} 
        />
      ) : (
        <>
          <SupportBot user={user} />
          <CookieBanner />
          <FounderWelcomeModal
            user={user}
            profile={profile}
            needsOnboarding={needsOnboarding}
            onAcknowledged={() => setProfile(prev => (prev ? { ...prev, welcome_tutorial_acknowledged: true } : prev))}
          />
          <SessionExpiryRedirector sessionExpired={sessionExpired} onRedirected={() => setSessionExpired(false)} />

          {sessionExpired && expiryMessage && (
            <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[9999] max-w-md animate-in slide-in-from-top">
              <div className="bg-red-50 border border-red-200 rounded-2xl p-5 shadow-xl shadow-red-100/50 flex items-start gap-3">
                <CreditCard size={18} className="text-red-600 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-sm font-bold text-red-800 leading-snug">
                    Premium Plan Expired
                  </p>
                  <p className="text-xs font-medium text-red-600 mt-1">
                    {expiryMessage}
                  </p>
                </div>
                <button
                  onClick={() => setSessionExpired(false)}
                  className="text-red-400 hover:text-red-600 transition-colors shrink-0"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
          )}

          <AppRootErrorBoundary>
            <Suspense
              fallback={
                <div className="min-h-screen flex items-center justify-center bg-[#FAFAF8]">
                  <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
                </div>
              }
            >
              <Routes>
              <Route
                path="/"
                element={
                  user && !user.email_confirmed_at ? (
                    <Navigate to="/verify-email" replace />
                  ) : user ? (
                    <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-[#FAFAF8]"><div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div></div>}>
                      <HomeDashboard user={user} profile={profile} onLogout={handleLogout} />
                    </Suspense>
                  ) : (
                    <LandingPage liveUsersCount={liveUsersCount} totalMembersCount={totalMembersCount} user={user} profile={profile} onLogout={handleLogout} />
                  )
                }
              />
              <Route path="/features/agent" element={<AgentFeature user={user} profile={profile} onLogout={handleLogout} liveUsersCount={liveUsersCount} />} />
              <Route path="/features/vision-rag" element={<VisionRagFeature user={user} profile={profile} onLogout={handleLogout} liveUsersCount={liveUsersCount} />} />
              <Route path="/features/discovery" element={<DiscoveryFeature user={user} profile={profile} onLogout={handleLogout} liveUsersCount={liveUsersCount} />} />
              <Route path="/features/hub" element={<HubFeature user={user} profile={profile} onLogout={handleLogout} liveUsersCount={liveUsersCount} />} />
              <Route path="/features/academy" element={<AcademyFeature user={user} profile={profile} onLogout={handleLogout} liveUsersCount={liveUsersCount} />} />
              <Route path="/features/auditor" element={<AuditorFeature user={user} profile={profile} onLogout={handleLogout} liveUsersCount={liveUsersCount} />} />
              <Route path="/privacy" element={<PrivacyPolicy user={user} profile={profile} onLogout={handleLogout} liveUsersCount={liveUsersCount} />} />
              <Route path="/terms" element={<TermsOfService user={user} profile={profile} onLogout={handleLogout} liveUsersCount={liveUsersCount} />} />
              <Route path="/verify-email" element={user && !user.email_confirmed_at ? <VerifyEmail user={user} /> : <Navigate to="/" replace />} />
              <Route path="/research" element={<ProtectedRoute user={user}><Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-[#f8fafc]"><div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div></div>}><ResearchPage user={user} profile={profile} liveUsersCount={liveUsersCount} onLogout={handleLogout} /></Suspense></ProtectedRoute>} />
              <Route path="/auth" element={<AuthRouteHandler user={user} />} />
              <Route path="/library" element={<ProtectedRoute user={user}><MyLibrary user={user} profile={profile} onLogout={handleLogout} /></ProtectedRoute>} />
              <Route path="/auditor" element={<ProtectedRoute user={user}><Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-slate-50"><div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div></div>}><Auditor user={user} profile={profile} onLogout={handleLogout} /></Suspense></ProtectedRoute>} />
              <Route path="/writing-studio" element={<ProtectedRoute user={user}><Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-[#FAFAF8]"><div className="w-8 h-8 border-2 border-[#315CFF] border-t-transparent rounded-full animate-spin"></div></div>}><WritingStudio user={user} profile={profile} onLogout={handleLogout} /></Suspense></ProtectedRoute>} />
              <Route path="/history" element={<ProtectedRoute user={user}><Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-slate-50"><div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div></div>}><HistoryExplorer user={user} profile={profile} onLogout={handleLogout} /></Suspense></ProtectedRoute>} />
              <Route path="/settings" element={<ProtectedRoute user={user}><Settings user={user} /></ProtectedRoute>} />
              <Route path="/archive" element={<Archive />} />
              <Route path="/resources" element={<Resources />} />
              <Route path="/news" element={<Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-slate-50"><div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div></div>}><NewsHub user={user} profile={profile} liveUsersCount={liveUsersCount} onLogout={handleLogout} /></Suspense>} />
              <Route path="/opportunities" element={<Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-slate-50"><div className="w-8 h-8 border-2 border-purple-600 border-t-transparent rounded-full animate-spin"></div></div>}><OpportunityHub user={user} profile={profile} liveUsersCount={liveUsersCount} onLogout={handleLogout} /></Suspense>} />
              <Route path="/academy" element={<Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-slate-50"><div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin"></div></div>}><AcademyHub user={user} profile={profile} liveUsersCount={liveUsersCount} onLogout={handleLogout} /></Suspense>} />
              <Route path="/datasets" element={<Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-[#FAFAF8]"><div className="w-8 h-8 border-2 border-[#315CFF] border-t-transparent rounded-full animate-spin"></div></div>}><DataHub user={user} profile={profile} liveUsersCount={liveUsersCount} onLogout={handleLogout} /></Suspense>} />
              <Route path="/trials" element={<Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-[#FDFCFB]"><div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin"></div></div>}><TrialsHub user={user} profile={profile} liveUsersCount={liveUsersCount} onLogout={handleLogout} /></Suspense>} />
              <Route path="/dna" element={<Navigate to="/research-dna" replace />} />
              <Route path="/lab/*" element={<ProtectedRoute user={user}><Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-[#FAFAF8]"><div className="w-8 h-8 border-2 border-[#315CFF] border-t-transparent rounded-full animate-spin"></div></div>}><ResearchLab user={user} profile={profile} onLogout={handleLogout} /></Suspense></ProtectedRoute>} />
              <Route path="/family-share" element={<ProtectedRoute user={user}><Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-[#FAFAF8]"><div className="w-8 h-8 border-2 border-[#315CFF] border-t-transparent rounded-full animate-spin"></div></div>}><FamilySharePage user={user} profile={profile} onLogout={handleLogout} /></Suspense></ProtectedRoute>} />
              <Route path="/research-dna" element={<ProtectedRoute user={user}><Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-slate-50"><div className="w-8 h-8 border-2 border-violet-600 border-t-transparent rounded-full animate-spin"></div></div>}><ResearchDNAPage user={user} profile={profile} onLogout={handleLogout} /></Suspense></ProtectedRoute>} />
              <Route path="/dna/:shareToken" element={<Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-slate-950 text-white"><div className="w-8 h-8 border-2 border-violet-500 border-t-transparent rounded-full animate-spin"></div></div>}><PublicResearchDNAPage /></Suspense>} />
              <Route path="/pricing" element={<Pricing user={user} profile={profile} />} />
              <Route path="/cart" element={<Cart user={user} profile={profile} />} />
              <Route path="/checkout" element={<Navigate to="/cart" replace />} />
              <Route 
                path="/admin" 
                element={
                  <ProtectedRoute user={user}>
                    {isAdmin ? <AdminPanel user={user} profile={profile} liveUsersCount={liveUsersCount} /> : <Navigate to="/" replace />}
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/admin/security" 
                element={
                  <ProtectedRoute user={user}>
                    {isAdmin ? <AdminPanel user={user} profile={profile} liveUsersCount={liveUsersCount} defaultTab="security" /> : <Navigate to="/" replace />}
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/admin/broadcasts" 
                element={
                  <ProtectedRoute user={user}>
                    {isAdmin ? <AdminPanel user={user} profile={profile} liveUsersCount={liveUsersCount} defaultTab="broadcasts" /> : <Navigate to="/" replace />}
                  </ProtectedRoute>
                } 
              />
              <Route path="/success-stories" element={<Suspense fallback={<div className="h-screen w-screen bg-[#020617] text-white flex items-center justify-center font-bold tracking-widest uppercase text-sm">Loading 3D Engine...</div>}><SuccessStories3D /></Suspense>} />
              <Route path="/profile" element={<ProtectedRoute user={user}><Profile user={user} /></ProtectedRoute>} />
              <Route path="/paper/*" element={<PaperDetail user={user} profile={profile} />} />
              <Route path="/ai-report" element={<AIReport />} />
              <Route path="/refund" element={<RefundPolicy user={user} profile={profile} liveUsersCount={liveUsersCount} onLogout={handleLogout} />} />
              <Route path="/refund-policy" element={<RefundPolicy user={user} profile={profile} liveUsersCount={liveUsersCount} onLogout={handleLogout} />} />
              <Route path="/about" element={<About />} />
              <Route path="/unsubscribe" element={<Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-[#FAFAF8]"><div className="w-8 h-8 border-2 border-[#315CFF] border-t-transparent rounded-full animate-spin"></div></div>}><UnsubscribePage /></Suspense>} />
              <Route path="/press" element={<Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-slate-50"><div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin"></div></div>}><Press user={user} profile={profile} onLogout={handleLogout} liveUsersCount={liveUsersCount} /></Suspense>} />
              <Route path="/media" element={<Navigate to="/press" replace />} />
              <Route path="/press/:slug" element={<Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-slate-50"><div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin"></div></div>}><PressReleaseDetail user={user} profile={profile} onLogout={handleLogout} liveUsersCount={liveUsersCount} /></Suspense>} />
              <Route path="/r/:slug" element={<PublicReportPage user={user} />} />
              <Route path="/collections/:slug" element={<PublicCollectionPage user={user} />} />
              <Route path="/share-card/:shortId" element={<WritingScoreCardPage />} />
              <Route path="/researcher/:username" element={<PublicResearcherProfile />} />
              <Route path="/shared/:shareToken" element={<PublicReportPage user={user} />} />
            </Routes>
            </Suspense>
          </AppRootErrorBoundary>
          {/* Mobile Native Bottom Navigation Bar */}
          <MobileBottomNav user={user} />
        </>
      )}
    </BrowserRouter>
  )
}

export default App
