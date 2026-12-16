import { parseJournalDisplay } from './urlSafety';
import { canPersistPreferences } from './cookieConsent';

/**
 * Citation Generator Utilities
 * Generates APA 7th, IEEE, MLA 9th, Chicago, Harvard, BibTeX, and RIS citations from article metadata.
 */

/**
 * Copy text to clipboard with fallback
 */
export const copyToClipboard = async (text) => {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Fallback for older browsers
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    document.execCommand('copy')
    document.body.removeChild(textarea)
    return true
  }
}

/**
 * Escape HTML entities cleanly for formatted clipboard citations.
 */
const escapeHtml = (str = '') => String(str)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

/**
 * Extract year from article metadata or date string without fabricating a year.
 */
const extractYear = (article) => {
  const direct = article.year || article.journal_year || article.full_metadata?.year;
  if (direct && /^\d{4}$/.test(String(direct).trim())) return String(direct).trim();
  const match = String(article.date || article.pub_date || '').match(/\b(19|20)\d{2}\b/);
  return match ? match[0] : 'n.d.';
};

/**
 * Format authors for APA: "LastName, F. M., & LastName, F. M."
 */
const formatAuthorsAPA = (article) => {
  const authors = article.full_authors || []
  if (authors.length === 0) return article.authors || 'Unknown'
  
  const formatted = authors.map(a => {
    const parts = a.split(', ')
    if (parts.length >= 2) {
      const initials = parts[1].split(' ').map(n => n.charAt(0) + '.').join(' ')
      return `${parts[0]}, ${initials}`
    }
    return a
  })

  if (formatted.length === 1) return formatted[0]
  if (formatted.length === 2) return `${formatted[0]}, & ${formatted[1]}`
  if (formatted.length <= 20) {
    return formatted.slice(0, -1).join(', ') + ', & ' + formatted[formatted.length - 1]
  }
  return formatted.slice(0, 19).join(', ') + ', ... ' + formatted[formatted.length - 1]
}

/**
 * Format authors for MLA: "LastName, FirstName, et al."
 */
const formatAuthorsMLA = (article) => {
  const authors = article.full_authors || []
  if (authors.length === 0) return article.authors || 'Unknown'
  if (authors.length === 1) return authors[0]
  if (authors.length === 2) return `${authors[0]}, and ${authors[1]}`
  return `${authors[0]}, et al.`
}

/**
 * Format authors for Harvard: "LastName, F.M."
 */
const formatAuthorsHarvard = (article) => {
  const authors = article.full_authors || []
  if (authors.length === 0) return article.authors || 'Unknown'
  
  const formatted = authors.map(a => {
    const parts = a.split(', ')
    if (parts.length >= 2) {
      const initials = parts[1].split(' ').map(n => n.charAt(0) + '.').join('')
      return `${parts[0]}, ${initials}`
    }
    return a
  })

  if (formatted.length === 1) return formatted[0]
  if (formatted.length === 2) return `${formatted[0]} and ${formatted[1]}`
  if (formatted.length <= 3) {
    return formatted.slice(0, -1).join(', ') + ' and ' + formatted[formatted.length - 1]
  }
  return `${formatted[0]} et al.`
}

/**
 * Parse an author string into { first, last, initials } regardless of "First Last" or "Last, First" input.
 */
const parseAuthorName = (raw = '') => {
  const clean = String(raw || '').trim();
  if (!clean) return { first: '', last: '', initials: '' };
  if (clean.includes(',')) {
    const [lastPart, restPart = ''] = clean.split(',').map((s) => s.trim());
    const initials = restPart
      .split(/[\s-]+/)
      .filter(Boolean)
      .map((n) => `${n.charAt(0).toUpperCase()}.`)
      .join(' ');
    return { first: restPart, last: lastPart, initials };
  }
  const tokens = clean.split(/\s+/).filter(Boolean);
  if (tokens.length === 1) return { first: '', last: tokens[0], initials: '' };
  const last = tokens[tokens.length - 1];
  const firstTokens = tokens.slice(0, -1);
  const initials = firstTokens.map((n) => `${n.charAt(0).toUpperCase()}.`).join(' ');
  return { first: firstTokens.join(' '), last, initials };
};

/**
 * Format authors for IEEE: "F. M. Last, F. M. Last, and F. M. Last" (et al. if >6)
 */
const formatAuthorsIEEE = (article) => {
  const authors = article.full_authors || [];
  if (authors.length === 0) return article.authors || 'Unknown Author';
  const formatted = authors.map((a) => {
    const p = parseAuthorName(a);
    return p.initials ? `${p.initials} ${p.last}` : p.last;
  });
  if (formatted.length === 1) return formatted[0];
  if (formatted.length === 2) return `${formatted[0]} and ${formatted[1]}`;
  if (formatted.length > 6) return `${formatted[0]} et al.`;
  return `${formatted.slice(0, -1).join(', ')}, and ${formatted[formatted.length - 1]}`;
};

