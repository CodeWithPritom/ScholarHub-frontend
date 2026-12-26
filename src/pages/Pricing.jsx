import { useState, useEffect, useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { 
  Check, X, ArrowRight, Zap, 
  AlertCircle, GraduationCap, Building2, ChevronDown, 
  ChevronUp, Flame, Ticket, ArrowUpRight, Gift, Clock, Sparkles, Sliders
} from 'lucide-react'
import { supabase } from '../supabaseClient'
import { motion, AnimatePresence } from 'framer-motion'
import Footer from '../Footer'
import Navbar from '../components/Navbar'
import SEOHead from '../components/SEOHead'
import { BASE_URL } from '../utils/api'
import { trackEvent } from '../utils/analytics'
import CheckoutModal from '../components/CheckoutModal'
import { USD_PRICES } from '../utils/paddle'
import {
  fetchActivePromo,
  isPromoEligibleForTier,
  isPromoApplicableToPlan,
  formatPromoCountdown,
} from '../utils/promoOffers'

const Pricing = ({ user, profile }) => {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const urlCoupon = (searchParams.get('coupon') || '').trim().toUpperCase()
  const [dynamicTiers, setDynamicTiers] = useState([])
  const [appliedOffer, setAppliedOffer] = useState(null)
  const [offerDismissed, setOfferDismissed] = useState(false)
  const [offerNowMs, setOfferNowMs] = useState(() => Date.now())

  const userTier = (profile?.user_tier || profile?.tier || 'free').toLowerCase()
  const isAdmin = profile?.role === 'admin' || user?.email === 'arupbhowmikpritom@gmail.com'
  const [duration, setDuration] = useState('1_month') // '1_month', '3_months', '6_months', '1_year'
  const [currency, setCurrency] = useState('USD') // 'USD' | 'BDT' — USD visible by default for global Paddle reviewers
  
  // Modals
  const [isStudentModalOpen, setStudentModalOpen] = useState(false)
  const [isCustomModalOpen, setCustomModalOpen] = useState(false)
  const [checkoutModalPlan, setCheckoutModalPlan] = useState(null)

  // Credit Estimator Slider State
  const [estimatedAudits, setEstimatedAudits] = useState(30)
  const [estimatedPdfUploads, setEstimatedPdfUploads] = useState(15)

  // Custom Lab Inquiry Form State
  const [labInquiry, setLabInquiry] = useState({
    institutionName: '',
    contactName: '',
    email: user?.email || '',
    seats: 10,
    estimatedAuditsMonthly: 500,
    notes: ''
  })

  // Comparison Table Expansion
  const [showFullComparison, setShowFullComparison] = useState(true)

  const fetchDynamicTiers = async () => {
    try {
      const res = await fetch(`${BASE_URL}/api/tiers/public-config`)
      if (res.ok) {
        const data = await res.json()
        if (data.tiers && Array.isArray(data.tiers)) {
          setDynamicTiers(data.tiers)
        }
      }
    } catch (e) {
      console.warn('[PRICING] Failed to load dynamic tiers, using defaults:', e)
    }
  }

  useEffect(() => {
    window.scrollTo(0, 0)
    Promise.resolve().then(() => {
      fetchDynamicTiers()
    })
  }, [])

  useEffect(() => {
    let active = true
    const resolvePromoOffer = async () => {
      if (offerDismissed) return
      const publicPromo = await fetchActivePromo()
      if (!active) return

      if (urlCoupon && publicPromo?.active && publicPromo.code === urlCoupon) {
        setAppliedOffer(publicPromo)
        return
      }

      if (urlCoupon && user?.id) {
        try {
          const { data: { session } } = await supabase.auth.getSession()
          if (session?.access_token) {
            const res = await fetch(`${BASE_URL}/api/coupons/redeem`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${session.access_token}`,
              },
              body: JSON.stringify({ code: urlCoupon }),
            })
            if (res.ok && active) {
              const data = await res.json()
              setAppliedOffer({
                active: true,
                code: urlCoupon,
                discount_percent: Number(data.discount_percent || 0),
                headline: data.message || `Offer ${urlCoupon} applied`,
                applicable_tier: data.applicable_tier || 'both',
                applicable_packages: data.applicable_packages || ['both'],
                expires_at: null,
              })
              return
            }
          }
        } catch {
          // non-blocking
        }
      }

      if (!urlCoupon && isPromoEligibleForTier(publicPromo, userTier, isAdmin)) {
        setAppliedOffer(publicPromo)
      }
    }
    resolvePromoOffer()
    return () => { active = false }
  }, [urlCoupon, user?.id, userTier, isAdmin, offerDismissed])

  useEffect(() => {
    if (!appliedOffer?.expires_at || offerDismissed) return undefined
    const timer = setInterval(() => setOfferNowMs(Date.now()), 30000)
    return () => clearInterval(timer)
  }, [appliedOffer?.expires_at, offerDismissed])

  const activeOffer = !offerDismissed && appliedOffer ? appliedOffer : null

  const handlePlanSelect = (tierId) => {
    if (tierId === 'free') {
      navigate(user ? '/research' : '/auth?mode=register')
      return
    }

    if (tierId === 'custom') {
      trackEvent('upgrade_click', 'monetization', 'custom', 1)
      setCustomModalOpen(true)
      return
    }

    trackEvent('upgrade_click', 'monetization', tierId, 1)

    const couponQuery =
      activeOffer?.code && isPromoApplicableToPlan(activeOffer, tierId, duration)
        ? `&coupon=${encodeURIComponent(activeOffer.code)}`
        : ''
    navigate(`/cart?plan=${tierId}&duration=${duration}${couponQuery}`)
  }

  // Merge dynamic tier configs from Admin Panel (/api/tiers/public-config) cleanly over defaults
  const tierMap = useMemo(() => {
    const m = {};
    (dynamicTiers || []).forEach(t => {
      if (t?.tier_id) m[String(t.tier_id).toLowerCase()] = t;
    });
    return m;
  }, [dynamicTiers]);

  const formatBdt = (n) => `৳${Number(n || 0).toLocaleString('en-US')}`;
  const formatUsd = (n) => `$${Number(n || 0).toFixed(2).replace(/\.00$/, '')}`;

  const getDynamicPlanMeta = (tierId, fallbackPrices, fallbackCredits, fallbackDesc) => {
    const dyn = tierMap[tierId];
    const credits = Number(dyn?.monthly_credits || fallbackCredits);
    const desc = dyn?.description || fallbackDesc;
    const durJson = dyn?.durations_pricing_json || {};
    const m1 = Number(dyn?.monthly_price_bdt ?? durJson?.['1_month']?.price_bdt ?? fallbackPrices['1_month']);
    const curPrice = Number(durJson?.[duration]?.price_bdt ?? (duration === '1_month' ? m1 : fallbackPrices[duration]));
    const monthsMult = duration === '3_months' ? 3 : duration === '6_months' ? 6 : duration === '1_year' ? 12 : 1;
    const fullMulti = m1 * monthsMult;
    const bdtPctSave = monthsMult > 1 && fullMulti > curPrice ? Math.round(((fullMulti - curPrice) / fullMulti) * 100) : 0;

    // Exact USD price synced with Paddle catalog (0 for free tier)
    const pkgKey = `${tierId}_${duration}`;
    const usdM1 = tierId === 'free' ? 0 : Number(dyn?.monthly_price_usd || USD_PRICES[`${tierId}_1_month`] || 0);
    const curUsd = tierId === 'free'
      ? 0
      : Number(USD_PRICES[pkgKey] ?? (duration === '1_month' ? usdM1 : usdM1 * monthsMult));
    const fullUsdMulti = usdM1 * monthsMult;
    const usdPctSave = monthsMult > 1 && fullUsdMulti > curUsd ? Math.round(((fullUsdMulti - curUsd) / fullUsdMulti) * 100) : 0;
    const effectivePctSave = Number(durJson?.[duration]?.discount_percent || (currency === 'USD' ? usdPctSave : bdtPctSave) || bdtPctSave);

    return {
      credits,
      desc,
      priceNum: curPrice,
      usdPriceNum: curUsd,
      priceStr: formatBdt(curPrice),
      usdPriceStr: formatUsd(curUsd),
      originalPriceStr: monthsMult > 1 && fullMulti > curPrice ? formatBdt(fullMulti) : null,
      originalUsdPriceStr: monthsMult > 1 && fullUsdMulti > curUsd ? formatUsd(fullUsdMulti) : null,
      savingsPct: effectivePctSave,
      savingsStr: effectivePctSave > 0 ? `Save ${effectivePctSave}%` : null,
      dailyPdfs: Number(dyn?.daily_pdf_upload_limit || (tierId === 'pro' ? 15 : tierId === 'starter' ? 9 : 3)),
      maxPdfMb: Math.min(25, Number(dyn?.max_pdf_size_mb || 25)),
    };
  };

  const freeMeta = getDynamicPlanMeta('free', { '1_month': 0, '3_months': 0, '6_months': 0, '1_year': 0 }, 500, 'Essential toolkit for students & early literature exploration.');
  const starterMeta = getDynamicPlanMeta('starter', { '1_month': 199, '3_months': 499, '6_months': 899, '1_year': 1499 }, 1500, 'High-speed literature synthesis & citation checking for active university researchers.');
  const proMeta = getDynamicPlanMeta('pro', { '1_month': 499, '3_months': 1299, '6_months': 2399, '1_year': 3999 }, 3000, 'The complete AI Research Mentor, literature audit & citation suite for PhDs and faculty.');

  // Dynamic duration tab badges (computed from live Starter/Pro configs so Starter & Pro never misstate savings)
  const getDurationMaxSaveBadge = (durId) => {
    if (durId === '1_month') return null;
    const calcPct = (tid, fb1, fbCur) => {
      const dyn = tierMap[tid];
      const durJson = dyn?.durations_pricing_json || {};
      const explicit = Number(durJson?.[durId]?.discount_percent || 0);
      if (explicit > 0) return explicit;
      const m1 = Number(dyn?.monthly_price_bdt ?? durJson?.['1_month']?.price_bdt ?? fb1);
      const cur = Number(durJson?.[durId]?.price_bdt ?? fbCur);
      const mult = durId === '3_months' ? 3 : durId === '6_months' ? 6 : 12;
      return m1 * mult > cur ? Math.round(((m1 * mult - cur) / (m1 * mult)) * 100) : 0;
    };
    const sPct = calcPct('starter', 199, durId === '3_months' ? 499 : durId === '6_months' ? 899 : 1499);
    const pPct = calcPct('pro', 499, durId === '3_months' ? 1299 : durId === '6_months' ? 2399 : 3999);
    const maxPct = Math.max(sPct, pPct);
    return maxPct > 0 ? `Up to ${maxPct}% off` : null;
  };

  // Core 3 Individual Academic Plans (100% aligned with backend enforcement & Admin Tiers config)
  const plans = [
    {
      id: 'free',
      name: 'FREE',
      price: freeMeta.priceStr,
      usdPrice: freeMeta.usdPriceStr,
      usdPriceNum: 0,
      description: freeMeta.desc,
      weeklyZaps: freeMeta.credits,
      features: [
        { name: `${freeMeta.credits.toLocaleString('en-US')} Compute Zaps (refreshed every 7 days)`, included: true },
        { name: 'Free Topic Coaching & Paper Shortlist (0 Zaps)', included: true },
        { name: `${freeMeta.dailyPdfs} PDF Document Uploads / day (Max ${freeMeta.maxPdfMb} MB each)`, included: true },
        { name: 'Unified Search (250M+ Papers — up to 20 results / search)', included: true },
        { name: 'Writing Studio: 600-word AI & Originality Checks (0 Zaps)', included: true },
        { name: 'Editorial Clarity & Citation Checks (2 revisions / day, 250w)', included: true },
        { name: '1 Free Study Group (up to 3 seats, 50 MB vault)', included: true },
        { name: 'APA, BibTeX, Word & PDF Exports', included: true },
        { name: 'Open Data Hub: 1 Preview AI Dataset Topic', included: true },
        { name: 'Standard Search Speed (5-min Post-Fetch Cooldown)', included: true },
        { name: 'Advanced Search Filters (Date Range & Sort)', included: false },
        { name: 'Full-Chapter Originality & Editorial Clarity Checks (10,000w)', included: false },
        { name: 'Python/R Dataset Starter Code Generator', included: false },
        { name: 'Deep Reasoning Research Agent Mode', included: false }
      ],
      buttonText: user ? (userTier === 'free' ? 'Current Plan' : 'Free Tier') : 'Register & Start Researching',
      isCurrent: userTier === 'free',
      isUpgrade: false
    },
    {
      id: 'starter',
      name: 'STARTER',
      price: starterMeta.priceStr,
      usdPrice: starterMeta.usdPriceStr,
      usdPriceNum: starterMeta.usdPriceNum,
      basePriceNum: starterMeta.priceNum,
      period: duration === '1_month' ? '/mo' : duration === '3_months' ? '/3 mo' : duration === '6_months' ? '/6 mo' : '/yr',
      originalPrice: starterMeta.originalPriceStr,
      originalUsdPrice: starterMeta.originalUsdPriceStr,
      savings: starterMeta.savingsStr,
      description: starterMeta.desc,
      weeklyZaps: starterMeta.credits,
      features: [
        { name: `${starterMeta.credits.toLocaleString('en-US')} Compute Zaps (refreshed every 7 days)`, included: true },
        { name: 'Up to 100 Papers / search + Advanced Filters', included: true },
        { name: `${starterMeta.dailyPdfs} PDF Document Uploads / day (Max ${starterMeta.maxPdfMb} MB each)`, included: true },
        { name: 'Fast Search (1-min Post-Fetch Cooldown)', included: true },
        { name: '10,000-word Originality & Citation Clarity Checks (0 extra Zaps)', included: true },
        { name: 'Personalized Research Interests & Weekly Digest Email', included: true },
        { name: 'Full 2D/3D Mindmap & Chart Visualizations', included: true },
        { name: 'Open Data Hub: Full 3 AI Topics + Research Gaps & Models', included: true },
        { name: 'Python / R Starter Code Generator for Any Dataset', included: true },
        { name: 'Deep Reasoning Effort & Systematic Bias Matrix', included: false },
        { name: 'Priority Pro AI Gateway & VIP Support', included: false }
      ],
      buttonText: user ? (userTier === 'starter' ? 'Current Plan' : 'Choose Starter') : 'Choose Starter Plan',
      isCurrent: userTier === 'starter',
      isUpgrade: true,
      popular: true
    },
    {
      id: 'pro',
      name: 'PRO',
      price: proMeta.priceStr,
      usdPrice: proMeta.usdPriceStr,
      usdPriceNum: proMeta.usdPriceNum,
      basePriceNum: proMeta.priceNum,
      originalPrice: proMeta.originalPriceStr,
      originalUsdPrice: proMeta.originalUsdPriceStr,
      savings: proMeta.savingsStr,
      period: duration === '1_month' ? '/mo' : duration === '3_months' ? '/3 mo' : duration === '6_months' ? '/6 mo' : '/yr',
      description: proMeta.desc,
      weeklyZaps: proMeta.credits,
      features: [
        { name: `${proMeta.credits.toLocaleString('en-US')} Compute Zaps (refreshed every 7 days)`, included: true },
        { name: 'Instant Search (0s Cooldown, up to 100 papers / search)', included: true },
        { name: `${proMeta.dailyPdfs} PDF Document Uploads / day (Max ${proMeta.maxPdfMb} MB each)`, included: true },
        { name: 'Deep Reasoning Effort & Systematic Evidence Matrix', included: true },
        { name: 'Full Originality, Citation Integrity & Clarity Checker (10,000w)', included: true },
        { name: 'Verified Evidence Screening & Retraction Alerts', included: true },
        { name: 'News AI Summaries (Free) & Academy AI Mentor Access', included: true },
        { name: 'Open Data Hub: Full 3 AI Topics + Gaps + Starter Code', included: true },
        { name: 'Includes Family / Study Share (Add up to 3 members)', included: true },
        { name: 'Pro Access Inherited Automatically via Partner / Paid Labs', included: true },
        { name: 'Direct Faculty ORCID Discovery & Outreach Drafter', included: true },
        { name: 'Priority VIP Support', included: true }
      ],
      buttonText: user ? (userTier === 'pro' ? 'Current Plan' : 'Upgrade to Pro') : 'Choose Pro Plan',
      isCurrent: userTier === 'pro',
      isUpgrade: true,
      premium: true
    }
  ]

  // Recommended Tier based on Weekly Estimator (50 Zaps per standard Research Agent synthesis; PDF upload = 0 Zaps)
  const totalRequiredZaps = estimatedAudits * 50
  const recommendedTier = totalRequiredZaps > starterMeta.credits ? 'PRO' : totalRequiredZaps > freeMeta.credits ? 'STARTER' : 'FREE'

  return (
    <div className="min-h-screen bg-slate-50 font-sans selection:bg-blue-500/20 text-slate-900">
      <SEOHead
        title="Pricing & Research Lab Plans | ScholarHub AI"
        description="Free academic paper search and Research Agent starter tier, plus flexible Starter, Pro, and University Lab plans for literature reviews and citation-locked Writing Studio."
        canonicalPath="/pricing"
      />

      <Navbar
        user={user}
        profile={profile}
        onLogout={async () => {
          await supabase.auth.signOut()
          window.location.href = '/'
        }}
      />

      {/* Main Container */}
      <main className="w-full 2xl:px-12 mx-auto px-4 sm:px-6 pt-24 sm:pt-28 pb-32">
        
        {/* Visitor Banner */}
        {!user && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="mb-10 p-5 bg-blue-50 border border-blue-200 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left"
          >
            <div className="flex flex-col sm:flex-row items-center gap-3">
              <AlertCircle className="text-blue-600 shrink-0" size={24} />
              <p className="text-sm font-bold text-blue-900">Create a free researcher account to activate, manage and sync subscription plans seamlessly.</p>
            </div>
            <button 
              onClick={() => navigate('/auth?mode=register&redirect=%2Fpricing')}
              className="px-6 py-2.5 bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer shrink-0"
            >
              Sign Up Free
            </button>
          </motion.div>
        )}

        {/* Header */}
        <div className="text-center mb-10 sm:mb-14 max-w-4xl mx-auto">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-black uppercase tracking-widest mb-4">
            <Zap size={14} className="text-amber-500" /> Transparent Academic Pricing
          </div>
          <h1 className="text-3xl sm:text-5xl font-black text-slate-900 tracking-tight mb-4 leading-tight">
            Accelerate your Literature Synthesis & <br className="hidden sm:block" />
            <span className="text-blue-600">Research Discovery</span>
          </h1>
          <p className="text-base sm:text-lg text-slate-600 font-medium max-w-2xl mx-auto leading-relaxed">
            Predictable academic plans with transparent weekly credits, deep multi-paper synthesis, and consistent fast-track analysis.
          </p>

          {/* Applied Promo Offer Banner OR Quiet Promo Note */}
          {activeOffer ? (() => {
            const offerCountdown = formatPromoCountdown(activeOffer.expires_at, offerNowMs)
            return (
              <div className="mt-6 max-w-xl mx-auto px-4 py-3 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs font-semibold text-emerald-900 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
                <div className="flex items-center gap-2.5 text-left">
                  <Gift size={16} className="text-emerald-700 shrink-0" />
                  <span>
                    Offer <span className="font-mono font-bold">{activeOffer.code}</span> ({activeOffer.discount_percent}% off) applied
                    {activeOffer.headline ? ` — ${activeOffer.headline}` : ''}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0 ml-auto">
                  {offerCountdown && offerCountdown !== 'expired' && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-emerald-200 text-emerald-800 text-[11px] tabular-nums">
                      <Clock size={11} /> Ends in {offerCountdown}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setOfferDismissed(true)}
                    aria-label="Dismiss applied offer"
                    className="p-1 rounded-md text-emerald-700 hover:bg-emerald-100 transition-colors cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>
            )
          })() : (
            <div className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-200 rounded-2xl text-xs font-medium text-slate-700 mt-6 shadow-2xs">
              <Ticket size={15} className="text-slate-600 shrink-0" />
              <span>Have a promo code? Apply it at checkout for instant discounts.</span>
            </div>
          )}

          {/* Currency Toggle + 4 Clean Duration Tabs (1M, 3M, 6M, 1Y) */}
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <div className="inline-flex p-1 bg-slate-100/90 rounded-2xl border border-slate-200/80 shadow-inner">
              {[
                { id: 'USD', label: 'USD ($)' },
                { id: 'BDT', label: 'BDT (৳)' },
              ].map((cur) => (
                <button
                  key={cur.id}
                  type="button"
                  onClick={() => setCurrency(cur.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                    currency === cur.id
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {cur.label}
                </button>
              ))}
            </div>

            <div className="inline-flex p-1.5 bg-slate-100/90 rounded-2xl border border-slate-200/80 flex-wrap justify-center gap-1 shadow-inner">
              {[
                { id: '1_month', label: '1 Month', badge: null },
                { id: '3_months', label: '3 Months', badge: getDurationMaxSaveBadge('3_months') },
                { id: '6_months', label: '6 Months', badge: getDurationMaxSaveBadge('6_months') },
                { id: '1_year', label: '1 Year', badge: getDurationMaxSaveBadge('1_year') }
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setDuration(tab.id)}
                  className={`px-4 sm:px-5 py-2.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                    duration === tab.id
                      ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80 scale-[1.02]'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
                  }`}
                >
                  {tab.label}
                  {tab.badge && (
                    <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${
                      tab.id === '1_year' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                    }`}>
                      {tab.badge}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Pricing Cards Grid (3 Columns on Desktop) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8 items-stretch w-full max-w-6xl mx-auto">
          {plans.map((plan) => {
            const hasAppliedDiscount =
              Boolean(activeOffer) &&
              plan.basePriceNum > 0 &&
              isPromoApplicableToPlan(activeOffer, plan.id, duration) &&
              Number(activeOffer.discount_percent || 0) > 0
            const discPct = hasAppliedDiscount ? Number(activeOffer.discount_percent) : 0
            const discountedNum = hasAppliedDiscount
              ? Math.max(0, Math.round(plan.basePriceNum * (1 - discPct / 100)))
              : null
            const discountedUsdNum = hasAppliedDiscount && plan.usdPriceNum > 0
              ? Math.max(0.5, +(plan.usdPriceNum * (1 - discPct / 100)).toFixed(2))
              : null
            const displayBdt = hasAppliedDiscount ? formatBdt(discountedNum) : plan.price
            const displayUsd = hasAppliedDiscount ? formatUsd(discountedUsdNum) : plan.usdPrice
            const displayPrice = currency === 'USD' ? displayUsd : displayBdt
            const displaySecondary = plan.id === 'free'
              ? null
              : (currency === 'USD' ? `${displayBdt} BDT (local)` : `${displayUsd} USD via Paddle`)
            const displayOriginal = currency === 'USD'
              ? (hasAppliedDiscount ? plan.usdPrice : plan.originalUsdPrice)
              : (hasAppliedDiscount ? plan.price : plan.originalPrice)

            return (
            <div 
              key={plan.id}
              className={`relative bg-white rounded-3xl p-6 lg:p-8 border flex flex-col justify-between transition-all duration-300 hover:-translate-y-1.5 shadow-sm ${
                plan.premium 
                  ? 'border-2 border-amber-500 ring-4 ring-amber-500/10' 
                  : plan.popular 
                  ? 'border-2 border-blue-600 ring-4 ring-blue-600/10'
                  : 'border-slate-200'
              }`}
            >
              {/* Floating Badges */}
              {plan.premium && (
                <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-gradient-to-r from-amber-500 to-amber-600 text-white text-[10px] font-black uppercase tracking-widest px-4 py-1 rounded-full shadow-md flex items-center gap-1.5 whitespace-nowrap">
                  <Flame size={12} /> THESIS & PHD SUITE
                </div>
              )}
              {plan.popular && (
                <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-[10px] font-black uppercase tracking-widest px-4 py-1 rounded-full shadow-md flex items-center gap-1.5 whitespace-nowrap">
                  <Sparkles size={12} /> MOST POPULAR
                </div>
              )}

              <div>
                <div className="mb-6">
                  <h3 className={`text-xs font-black uppercase tracking-widest mb-3 ${
                    plan.premium ? 'text-amber-600' : plan.popular ? 'text-blue-600' : 'text-slate-500'
                  }`}>
                    {plan.name}
                  </h3>
                  
                  {/* Price Display */}
                  <div className="flex flex-col mb-3">
                    <div className="flex items-baseline gap-1.5 flex-wrap">
                      {displayOriginal && (
                        <span className="text-2xl font-bold text-slate-400 line-through mr-1 tabular-nums">{displayOriginal}</span>
                      )}
                      <span className="text-4xl lg:text-5xl font-black text-slate-900 tracking-tight tabular-nums">{displayPrice}</span>
                      {plan.period && <span className="text-slate-500 font-bold text-xs">{plan.period}</span>}
                    </div>
                    {displaySecondary && (
                      <span className="text-[11px] font-semibold text-slate-500 mt-1 tabular-nums">
                        {displaySecondary}
                      </span>
                    )}

                    {hasAppliedDiscount ? (
                      <span className="text-[11px] font-bold text-emerald-700 mt-1">
                        {discPct}% off applied with code {activeOffer.code}
                      </span>
                    ) : plan.savings && (
                      <span className="text-[11px] font-bold text-emerald-600 mt-1">
                        {plan.savings} with multi-month billing
                      </span>
                    )}
                  </div>

                  <p className="text-xs sm:text-sm font-medium text-slate-600 leading-relaxed min-h-[40px]">
                    {plan.description}
                  </p>
                </div>

                {/* Feature Checklist */}
                <div className="space-y-3 mb-8 pt-4 border-t border-slate-100">
                  {plan.features.map((feature, i) => (
                    <div key={i} className="flex items-start gap-2.5">
                      <div className={`shrink-0 w-4.5 h-4.5 rounded-full flex items-center justify-center mt-0.5 ${
                        feature.included ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-400'
                      }`}>
                        {feature.included ? <Check size={11} strokeWidth={3} /> : <X size={11} strokeWidth={3} />}
                      </div>
                      <span className={`text-xs font-semibold leading-snug ${feature.included ? 'text-slate-800' : 'text-slate-400'}`}>
                        {feature.name}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Card CTA Action */}
              <div>
                <button
                  onClick={() => handlePlanSelect(plan.id)}
                  disabled={plan.isCurrent}
                  className={`w-full py-4 rounded-2xl text-xs font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm ${
                    plan.isCurrent 
                      ? 'bg-slate-100 text-slate-500 border border-slate-200 cursor-default' 
                      : plan.premium
                      ? 'bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800 text-white shadow-amber-600/20'
                      : plan.popular
                      ? 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-blue-600/20'
                      : 'bg-slate-900 hover:bg-slate-800 text-white shadow-slate-900/20'
                  }`}
                >
                  <>{plan.buttonText} {!plan.isCurrent && <ArrowRight size={14} />}</>
                </button>

                {plan.isUpgrade && (
                  <div className="mt-3 flex flex-col items-center gap-1.5">
                    <p className="text-center text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Paddle (International) & bKash (Local) Accepted
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        if (!user?.id) {
                          toast.info('Please sign in or create a free account to continue to checkout.')
                          navigate('/auth?redirect=%2Fpricing')
                          return
                        }
                        trackEvent('upgrade_click', 'monetization', plan.id || 'quick_checkout', 1)
                        setCheckoutModalPlan({
                          ...plan,
                          discountedNum: discountedNum ?? plan.basePriceNum ?? 499,
                          discPct,
                          appliedCode: hasAppliedDiscount ? activeOffer?.code : '',
                        })
                      }}
                      className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 underline underline-offset-2 cursor-pointer flex items-center gap-1"
                    >
                      <Zap size={11} /> Quick Checkout (Paddle / bKash)
                    </button>
                  </div>
                )}
              </div>
            </div>
            )
          })}
        </div>

        {/* ─── Institutional / Lab Dedicated License Card (Enterprise Tier) ─── */}
        <div className="mt-12 max-w-6xl mx-auto bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-3xl p-8 sm:p-12 shadow-xl relative overflow-hidden">
          <div className="absolute top-0 right-0 -mt-16 -mr-16 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-300 text-[10px] font-black uppercase tracking-widest mb-3 border border-indigo-400/20">
                <Building2 size={14} /> University Labs & Institutional Licenses
              </div>
              <h3 className="text-2xl sm:text-3xl font-black tracking-tight mb-2 text-white">
                University Labs &amp; Partner Faculty Licenses
              </h3>
              <p className="text-slate-300 text-xs sm:text-sm font-medium leading-relaxed mb-4">
                Every active member inside an upgraded Research Lab inherits isolated Pro quotas (3,000 weekly Zaps + full Writing Studio), shared collections, and a persistent 1 GB PDF vault.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-slate-200">
                <div className="flex items-center gap-2">✓ Per-Member Isolated Pro Zaps (3,000/wk)</div>
                <div className="flex items-center gap-2">✓ Multi-Seat Lab Management &amp; Invite Links</div>
                <div className="flex items-center gap-2">✓ 1 GB Private Shared Lab PDF Vault (Up to 25 MB/file)</div>
                <div className="flex items-center gap-2">✓ Shared Evidence Tables &amp; Advisor Notes</div>
              </div>
            </div>

            <button
              onClick={() => setCustomModalOpen(true)}
              className="shrink-0 px-8 py-4 bg-white hover:bg-slate-100 text-slate-900 rounded-2xl text-xs font-black uppercase tracking-wider transition-all shadow-md cursor-pointer flex items-center gap-2"
            >
              Contact Admin & Request Lab Quote <ArrowUpRight size={15} />
            </button>
          </div>
        </div>

        {/* ─── Interactive Compute & Zap Estimator ─── */}
        <div className="mt-16 max-w-4xl mx-auto bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-10 shadow-xs">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-6 border-b border-slate-100">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-[10px] font-black uppercase tracking-wider mb-2">
                <Sliders size={12} /> Workload Calculator
              </div>
              <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                Estimate Your Weekly Compute Needs
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 font-medium mt-1">
                Credits refresh every 7 days. Topic coaching, paper search, and Writing Studio checks use 0 Zaps.
              </p>
            </div>
            <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl text-center shrink-0">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-500">Recommended Plan</div>
              <div className={`text-lg font-black tracking-tight mt-0.5 ${
                recommendedTier === 'PRO' ? 'text-amber-600' : recommendedTier === 'STARTER' ? 'text-blue-600' : 'text-slate-800'
              }`}>
                {recommendedTier} TIER
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-6">
            <div>
              <div className="flex justify-between items-center mb-2">
                <label className="text-xs font-bold text-slate-700">Paid Research Syntheses / Week</label>
                <span className="text-xs font-black text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md">{estimatedAudits} Runs</span>
              </div>
              <input 
                type="range" 
                min="2" 
                max="60" 
                value={estimatedAudits} 
                onChange={(e) => setEstimatedAudits(parseInt(e.target.value))}
                className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
              />
              <span className="text-[10px] text-slate-500 font-medium">Estimated Zap Cost: ~{estimatedAudits * 50} Zaps / week (50 Zaps per Standard run)</span>
            </div>

            <div>
              <div className="flex justify-between items-center mb-2">
                <label className="text-xs font-bold text-slate-700">PDF Uploads / Week (Up to 25 MB each)</label>
                <span className="text-xs font-black text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md">{estimatedPdfUploads} Documents</span>
              </div>
              <input 
                type="range" 
                min="0" 
                max="50" 
                value={estimatedPdfUploads} 
                onChange={(e) => setEstimatedPdfUploads(parseInt(e.target.value))}
                className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
              />
              <span className="text-[10px] text-emerald-600 font-semibold">Upload &amp; parsing cost: 0 Zaps (daily limits apply by tier)</span>
            </div>
          </div>
        </div>

        {/* ─── Deep Feature Comparison Table ─── */}
        <div className="mt-16 max-w-5xl mx-auto">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">Full Capability Comparison</h2>
              <p className="text-xs sm:text-sm text-slate-600 font-medium mt-1">Detailed feature-by-feature breakdown across all research plans.</p>
            </div>
            <button
              onClick={() => setShowFullComparison(!showFullComparison)}
              className="text-xs font-bold text-slate-600 hover:text-slate-900 flex items-center gap-1 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-xl transition-all cursor-pointer"
            >
              {showFullComparison ? <><ChevronUp size={14} /> Collapse Matrix</> : <><ChevronDown size={14} /> Expand Matrix</>}
            </button>
          </div>

          {showFullComparison && (
            <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-900 font-black">
                      <th className="py-4 px-6 uppercase tracking-wider text-[11px] w-1/3">Feature / Capability</th>
                      <th className="py-4 px-4 text-center">FREE</th>
                      <th className="py-4 px-4 text-center text-blue-600">STARTER</th>
                      <th className="py-4 px-4 text-center text-amber-600">PRO</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                    {/* Search & Literature */}
                    <tr className="bg-slate-50/40"><td colSpan={4} className="py-2.5 px-6 font-black text-[10px] text-slate-500 uppercase tracking-widest">1. Literature Retrieval & Data Sources</td></tr>
                    <tr><td className="py-3 px-6 font-semibold">OpenAlex, Crossref, arXiv &amp; Open Indexes (250M+ Papers)</td><td className="text-center font-bold text-emerald-600">Full Access</td><td className="text-center font-bold text-emerald-600">Full Access</td><td className="text-center font-bold text-emerald-600">Full Access</td></tr>
                    <tr><td className="py-3 px-6 font-semibold">Search Speed Queue & Rate Limits</td><td className="text-center">5-min Post-Fetch Cooldown</td><td className="text-center text-blue-600 font-bold">1-min Fast Cooldown</td><td className="text-center text-amber-600 font-bold">0s Instant Dedicated</td></tr>
                    <tr><td className="py-3 px-6 font-semibold">SJR Journal Quality & Quartiles (Q1-Q4)</td><td className="text-center font-bold text-emerald-600"><Check size={14} className="inline" /></td><td className="text-center font-bold text-emerald-600"><Check size={14} className="inline" /></td><td className="text-center font-bold text-emerald-600"><Check size={14} className="inline" /></td></tr>

                    {/* AI Compute */}
                    <tr className="bg-slate-50/40"><td colSpan={4} className="py-2.5 px-6 font-black text-[10px] text-slate-500 uppercase tracking-widest">2. Research Agent, Citation &amp; Clarity Tools</td></tr>
                    <tr><td className="py-3 px-6 font-semibold">Compute Credits (Zaps, Refreshed Every 7 Days)</td><td className="text-center font-bold">{freeMeta.credits.toLocaleString('en-US')} / week</td><td className="text-center font-bold text-blue-600">{starterMeta.credits.toLocaleString('en-US')} / week</td><td className="text-center font-bold text-amber-600">{proMeta.credits.toLocaleString('en-US')} / week</td></tr>
                    <tr><td className="py-3 px-6 font-semibold">Papers per Search &amp; Advanced Filters</td><td className="text-center">20 results (Basic)</td><td className="text-center font-bold text-blue-600">100 + Filters</td><td className="text-center font-bold text-amber-600">100 + Filters</td></tr>
                    <tr><td className="py-3 px-6 font-semibold">Topic Coaching &amp; Paper Shortlist Discovery</td><td className="text-center font-bold text-emerald-600">0 Zaps</td><td className="text-center font-bold text-emerald-600">0 Zaps</td><td className="text-center font-bold text-emerald-600">0 Zaps</td></tr>
                    <tr><td className="py-3 px-6 font-semibold">Deep Reasoning Effort &amp; Evidence Verification</td><td className="text-center text-slate-300">—</td><td className="text-center text-slate-300">—</td><td className="text-center font-bold text-emerald-600"><Check size={14} className="inline" /> Dedicated Model</td></tr>
                    <tr><td className="py-3 px-6 font-semibold">Originality &amp; Pattern Pre-Check</td><td className="text-center">600 words / run</td><td className="text-center font-bold text-blue-600">10,000 words / run</td><td className="text-center font-bold text-amber-600">10,000 words / run</td></tr>
                    <tr><td className="py-3 px-6 font-semibold">Citation-Safe Editorial Clarity Checker</td><td className="text-center">2 / day (250w)</td><td className="text-center font-bold text-emerald-600">Fair-Use Unlimited (2,500w)</td><td className="text-center font-bold text-emerald-600">Fair-Use Unlimited (2,500w)</td></tr>

                    {/* Visual Intelligence */}
                    <tr className="bg-slate-50/40"><td colSpan={4} className="py-2.5 px-6 font-black text-[10px] text-slate-500 uppercase tracking-widest">3. Visual Analytics &amp; Retention</td></tr>
                    <tr><td className="py-3 px-6 font-semibold">Interactive 2D Knowledge Graphs &amp; Flowcharts</td><td className="text-center font-bold text-emerald-600"><Check size={14} className="inline" /></td><td className="text-center font-bold text-emerald-600"><Check size={14} className="inline" /></td><td className="text-center font-bold text-emerald-600"><Check size={14} className="inline" /></td></tr>
                    <tr><td className="py-3 px-6 font-semibold">3D Mindmaps, Math Plots &amp; Molecular Viewers</td><td className="text-center text-slate-300">—</td><td className="text-center font-bold text-emerald-600"><Check size={14} className="inline" /></td><td className="text-center font-bold text-emerald-600"><Check size={14} className="inline" /></td></tr>
                    <tr><td className="py-3 px-6 font-semibold">Weekly Discipline Digest Email (7-Day Cadence)</td><td className="text-center font-bold text-emerald-600"><Check size={14} className="inline" /></td><td className="text-center font-bold text-emerald-600"><Check size={14} className="inline" /></td><td className="text-center font-bold text-emerald-600"><Check size={14} className="inline" /></td></tr>

                    {/* Exports & Governance */}
                    <tr className="bg-slate-50/40"><td colSpan={4} className="py-2.5 px-6 font-black text-[10px] text-slate-500 uppercase tracking-widest">4. Exports, PDFs &amp; Collaboration</td></tr>
                    <tr><td className="py-3 px-6 font-semibold">Word (.docx), PDF, APA &amp; BibTeX Exports</td><td className="text-center font-bold text-emerald-600">Included</td><td className="text-center font-bold text-emerald-600">Included</td><td className="text-center font-bold text-emerald-600">Included</td></tr>
                    <tr><td className="py-3 px-6 font-semibold">Daily PDF Uploads &amp; Max Size</td><td className="text-center">{freeMeta.dailyPdfs} / day ({freeMeta.maxPdfMb} MB)</td><td className="text-center">{starterMeta.dailyPdfs} / day ({starterMeta.maxPdfMb} MB)</td><td className="text-center font-bold">{proMeta.dailyPdfs} / day ({proMeta.maxPdfMb} MB)</td></tr>
                    <tr><td className="py-3 px-6 font-semibold">Research Lab Workspace &amp; Vault</td><td className="text-center">Study Group (3 seats, 50 MB)</td><td className="text-center">Study Group / Lab Join</td><td className="text-center font-bold text-amber-600">Partner / Paid Lab (1 GB Vault)</td></tr>

                    {/* Open Research Data Hub */}
                    <tr className="bg-slate-50/40"><td colSpan={4} className="py-2.5 px-6 font-black text-[10px] text-slate-500 uppercase tracking-widest">5. Open Research Data Hub</td></tr>
                    <tr><td className="py-3 px-6 font-semibold">Dataset Search (Zenodo, HuggingFace, Harvard Dataverse, OpenML)</td><td className="text-center font-bold text-emerald-600"><Check size={14} className="inline" /> 1.8M+ Datasets</td><td className="text-center font-bold text-emerald-600"><Check size={14} className="inline" /> Full Access</td><td className="text-center font-bold text-emerald-600"><Check size={14} className="inline" /> Priority Access</td></tr>
                    <tr><td className="py-3 px-6 font-semibold">AI Thesis Topic Generator</td><td className="text-center">1 Preview Topic</td><td className="text-center font-bold text-blue-600">3 Full Topics + Gaps</td><td className="text-center font-bold text-amber-600">3 Full Topics + Gaps + Models</td></tr>
                    <tr><td className="py-3 px-6 font-semibold">Python / R Starter Code Generator</td><td className="text-center text-slate-300">—</td><td className="text-center font-bold text-emerald-600"><Check size={14} className="inline" /> Pandas &amp; Tidyverse</td><td className="text-center font-bold text-emerald-600"><Check size={14} className="inline" /> Pandas &amp; Tidyverse</td></tr>
                    <tr><td className="py-3 px-6 font-semibold">Dataset Download (Direct from Source CDN)</td><td className="text-center font-bold text-emerald-600"><Check size={14} className="inline" /></td><td className="text-center font-bold text-emerald-600"><Check size={14} className="inline" /></td><td className="text-center font-bold text-emerald-600"><Check size={14} className="inline" /></td></tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Student Outreach Banner */}
        <div className="mt-16 max-w-5xl mx-auto">
          <div className="bg-gradient-to-r from-indigo-900 to-slate-900 text-white rounded-3xl p-8 sm:p-12 relative overflow-hidden shadow-lg">
            <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-6">
              <div className="max-w-xl">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-300 text-[10px] font-black uppercase tracking-widest mb-3 border border-indigo-400/20">
                  <GraduationCap size={14} /> Student Outreach Initiative
                </div>
                <h3 className="text-2xl sm:text-3xl font-black tracking-tight mb-2">
                  Get 1 Month of <span className="text-amber-400">PRO Tier</span> for Free
                </h3>
                <p className="text-slate-300 text-xs sm:text-sm font-medium leading-relaxed">
                  We believe cost should never block breakthroughs. Bangladeshi university students can claim a 30-day Pro license by verifying their student ID.
                </p>
              </div>
              <button
                onClick={() => setStudentModalOpen(true)}
                className="shrink-0 px-7 py-3.5 bg-white hover:bg-slate-100 text-slate-900 rounded-2xl text-xs font-black uppercase tracking-wider transition-all shadow-md cursor-pointer"
              >
                Claim Student Access
              </button>
            </div>
          </div>
        </div>

      </main>

      {/* ─── Institutional / Custom Lab Modal ─── */}
      <AnimatePresence>
        {isCustomModalOpen && (
          <div 
            className="fixed inset-0 z-[100] overflow-y-auto bg-slate-900/60 backdrop-blur-sm p-4 flex min-h-full items-center justify-center"
            onClick={() => setCustomModalOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white border border-slate-200 rounded-3xl w-full max-w-lg p-6 sm:p-8 shadow-2xl relative my-auto max-h-[92vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <button 
                onClick={() => setCustomModalOpen(false)}
                className="absolute top-4 right-4 text-slate-400 hover:text-slate-800 p-2 rounded-xl cursor-pointer"
              >
                <X size={18} />
              </button>

              <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center mb-4">
                <Building2 size={24} />
              </div>

              <h3 className="text-xl font-black text-slate-900 mb-1">Institutional & Lab Plan Setup</h3>
              <p className="text-xs text-slate-500 font-medium mb-5">
                Configure dedicated organizational compute quotas, isolated AI budgets, and multi-seat licensing with Admin.
              </p>

              <div className="space-y-3 mb-6">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">University / Lab Name</label>
                  <input 
                    type="text" 
                    value={labInquiry.institutionName} 
                    onChange={e => setLabInquiry({...labInquiry, institutionName: e.target.value})}
                    placeholder="e.g. University of Dhaka Computer Science Lab"
                    className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 text-slate-900"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">Researcher Seats</label>
                    <input 
                      type="number" 
                      min="3" 
                      max="100" 
                      value={labInquiry.seats} 
                      onChange={e => setLabInquiry({...labInquiry, seats: parseInt(e.target.value) || 5})}
                      className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">Contact Email</label>
                    <input 
                      type="email" 
                      value={labInquiry.email} 
                      onChange={e => setLabInquiry({...labInquiry, email: e.target.value})}
                      className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 text-slate-900"
                    />
                  </div>
                </div>
              </div>

              <button
                onClick={() => {
                  const msg = `Hi Pritom, I would like to set up an Institutional / Custom Lab License on ScholarHub AI.\nLab Name: ${labInquiry.institutionName || 'Institutional Lab'}\nSeats: ${labInquiry.seats}\nContact Email: ${labInquiry.email}`
                  window.open(`https://wa.me/8801853343176?text=${encodeURIComponent(msg)}`, '_blank')
                  setCustomModalOpen(false)
                }}
                className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-sm cursor-pointer"
              >
                Submit Lab Inquiry via WhatsApp
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Student Verification Modal */}
      <AnimatePresence>
        {isStudentModalOpen && (
          <div 
            className="fixed inset-0 z-[100] overflow-y-auto bg-slate-900/60 backdrop-blur-sm p-4 flex min-h-full items-center justify-center"
            onClick={() => setStudentModalOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white border border-slate-200 rounded-3xl w-full max-w-md p-6 sm:p-8 shadow-2xl relative my-auto max-h-[92vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <button 
                onClick={() => setStudentModalOpen(false)}
                className="absolute top-4 right-4 text-slate-400 hover:text-slate-800 p-2 rounded-xl cursor-pointer"
              >
                <X size={18} />
              </button>
              
              <div className="w-12 h-12 bg-indigo-50 text-indigo-700 rounded-2xl flex items-center justify-center mb-4">
                <GraduationCap size={24} />
              </div>
              
              <h3 className="text-xl font-black text-slate-900 mb-1">Verify Student Status 🎓</h3>
              <p className="text-xs text-slate-500 font-medium mb-5">
                Send your valid student ID to claim your 30-day Pro subscription.
              </p>
              
              <div className="space-y-2.5 mb-6 text-xs font-semibold text-slate-700">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center gap-2">
                  <span className="w-5 h-5 bg-indigo-100 text-indigo-700 rounded-full flex items-center justify-center text-[10px] font-black shrink-0">1</span>
                  <span>Clear picture of Student ID (Front & Back)</span>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center gap-2">
                  <span className="w-5 h-5 bg-indigo-100 text-indigo-700 rounded-full flex items-center justify-center text-[10px] font-black shrink-0">2</span>
                  <span>Institutional (Student) Email Address</span>
                </div>
              </div>

              <button
                onClick={() => {
                  const msg = `Hi Pritom, I want to claim the 1-Month Free PRO Student Subscription. User Email: ${user?.email || 'unknown'}`
                  window.open(`https://wa.me/8801853343176?text=${encodeURIComponent(msg)}`, '_blank')
                  setStudentModalOpen(false)
                }}
                className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black uppercase tracking-widest transition-all cursor-pointer"
              >
                Send to WhatsApp & Claim
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ─── Dual Payment Modal (Paddle & bKash) ─── */}
      {checkoutModalPlan && (
        <CheckoutModal
          isOpen={!!checkoutModalPlan}
          onClose={() => setCheckoutModalPlan(null)}
          plan={checkoutModalPlan.id}
          duration={duration}
          basePriceBdt={checkoutModalPlan.basePriceNum || 499}
          finalPriceBdt={checkoutModalPlan.discountedNum ?? checkoutModalPlan.basePriceNum ?? 499}
          discountPercent={checkoutModalPlan.discPct || 0}
          couponCode={checkoutModalPlan.appliedCode || ''}
          user={user}
          profile={profile}
          onSuccess={() => {
            setCheckoutModalPlan(null)
            toast.success('Your subscription has been activated!')
            navigate('/research')
          }}
        />
      )}

      <Footer user={user} onAuthRequired={() => navigate('/auth')} />
    </div>
  )
}

export default Pricing
