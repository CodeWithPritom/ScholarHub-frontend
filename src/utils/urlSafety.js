/**
 * Strict URL validation and Golden Record normalization helpers for the Research Portal.
 * Protects against javascript:/data: XSS links and private/loopback SSRF URLs while
 * normalizing both legacy single-string and rich Golden Record source formats.
 */

const SOURCE_DISPLAY_NAMES = {
  ncbi: 'PubMed',
  pubmed: 'PubMed',
  openalex: 'OpenAlex',
  crossref: 'Crossref',
  arxiv: 'arXiv',
  europe_pmc: 'Europe PMC',
  europepmc: 'Europe PMC',
  pmc: 'PMC',
  doaj: 'DOAJ',
  datacite: 'DataCite',
  zenodo: 'Zenodo',
  preprints: 'Preprints',
  unpaywall: 'Unpaywall',
  semantic_scholar: 'Semantic Scholar',
  scholar: 'Semantic Scholar',
};

const BLOCKED_HOSTS = new Set([
  'localhost',
  'localhost.localdomain',
  '127.0.0.1',
  '0.0.0.0',
  '::1',
  '[::1]',
  '169.254.169.254',
  'metadata.google.internal',
]);

function isPrivateIpv4(host) {
  const m = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const a = Number(m[1]);
  const b = Number(m[2]);
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  return false;
}

export function isSafeHttpUrl(url) {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  try {
    const parsed = new URL(trimmed);
    const proto = parsed.protocol.toLowerCase();
    if (proto !== 'https:' && proto !== 'http:') return false;
    const host = (parsed.hostname || '').toLowerCase().replace(/\.$/, '');
    if (!host || BLOCKED_HOSTS.has(host) || isPrivateIpv4(host)) return false;
    if (host.endsWith('.local') || host.endsWith('.internal')) return false;
    if (!host.includes('.')) return false;
    return true;
  } catch {
    return false;
  }
}

export function getDisplaySourceName(raw) {
  const key = String(raw || '').trim().toLowerCase().replace(/\s+/g, '_');
  if (SOURCE_DISPLAY_NAMES[key]) return SOURCE_DISPLAY_NAMES[key];
  return key ? key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : 'Source';
}

export function normalizeSourceEntries(article) {
  if (!article || typeof article !== 'object') return [];
  const meta = article.full_metadata || {};
  const rawSources = Array.isArray(article.sources) && article.sources.length > 0
    ? article.sources
    : Array.isArray(meta.sources) && meta.sources.length > 0
      ? meta.sources
      : (article.source || meta.source ? [article.source || meta.source] : []);

  const byKey = new Map();
  for (const item of rawSources) {
    if (!item) continue;
    let entry;
    if (typeof item === 'string') {
      const key = item.trim().toLowerCase().replace(/\s+/g, '_');
      entry = {
        name: getDisplaySourceName(key),
        key,
        url: '',
        kind: 'metadata',
        has_pdf: false,
        has_fulltext: false,
        has_images: false,
        has_dataset: key === 'zenodo' || key === 'datacite',
      };
    } else if (typeof item === 'object') {
      const key = String(item.key || item.name || 'source').trim().toLowerCase().replace(/\s+/g, '_');
      entry = {
        name: String(item.name || getDisplaySourceName(key)),
        key,
        url: isSafeHttpUrl(item.url) ? item.url.trim() : '',
        kind: String(item.kind || 'metadata'),
        has_pdf: Boolean(item.has_pdf),
        has_fulltext: Boolean(item.has_fulltext),
        has_images: Boolean(item.has_images),
        has_dataset: Boolean(item.has_dataset),
      };
    } else {
      continue;
    }

    if (!byKey.has(entry.key)) {
      byKey.set(entry.key, entry);
    } else {
      const prev = byKey.get(entry.key);
      prev.has_pdf = prev.has_pdf || entry.has_pdf;
      prev.has_fulltext = prev.has_fulltext || entry.has_fulltext;
      prev.has_images = prev.has_images || entry.has_images;
      prev.has_dataset = prev.has_dataset || entry.has_dataset;
      if (!prev.url && entry.url) prev.url = entry.url;
      if (prev.kind === 'metadata' && entry.kind !== 'metadata') prev.kind = entry.kind;
    }
  }

  return Array.from(byKey.values());
}