/**
 * Format authors for Chicago: "Last, First, and First Last."
 */
const formatAuthorsChicago = (article) => {
  const authors = article.full_authors || [];
  if (authors.length === 0) return article.authors || 'Unknown Author';
  const list = authors.map((a, idx) => {
    const p = parseAuthorName(a);
    if (idx === 0) return p.first ? `${p.last}, ${p.first}` : p.last;
    return p.first ? `${p.first} ${p.last}` : p.last;
  });
  if (list.length === 1) return list[0];
  if (list.length === 2) return `${list[0]}, and ${list[1]}`;
  if (list.length <= 10) return `${list.slice(0, -1).join(', ')}, and ${list[list.length - 1]}`;
  return `${list.slice(0, 7).join(', ')}, et al.`;
};

/**
 * Generate all citation styles (APA 7th, IEEE, MLA 9th, Chicago, Harvard)
 */
export const generateCitations = (article) => {
  const parsedJ = parseJournalDisplay(article);
  const year = (parsedJ.year && /^\d{4}$/.test(parsedJ.year)) ? parsedJ.year : extractYear(article);
  const title = article.title?.replace(/\.$/, '') || 'Untitled';
  const journal = parsedJ.journalName || 'Academic Preprint';
  const doi = article.doi ? `https://doi.org/${article.doi}` : '';
  const volume = parsedJ.volume || article.volume || '';
  const issue = parsedJ.issue || article.issue || '';
  const pages = parsedJ.pages || article.pages || '';
  const vi = (volume && issue) ? `${volume}(${issue})` : volume;

  // APA 7th Edition
  const apaAuthors = formatAuthorsAPA(article);
  let apa = `${apaAuthors} (${year}). ${title}. *${journal}*`;
  if (vi) apa += `, *${vi}*`;
  if (pages && !/pages$/i.test(pages)) apa += `, ${pages}`;
  apa += '.';
  if (doi) apa += ` ${doi}`;

  // IEEE
  const ieeeAuthors = formatAuthorsIEEE(article);
  let ieee = `${ieeeAuthors}, "${title}," *${journal}*`;
  if (volume) ieee += `, vol. ${volume}`;
  if (issue) ieee += `, no. ${issue}`;
  if (pages && !/pages$/i.test(pages)) ieee += `, pp. ${pages}`;
  if (year !== 'n.d.') ieee += `, ${year}`;
  ieee += '.';
  if (doi) ieee += ` doi: ${article.doi}.`;

  // MLA 9th Edition
  const mlaAuthors = formatAuthorsMLA(article);
  let mla = `${mlaAuthors}. "${title}." *${journal}*`;
  if (volume) mla += `, vol. ${volume}`;
  if (issue) mla += `, no. ${issue}`;
  mla += `, ${year}`;
  if (pages && !/pages$/i.test(pages)) mla += `, pp. ${pages}`;
  mla += '.';
  if (doi) mla += ` ${doi}.`;

  // Chicago (Notes & Bibliography)
  const chicagoAuthors = formatAuthorsChicago(article);
  let chicago = `${chicagoAuthors}. "${title}." *${journal}*`;
  if (volume) chicago += ` ${volume}`;
  if (issue) chicago += `, no. ${issue}`;
  chicago += ` (${year})`;
  if (pages && !/pages$/i.test(pages)) chicago += `: ${pages}`;
  chicago += '.';
  if (doi) chicago += ` ${doi}.`;

  // Harvard
  const harvardAuthors = formatAuthorsHarvard(article);
  let harvard = `${harvardAuthors} (${year}) '${title}', *${journal}*`;
  if (vi) harvard += `, ${vi}`;
  if (pages && !/pages$/i.test(pages)) harvard += `, pp. ${pages}`;
  harvard += '.';
  if (doi) harvard += ` doi: ${article.doi}.`;

  return { apa, ieee, mla, chicago, harvard };
}

/**
 * Generate a single citation by style name
 */
export const generateCitation = (paper, style = 'apa') => {
  const citations = generateCitations(paper)
  return citations[style.toLowerCase()] || citations.apa
}

export const SUPPORTED_CITATION_STYLES = ['apa', 'ieee', 'mla', 'chicago', 'harvard', 'bibtex'];

export const CITATION_STYLE_LABELS = {
  apa: 'APA 7th',
  ieee: 'IEEE',
  mla: 'MLA 9th',
  chicago: 'Chicago',
  harvard: 'Harvard',
  bibtex: 'BibTeX',
};

