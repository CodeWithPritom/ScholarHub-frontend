import { memo, useState, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import WorkspaceTabs from './WorkspaceTabs';
import FeedbackModal from './FeedbackModal';
import PageGuideOverlay from './PageGuideOverlay';
import { canPersistPreferences } from '../utils/cookieConsent';
import {
  getPortalKeyForPath,
  hasSeenPageGuide,
  markPageGuideSeen,
  resetAllPageGuides,
} from '../utils/pageGuideConfig';
import {
  isWelcomeTutorialResolved,
  WELCOME_TUTORIAL_RESOLVED_EVENT,
} from '../utils/welcomeTutorial';

const WorkspaceLayout = memo(({ user, profile, onLogout, lockScroll = false, hideNav = false, children }) => {
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(() => {
    if (!canPersistPreferences()) return false;
    try {
      return localStorage.getItem('sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const portalKey = user ? getPortalKeyForPath(location.pathname) : null;
  const [guideOpen, setGuideOpen] = useState(false);
  const [welcomeResolved, setWelcomeResolved] = useState(() => isWelcomeTutorialResolved());

  useEffect(() => {
    const syncGate = () => setWelcomeResolved(isWelcomeTutorialResolved());
    const initTimer = setTimeout(syncGate, 0);
    window.addEventListener(WELCOME_TUTORIAL_RESOLVED_EVENT, syncGate);
    return () => {
      clearTimeout(initTimer);
      window.removeEventListener(WELCOME_TUTORIAL_RESOLVED_EVENT, syncGate);
    };
  }, []);

  useEffect(() => {
    if (!canPersistPreferences()) return;
    try {
      localStorage.setItem('sidebar_collapsed', desktopCollapsed);
    } catch {
      // ignore storage errors
    }
  }, [desktopCollapsed]);

  // Sync admin-triggered "Reset Tutorials" from user_metadata once per reset timestamp
  useEffect(() => {
    const resetAt = user?.user_metadata?.tutorials_reset_at;
    if (!user?.id || !resetAt) return;
    const ackKey = `scholarhub_tour_reset_ack_${user.id}`;
    try {
      if (localStorage.getItem(ackKey) !== String(resetAt)) {
        resetAllPageGuides(user.id);
        localStorage.setItem(ackKey, String(resetAt));
      }
    } catch {
      // ignore storage errors
    }
  }, [user?.id, user?.user_metadata?.tutorials_reset_at]);

  // Sequential handoff: only auto-open PageGuide after FounderWelcomeModal has resolved/dismissed,
  // and ONLY if this portal has not already been permanently dismissed or completed.
  useEffect(() => {
    if (!portalKey || !user || !welcomeResolved || hasSeenPageGuide(user.id, portalKey)) {
      const closeTimer = setTimeout(() => setGuideOpen(false), 0);
      return () => clearTimeout(closeTimer);
    }

    const timer = setTimeout(() => {
      if (isWelcomeTutorialResolved() && !hasSeenPageGuide(user.id, portalKey)) {
        setGuideOpen(true);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [portalKey, user, welcomeResolved]);

  const handleCloseGuide = useCallback(() => {
    if (portalKey && user) {
      markPageGuideSeen(user.id, portalKey);
    }
    setGuideOpen(false);
  }, [portalKey, user]);

  return (
    <div className="flex h-screen overflow-hidden bg-sds-bg font-sans selection:bg-blue-500/20">
      <Sidebar 
        mobileMenuOpen={mobileMenuOpen}
        setMobileMenuOpen={setMobileMenuOpen}
        collapsed={desktopCollapsed}
        setCollapsed={setDesktopCollapsed}
        user={user}
        profile={profile}
      />
      
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden relative bg-sds-bg text-sds-text">
        {!hideNav && (
          <WorkspaceTabs 
            user={user} 
            profile={profile} 
            onLogout={onLogout} 
            toggleMobileMenu={() => setMobileMenuOpen(true)}
            hasPageGuide={Boolean(portalKey)}
            onOpenPageGuide={() => setGuideOpen(true)}
          />
        )}
        
        {/* Main Content Area */}
        <main className={`flex-1 ${lockScroll ? 'overflow-hidden' : 'overflow-y-auto'} w-full`}>
          <div className={`max-w-full mx-auto w-full h-full relative ${lockScroll ? "" : "px-4 md:px-8 py-6 md:py-10"}`}>
            {children}
          </div>
        </main>
      </div>

      <PageGuideOverlay
        portalKey={portalKey}
        isOpen={guideOpen}
        onClose={handleCloseGuide}
      />

      <FeedbackModal />
    </div>
  );
});

export default WorkspaceLayout;
