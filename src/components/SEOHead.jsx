import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const BASE_URL = 'https://scholarhub-ai.com';

/**
 * Universal SEO & Meta-Tag Manager Component
 * Dynamically updates titles, descriptions, canonical URLs, OpenGraph/Twitter tags,
 * robots directives, and Schema.org JSON-LD structured data.
 */
export default function SEOHead({
  title = 'ScholarHub AI | AI Literature Review Assistant & Academic Paper Search',
  description = 'Search 250M+ peer-reviewed papers free, generate evidence-backed literature reviews, check writing integrity, and collaborate on ScholarHub AI.',
  keywords = 'AI literature review assistant, free academic paper search, systematic review evidence table generator, citation management software, academic originality checker, ScholarHub AI',
  canonicalPath,
  robots = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
  ogType = 'website',
  ogImage = `${BASE_URL}/logo.png`,
  schemaJson = null
}) {
  const location = useLocation();
  const currentPath = canonicalPath || location.pathname;
  const canonicalUrl = `${BASE_URL}${currentPath.startsWith('/') ? currentPath : `/${currentPath}`}`;

  useEffect(() => {
    document.title = title;

    const setMeta = (attrName, attrVal, content) => {
      let element = document.querySelector(`meta[${attrName}="${attrVal}"]`);
      if (!element) {
        element = document.createElement('meta');
        element.setAttribute(attrName, attrVal);
        document.head.appendChild(element);
      }
      element.setAttribute('content', content || '');
    };

    const effectiveRobots = robots || 'index, follow';
    setMeta('name', 'description', description);
    setMeta('name', 'keywords', keywords);
    setMeta('name', 'robots', effectiveRobots);
    setMeta('name', 'googlebot', effectiveRobots.startsWith('noindex') ? 'noindex, nofollow' : 'index, follow');

    setMeta('property', 'og:title', title);
    setMeta('property', 'og:description', description);
    setMeta('property', 'og:url', canonicalUrl);
    setMeta('property', 'og:type', ogType);
    setMeta('property', 'og:site_name', 'ScholarHub AI');
    setMeta('property', 'og:image', ogImage || `${BASE_URL}/logo.png`);

    setMeta('name', 'twitter:card', 'summary_large_image');
    setMeta('name', 'twitter:title', title);
    setMeta('name', 'twitter:description', description);
    setMeta('name', 'twitter:url', canonicalUrl);
    setMeta('name', 'twitter:image', ogImage || `${BASE_URL}/logo.png`);

    let canonicalLink = document.querySelector('link[rel="canonical"]');
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.setAttribute('href', canonicalUrl);

    let scriptTag = document.getElementById('dynamic-page-schema-ld');
    if (schemaJson) {
      if (!scriptTag) {
        scriptTag = document.createElement('script');
        scriptTag.id = 'dynamic-page-schema-ld';
        scriptTag.type = 'application/ld+json';
        document.head.appendChild(scriptTag);
      }
      scriptTag.textContent = JSON.stringify(schemaJson);
    } else if (scriptTag) {
      scriptTag.remove();
    }

    return () => {
      const existingScript = document.getElementById('dynamic-page-schema-ld');
      if (existingScript) existingScript.remove();
    };
  }, [title, description, keywords, canonicalUrl, robots, ogType, ogImage, schemaJson]);

  return null;
}