export const getPreferredCitationStyle = () => {
  if (!canPersistPreferences()) return 'apa';
  try {
    const raw = (localStorage.getItem('scholarhub_citation_style') || 'apa').toLowerCase().trim();
    return SUPPORTED_CITATION_STYLES.includes(raw) ? raw : 'apa';
  } catch {
    return 'apa';
  }
};

export const getCitationStyleLabel = (style = 'apa') => {
  return CITATION_STYLE_LABELS[String(style || 'apa').toLowerCase()] || 'APA 7th';
};

/**
 * Plain-text citation with NO raw markdown asterisks (clean for TXT / fallback clipboard).
 */
export const generateCitationPlain = (paper, style = 'apa') => {
  const s = String(style || 'apa').toLowerCase();
  if (s === 'bibtex') return generateBibTeX([paper]);
  return generateCitation(paper, s).replace(/\*([^*]+)\*/g, '$1');
};

/**
 * Rich HTML citation with real <i>Journal</i> italics (clean for Word / Google Docs paste).
 */
export const generateCitationHTML = (paper, style = 'apa') => {
  const s = String(style || 'apa').toLowerCase();
  if (s === 'bibtex') return `<pre>${escapeHtml(generateBibTeX([paper]))}</pre>`;
  const raw = generateCitation(paper, s);
  const parts = raw.split(/(\*[^*]+\*)/g);
  return parts
    .map((part) => {
      if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
        return `<i>${escapeHtml(part.slice(1, -1))}</i>`;
      }
      return escapeHtml(part);
    })
    .join('');
};

/**
 * Copies rich HTML + clean plain-text citation so Word/Docs get true italics with zero asterisks.
 */
export const copyFormattedCitation = async (paper, style = 'apa') => {
  const s = String(style || 'apa').toLowerCase();
  if (s === 'bibtex') {
    return copyToClipboard(generateBibTeX([paper]));
  }
  const plain = generateCitationPlain(paper, s);
  const html = `<span>${generateCitationHTML(paper, s)}</span>`;
  try {
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      const item = new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([plain], { type: 'text/plain' }),
      });
      await navigator.clipboard.write([item]);
      return true;
    }
  } catch {
    // Fallback to plain text
  }
  return copyToClipboard(plain);
};

/**
 * Export Helper: Download Blob as File
 */
export const downloadFile = (content, filename, mimeType = 'text/plain;charset=utf-8;') => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

/**
 * Generate BibTeX (.bib) file for Zotero, EndNote, LaTeX
 */
