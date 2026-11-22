import React, { useState, useEffect } from 'react';
import { trackPageView } from '../utils/analytics';

const CookieBanner = () => {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const consent = document.cookie
      .split('; ')
      .find((row) => row.startsWith('scholarhub_cookie_consent='));

    // Display banner only if user has not yet chosen (neither granted nor denied)
    if (!consent) {
      setIsVisible(true);
    }
  }, []);

  const handleAccept = () => {
    // Set 1-year persistent cookie with explicit 'granted' value
    document.cookie = "scholarhub_cookie_consent=granted; max-age=31536000; path=/; SameSite=Lax; Secure";
    setIsVisible(false);

    // Update Consent Mode for analytics only
    if (typeof window.gtag === 'function') {
      window.gtag('consent', 'update', {
        analytics_storage: 'granted',
      });
    }

    // Dispatch landing pageview now that consent is granted
    trackPageView(window.location.pathname, document.title);
  };

  const handleDecline = () => {
    // Set 1-year persistent cookie with explicit 'denied' value so user is not prompted again
    document.cookie = "scholarhub_cookie_consent=denied; max-age=31536000; path=/; SameSite=Lax; Secure";
    setIsVisible(false);

    // Maintain denied consent
    if (typeof window.gtag === 'function') {
      window.gtag('consent', 'update', {
        analytics_storage: 'denied',
      });
    }
  };

  if (!isVisible) return null;

  return (
    <div className="fixed bottom-6 right-6 z-[9999] max-w-sm w-[calc(100%-3rem)] sm:w-auto bg-white/95 backdrop-blur-md border border-slate-200 p-5 rounded-2xl shadow-2xl transition-all duration-500 ease-in-out">
      <p className="text-[13px] font-medium text-slate-600 leading-relaxed mb-4">
        We use essential cookies for platform operation and optional analytics cookies to measure anonymous traffic.
      </p>
      <div className="flex items-center gap-3">
        <button
          onClick={handleAccept}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-bold rounded-xl transition-colors shadow-md shadow-blue-200"
        >
          Accept
        </button>
        <button
          onClick={handleDecline}
          className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[13px] font-bold rounded-xl transition-colors"
        >
          Decline
        </button>
        <a href="/privacy" className="text-[12px] font-medium text-slate-500 hover:text-slate-800 transition-colors underline underline-offset-4 ml-auto">
          Privacy
        </a>
      </div>
    </div>
  );
};

export default CookieBanner;
