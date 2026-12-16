import { BASE_URL } from './api';

export const WELCOME_ACK_STORAGE_KEY = 'scholarhub_welcome_tutorial_ack';
export const WELCOME_SKIP_SESSION_KEY = 'scholarhub_welcome_tutorial_skipped';
export const OPEN_FOUNDER_WELCOME_EVENT = 'scholarhub:open-founder-welcome';
export const WELCOME_TUTORIAL_RESOLVED_EVENT = 'scholarhub:welcome-tutorial-resolved';

let welcomeTutorialResolved = false;
let welcomeTutorialOpen = false;

export function isWelcomeTutorialResolved() {
  return Boolean(welcomeTutorialResolved && !welcomeTutorialOpen);
}

export function setWelcomeTutorialGateState({ resolved, open }) {
  welcomeTutorialResolved = Boolean(resolved);
  welcomeTutorialOpen = Boolean(open);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(WELCOME_TUTORIAL_RESOLVED_EVENT, {
        detail: { resolved: welcomeTutorialResolved, open: welcomeTutorialOpen },
      })
    );
  }
}

const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;
const ALLOWED_YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

let cachedConfig = null;
let cachedAtMs = 0;
const CLIENT_CACHE_TTL_MS = 60 * 1000;

export function isValidYoutubeVideoId(id) {
  return typeof id === 'string' && YOUTUBE_ID_REGEX.test(id.trim());
}

export function extractYoutubeVideoId(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const cleaned = rawUrl.trim();
  if (!cleaned) return null;

  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (!ALLOWED_YOUTUBE_HOSTS.has(host)) return null;

    const parts = parsed.pathname.split('/').filter(Boolean);
    let candidate = null;

    if (host === 'youtu.be' || host === 'www.youtu.be') {
      candidate = parts[0] || null;
    } else if (parts[0] === 'watch') {
      candidate = parsed.searchParams.get('v');
    } else if (parts.length >= 2 && (parts[0] === 'embed' || parts[0] === 'shorts')) {
      candidate = parts[1];
    }

    if (!candidate) return null;
    const trimmed = candidate.trim();
    return YOUTUBE_ID_REGEX.test(trimmed) ? trimmed : null;
  } catch {
    return null;
  }
}

export async function fetchWelcomeTutorialConfig(force = false) {
  const now = Date.now();
  if (!force && cachedConfig && now - cachedAtMs < CLIENT_CACHE_TTL_MS) {
    return cachedConfig;
  }

  try {
    const res = await fetch(`${BASE_URL}/api/public/welcome-tutorial`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      return { is_enabled: false };
    }
    const data = await res.json();
    const normalized =
      data && data.is_enabled && isValidYoutubeVideoId(data.youtube_video_id)
        ? data
        : { is_enabled: false };
    cachedConfig = normalized;
    cachedAtMs = now;
    return normalized;
  } catch {
    return { is_enabled: false };
  }
}

export function invalidateWelcomeTutorialCache() {
  cachedConfig = null;
  cachedAtMs = 0;
}

export function openFounderWelcomeModal() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OPEN_FOUNDER_WELCOME_EVENT));
  }
}
