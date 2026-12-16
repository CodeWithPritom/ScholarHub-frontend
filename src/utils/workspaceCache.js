/**
 * workspaceCache.js — Shared In-Flight Deduplication & Short-TTL Client Cache
 *
 * Prevents Sidebar, WorkspaceTabs, NotificationBell, HomeDashboard, ResearchPage,
 * ResearchLab, and FamilySharePage from firing duplicate redundant API requests
 * on every route navigation or auth state tick.
 */

import { supabase } from '../supabaseClient';
import { BASE_URL, fetchWithTimeout } from './api';

const LAB_TTL_MS = 60_000;
const FAMILY_TTL_MS = 45_000;
const NOTIFS_TTL_MS = 45_000;
const SESSION_TIMEOUT_MS = 6_000;

const _cache = {
  lab: { userId: null, data: null, expiresAt: 0, promise: null },
  family: { userId: null, data: null, expiresAt: 0, promise: null },
  notifications: { userId: null, data: null, expiresAt: 0, promise: null },
};

/**
 * Retrieves the current Supabase access token with a hard timeout so
 * Web-Lock contention in supabase-js never freezes callers indefinitely.
 * @returns {Promise<string>}
 */
export async function getSessionAccessTokenSafe() {
  try {
    const res = await Promise.race([
      supabase.auth.getSession(),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Auth session timeout')), SESSION_TIMEOUT_MS)
      ),
    ]);
    return res?.data?.session?.access_token || '';
  } catch {
    return '';
  }
}

export function invalidateWorkspaceCache(scope = 'all') {
  const scopes = scope === 'all' ? ['lab', 'family', 'notifications'] : [scope];
  for (const key of scopes) {
    if (_cache[key]) {
      _cache[key].data = null;
      _cache[key].expiresAt = 0;
    }
  }
}

export function clearWorkspaceCache() {
  for (const key of Object.keys(_cache)) {
    _cache[key] = { userId: null, data: null, expiresAt: 0, promise: null };
  }
}

async function _dedupFetchJson(bucketKey, userId, path, ttlMs, timeoutMs, { force = false } = {}) {
  if (!userId) return null;
  const entry = _cache[bucketKey];

  // Clear stale user bucket immediately on account switch
  if (entry.userId !== userId) {
    entry.userId = userId;
    entry.data = null;
    entry.expiresAt = 0;
    entry.promise = null;
  }

  const now = Date.now();
  if (!force && entry.data !== null && now < entry.expiresAt) {
    return entry.data;
  }

  if (!force && entry.promise) {
    return entry.promise;
  }

  const runPromise = (async () => {
    const token = await getSessionAccessTokenSafe();
    if (!token) {
      throw new Error('Your session expired. Please sign in again.');
    }

    const res = await fetchWithTimeout(
      `${BASE_URL}${path}`,
      {
        headers: { Authorization: `Bearer ${token}` },
      },
      timeoutMs
    );

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.detail || `Request failed (${res.status})`);
    }

    const data = await res.json();
    // Only populate cache if bucket still belongs to the same user
    if (_cache[bucketKey].userId === userId) {
      _cache[bucketKey].data = data;
      _cache[bucketKey].expiresAt = Date.now() + ttlMs;
    }
    return data;
  })();

  entry.promise = runPromise;
  try {
    return await runPromise;
  } finally {
    if (_cache[bucketKey].promise === runPromise) {
      _cache[bucketKey].promise = null;
    }
  }
}

/**
 * Deduplicated, 60s-cached GET /api/research-lab/access.
 */
export async function fetchLabAccess(userId, { force = false } = {}) {
  return _dedupFetchJson('lab', userId, '/api/research-lab/access', LAB_TTL_MS, 15_000, { force });
}

/**
 * Deduplicated, 45s-cached GET /api/family/overview (bypasses cache when ?invite= is present).
 */
export async function fetchFamilyOverview(userId, { inviteToken = '', force = false } = {}) {
  if (!userId) return null;
  const cleanInvite = String(inviteToken || '').trim();
  if (!cleanInvite) {
    return _dedupFetchJson('family', userId, '/api/family/overview', FAMILY_TTL_MS, 20_000, { force });
  }

  const token = await getSessionAccessTokenSafe();
  if (!token) {
    throw new Error('Your session expired. Please sign in again.');
  }
  const qs = `?invite=${encodeURIComponent(cleanInvite)}`;
  const res = await fetchWithTimeout(
    `${BASE_URL}/api/family/overview${qs}`,
    {
      headers: { Authorization: `Bearer ${token}` },
    },
    20_000
  );
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.detail || 'Could not load Family Share details.');
  }
  return res.json();
}