export const generateBibTeX = (papers) => {
  if (!Array.isArray(papers) || papers.length === 0) return '';
  return papers.map((paper, idx) => {
    const meta = paper.full_metadata || paper;
    const authors = Array.isArray(paper.full_authors) && paper.full_authors.length > 0 
      ? paper.full_authors.join(' and ')
      : (typeof paper.authors === 'string' ? paper.authors : (Array.isArray(paper.authors) ? paper.authors.join(' and ') : 'Unknown Author'));
    const extracted = extractYear(paper);
    const validYear = /^\d{4}$/.test(extracted) ? extracted : '';
    const firstAuthor = (authors.split(',')[0] || authors.split(' ')[0] || 'paper').replace(/[^a-zA-Z]/g, '');
    const citeKey = `${firstAuthor.toLowerCase() || 'paper'}${validYear || 'nd'}_p${idx + 1}`;
    const parsedJ = parseJournalDisplay(paper);
    const title = (paper.title || meta.title || 'Untitled').replace(/[{}]/g, '');
    const journal = parsedJ.journalName || paper.journal || meta.journal || paper.database || 'Academic Journal';
    const vol = parsedJ.volume || paper.volume || meta.volume || '';
    const num = parsedJ.issue || paper.issue || meta.issue || '';
    const pgs = parsedJ.pages || paper.pages || meta.pages || '';
    const doi = paper.doi || meta.doi || '';
    const url = paper.url || paper.link || meta.url || '';
    const abstract = (paper.abstract || paper.summary || meta.abstract || '').replace(/[\r\n]+/g, ' ').replace(/"/g, "'");

    let bib = `@article{${citeKey},\n`;
    bib += `  author = {${authors}},\n`;
    bib += `  title = {{${title}}},\n`;
    bib += `  journal = {${journal}}`;
    if (validYear) bib += `,\n  year = {${validYear}}`;
    if (vol) bib += `,\n  volume = {${vol}}`;
    if (num) bib += `,\n  number = {${num}}`;
    if (pgs && !/pages$/i.test(pgs)) bib += `,\n  pages = {${pgs}}`;
    if (doi) bib += `,\n  doi = {${doi}}`;
    if (url) bib += `,\n  url = {${url}}`;
    if (abstract) bib += `,\n  abstract = {${abstract.substring(0, 1000)}}`;
    bib += `\n}`;
    return bib;
  }).join('\n\n');
};

/**
 * Generate RIS (.ris) file for Reference Managers
 */
export const generateRIS = (papers) => {
  if (!Array.isArray(papers) || papers.length === 0) return '';
  return papers.map((paper) => {
    const meta = paper.full_metadata || paper;
    const lines = ['TY  - JOUR'];
    lines.push(`TI  - ${paper.title || meta.title || 'Untitled'}`);
    const authors = Array.isArray(paper.full_authors) && paper.full_authors.length > 0 
      ? paper.full_authors 
      : (Array.isArray(paper.authors) ? paper.authors : [typeof paper.authors === 'string' ? paper.authors : 'Unknown Author']);
    authors.forEach(a => lines.push(`AU  - ${a}`));
    const parsedJ = parseJournalDisplay(paper);
    const extracted = (parsedJ.year && /^\d{4}$/.test(parsedJ.year)) ? parsedJ.year : extractYear(paper);
    if (/^\d{4}$/.test(extracted)) lines.push(`PY  - ${extracted}`);
    if (parsedJ.journalName || paper.journal || meta.journal) lines.push(`JO  - ${parsedJ.journalName || paper.journal || meta.journal}`);
    if (parsedJ.volume || paper.volume || meta.volume) lines.push(`VL  - ${parsedJ.volume || paper.volume || meta.volume}`);
    if (parsedJ.issue || paper.issue || meta.issue) lines.push(`IS  - ${parsedJ.issue || paper.issue || meta.issue}`);
    if (parsedJ.pages && !/pages$/i.test(parsedJ.pages)) lines.push(`SP  - ${parsedJ.pages}`);
    if (paper.doi || meta.doi) lines.push(`DO  - ${paper.doi || meta.doi}`);
    if (paper.url || paper.link || meta.url) lines.push(`UR  - ${paper.url || paper.link || meta.url}`);
    if (paper.abstract || paper.summary || meta.abstract) lines.push(`AB  - ${(paper.abstract || paper.summary || meta.abstract).replace(/[\r\n]+/g, ' ')}`);
    lines.push('ER  - ');
    return lines.join('\n');
  }).join('\n\n');
};

/**
 * Generate Formatted APA 7th Bibliography (.txt) without raw markdown asterisks
 */
export const generateAPABibliographyText = (papers) => {
  if (!Array.isArray(papers) || papers.length === 0) return '';
  const list = papers.map((paper, idx) => {
    return `[${idx + 1}] ${generateCitationPlain(paper, 'apa')}`;
  }).join('\n\n');

  return `============================================================\nACADEMIC BIBLIOGRAPHY (APA 7TH EDITION)\nGenerated by ScholarHub AI — Total References: ${papers.length}\n============================================================\n\n${list}`;
};

/**
 * Generate Structured CSV for Excel (.csv with UTF-8 BOM)
 */
export const generateExcelCSV = (papers, additionalContent = '') => {
  if (!Array.isArray(papers) || papers.length === 0) {
    if (additionalContent) {
      return '\uFEFF' + additionalContent;
    }
    return '';
  }

  const escapeCSV = (val) => {
    if (val === null || val === undefined) return '""';
    const str = String(val).replace(/"/g, '""').replace(/[\r\n]+/g, ' ');
    return `"${str}"`;
  };

  const headers = ['Paper ID', 'Title', 'Authors', 'Journal / Source', 'Year', 'DOI', 'URL / Link', 'Abstract'];
  const rows = papers.map((p, idx) => {
    const meta = p.full_metadata || p;
    const authors = Array.isArray(p.full_authors) ? p.full_authors.join('; ') : (p.authors || 'Unknown');
    const year = p.year || extractYear(p) || 'n.d.';
    const title = p.title || meta.title || 'Untitled';
    const journal = p.journal || meta.journal || p.database || 'Database';
    const doi = p.doi || meta.doi || '';
    const url = p.url || p.link || meta.url || '';
    const abstract = p.abstract || p.summary || meta.abstract || '';

    return [
      idx + 1,
      escapeCSV(title),
      escapeCSV(authors),
      escapeCSV(journal),
      escapeCSV(year),
      escapeCSV(doi),
      escapeCSV(url),
      escapeCSV(abstract)
    ].join(',');
  });

  return '\uFEFF' + [headers.join(','), ...rows].join('\n');
};

/**
 * Generate Structured JSON File
 */
export const generateStructuredJSON = (papers, content = '') => {
  const payload = {
    exported_at: new Date().toISOString(),
    total_papers: papers?.length || 0,
    papers: papers || [],
    analysis_content: content || ''
  };
  return JSON.stringify(payload, null, 2);
};