export function getAssetFlags(article) {
  if (!article || typeof article !== 'object') {
    return {
      hasPdf: false,
      pdfUrl: '',
      pdfSources: [],
      hasFullText: false,
      fullTextUrl: '',
      hasFigures: false,
      figureCount: 0,
      hasDataset: false,
      datasets: [],
    };
  }

  const rawPdfSources = Array.isArray(article.pdf_sources) ? article.pdf_sources : [];
  const pdfSources = rawPdfSources
    .filter((p) => p && isSafeHttpUrl(p.url))
    .map((p) => ({
      source: p.source || getDisplaySourceName(p.key),
      key: p.key || 'pdf',
      url: p.url.trim(),
      label: p.label || `${p.source || 'PDF'} PDF`,
    }));

  const safePrimaryPdf = isSafeHttpUrl(article.pdf_url)
    ? article.pdf_url.trim()
    : (pdfSources[0]?.url || '');

  if (safePrimaryPdf && !pdfSources.some((p) => p.url === safePrimaryPdf)) {
    pdfSources.unshift({
      source: 'Open Access',
      key: 'pdf',
      url: safePrimaryPdf,
      label: 'Open-Access PDF',
    });
  }

  const safeFullText = isSafeHttpUrl(article.full_text_url) ? article.full_text_url.trim() : '';
  const hasInlineFullText = Array.isArray(article.full_contents) && article.full_contents.length > 0;

  const figures = Array.isArray(article.figures) ? article.figures : [];
  const rawDatasets = Array.isArray(article.datasets)
    ? article.datasets
    : (Array.isArray(article.related_resources) ? article.related_resources : []);

  const datasets = rawDatasets
    .filter((d) => d && (isSafeHttpUrl(d.url) || d.doi))
    .map((d) => ({
      title: d.title || 'Research Dataset',
      source: d.source || 'Repository',
      url: isSafeHttpUrl(d.url) ? d.url.trim() : (d.doi ? `https://doi.org/${encodeURIComponent(d.doi)}` : ''),
      doi: d.doi || '',
      type: d.type || 'Dataset',
    }))
    .filter((d) => isSafeHttpUrl(d.url));

  return {
    hasPdf: Boolean(safePrimaryPdf),
    pdfUrl: safePrimaryPdf,
    pdfSources,
    hasFullText: Boolean(safeFullText || hasInlineFullText),
    fullTextUrl: safeFullText,
    hasFigures: figures.length > 0,
    figureCount: figures.length,
    hasDataset: datasets.length > 0,
    datasets,
  };
}

export function getPrimaryIdentifier(article) {
  if (!article || typeof article !== 'object') {
    return { label: 'ID', value: 'N/A' };
  }
  const rawPmid = String(article.pmid || '').trim();
  const rawPmcid = String(article.pmcid || '').trim();
  const rawArxiv = String(article.arxiv_id || '').trim();
  const rawDoi = String(article.doi || '').trim();

  if (/^\d{5,9}$/.test(rawPmid)) {
    return { label: 'PMID', value: rawPmid };
  }
  if (rawArxiv) {
    return { label: 'arXiv', value: rawArxiv.replace(/^arxiv:/i, '') };
  }
  if (/^\d{4}\.\d{4,5}(?:v\d+)?$/i.test(rawPmid) || /^[a-z-]+\/\d{7}(?:v\d+)?$/i.test(rawPmid)) {
    return { label: 'arXiv', value: rawPmid };
  }
  if (/^PMC\d+/i.test(rawPmcid)) {
    return { label: 'PMCID', value: rawPmcid.toUpperCase() };
  }
  if (/^PMC\d+/i.test(rawPmid)) {
    return { label: 'PMCID', value: rawPmid.toUpperCase() };
  }
  if (rawDoi && (!rawPmid || rawPmid === 'N/A' || rawPmid.toLowerCase() === rawDoi.toLowerCase())) {
    return { label: 'DOI', value: rawDoi };
  }
  if (rawPmid && rawPmid !== 'N/A') {
    return { label: 'ID', value: rawPmid };
  }
  return { label: 'ID', value: 'N/A' };
}

const GENERIC_JOURNAL_NAMES = new Set([
  '',
  'n/a',
  'unknown',
  'unknown journal',
  'openalex publication',
  'europe pmc publication',
  'crossref publication',
  'doaj open access journal',
  'zenodo open repository',
  'datacite research repository',
]);

