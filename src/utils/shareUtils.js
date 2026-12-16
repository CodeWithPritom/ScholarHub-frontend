const PRODUCTION_ORIGIN = 'https://scholarhub-ai.com';

const BOILERPLATE_PREFIXES = [
  "i'm ready to chat",
  'im ready to chat',
  'i am ready to chat',
  'ready to chat with your selected papers',
  'hello',
  'hi there',
  'welcome',
  'how can i help',
  'what would you like to know',
  'ask me anything',
  'research audit',
  'research synthesis report',
  'literature synthesis report',
];

/**
 * Returns the active frontend origin on localhost/preview deployments
 * and https://scholarhub-ai.com in production so share links always work.
 */
export function getShareOrigin() {
  if (typeof window === 'undefined') return PRODUCTION_ORIGIN;
  const host = (window.location.hostname || '').toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host.endsWith('.vercel.app') ||
    host.endsWith('.local')
  ) {
    return window.location.origin;
  }
  return PRODUCTION_ORIGIN;
}

export function buildShareUrl(path = '/') {
  const cleanPath = String(path || '/').startsWith('/') ? String(path || '/') : `/${path}`;
  return `${getShareOrigin()}${cleanPath}`;
}

export function isBoilerplateGreeting(text) {
  const raw = String(text || '').trim();
  if (!raw) return true;
  const norm = raw
    .toLowerCase()
    .replace(/[^a-z0-9'\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (norm.length < 4) return true;
  return BOILERPLATE_PREFIXES.some((prefix) => norm === prefix || norm.startsWith(prefix));
}

export function deriveCleanShareTitle({
  explicitTitle = '',
  messages = [],
  activePapers = [],
  query = '',
} = {}) {
  if (explicitTitle && !isBoilerplateGreeting(explicitTitle)) {
    return String(explicitTitle).trim().slice(0, 140);
  }

  if (Array.isArray(messages)) {
    const firstUser = messages.find(
      (m) => m && m.role === 'user' && m.content && !isBoilerplateGreeting(m.content)
    );
    if (firstUser?.content) {
      return String(firstUser.content).trim().slice(0, 120);
    }
  }

  if (Array.isArray(activePapers)) {
    const firstPaper = activePapers.find(
      (p) => p && p.title && !isBoilerplateGreeting(p.title)
    );
    if (firstPaper?.title) {
      return String(firstPaper.title).trim().slice(0, 140);
    }
  }

  if (query && !isBoilerplateGreeting(query)) {
    return String(query).trim().slice(0, 120);
  }

  return 'Research Synthesis Report';
}
