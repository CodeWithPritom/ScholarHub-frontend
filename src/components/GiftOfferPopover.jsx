import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Gift, X, Copy, Check, CheckCircle2, ArrowRight, Clock } from 'lucide-react';
import { toast } from 'sonner';
import { formatPromoCountdown } from '../utils/promoOffers';

const GiftOfferPopover = ({ promo, compact = false }) => {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const containerRef = useRef(null);

  useEffect(() => {
    if (!promo?.expires_at) return undefined;
    const expMs = new Date(promo.expires_at).getTime();
    if (!Number.isFinite(expMs)) return undefined;

    const remaining = expMs - Date.now();
    const intervalMs = remaining < 3600000 ? 1000 : 30000;
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, intervalMs);
    return () => clearInterval(timer);
  }, [promo?.expires_at]);

  useEffect(() => {
    if (!open) return undefined;
    const onOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!promo || promo.active !== true) return null;

  const countdown = formatPromoCountdown(promo.expires_at, nowMs);
  if (countdown === 'expired') return null;

  const badgeLabel = promo.badge_text || `${promo.discount_percent}% Off`;

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(promo.code);
      setCopied(true);
      toast.success(`Copied code ${promo.code}`);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.info(`Use code ${promo.code} at checkout`);
    }
  };

  const handleClaim = () => {
    setOpen(false);
    navigate(`/pricing?coupon=${encodeURIComponent(promo.code)}`);
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        title={promo.headline || `${badgeLabel} Limited Offer`}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100/80 text-emerald-800 text-xs font-semibold transition-colors cursor-pointer"
      >
        <Gift size={14} className="text-emerald-700 shrink-0" />
        <span>{badgeLabel}</span>
        {!compact && countdown && (
          <>
            <span className="text-emerald-400 hidden md:inline">·</span>
            <span className="hidden md:inline tabular-nums text-emerald-700">{countdown}</span>
          </>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Special Offer Details"
          className="fixed sm:absolute right-3 sm:right-0 left-3 sm:left-auto top-18 sm:top-full sm:mt-2 sm:w-80 bg-white border border-[#E5E5DF] rounded-2xl shadow-xl p-5 z-[140] text-left space-y-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold">
                <Gift size={12} />
                <span>{promo.discount_percent}% Off Site-Wide Offer</span>
              </div>
              <h3 className="text-sm font-semibold text-[#0F172A] pt-1">
                {promo.headline || 'Academic Upgrade Offer'}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close offer"
              className="p-1 rounded-lg text-slate-400 hover:text-[#0F172A] hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>

          {countdown && (
            <div className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#FAFAF8] border border-[#E5E5DF] text-xs font-medium text-slate-700">
              <Clock size={13} className="text-[#315CFF] shrink-0" />
              <span>Ends in</span>
              <span className="font-semibold text-[#0F172A] tabular-nums">{countdown}</span>
            </div>
          )}

          <ul className="space-y-2 text-xs text-slate-600">
            <li className="flex items-start gap-2">
              <CheckCircle2 size={14} className="text-emerald-600 shrink-0 mt-0.5" />
              <span className="tabular-nums">100 ranked papers per search across 9+ databases</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={14} className="text-emerald-600 shrink-0 mt-0.5" />
              <span className="tabular-nums">10,000-word Writing Studio scans &amp; fair-use polishing</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={14} className="text-emerald-600 shrink-0 mt-0.5" />
              <span className="tabular-nums">Deep Effort synthesis &amp; 15 PDF uploads per day</span>
            </li>
          </ul>

          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#FAFAF8] border border-[#E5E5DF]">
            <div className="text-xs">
              <span className="text-slate-500 mr-1.5">Code:</span>
              <span className="font-mono font-semibold text-[#0F172A]">{promo.code}</span>
            </div>
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white hover:bg-slate-100 border border-slate-200 text-[11px] font-medium text-slate-700 transition-colors cursor-pointer"
            >
              {copied ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleClaim}
            className="w-full py-2.5 px-4 bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Claim {promo.discount_percent}% Off</span>
            <ArrowRight size={14} />
          </button>
        </div>
      )}
    </div>
  );
};

export default GiftOfferPopover;
