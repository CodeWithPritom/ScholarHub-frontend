import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, MailX, RotateCcw, Loader2, ArrowLeft, Settings } from 'lucide-react';
import { BASE_URL } from '../utils/api';

const UnsubscribePage = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [status, setStatus] = useState(token ? 'loading' : 'invalid'); // loading | unsubscribed | resubscribed | invalid
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) {
      setStatus('invalid');
      return;
    }

    let cancelled = false;
    const run = async () => {
      try {
        const res = await fetch(`${BASE_URL}/api/retention/unsubscribe`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
        });
        if (!cancelled) {
          setStatus(res.ok ? 'unsubscribed' : 'invalid');
        }
      } catch {
        if (!cancelled) setStatus('invalid');
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleResubscribe = async () => {
    if (!token || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`${BASE_URL}/api/retention/resubscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      if (res.ok) setStatus('resubscribed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAF8] flex items-center justify-center p-4 font-sans text-[#171717]">
      <div className="max-w-md w-full bg-white border border-[#E5E5DF] rounded-3xl p-7 sm:p-8 shadow-sm text-center space-y-5">
        {status === 'loading' && (
          <>
            <Loader2 size={32} className="animate-spin text-[#315CFF] mx-auto" />
            <h1 className="text-lg font-extrabold">Updating email preferences...</h1>
            <p className="text-xs text-slate-500">One moment while we save your choice.</p>
          </>
        )}

        {status === 'unsubscribed' && (
          <>
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-700 flex items-center justify-center mx-auto">
              <MailX size={24} />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-xl font-black text-[#171717]">You&apos;re unsubscribed</h1>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                We&apos;ve turned off Weekly Discipline Digest &amp; Reminder emails for your account. Essential security and login codes are never affected.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={handleResubscribe}
                disabled={busy}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RotateCcw size={13} />
                <span>{busy ? 'Updating...' : 'Undo (Re-subscribe)'}</span>
              </button>
              <Link
                to="/settings?tab=notifications"
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-[#315CFF] hover:bg-[#2547d0] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Settings size={13} />
                <span>Manage in Settings</span>
              </Link>
            </div>
          </>
        )}

        {status === 'resubscribed' && (
          <>
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 size={24} />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-xl font-black text-[#171717]">Weekly Digest re-enabled</h1>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                You&apos;ll receive your calm weekly discipline brief again on your normal weekly schedule.
              </p>
            </div>
            <Link
              to="/"
              className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#171717] text-white text-xs font-bold"
            >
              <ArrowLeft size={13} />
              <span>Return to ScholarHub</span>
            </Link>
          </>
        )}

        {status === 'invalid' && (
          <>
            <div className="space-y-1.5">
              <h1 className="text-xl font-black text-[#171717]">Link could not be verified</h1>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                This unsubscribe link appears incomplete or expired. You can turn off Weekly Digest emails directly in your account Settings.
              </p>
            </div>
            <Link
              to="/settings?tab=notifications"
              className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#315CFF] text-white text-xs font-bold"
            >
              <Settings size={13} />
              <span>Open Notification Settings</span>
            </Link>
          </>
        )}
      </div>
    </div>
  );
};

export default UnsubscribePage;
