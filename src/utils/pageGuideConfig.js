export const getPortalKeyForPath = (pathname = '') => {
  const path = String(pathname || '/');
  if (path === '/') return 'home';
  if (path.startsWith('/research-dna')) return null;
  if (path.startsWith('/research')) return 'find_papers';
  if (path.startsWith('/auditor')) return 'research_agent';
  if (path.startsWith('/writing-studio')) return 'writing_studio';
  if (path.startsWith('/lab')) return 'research_lab';
  if (path.startsWith('/library')) return 'saved_papers';
  return null;
};

export const PAGE_GUIDES = {
  home: {
    portalLabel: 'Home Guide',
    steps: [
      {
        title: 'Welcome to Your Workspace',
        description:
          'Start here anytime: search peer-reviewed papers for free, launch the Research Agent, or pick up recent work in one click.',
        selector: '[data-tour="home-cards"]',
        placement: 'bottom',
      },
      {
        title: 'Calm, Organized Navigation',
        description:
          'Your daily tools stay pinned in Core Research and My Workspace, while Grants, Datasets, and Guides live neatly inside Explore.',
        selector: '[data-tour="sidebar-nav"]',
        mobileSelector: '[data-tour="mobile-menu-btn"]',
        placement: 'right',
      },
      {
        title: 'Jump Straight Into Action',
        description:
          'Run a fast, unlimited Free Paper Search right from this box, or open Research Agent for guided mentoring and evidence synthesis.',
        selector: '[data-tour="home-search-form"]',
        fallbackSelector: '[data-tour="home-cards"]',
        placement: 'bottom',
      },
    ],
  },
  find_papers: {
    portalLabel: 'Find Papers Guide',
    steps: [
      {
        title: 'Unlimited, 100% Free Search',
        description:
          'Search OpenAlex, Crossref, and arXiv together at 0 credits. Short 1–4 word academic keywords give the sharpest matches.',
        selector: '[data-tour="find-search-bar"]',
        placement: 'bottom',
      },
      {
        title: 'Save Useful Papers',
        description:
          'Bookmark papers from your results straight into Saved Papers so you can organize folders and export clean citations anytime.',
        selector: '[data-tour="find-results-area"]',
        fallbackSelector: '[data-tour="find-search-bar"]',
        placement: 'top',
      },
      {
        title: 'Send Straight to Research Agent',
        description:
          'Select papers you want to analyze—or open Research Agent directly—to build structured evidence tables and literature reviews.',
        selector: '[data-tour="find-agent-link"]',
        fallbackSelector: '[data-tour="nav-auditor"]',
        placement: 'bottom',
      },
    ],
  },
  research_agent: {
    portalLabel: 'Research Agent Guide',
    steps: [
      {
        title: 'Four Clear Research Modes',
        description:
          'Switch between Research Agent (guided mentor), Quick Lit Review, Systematic Review comparison matrices, and Chat with PDFs.',
        selector: '[data-tour="agent-mode-tabs"]',
        fallbackSelector: '[data-tour="agent-chat-header"]',
        placement: 'bottom',
      },
      {
        title: 'Free Mentor Coaching & Fast-Track',
        description:
          'Click Ask Mentor (Free) to brainstorm angles at 0 credits, or choose 1-click Search & Analyze Now when your question is ready.',
        selector: '[data-tour="agent-submit-controls"]',
        fallbackSelector: '[data-tour="agent-input-card"]',
        placement: 'top',
      },
      {
        title: 'Free Shortlists & Full PDF Uploads',
        description:
          'Attach your own PDFs (up to 25 MB) or Saved Papers here. When searching, you always review your free Paper Shortlist before spending credits.',
        selector: '[data-tour="agent-attach-btn"]',
        fallbackSelector: '[data-tour="agent-input-card"]',
        placement: 'top',
      },
      {
        title: 'Submission-Ready Exports & Citations',
        description:
          'Once a review is generated, export formatted Word or PDF reports with comparison tables, plus APA 7th and BibTeX references.',
        selector: '[data-tour="agent-export-btn"]',
        fallbackSelector: '[data-tour="agent-helpers"]',
        placement: 'bottom',
      },
    ],
  },
  saved_papers: {
    portalLabel: 'Saved Papers Guide',
    steps: [
      {
        title: 'Organize Into Collections',
        description:
          'Create folders using the + button to group saved papers by project, course, or thesis chapter.',
        selector: '[data-tour="library-collections"]',
        fallbackSelector: '[data-tour="library-header"]',
        placement: 'right',
      },
      {
        title: 'One-Click APA & BibTeX Citations',
        description:
          'Export Zotero (.ris) or BibTeX (.bib) files for your collection, or click any saved paper card to copy a clean APA citation.',
        selector: '[data-tour="library-citations"]',
        fallbackSelector: '[data-tour="library-header"]',
        placement: 'bottom',
      },
      {
        title: 'Reopen in Research Agent',
        description:
          'Send any saved collection back into Research Agent whenever you are ready for multi-paper synthesis or gap analysis.',
        selector: '[data-tour="library-agent-btn"]',
        fallbackSelector: '[data-tour="nav-auditor"]',
        placement: 'bottom',
      },
    ],
  },
  writing_studio: {
    portalLabel: 'Writing Studio Guide',
    steps: [
      {
        title: 'Three Integrity & Writing Tools',
        description:
          'Switch cleanly between Pattern Check ($0 local scan), Originality & Citations, and the Citation-Safe Editorial Clarity Checker.',
        selector: '[data-tour="writing-tabs"]',
        placement: 'bottom',
      },
      {
        title: 'Paste or Send From Research Agent',
        description:
          'Paste your manuscript excerpt here—or click "Check Clarity & Citations" on any Research Agent report to highlight repetitive phrasing automatically.',
        selector: '[data-tour="writing-editor"]',
        placement: 'bottom',
      },
      {
        title: 'Zero-Cost Checks & Citation Lock',
        description:
          'Run pattern & citation checks at 0 credits, refine flagged sentences for clarity, and confirm 100% of citations and numbers stayed intact.',
        selector: '[data-tour="writing-actions"]',
        fallbackSelector: '[data-tour="writing-editor"]',
        placement: 'top',
      },
    ],
  },
  research_lab: {
    portalLabel: 'Research Lab Guide',
    steps: [
      {
        title: 'Four Calm Lab Sections',
        description:
          'Switch cleanly between Shared Library & PDFs, Shared Reports & Drafts, Team Activity Feed, and Members & Plan.',
        selector: '[data-tour="lab-tabs"]',
        placement: 'bottom',
      },
      {
        title: 'Persistent Cloud PDFs & Notes',
        description:
          'Organize thesis chapters by folder, upload real PDFs up to 25 MB that survive restarts, and exchange advisor notes on any item.',
        selector: '[data-tour="lab-library"]',
        placement: 'bottom',
      },
      {
        title: 'Seats, Storage & Pro Inheritance',
        description:
          'Invite teammates via expiring links and track active seats & cloud storage—Paid and Partner Pro Labs unlock Pro across the whole team.',
        selector: '[data-tour="lab-members"]',
        fallbackSelector: '[data-tour="lab-tabs"]',
        placement: 'bottom',
      },
    ],
  },
};