/**
 * Deduplicated, 45s-cached GET /api/retention/notifications.
 */
export async function fetchRetentionNotifications(userId, { force = false } = {}) {
  return _dedupFetchJson(
    'notifications',
    userId,
    '/api/retention/notifications',
    NOTIFS_TTL_MS,
    15_000,
    { force }
  );
}

/**
 * Returns true ONLY when the user belongs to an active Family Share group
 * whose Owner has an active Pro subscription, the user's member status is 'active'
 * (not paused/revoked/left), and the shared pool is active.
 * @param {any} overview
 * @returns {boolean}
 */
export function isActiveFamilyPro(overview) {
  if (!overview || typeof overview !== 'object') return false;
  if (
    overview.has_group === true &&
    overview.pool_active === true &&
    String(overview.member_status || '').toLowerCase() === 'active'
  ) {
    return true;
  }
  return Boolean(
    overview.in_group &&
    overview.group?.owner_is_pro === true &&
    String(overview.group?.status || 'active').toLowerCase() === 'active' &&
    String(overview.group?.my_status || '').toLowerCase() === 'active' &&
    overview.pool
  );
}

/**
 * Unified frontend tier resolver across Personal plan, Lab Pro inheritance,
 * and Family Share Pro inheritance.
 */
export function resolveEffectiveTier({ profile, user, labAccess, familyOverview } = {}) {
  const personalTier = String(
    profile?.personal_tier || profile?.user_tier || profile?.tier || 'free'
  ).toLowerCase();

  const hasLabPro = Boolean(
    labAccess?.pro_entitlement ||
    profile?.has_lab_pro ||
    profile?.lab_pro_active ||
    profile?.lab_pro_entitlement?.active ||
    profile?.lab_pro_entitlement
  );

  const familyActiveFromOverview = familyOverview !== undefined
    ? isActiveFamilyPro(familyOverview)
    : false;
  const hasFamilyPro = Boolean(
    familyOverview !== undefined
      ? familyActiveFromOverview
      : profile?.has_family_pro
  );

  const isAdmin =
    String(profile?.role || user?.role || '').toLowerCase() === 'admin' ||
    user?.email === 'arupbhowmikpritom@gmail.com';

  const effectiveTier =
    personalTier === 'pro' || personalTier === 'lifetime' || hasLabPro || hasFamilyPro
      ? 'pro'
      : personalTier;

  return {
    personalTier,
    effectiveTier,
    hasFamilyPro,
    hasLabPro,
    isAdmin,
    isPro: effectiveTier === 'pro' || effectiveTier === 'lifetime' || isAdmin,
    isPaid: ['starter', 'pro', 'lifetime'].includes(effectiveTier) || isAdmin,
    familyGroupName: familyOverview?.group?.group_name || profile?.family_group_name || null,
    familyIsOwner: Boolean(familyOverview?.group?.is_owner ?? profile?.family_is_owner),
    familyPool: familyActiveFromOverview
      ? familyOverview.pool
      : familyOverview !== undefined
      ? null
      : (profile?.family_pool || null),
  };
}

/**
 * Reuses shared deduplicated/cached Lab & Family fetches with zero extra network traffic.
 */
export async function fetchWorkspaceEntitlements(userId, { force = false } = {}) {
  if (!userId) {
    return { labAccess: null, familyOverview: null, hasLabPro: false, hasFamilyPro: false };
  }
  const [labRes, famRes] = await Promise.allSettled([
    fetchLabAccess(userId, { force }),
    fetchFamilyOverview(userId, { force }),
  ]);
  const labAccess = labRes.status === 'fulfilled' ? labRes.value : null;
  const familyOverview = famRes.status === 'fulfilled' ? famRes.value : null;
  return {
    labAccess,
    familyOverview,
    hasLabPro: Boolean(labAccess?.pro_entitlement),
    hasFamilyPro: isActiveFamilyPro(familyOverview),
  };
}
