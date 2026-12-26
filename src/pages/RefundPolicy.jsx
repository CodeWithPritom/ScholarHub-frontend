import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  ShieldCheck,
  Clock,
  Mail,
  MessageSquare,
  RefreshCw,
  Globe,
  CheckCircle2,
  Building2,
} from 'lucide-react'
import Navbar from '../components/Navbar'
import Footer from '../Footer'
import SEOHead from '../components/SEOHead'

const RefundPolicy = ({ user, profile, liveUsersCount, onLogout }) => {
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  return (
    <div className="min-h-screen bg-[#FAFAF8] text-[#171717] font-sans selection:bg-indigo-500/30 relative flex flex-col">
      <SEOHead
        title="Refund Policy | ScholarHub AI"
        description="ScholarHub AI 14-day refund and cancellation policy. International payments are processed by Paddle.com as Merchant of Record."
        canonicalPath="/refund"
      />

      <Navbar user={user} profile={profile} transparent={false} liveUsersCount={liveUsersCount} onLogout={onLogout} />

      {/* Hero Header */}
      <section className="bg-white border-b border-[#E5E5DF] pt-28 pb-12 px-4 sm:px-8 lg:px-12">
        <div className="max-w-5xl mx-auto space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
              <ShieldCheck size={14} />
              <span>14-Day Refund Guarantee</span>
            </div>
            <span className="text-xs font-bold text-slate-400">Effective Date: December 2026</span>
          </div>

          <div className="space-y-3">
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-[#0F172A]">
              Refund &amp; Cancellation Policy
            </h1>
            <p className="text-sm sm:text-base text-slate-600 max-w-3xl leading-relaxed">
              At <strong>ScholarHub AI</strong> (<a href="https://scholarhub-ai.com" className="text-blue-600 font-semibold hover:underline">scholarhub-ai.com</a>), we want every student, researcher, and academic team to purchase with confidence. Our refund policy is transparent, straightforward, and provides a <strong>14-day refund window</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-2 text-xs font-bold text-slate-500 border-t border-slate-100">
            <div className="flex items-center gap-2">
              <Clock size={14} className="text-indigo-600" />
              <span>14-Day Full Refund Window</span>
            </div>
            <div className="flex items-center gap-2">
              <Globe size={14} className="text-emerald-600" />
              <span>Paddle.com — Merchant of Record</span>
            </div>
            <div className="flex items-center gap-2">
              <Mail size={14} className="text-blue-600" />
              <span>admin@scholarhub-ai.com</span>
            </div>
          </div>
        </div>
      </section>

      {/* Content Section */}
      <main className="max-w-5xl mx-auto px-4 sm:px-8 lg:px-12 py-12 flex-1 w-full space-y-8">

        {/* 1. International Payments via Paddle (Merchant of Record) */}
        <section className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-10 shadow-xs space-y-4">
          <div className="flex items-center gap-3 text-indigo-600">
            <Globe size={22} />
            <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
              1. International Payments &amp; Paddle Merchant of Record
            </h2>
          </div>
          <p className="text-sm text-slate-700 leading-relaxed">
            <strong>Paddle.com</strong> acts as the <strong>Merchant of Record</strong> for all international card, PayPal, Apple Pay, and Google Pay orders on <strong>ScholarHub AI</strong> (<code>https://scholarhub-ai.com</code>). Paddle provides our checkout experience, handles sales tax and VAT compliance worldwide, issues official tax invoices, and processes refunds in accordance with{' '}
            <a
              href="https://www.paddle.com/legal/invoiced-consumer-terms"
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 font-semibold hover:underline"
            >
              Paddle&apos;s Buyer Terms
            </a>.
          </p>
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs sm:text-sm font-semibold text-emerald-950 flex items-start gap-2.5">
            <CheckCircle2 size={18} className="text-emerald-600 shrink-0 mt-0.5" />
            <span>
              <strong>14-Day Right to Cancel &amp; Refund:</strong> If you are not satisfied with your ScholarHub AI subscription purchased via Paddle, you may request a full refund within <strong>14 calendar days</strong> of your initial transaction date — no restrictive usage-percentage denials apply to Paddle orders.
            </span>
          </div>
        </section>

        {/* 2. Subscriptions & Cancellations */}
        <section className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-10 shadow-xs space-y-4">
          <div className="flex items-center gap-3 text-indigo-600">
            <RefreshCw size={22} />
            <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
              2. Subscription Renewals &amp; Cancellations
            </h2>
          </div>
          <ul className="space-y-3 text-sm text-slate-700 leading-relaxed list-disc pl-5">
            <li>
              Paid plans (<strong>Starter</strong> and <strong>Pro</strong>) renew automatically at the end of each billing cycle (1 month, 3 months, 6 months, or 1 year) unless canceled beforehand.
            </li>
            <li>
              You may cancel your subscription at any time to stop future renewals via your receipt/customer portal link from Paddle, inside your <Link to="/profile" className="text-blue-600 font-semibold hover:underline">Profile</Link>, or by emailing{' '}
              <a href="mailto:admin@scholarhub-ai.com" className="text-blue-600 font-semibold hover:underline">admin@scholarhub-ai.com</a>.
            </li>
            <li>
              When a refund is issued, paid tier access reverts cleanly to the Free plan (weekly refreshing starter credits remain available so your saved library is never lost).
            </li>
          </ul>
        </section>

        {/* 3. How to Request a Refund */}
        <section className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-10 shadow-xs space-y-6">
          <div className="flex items-center gap-3 text-indigo-600">
            <Mail size={22} />
            <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
              3. How to Request a Refund
            </h2>
          </div>
          <p className="text-sm text-slate-700 leading-relaxed">
            For any order processed by <strong>Paddle.com</strong>, you can request a refund directly using the link in your Paddle payment receipt email, through{' '}
            <a
              href="https://paddle.net"
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 font-semibold hover:underline"
            >
              paddle.net
            </a>, or by contacting ScholarHub AI support with your registered account email and Paddle transaction ID.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="text-xs font-black uppercase tracking-wider text-slate-400">Official Support</div>
              <div className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Mail size={16} className="text-indigo-600" /> ScholarHub AI Support Email
              </div>
              <a
                href="mailto:admin@scholarhub-ai.com"
                className="text-sm font-bold text-blue-600 hover:underline block"
              >
                admin@scholarhub-ai.com
              </a>
              <p className="text-xs text-slate-500 font-medium">
                Please include your registered email and order/transaction ID. Typical response time: within 24 hours.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="text-xs font-black uppercase tracking-wider text-slate-400">International Processing</div>
              <div className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Clock size={16} className="text-emerald-600" /> Original Payment Method
              </div>
              <p className="text-xs text-slate-600 font-medium leading-relaxed">
                Approved Paddle refunds are credited back to the original payment method (card, PayPal, Apple Pay, or Google Pay). Depending on your bank or card issuer, funds typically appear within <strong>5–10 business days</strong>.
              </p>
            </div>
          </div>
        </section>

        {/* 4. Separate Note: Local Bangladesh Manual Payments */}
        <section className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-10 shadow-xs space-y-4">
          <div className="flex items-center gap-3 text-slate-700">
            <Building2 size={22} />
            <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
              4. Local Bangladesh Manual Payments (bKash / Nagad / Bank Transfer)
            </h2>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            Orders placed manually inside Bangladesh via <strong>bKash, Nagad, Rocket, or local bank transfer</strong> are billed and processed directly by <strong>ScholarHub AI</strong> (outside of Paddle). Those orders also qualify for our <strong>14-day refund window</strong>; approved local refunds are returned to the originating mobile wallet or bank account within <strong>1–3 business days</strong>.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <a
              href="mailto:admin@scholarhub-ai.com"
              className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all"
            >
              <Mail size={14} /> Email admin@scholarhub-ai.com
            </a>
            <a
              href="https://wa.me/8801853343176?text=Hi%20ScholarHub%20AI,%20I%20have%20a%20question%20about%20a%20local%20BDT%20payment%20refund."
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold transition-all"
            >
              <MessageSquare size={14} /> Bangladesh Local Support (WhatsApp)
            </a>
          </div>
        </section>

      </main>

      <Footer user={user} onAuthRequired={() => {}} />
    </div>
  )
}

export default RefundPolicy
