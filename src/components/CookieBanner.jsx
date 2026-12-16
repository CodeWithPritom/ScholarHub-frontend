import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ShieldCheck, X, SlidersHorizontal, Lock } from 'lucide-react';
import { trackPageView } from '../utils/analytics';
import {
  getEffectiveConsent,
  shouldShowConsentBanner,
  saveConsent,
  subscribeToConsentChanges,
  subscribeToOpenPreferences,
} from '../utils/cookieConsent';

const HIDDEN_BANNER_PREFIXES = ['/auth', '/verify-email', '/unsubscribe'];

const CookieBanner = () => {
  const location = useLocation();
  const [showBanner, setShowBanner] = useState(() => shouldShowConsentBanner());
  const [modalOpen, setModalOpen] = useState(false);

  const initialConsent = getEffectiveConsent();
  const [preferencesEnabled, setPreferencesEnabled] = useState(initialConsent.preferences);
  const [analyticsEnabled, setAnalyticsEnabled] = useState(initialConsent.analytics);
  const [gpcActive] = useState(initialConsent.gpcApplied);
  const [hasExplicitChoice, setHasExplicitChoice] = useState(initialConsent.hasExplicitChoice);

  useEffect(() => {
    const unsubOpen = subscribeToOpenPreferences(() => {
      const latest = getEffectiveConsent();
      setPreferencesEnabled(latest.preferences);
      setAnalyticsEnabled(latest.analytics);
      setHasExplicitChoice(latest.hasExplicitChoice);
      setModalOpen(true);
    });

    const unsubUpdate = subscribeToConsentChanges((next) => {
      setPreferencesEnabled(Boolean(next?.preferences));
      setAnalyticsEnabled(Boolean(next?.analytics));
      setHasExplicitChoice(true);
      setShowBanner(false);
    });

    return () => {
      unsubOpen();
      unsubUpdate();
    };
  }, []);

  useEffect(() => {
    if (!modalOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen]);

  const applyAndClose = (nextPreferences, nextAnalytics) => {
    const wasAnalyticsGranted = getEffectiveConsent().analytics;
    saveConsent({
      preferences: Boolean(nextPreferences),
      analytics: Boolean(nextAnalytics),
    });
    setShowBanner(false);
    setModalOpen(false);
    setHasExplicitChoice(true);

    if (!wasAnalyticsGranted && Boolean(nextAnalytics)) {
      trackPageView(location.pathname, document.title);
    }
  };

  const isBannerHiddenRoute = HIDDEN_BANNER_PREFIXES.some((prefix) =>
    location.pathname.startsWith(prefix)
  );

  const shouldRenderBanner = showBanner && !isBannerHiddenRoute && !modalOpen;

  if (!shouldRenderBanner && !modalOpen) {
    return null;
  }

  return (
    <>
      {/* Calm, Non-Intrusive Bottom-Left Cookie Notice */}
      {shouldRenderBanner && (
        <aside
          aria-label="Cookie consent notice"
          className="fixed bottom-20 md:bottom-5 left-4 right-4 sm:right-auto sm:max-w-md z-[110] bg-white border border-[#E5E5DF] rounded-2xl p-4 sm:p-5 shadow-lg"
        >
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#FAFAF8] border border-[#E5E5DF] text-[#0F172A] flex items-center justify-center shrink-0 mt-0.5">
              <ShieldCheck size={16} />
            </div>
            <div className="space-y-2.5 flex-1 min-w-0">
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-[#0F172A]">
                  Your privacy choices
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  We use strictly necessary cookies for login and security, and optional cookies for workspace preferences and analytics.{' '}
                  <Link
                    to="/privacy"
                    className="text-[#315CFF] hover:underline font-medium"
                  >
                    Privacy Policy
                  </Link>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => applyAndClose(true, true)}
                  className="px-3.5 py-2 bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  Accept All
                </button>
                <button
                  type="button"
                  onClick={() => applyAndClose(false, false)}
                  className="px-3.5 py-2 bg-white hover:bg-slate-100 text-[#0F172A] border border-slate-300 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  Reject Non-Essential
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const latest = getEffectiveConsent();
                    setPreferencesEnabled(latest.preferences);
                    setAnalyticsEnabled(latest.analytics);
                    setModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-slate-700 hover:text-[#0F172A] hover:bg-slate-100 text-xs font-medium rounded-lg transition-colors cursor-pointer"
                >
                  <SlidersHorizontal size={13} />
                  <span>Customize</span>
                </button>
              </div>
            </div>
          </div>
        </aside>
      )}

      {/* Cookie Preferences Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
          onClick={() => setModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="cookie-preferences-title"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white border border-[#E5E5DF] rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-[#FAFAF8]">
              <div className="flex items-center gap-2.5">
                <ShieldCheck size={18} className="text-[#0F172A]" />
                <h2 id="cookie-preferences-title" className="text-base font-semibold text-[#0F172A]">
                  Cookie Preferences
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close cookie preferences"
                className="p-1.5 rounded-lg text-slate-500 hover:text-[#0F172A] hover:bg-slate-200/70 transition-colors cursor-pointer"
              >
                <X size={17} />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-4 overflow-y-auto">
              <p className="text-xs text-slate-600 leading-relaxed">
                Manage how ScholarHub AI uses browser storage and analytics cookies. You can return here anytime from the footer or Settings.
              </p>

              {gpcActive && !hasExplicitChoice && (
                <div className="px-3.5 py-2.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 font-medium">
                  Global Privacy Control (GPC) signal detected in your browser — analytics cookies are defaulted to off.
                </div>
              )}

              {/* Category 1: Strictly Necessary */}
              <div className="p-4 rounded-xl bg-[#FAFAF8] border border-[#E5E5DF] flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Lock size={14} className="text-slate-600 shrink-0" />
                    <h3 className="text-sm font-semibold text-[#0F172A]">Strictly Necessary</h3>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Required for account authentication (Supabase), anti-abuse verification (Cloudflare Turnstile), checkout integrity, and saving this privacy choice.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold shrink-0">
                  Always Active
                </span>
              </div>

              {/* Category 2: Workspace Preferences */}
              <div className="p-4 rounded-xl bg-white border border-[#E5E5DF] flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-[#0F172A]">Workspace Preferences</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Remembers convenience UI choices such as your default citation format, collapsed sidebar state, and tutorial guide progress.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={preferencesEnabled}
                  aria-label="Toggle workspace preferences cookies"
                  onClick={() => setPreferencesEnabled((prev) => !prev)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    preferencesEnabled ? 'bg-[#0F172A]' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      preferencesEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {/* Category 3: Analytics & Performance */}
              <div className="p-4 rounded-xl bg-white border border-[#E5E5DF] flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-[#0F172A]">Analytics &amp; Performance</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Helps us understand aggregate feature usage and page performance via Google Analytics (GTM). Rejecting disables tracking and clears analytics cookies.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={analyticsEnabled}
                  aria-label="Toggle analytics and performance cookies"
                  onClick={() => setAnalyticsEnabled((prev) => !prev)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    analyticsEnabled ? 'bg-[#0F172A]' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      analyticsEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-slate-100 bg-[#FAFAF8] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => applyAndClose(false, false)}
                className="px-4 py-2 bg-white hover:bg-slate-100 text-[#0F172A] border border-slate-300 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Reject Non-Essential
              </button>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <button
                  type="button"
                  onClick={() => applyAndClose(preferencesEnabled, analyticsEnabled)}
                  className="px-4 py-2 bg-white hover:bg-slate-100 text-[#0F172A] border border-slate-300 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  Save Preferences
                </button>
                <button
                  type="button"
                  onClick={() => applyAndClose(true, true)}
                  className="px-4 py-2 bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  Accept All
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default CookieBanner;
