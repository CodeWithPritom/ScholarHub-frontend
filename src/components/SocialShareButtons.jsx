import { useState } from 'react';
import { Copy, Check, MessageCircle } from 'lucide-react';
import { toast } from 'sonner';
import { trackEvent } from '../utils/analytics';

const LinkedInIcon = () => (
  <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true">
    <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
  </svg>
);

const XIcon = () => (
  <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true">
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
);

const FacebookIcon = () => (
  <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true">
    <path d="M22 12c0-5.52-4.48-10-10-10S2 6.48 2 12c0 4.84 3.44 8.87 8 9.8V15H8v-3h2V9.5C10 7.57 11.57 6 13.5 6H16v3h-2c-.55 0-1 .45-1 1v2h3v3h-3v6.95c5.05-.5 9-4.76 9-9.95z" />
  </svg>
);

/**
 * Reusable 1-click social distribution bar (Copy Link, WhatsApp, LinkedIn, X, Facebook).
 */
export default function SocialShareButtons({
  url,
  shareText = 'Check out this peer-reviewed synthesis on ScholarHub AI:',
  compact = false,
}) {
  const [copied, setCopied] = useState(false);

  if (!url) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(url);
    trackEvent('share', 'growth', 'copy_link', 1);
    setCopied(true);
    toast.success('Link copied to clipboard!');
    setTimeout(() => setCopied(false), 2000);
  };

  const encodedUrl = encodeURIComponent(url);
  const encodedText = encodeURIComponent(`${shareText} ${url}`);
  const encodedTitle = encodeURIComponent(shareText);

  const links = [
    {
      label: 'WhatsApp',
      href: `https://wa.me/?text=${encodedText}`,
      renderIcon: () => <MessageCircle size={13} />,
      className: 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200',
    },
    {
      label: 'LinkedIn',
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
      renderIcon: () => <LinkedInIcon />,
      className: 'bg-sky-50 hover:bg-sky-100 text-sky-700 border-sky-200',
    },
    {
      label: 'X',
      href: `https://twitter.com/intent/tweet?text=${encodedTitle}&url=${encodedUrl}`,
      renderIcon: () => <XIcon />,
      className: 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300',
    },
    {
      label: 'Facebook',
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
      renderIcon: () => <FacebookIcon />,
      className: 'bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200',
    },
  ];

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={handleCopy}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
          copied
            ? 'bg-emerald-600 text-white border-emerald-600'
            : 'bg-[#171717] hover:bg-slate-800 text-white border-[#171717]'
        }`}
      >
        {copied ? <Check size={13} /> : <Copy size={13} />}
        <span>{copied ? 'Copied' : 'Copy Link'}</span>
      </button>

      {links.map((item) => (
        <a
          key={item.label}
          href={item.href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => trackEvent('share', 'growth', item.label.toLowerCase(), 1)}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${item.className}`}
          title={`Share on ${item.label}`}
        >
          {item.renderIcon()}
          {!compact && <span>{item.label}</span>}
        </a>
      ))}
    </div>
  );
}
