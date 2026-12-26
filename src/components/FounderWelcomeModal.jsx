import { useState, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { X, CheckCircle2, Sparkles, Search, FileText, ShieldCheck, Loader2 } from 'lucide-react';
import { apiFetch } from '../utils/api';
import {
  WELCOME_ACK_STORAGE_KEY,
  WELCOME_SKIP_SESSION_KEY,
  OPEN_FOUNDER_WELCOME_EVENT,
  isValidYoutubeVideoId,
  fetchWelcomeTutorialConfig,
  setWelcomeTutorialGateState,
} from '../utils/welcomeTutorial';

const EXCLUDED_AUTO_PREFIXES = [
  '/auth',
  '/verify-email',
  '/unsubscribe',
  '/pricing',
  '/cart',
  '/checkout',
  '/privacy',
  '/terms',
  '/refund',
  '/about',
  '/press',
  '/media',
  '/r/',
  '/collections/',
  '/share-card/',
  '/researcher/',
  '/dna/',
  '/shared/',
  '/admin',
];

const HIGHLIGHTS = [
  {
    icon: Search,
    text: 'Search Q1–Q4 ranked peer-reviewed papers across 9 academic databases',
  },
  {
    icon: FileText,
    text: 'Chat with uploaded PDFs & build structured evidence comparison tables',
  },
  {
    icon: ShieldCheck,
    text: 'Check originality and manuscript clarity while keeping 100% of citations & numbers intact',
  },
];

const FounderWelcomeModal = ({ user, profile, needsOnboarding, onAcknowledged }) => {
  const location = useLocation();
  const [config, setConfig] = useState(null);
  const [isOpen, setIsOpen] = useState(false);
  const [submittingAck, setSubmittingAck] = useState(false);

  const isExcludedRoute = useCallback((pathname) => {
    const p = (pathname || '/').toLowerCase();
    return EXCLUDED_AUTO_PREFIXES.some((prefix) => p === prefix || p.startsWith(prefix));
  }, []);

  // Auto-trigger evaluation: strictly checks ALL 5 conditions and coordinates sequential PageGuide handoff
  useEffect(() => {
    let active = true;

    const evaluateAutoOpen = async () => {
      // Condition 1: Signed-in confirmed user, onboarding complete, workspace route (never landing/auth/shared/admin)
      if (!user?.id || !user?.email_confirmed_at || needsOnboarding || !profile || isExcludedRoute(location.pathname)) {
        setWelcomeTutorialGateState({ resolved: true, open: false });
        return;
      }

      // Condition 3: Not permanently acknowledged (DB profile OR localStorage fallback)
      if (profile.welcome_tutorial_acknowledged === true) {
        setWelcomeTutorialGateState({ resolved: true, open: false });
        return;
      }
      try {
        if (localStorage.getItem(WELCOME_ACK_STORAGE_KEY) === 'true') {
          setWelcomeTutorialGateState({ resolved: true, open: false });
          return;
        }
      } catch {
        // ignore storage errors
      }

      // Condition 4: Not skipped during this browser session
      try {
        if (sessionStorage.getItem(WELCOME_SKIP_SESSION_KEY) === 'true') {
          setWelcomeTutorialGateState({ resolved: true, open: false });
          return;
        }
      } catch {
        // ignore storage errors
      }

      // Hold PageGuideOverlay paused while checking /api/public/welcome-tutorial
      setWelcomeTutorialGateState({ resolved: false, open: false });

      // Condition 2: Admin enabled & valid 11-char YouTube video ID
      const fetched = await fetchWelcomeTutorialConfig();
      if (!active) return;

      if (fetched?.is_enabled && isValidYoutubeVideoId(fetched.youtube_video_id)) {
        setConfig(fetched);
        setIsOpen(true);
        setWelcomeTutorialGateState({ resolved: false, open: true });
      } else {
        setWelcomeTutorialGateState({ resolved: true, open: false });
      }
    };

    evaluateAutoOpen();
    return () => {
      active = false;
    };
  }, [user?.id, user?.email_confirmed_at, profile, needsOnboarding, location.pathname, isExcludedRoute]);

  // Manual re-watch trigger from Guide / Settings
  useEffect(() => {
    const handleOpenManual = async () => {
      const fetched = await fetchWelcomeTutorialConfig(true);
      if (fetched?.is_enabled && isValidYoutubeVideoId(fetched.youtube_video_id)) {
        setConfig(fetched);
        setIsOpen(true);
        setWelcomeTutorialGateState({ resolved: false, open: true });
      }
    };

    window.addEventListener(OPEN_FOUNDER_WELCOME_EVENT, handleOpenManual);
    return () => window.removeEventListener(OPEN_FOUNDER_WELCOME_EVENT, handleOpenManual);
  }, []);

  const handleSkipForNow = () => {
    try {
      sessionStorage.setItem(WELCOME_SKIP_SESSION_KEY, 'true');
    } catch {
      // ignore storage errors
    }
    setIsOpen(false);
    setWelcomeTutorialGateState({ resolved: true, open: false });
  };

  const handleAcknowledge = async () => {
    if (submittingAck) return;
    setSubmittingAck(true);

    try {
      localStorage.setItem(WELCOME_ACK_STORAGE_KEY, 'true');
      sessionStorage.setItem(WELCOME_SKIP_SESSION_KEY, 'true');
    } catch {
      // ignore storage errors
    }

    try {
      await apiFetch('/api/auth/welcome-tutorial/acknowledge', {
        method: 'POST',
      });
    } catch {
      // Keep localStorage persistence even if network request had a transient issue
    } finally {
      setSubmittingAck(false);
      if (typeof onAcknowledged === 'function') {
        onAcknowledged();
      }
      setIsOpen(false);
      setWelcomeTutorialGateState({ resolved: true, open: false });
    }
  };

  if (!isOpen || !config?.is_enabled || !isValidYoutubeVideoId(config?.youtube_video_id)) {
    return null;
  }

  const embedUrl = `https://www.youtube-nocookie.com/embed/${config.youtube_video_id}?rel=0&modestbranding=1`;

  return (
    <div
      className="fixed inset-0 z-[9992] flex items-center justify-center p-4 sm:p-6 bg-slate-900/55 backdrop-blur-xs animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="founder-welcome-title"
    >
      <div className="relative w-full max-w-2xl bg-[#FAFAF8] border border-slate-200/95 rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Top Bar */}
        <div className="flex items-start justify-between gap-4 px-5 sm:px-7 pt-5 sm:pt-6 pb-3 border-b border-slate-200/80 bg-white">
          <div className="space-y-1.5 pr-4">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[11px] font-bold tracking-wide text-slate-700">
              <Sparkles size={11} className="text-[#315CFF]" />
              A Quick Note from the Founder
            </span>
            <h2
              id="founder-welcome-title"
              className="text-lg sm:text-xl font-black text-[#0F172A] tracking-tight leading-snug"
            >
              {config.title || 'Welcome to ScholarHub AI'}
            </h2>
            {(config.founder_name || config.founder_role) && (
              <p className="text-xs font-semibold text-slate-500">
                {config.founder_name ? `${config.founder_name}` : ''}
                {config.founder_name && config.founder_role ? ' · ' : ''}
                {config.founder_role || ''}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={handleSkipForNow}
            aria-label="Skip for now and close"
            className="p-1.5 rounded-xl text-slate-400 hover:text-[#0F172A] hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="px-5 sm:px-7 py-4 sm:py-5 space-y-4 overflow-y-auto">
          {config.welcome_message && (
            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed font-medium">
              {config.welcome_message}
            </p>
          )}

          {/* Responsive 16:9 Privacy-Enhanced YouTube Embed */}
          <div className="w-full aspect-video rounded-xl overflow-hidden border border-slate-200 bg-slate-950 shadow-sm">
            <iframe
              src={embedUrl}
              title={config.title || 'Founder Walkthrough Video'}
              referrerPolicy="strict-origin-when-cross-origin"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="w-full h-full border-0"
            />
          </div>

          {/* 3 Scannable 1-Line Value Highlights */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-3.5 sm:p-4 space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Why this quick walkthrough saves hours
            </p>
            <ul className="space-y-1.5">
              {HIGHLIGHTS.map((item, idx) => {
                const IconComp = item.icon;
                return (
                  <li key={idx} className="flex items-center gap-2.5 text-xs sm:text-[13px] font-medium text-slate-700">
                    <IconComp size={14} className="text-[#315CFF] shrink-0" />
                    <span>{item.text}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        {/* Crystal-Clear Action Footer */}
        <div className="px-5 sm:px-7 py-4 bg-white border-t border-slate-200/80">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Secondary: Skip for now */}
            <div className="flex flex-col items-stretch sm:items-start gap-1">
              <button
                type="button"
                onClick={handleSkipForNow}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
              >
                Skip for now
              </button>
              <span className="text-[11px] text-slate-500 font-medium leading-tight px-0.5">
                Closes for now — we&apos;ll remind you on your next visit
              </span>
            </div>

            {/* Primary: I Understand — Don't Show Again */}
            <div className="flex flex-col items-stretch sm:items-end gap-1">
              <button
                type="button"
                disabled={submittingAck}
                onClick={handleAcknowledge}
                className="w-full px-4 py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs sm:text-sm font-bold transition-colors shadow-xs inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {submittingAck ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <CheckCircle2 size={15} />
                )}
                <span>I Understand — Don&apos;t Show Again</span>
              </button>
              <span className="text-[11px] text-slate-500 font-medium leading-tight px-0.5 sm:text-right w-full">
                Marks walkthrough done — won&apos;t appear again
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default FounderWelcomeModal;
