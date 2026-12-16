/**
 * Vercel Serverless Function: Edge SEO & Social Card Meta Injector
 * Triggered ONLY on /r/:slug, /collections/:slug, /researcher/:username, /share-card/:id, and /dna/:token.
 * Core app routes stay 100% static CDN files with zero serverless overhead.
 */

const DEFAULT_API_BASE = 'https://api.scholarhub-ai.com';
const VALID_KINDS = new Set(['report', 'collection', 'researcher', 'card', 'dna']);

const escapeAttr = (str = '') =>
  String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const escapeScriptJson = (obj) =>
  JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');

const replaceMetaTag = (html, attrType, attrName, content) => {
  const safeVal = escapeAttr(content);
  const regex = new RegExp(
    `<meta[^>]*${attrType}=["']${attrName}["'][^>]*>`,
    'i'
  );
  const tag = `<meta ${attrType}="${attrName}" content="${safeVal}" />`;
  if (regex.test(html)) {
    return html.replace(regex, tag);
  }
  return html.replace('</head>', `  ${tag}\n</head>`);
};

export default async function handler(req, res) {
  const rawKind = String(req.query?.kind || 'report').toLowerCase().trim();
  const kind = VALID_KINDS.has(rawKind) ? rawKind : 'report';
  const slug = String(req.query?.slug || '').trim();

  const apiBase = (globalThis.process?.env?.API_BASE_URL || DEFAULT_API_BASE).replace(/\/+$/, '');
  const host = req.headers?.['x-forwarded-host'] || req.headers?.host || 'scholarhub-ai.com';
  const proto = String(req.headers?.['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const origin = `${proto}://${host}`;

  let meta = null;
  if (slug) {
    const metaCtrl = new AbortController();
    const metaTimer = setTimeout(() => metaCtrl.abort(), 2800);
    try {
      const metaRes = await fetch(
        `${apiBase}/api/public/seo-meta/${kind}/${encodeURIComponent(slug)}`,
        { signal: metaCtrl.signal, headers: { Accept: 'application/json' } }
      );
      if (metaRes.ok) {
        meta = await metaRes.json();
      }
    } catch {
      // Fall back gracefully to base HTML shell if backend is sleeping or unreachable
    } finally {
      clearTimeout(metaTimer);
    }
  }

  let baseHtml = '';
  const htmlCtrl = new AbortController();
  const htmlTimer = setTimeout(() => htmlCtrl.abort(), 2800);
  try {
    const htmlRes = await fetch(`${origin}/index.html`, {
      signal: htmlCtrl.signal,
      headers: { Accept: 'text/html' },
    });
    if (htmlRes.ok) {
      baseHtml = await htmlRes.text();
    }
  } catch {
    // Fallback shell handled below
  } finally {
    clearTimeout(htmlTimer);
  }

  if (!baseHtml || !baseHtml.includes('<div id="root">')) {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.status(200).send(
      '<!doctype html><html><head><title>ScholarHub AI</title></head><body><div id="root"></div></body></html>'
    );
    return;
  }

  const robotsDirective = meta?.robots || 'noindex, nofollow';
  if (meta && meta.title) {
    baseHtml = baseHtml.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeAttr(meta.title)}</title>`);
    baseHtml = replaceMetaTag(baseHtml, 'name', 'description', meta.description || '');
    baseHtml = replaceMetaTag(baseHtml, 'name', 'robots', robotsDirective);
    baseHtml = replaceMetaTag(baseHtml, 'name', 'googlebot', robotsDirective);

    baseHtml = replaceMetaTag(baseHtml, 'property', 'og:type', meta.og_type || 'website');
    baseHtml = replaceMetaTag(baseHtml, 'property', 'og:title', meta.title);
    baseHtml = replaceMetaTag(baseHtml, 'property', 'og:description', meta.description || '');
    baseHtml = replaceMetaTag(baseHtml, 'property', 'og:url', meta.canonical_url || `${origin}/`);
    baseHtml = replaceMetaTag(baseHtml, 'property', 'og:image', meta.og_image || `${origin}/logo.png`);

    baseHtml = replaceMetaTag(baseHtml, 'name', 'twitter:title', meta.title);
    baseHtml = replaceMetaTag(baseHtml, 'name', 'twitter:description', meta.description || '');
    baseHtml = replaceMetaTag(baseHtml, 'name', 'twitter:url', meta.canonical_url || `${origin}/`);
    baseHtml = replaceMetaTag(baseHtml, 'name', 'twitter:image', meta.og_image || `${origin}/logo.png`);

    if (meta.canonical_url) {
      const canTag = `<link rel="canonical" href="${escapeAttr(meta.canonical_url)}" />`;
      if (/<link[^>]*rel=["']canonical["'][^>]*>/i.test(baseHtml)) {
        baseHtml = baseHtml.replace(/<link[^>]*rel=["']canonical["'][^>]*>/i, canTag);
      } else {
        baseHtml = baseHtml.replace('</head>', `  ${canTag}\n</head>`);
      }
    }

    if (meta.json_ld) {
      const ldScript = `<script id="edge-schema-ld" type="application/ld+json">${escapeScriptJson(meta.json_ld)}</script>`;
      baseHtml = baseHtml.replace('</head>', `  ${ldScript}\n</head>`);
    }

    if (meta.summary_html) {
      baseHtml = baseHtml.replace(
        '<div id="root"></div>',
        `<div id="root"></div><noscript>${meta.summary_html}</noscript>`
      );
    }
  } else {
    baseHtml = replaceMetaTag(baseHtml, 'name', 'robots', robotsDirective);
    baseHtml = replaceMetaTag(baseHtml, 'name', 'googlebot', robotsDirective);
  }

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('X-Robots-Tag', robotsDirective);
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=86400');
  res.status(200).send(baseHtml);
}
