import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { hasAnalyticsConsent } from './cookieConsent';

export const GA_MEASUREMENT_ID = 'G-N1DMCFW806';

/**
 * Hardened URL sanitizer using segment-based path redaction.
 * Strips all query strings, hash fragments, and redacts sensitive dynamic path parameters.
 */
export const sanitizeUrlPath = (rawPath) => {
  if (!rawPath || typeof rawPath !== 'string') return '/';

  let path = rawPath;
  try {
    if (rawPath.startsWith('http://') || rawPath.startsWith('https://')) {
      const parsed = new URL(rawPath);
      path = parsed.pathname;
    }
  } catch {
    // Keep rawPath on parse failure
  }

  // 1. Strip all query parameters and hash fragments unconditionally
  path = path.split('?')[0].split('#')[0].trim();

  // Normalize slashes
  if (!path.startsWith('/')) path = '/' + path;
  if (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1);

  // 2. Segment-level deterministic redaction
  const segments = path.split('/').filter(Boolean);
  if (segments.length === 0) return '/';

  // Redact dynamic share tokens and IDs regardless of character format
  if (segments[0] === 'dna' && segments.length >= 2) {
    return '/dna/[redacted_token]';
  }
  if (segments[0] === 'shared' && segments.length >= 2) {
    return '/shared/[redacted_token]';
  }
  if (segments[0] === 'paper' && segments.length >= 2) {
    return '/paper/[paper_id]';
  }

  return path;
};

/**
 * Dispatches exactly one virtual_page_view event to Google Tag Manager via dataLayer.
 */
export const trackPageView = (rawPath, pageTitle) => {
  if (typeof window === 'undefined') return;
  if (!hasAnalyticsConsent()) return;

  const sanitizedPath = sanitizeUrlPath(rawPath);
  const cleanLocation = `${window.location.origin}${sanitizedPath}`;

  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({
    event: 'virtual_page_view',
    page_path: sanitizedPath,
    page_title: pageTitle || document.title || 'ScholarHub AI',
    page_location: cleanLocation,
  });
};

/**
 * Security allowlist for custom analytics events.
 */
const ALLOWED_EVENT_NAMES = new Set([
  'button_click',
  'navigation_click',
  'feature_interaction',
  'filter_applied',
  'mode_switch',
  'theme_change',
  'tab_switch',
  'sign_up',
  'login',
  'search',
  'paper_open',
  'bookmark',
  'chat_with_paper',
  'writing_check',
  'writing_polish',
  'upgrade_click',
  'checkout_start',
  'purchase',
  'share',
]);

const REF_STORAGE_KEY = 'scholarhub_ref_code';

export const captureReferralFromUrl = () => {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const ref = (params.get('ref') || '').trim();
    if (ref && /^[A-Za-z0-9_-]{2,64}$/.test(ref)) {
      window.sessionStorage.setItem(REF_STORAGE_KEY, ref);
      return ref;
    }
  } catch {
    // Ignore storage access errors in restricted browsers
  }
  return null;
};

export const getStoredReferral = () => {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage.getItem(REF_STORAGE_KEY) || null;
  } catch {
    return null;
  }
};

export const clearStoredReferral = () => {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(REF_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
};

const PII_REGEX = /[@=\\]|(?:token|secret|password|bearer|auth|session|key)/i;

/**
 * Sanitized custom event tracker with strict parameter allowlist and PII protection.
 */
export const trackEvent = (action, category, label, value) => {
  if (typeof window === 'undefined') return;
  if (!hasAnalyticsConsent()) return;

  // Validate action name against allowlist
  if (!ALLOWED_EVENT_NAMES.has(action)) {
    if (import.meta.env.DEV) {
      console.warn(`[Analytics] Blocked non-allowlisted event name: "${action}"`);
    }
    return;
  }

  // Validate category and label for PII patterns
  const cleanCategory = typeof category === 'string' && !PII_REGEX.test(category)
    ? category.slice(0, 50)
    : undefined;

  const cleanLabel = typeof label === 'string' && !PII_REGEX.test(label)
    ? label.slice(0, 100)
    : undefined;

  const numericValue = typeof value === 'number' && Number.isFinite(value) ? value : undefined;

  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({
    event: 'custom_event',
    event_action: action,
    event_category: cleanCategory,
    event_label: cleanLabel,
    value: numericValue,
  });
};

/**
 * React Router SPA listener. Dispatches exactly one virtual_page_view on location changes.
 */
export const GoogleAnalyticsTracker = () => {
  const location = useLocation();

  useEffect(() => {
    captureReferralFromUrl();
    if (hasAnalyticsConsent()) {
      trackPageView(location.pathname, document.title);
    }
  }, [location.pathname, location.search]);

  return null;
};
