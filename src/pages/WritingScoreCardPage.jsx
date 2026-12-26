import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ShieldCheck, Sparkles, ArrowRight, Download, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { BASE_URL } from '../utils/api';
import { buildShareUrl } from '../utils/shareUtils';
import SEOHead from '../components/SEOHead';
import SocialShareButtons from '../components/SocialShareButtons';
import { downloadWritingScoreCardPng } from '../utils/scoreCardCanvas';
import logo from '../assets/images/logo.png';

export default function WritingScoreCardPage() {
  const { shortId } = useParams();
  const [loading, setLoading] = useState(true);
  const [card, setCard] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!shortId) return;
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const res = await fetch(`${BASE_URL}/api/public/writing-cards/${encodeURIComponent(shortId)}`);
        if (!res.ok) throw new Error('Score card not found.');
        const data = await res.json();
        if (active) setCard(data);
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [shortId]);

  if (loading) {
    return (
      <div className="min-h-screen w-full overflow-x-hidden bg-[#FAFAF8] px-4 py-12">
        <div className="max-w-3xl mx-auto animate-pulse bg-white border border-[#E5E5DF] rounded-3xl p-8 space-y-4">
          <div className="h-6 bg-slate-200 rounded w-1/2" />
          <div className="h-24 bg-slate-100 rounded-2xl w-full" />
        </div>
      </div>
    );
  }

  if (error || !card) {
    return (
      <div className="min-h-screen w-full overflow-x-hidden bg-[#FAFAF8] flex items-center justify-center p-6">
        <SEOHead title="Writing Score Card Unavailable | ScholarHub AI" robots="noindex, nofollow" />
        <div className="max-w-md w-full bg-white border border-[#E5E5DF] rounded-3xl p-8 text-center space-y-4">
          <Lock size={24} className="mx-auto text-slate-400" />
          <h1 className="text-lg font-black">This link is private or no longer available</h1>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <Link to="/writing-studio" className="inline-flex px-5 py-2.5 bg-[#315CFF] text-white rounded-xl text-xs font-bold">
              Open Writing Studio
            </Link>
            <Link to="/" className="inline-flex px-4 py-2.5 bg-slate-100 text-slate-700 rounded-xl text-xs font-bold">
              Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const shareUrl = buildShareUrl(`/share-card/${card.short_id}`);
  const reduction = card.improvement_points > 0
    ? card.improvement_points
    : Math.max(0, Number(card.before_score) - Number(card.after_score));

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#FAFAF8] text-[#171717] pb-20">
      <SEOHead
        title={`AI Pattern Reduced ${card.before_score}% → ${card.after_score}% | ScholarHub Writing Studio`}
        description="Academic draft polished with 100% of citations and numerical claims preserved on ScholarHub Writing Studio."
        canonicalPath={`/share-card/${card.short_id}`}
        robots="noindex, nofollow"
        ogImage={`https://scholarhub-ai.com/api/public/og-card/card/${card.short_id}`}
      />

      <header className="bg-white border-b border-[#E5E5DF]">
        <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <img src={logo} alt="ScholarHub AI" className="w-8 h-8 rounded-lg object-contain" />
            <span className="font-black text-sm">ScholarHub Writing Studio</span>
          </Link>
          <Link
            to="/writing-studio"
            className="px-4 py-2 rounded-xl bg-[#315CFF] hover:bg-[#2547d0] text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <span>Try Writing Studio Free</span>
            <ArrowRight size={13} />
          </Link>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-10 space-y-6">
        <div className="rounded-3xl bg-gradient-to-br from-[#0B1120] via-[#111827] to-[#1E1B4B] text-white p-7 sm:p-10 shadow-xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-200 text-xs font-bold">
              {card.discipline || 'Academic Research'}
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 text-xs font-bold">
              <ShieldCheck size={14} /> 100% Citations &amp; Numbers Preserved
            </span>
          </div>

          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              Academic Voice &amp; Integrity Improvement Card
            </h1>
            <p className="text-xs text-slate-300">
              Private manuscript text is never stored or exposed on shared score cards.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-slate-800/70 border border-slate-700 rounded-2xl p-5">
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Before Clarity Check</span>
              <p className="text-4xl font-black text-rose-300 mt-1">{card.before_score}%</p>
              <span className="text-[11px] text-slate-400">AI pattern score</span>
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-300">After Clarity Check</span>
              <p className="text-4xl font-black text-emerald-400 mt-1">{card.after_score}%</p>
              <span className="text-[11px] text-slate-300">Natural scholarly tone</span>
            </div>
            <div className="flex flex-col justify-center bg-emerald-950/60 border border-emerald-500/40 rounded-xl p-4">
              <span className="text-xs font-bold text-emerald-200 inline-flex items-center gap-1">
                <Sparkles size={13} /> Net Improvement
              </span>
              <p className="text-2xl font-black text-white mt-0.5">-{reduction} pts</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800 text-xs text-slate-300">
            <span>
              By <strong className="text-white">{card.author_display_name || 'Anonymous Researcher'}</strong> · Tone: {String(card.tone_preset || 'clear_natural').replace(/_/g, ' ')}
            </span>
            <button
              type="button"
              onClick={() => {
                downloadWritingScoreCardPng({
                  beforeScore: card.before_score,
                  afterScore: card.after_score,
                  improvementPoints: reduction,
                  discipline: card.discipline,
                  tonePreset: card.tone_preset,
                  authorDisplayName: card.author_display_name,
                });
                toast.success('Score Card PNG downloaded!');
              }}
              className="px-4 py-2 rounded-xl bg-white text-[#171717] hover:bg-slate-100 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download size={13} />
              <span>Download PNG Card</span>
            </button>
          </div>
        </div>

        <div className="bg-white border border-[#E5E5DF] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span className="text-xs font-bold text-slate-700">Share this improvement card:</span>
          <SocialShareButtons
            url={shareUrl}
            shareText={`Cut AI writing patterns from ${card.before_score}% to ${card.after_score}% while keeping 100% of citations locked on ScholarHub Writing Studio`}
          />
        </div>
      </main>
    </div>
  );
}
