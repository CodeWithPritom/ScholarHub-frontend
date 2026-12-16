import { BASE_URL } from './api';

let cachedPromo = null;
let cachedAtMs = 0;
let inflightPromise = null;
const CACHE_TTL_MS = 60000;

export const fetchActivePromo = async (force = false) => {
  const now = Date.now();
  if (!force && cachedPromo && now - cachedAtMs < CACHE_TTL_MS) {
    if (cachedPromo.active && cachedPromo.expires_at) {
      const exp = new Date(cachedPromo.expires_at).getTime();
      if (!Number.isFinite(exp) || exp <= now) {
        return { active: false };
      }
    }
    return cachedPromo;
  }

  if (!force && inflightPromise) {
    return inflightPromise;
  }

  inflightPromise = fetch(`${BASE_URL}/api/public/active-promo`)
    .then(async (res) => {
      if (!res.ok) return { active: false };
      const data = await res.json();
      if (!data || data.active !== true) return { active: false };
      return data;
    })
    .catch(() => ({ active: false }))
    .then((normalized) => {
      cachedPromo = normalized;
      cachedAtMs = Date.now();
      inflightPromise = null;
      return normalized;
    });

  return inflightPromise;
};

export const isPromoEligibleForTier = (promo, effectiveTier = 'free', isAdmin = false) => {
  if (!promo || promo.active !== true) return false;
  if (promo.expires_at) {
    const expMs = new Date(promo.expires_at).getTime();
    if (!Number.isFinite(expMs) || expMs <= Date.now()) return false;
  }

  const tier = String(effectiveTier || 'free').toLowerCase();
  const audience = String(promo.target_audience || 'non_pro').toLowerCase();

  if (audience === 'free_only') {
    return tier === 'free' && !isAdmin;
  }
  if (audience === 'non_pro') {
    return (tier === 'free' || tier === 'starter') && !isAdmin;
  }
  if (audience === 'all') {
    return true;
  }
  return false;
};

export const formatPromoCountdown = (expiresAt, nowMs = Date.now()) => {
  if (!expiresAt) return null;
  const expMs = new Date(expiresAt).getTime();
  if (!Number.isFinite(expMs)) return null;

  const diffMs = expMs - nowMs;
  if (diffMs <= 0) return 'expired';

  const totalSecs = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSecs / 86400);
  const hours = Math.floor((totalSecs % 86400) / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;

  if (days > 0) {
    return `${days}d ${hours}h`;
  }
  if (hours > 0) {
    return `${hours}h ${String(mins).padStart(2, '0')}m`;
  }
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
};

export const isPromoApplicableToPlan = (promo, tierId, duration = '1_month') => {
  if (!promo || !tierId) return false;
  const cleanTier = String(tierId).toLowerCase();
  if (cleanTier === 'free' || cleanTier === 'custom') return false;

  const appTier = String(promo.applicable_tier || 'both').toLowerCase();
  const rawPkgs = promo.applicable_packages;
  const pkgs = Array.isArray(rawPkgs)
    ? rawPkgs.map((p) => String(p).toLowerCase().trim()).filter(Boolean)
    : [appTier];

  const hasSpecific = pkgs.some((p) => p.includes('_') && p !== 'both' && p !== 'all');
  if (hasSpecific) {
    return pkgs.includes(`${cleanTier}_${String(duration).toLowerCase()}`);
  }

  if (pkgs.includes('both') || pkgs.includes('all') || appTier === 'both' || appTier === 'all') {
    return true;
  }
  return pkgs.includes(cleanTier) || appTier === cleanTier;
};
