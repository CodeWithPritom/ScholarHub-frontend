export const CONSENT_VERSION = '1.0';
export const CONSENT_STORAGE_KEY = 'scholarhub_cookie_consent_v1';
export const CONSENT_COOKIE_NAME = 'sh_cookie_consent';
export const CONSENT_MAX_AGE_SECONDS = 15552000; // 180 days
export const CONSENT_UPDATED_EVENT = 'scholarhub:cookie-consent-updated';
export const OPEN_COOKIE_PREFERENCES_EVENT = 'scholarhub:open-cookie-preferences';

const OPTIONAL_PREF_KEYS = ['scholarhub_citation_style', 'sidebar_collapsed'];

const isBrowser = () => typeof window !== 'undefined' && typeof document !== 'undefined';

const getCookieFlags = () => {
  const isHttps = isBrowser() && window.location?.protocol === 'https:';
  return `Max-Age=${CONSENT_MAX_AGE_SECONDS}; Path=/; SameSite=Lax${isHttps ? '; Secure' : ''}`;
};

const parseCookieValue = (cookieName) => {
  if (!isBrowser()) return null;
  try {
    const parts = (document.cookie || '').split('; ');
    const prefix = `${cookieName}=`;
    const found = parts.find((row) => row.startsWith(prefix));
    if (!found) return null;
    const raw = decodeURIComponent(found.slice(prefix.length));
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

const validateConsentRecord = (obj) => {
  if (
    !obj ||
    typeof obj !== 'object' ||
    obj.version !== CONSENT_VERSION ||
    typeof obj.analytics !== 'boolean' ||
    typeof obj.preferences !== 'boolean'
  ) {
    return null;
  }
  return {
    version: CONSENT_VERSION,
    necessary: true,
    preferences: obj.preferences,
    analytics: obj.analytics,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : null,
  };
};

const writeStorageRecord = (record) => {
  if (!isBrowser()) return;
  const serialized = JSON.stringify(record);
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, serialized);
  } catch {
    // ignore storage restrictions
  }
  try {
    document.cookie = `${CONSENT_COOKIE_NAME}=${encodeURIComponent(serialized)}; ${getCookieFlags()}`;
  } catch {
    // ignore cookie write errors
  }
};

export const isGlobalPrivacyControlEnabled = () => {
  if (typeof navigator === 'undefined') return false;
  return navigator.globalPrivacyControl === true;
};

export const getSavedConsent = () => {
  if (!isBrowser()) return null;

  let fromStorage = null;
  try {
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (raw) {
      fromStorage = validateConsentRecord(JSON.parse(raw));
    }
  } catch {
    fromStorage = null;
  }

  const fromCookie = validateConsentRecord(parseCookieValue(CONSENT_COOKIE_NAME));

  if (fromStorage && !fromCookie) {
    writeStorageRecord(fromStorage);
    return fromStorage;
  }
  if (!fromStorage && fromCookie) {
    writeStorageRecord(fromCookie);
    return fromCookie;
  }

  return fromStorage || fromCookie || null;
};

export const getEffectiveConsent = () => {
  const saved = getSavedConsent();
  if (saved) {
    return {
      ...saved,
      hasExplicitChoice: true,
      gpcApplied: false,
    };
  }
  return {
    version: CONSENT_VERSION,
    necessary: true,
    preferences: false,
    analytics: false,
    updatedAt: null,
    hasExplicitChoice: false,
    gpcApplied: isGlobalPrivacyControlEnabled(),
  };
};

export const shouldShowConsentBanner = () => {
  if (!isBrowser()) return false;
  if (getSavedConsent()) return false;
  if (isGlobalPrivacyControlEnabled()) return false;
  return true;
};

export const hasAnalyticsConsent = () => {
  return getEffectiveConsent().analytics === true;
};

export const canPersistPreferences = () => {
  return getEffectiveConsent().preferences === true;
};