export const PORTAL_GUIDE_LIST = [
  {
    key: 'home',
    title: 'Home Dashboard',
    route: '/',
    stepCount: 3,
    summary: 'Quick-start cards, organized left navigation, and instant free search.',
  },
  {
    key: 'find_papers',
    title: 'Find Papers',
    route: '/research',
    stepCount: 3,
    summary: 'Free multi-database search, bookmarking, and handing papers off to the agent.',
  },
  {
    key: 'research_agent',
    title: 'Research Agent',
    route: '/auditor',
    stepCount: 4,
    summary: '4 research modes, free mentor coaching, PDF uploads & shortlists, and exports.',
  },
  {
    key: 'writing_studio',
    title: 'Writing Studio',
    route: '/writing-studio',
    stepCount: 3,
    summary: 'AI pattern scan, open originality & citation pre-check, and natural polishing.',
  },
  {
    key: 'saved_papers',
    title: 'Saved Papers',
    route: '/library',
    stepCount: 3,
    summary: 'Project collections, one-click APA & BibTeX citations, and reopening in Research Agent.',
  },
  {
    key: 'research_lab',
    title: 'Research Lab',
    route: '/lab',
    stepCount: 3,
    summary: 'Shared folders, persistent cloud PDFs, shared reports, and Lab Pro seats.',
  },
];

const STORAGE_PREFIX = 'scholarhub_page_guide_v1';
const sessionSeenGuides = new Set();

const getStorageKey = (userId, portalKey) =>
  `${STORAGE_PREFIX}:${userId || 'guest'}:${portalKey}`;

export const hasSeenPageGuide = (userId, portalKey) => {
  if (!portalKey || typeof window === 'undefined') return true;
  const key = getStorageKey(userId, portalKey);
  if (sessionSeenGuides.has(key)) return true;
  try {
    return window.localStorage.getItem(key) === 'done';
  } catch {
    return false;
  }
};

export const markPageGuideSeen = (userId, portalKey) => {
  if (!portalKey || typeof window === 'undefined') return;
  const key = getStorageKey(userId, portalKey);
  sessionSeenGuides.add(key);
  try {
    window.localStorage.setItem(key, 'done');
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
};

export const resetPageGuide = (userId, portalKey) => {
  if (!portalKey || typeof window === 'undefined') return;
  const key = getStorageKey(userId, portalKey);
  sessionSeenGuides.delete(key);
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
};

export const resetAllPageGuides = (userId) => {
  Object.keys(PAGE_GUIDES).forEach((portalKey) => {
    resetPageGuide(userId, portalKey);
  });
};