export function parseJournalDisplay(article) {
  if (!article || typeof article !== 'object') {
    return { journalName: '', volume: '', issue: '', pages: '', year: '' };
  }
  const raw = String(article.journal || article.full_metadata?.journal || '').trim();
  let volume = String(article.volume || article.full_metadata?.volume || '').trim();
  let issue = String(article.issue || article.full_metadata?.issue || '').trim();
  let pages = String(article.pages || article.full_metadata?.pages || '').trim();
  let year = String(article.year || article.full_metadata?.year || '').trim();

  let cleaned = raw.replace(/\s+/g, ' ').trim();
  if (cleaned) {
    if (!volume) {
      const m = cleaned.match(/\b(?:Volume|Vol\.?)\s*:?\s*([A-Za-z0-9-]+)/i);
      if (m) volume = m[1].trim();
    }
    if (!issue) {
      const m = cleaned.match(/\b(?:Issue|No\.?|Number)\s*:?\s*([A-Za-z0-9-]+)/i);
      if (m) issue = m[1].trim();
    }
    if (!year) {
      const m = cleaned.match(/\bYear\s*:?\s*((?:19|20)\d{2})\b/i);
      if (m) year = m[1].trim();
    }
    if (!pages || /pages$/i.test(pages)) {
      const m = cleaned.match(/\b(?:PP|Pages?|p)\s*[:.]?\s*(\d+\s*[-–—]\s*\d+|\d+)\b/i);
      if (m) pages = m[1].replace(/\s+/g, '');
    }

    cleaned = cleaned
      .replace(/\bWebsite\s*:\s*\S+/gi, '')
      .replace(/https?:\/\/\S+|www\.\S+/gi, '')
      .replace(/\b(?:Volume|Vol\.?)\s*:?\s*[A-Za-z0-9-]+\b.*/gi, '')
      .replace(/\b(?:Issue|No\.?|Number)\s*:?\s*[A-Za-z0-9-]+\b.*/gi, '')
      .replace(/\bYear\s*:?\s*(?:19|20)\d{2}\b.*/gi, '')
      .replace(/\b(?:PP|Pages?)\s*[:.]?\s*\d+(?:\s*[-–—]\s*\d+)?.*$/gi, '')
      .replace(/[\s,;:\-()]+$/g, '')
      .trim();
  }

  const low = cleaned.toLowerCase();
  if (!cleaned || GENERIC_JOURNAL_NAMES.has(low)) {
    const src = String(article.source || '').toLowerCase();
    if (article.is_preprint || src === 'arxiv' || src === 'preprints') {
      return {
        journalName: article.preprint_server || 'Preprint',
        volume,
        issue,
        pages,
        year,
      };
    }
    return { journalName: '', volume, issue, pages, year };
  }
  if (low === 'arxiv preprint' || low === 'preprint server') {
    return { journalName: 'Preprint', volume, issue, pages, year };
  }
  return { journalName: cleaned, volume, issue, pages, year };
}

export function getDisplayJournal(article) {
  return parseJournalDisplay(article).journalName;
}

export function getUniquePaperKey(paper) {
  if (!paper || typeof paper !== 'object') return '';
  const doi = String(paper.doi || paper.full_metadata?.doi || '').trim().toLowerCase();
  if (doi) return `doi:${doi}`;
  const rawPmid = String(paper.pmid || '').trim();
  if (/^\d{5,9}$/.test(rawPmid)) return `pmid:${rawPmid}`;
  const arxiv = String(paper.arxiv_id || '').trim().toLowerCase();
  if (arxiv) return `arxiv:${arxiv}`;
  const pmcid = String(paper.pmcid || '').trim().toUpperCase();
  if (pmcid) return `pmcid:${pmcid}`;
  if (rawPmid && rawPmid !== 'N/A') return `id:${rawPmid}`;
  const url = String(paper.url || paper.redirection_url || '').trim().toLowerCase();
  if (url) return `url:${url}`;
  const title = String(paper.title || '').trim().toLowerCase();
  return title ? `title:${title}` : '';
}

export function getBookmarkPmid(paper) {
  if (!paper || typeof paper !== 'object') return 'N/A';
  const rawPmid = String(paper.pmid || '').trim();
  if (rawPmid && rawPmid !== 'N/A') return rawPmid;
  const doi = String(paper.doi || paper.full_metadata?.doi || '').trim();
  if (doi) return doi;
  const arxiv = String(paper.arxiv_id || '').trim();
  if (arxiv) return arxiv;
  const pmcid = String(paper.pmcid || '').trim();
  if (pmcid) return pmcid;
  const url = String(paper.url || '').trim();
  if (url) return url.slice(0, 120);
  const titleSlug = String(paper.title || 'paper').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48);
  return `paper_${titleSlug || Date.now()}`;
}

export function normalizeQuartile(article) {
  if (!article || typeof article !== 'object') return '';
  const raw = String(
    article.journal_quartile ||
    article.quartile ||
    article.full_metadata?.journal_quartile ||
    article.full_metadata?.quartile ||
    ''
  ).trim().toUpperCase();
  if (raw === 'Q1' || raw === 'Q2' || raw === 'Q3' || raw === 'Q4') return raw;
  const m = raw.match(/\b(Q[1-4])\b/);
  return m ? m[1] : '';
}

export function getQuartileBadgeClasses(q) {
  if (q === 'Q1') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (q === 'Q2') return 'bg-blue-50 text-blue-700 border-blue-200';
  if (q === 'Q3') return 'bg-amber-50 text-amber-700 border-amber-200';
  if (q === 'Q4') return 'bg-slate-100 text-slate-700 border-slate-300';
  return 'bg-slate-50 text-slate-600 border-slate-200';
}