export const purgeAnalyticsCookies = () => {
  if (!isBrowser()) return;

  const isHttps = window.location?.protocol === 'https:';
  const secureFlag = isHttps ? '; Secure' : '';
  const hostname = window.location?.hostname || '';

  const domainCandidates = [''];
  if (hostname) {
    domainCandidates.push(hostname);
    const segments = hostname.split('.');
    if (segments.length >= 2) {
      const rootDomain = segments.slice(-2).join('.');
      domainCandidates.push(`.${rootDomain}`);
      domainCandidates.push(rootDomain);
    }
  }

  const rawCookies = (document.cookie || '').split(';');
  const namesToDelete = new Set();

  for (const entry of rawCookies) {
    const eqIdx = entry.indexOf('=');
    const rawName = (eqIdx >= 0 ? entry.slice(0, eqIdx) : entry).trim();
    if (!rawName) continue;
    if (
      rawName === '_ga' ||
      rawName === '_gid' ||
      rawName === '_gat' ||
      rawName.startsWith('_ga_') ||
      rawName.startsWith('_gat_') ||
      rawName === 'scholarhub_cookie_consent'
    ) {
      namesToDelete.add(rawName);
    }
  }

  for (const name of namesToDelete) {
    for (const domain of domainCandidates) {
      const domainAttr = domain ? `; Domain=${domain}` : '';
      try {
        document.cookie = `${name}=; Path=/${domainAttr}; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax${secureFlag}`;
      } catch {
        // ignore cookie deletion errors
      }
    }
  }
};

export const clearOptionalPreferenceStorage = () => {
  if (!isBrowser()) return;
  try {
    for (const key of OPTIONAL_PREF_KEYS) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
};

export const applyGoogleConsentMode = (consent) => {
  if (!isBrowser()) return;

  const payload = {
    analytics_storage: consent?.analytics ? 'granted' : 'denied',
    functionality_storage: consent?.preferences ? 'granted' : 'denied',
    personalization_storage: consent?.preferences ? 'granted' : 'denied',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    security_storage: 'granted',
  };

  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag === 'function') {
    window.gtag('consent', 'update', payload);
  } else {
    window.dataLayer.push(['consent', 'update', payload]);
  }
};

export const saveConsent = ({ preferences, analytics }) => {
  const record = {
    version: CONSENT_VERSION,
    necessary: true,
    preferences: Boolean(preferences),
    analytics: Boolean(analytics),
    updatedAt: new Date().toISOString(),
  };

  writeStorageRecord(record);
  applyGoogleConsentMode(record);

  if (!record.analytics) {
    purgeAnalyticsCookies();
  }
  if (!record.preferences) {
    clearOptionalPreferenceStorage();
  }

  if (isBrowser()) {
    try {
      window.dispatchEvent(new CustomEvent(CONSENT_UPDATED_EVENT, { detail: record }));
    } catch {
      // ignore event dispatch failure
    }
  }

  return record;
};

export const openCookiePreferences = () => {
  if (!isBrowser()) return;
  try {
    window.dispatchEvent(new CustomEvent(OPEN_COOKIE_PREFERENCES_EVENT));
  } catch {
    // ignore event dispatch failure
  }
};

export const subscribeToConsentChanges = (handler) => {
  if (!isBrowser() || typeof handler !== 'function') return () => {};
  const wrapped = (e) => handler(e?.detail || getEffectiveConsent());
  window.addEventListener(CONSENT_UPDATED_EVENT, wrapped);
  return () => window.removeEventListener(CONSENT_UPDATED_EVENT, wrapped);
};

export const subscribeToOpenPreferences = (handler) => {
  if (!isBrowser() || typeof handler !== 'function') return () => {};
  const wrapped = () => handler();
  window.addEventListener(OPEN_COOKIE_PREFERENCES_EVENT, wrapped);
  return () => window.removeEventListener(OPEN_COOKIE_PREFERENCES_EVENT, wrapped);
};
