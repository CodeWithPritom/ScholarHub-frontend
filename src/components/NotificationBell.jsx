import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Bell,
  BookOpen,
  Sparkles,
  History,
  Zap,
  Compass,
  CheckCheck,
  X,
  ArrowRight,
  Settings as SettingsIcon,
  AlertTriangle,
} from 'lucide-react';
import { supabase } from '../supabaseClient';
import { BASE_URL } from '../utils/api';
import { fetchRetentionNotifications, invalidateWorkspaceCache } from '../utils/workspaceCache';

const TYPE_META = {
  session: { icon: History, bg: 'bg-blue-50 text-[#315CFF] border-blue-100' },
  library: { icon: BookOpen, bg: 'bg-emerald-50 text-emerald-600 border-emerald-100' },
  discipline: { icon: Compass, bg: 'bg-indigo-50 text-indigo-600 border-indigo-100' },
  credits: { icon: Zap, bg: 'bg-amber-50 text-amber-600 border-amber-100' },
  mentor: { icon: Sparkles, bg: 'bg-violet-50 text-violet-600 border-violet-100' },
  lab_expiry: { icon: AlertTriangle, bg: 'bg-amber-50 text-amber-700 border-amber-200' },
};

const NotificationBell = ({ user }) => {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef(null);

  const userId = user?.id;

  const fetchNotifications = useCallback(async ({ force = false } = {}) => {
    if (!userId) return;
    try {
      setLoading(true);
      const data = await fetchRetentionNotifications(userId, { force });
      if (!data) return;
      setEnabled(data.enabled !== false);
      setNotifications(Array.isArray(data.notifications) ? data.notifications : []);
    } catch {
      // Quietly ignore network hiccups for non-blocking topbar widget
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) fetchNotifications({ force: false });
    });
    const handleRefresh = () => {
      invalidateWorkspaceCache('notifications');
      fetchNotifications({ force: true });
    };
    window.addEventListener('scholarhub:reminders-updated', handleRefresh);
    return () => {
      active = false;
      window.removeEventListener('scholarhub:reminders-updated', handleRefresh);
    };
  }, [fetchNotifications]);

  // Close on click-outside or Escape
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const dismissNotification = async (ids) => {
    const idList = Array.isArray(ids) ? ids : [ids];
    setNotifications((prev) => prev.filter((n) => !idList.includes(n.id)));

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) return;
      await fetch(`${BASE_URL}/api/retention/notifications/dismiss`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ids: idList }),
      });
    } catch {
      // UI already dismissed optimistically
    }
  };

  const handleActionClick = (notif) => {
    setOpen(false);
    if (notif?.cta_route) {
      navigate(notif.cta_route);
    }
  };

  if (!user) return null;

  const hasUnread = enabled && notifications.length > 0;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) fetchNotifications();
        }}
        title={enabled ? 'Research Reminders' : 'In-app reminders muted (manage in Settings)'}
        aria-label="Research reminders"
        className="relative inline-flex items-center justify-center p-2 min-h-[34px] min-w-[34px] rounded-[8px] border border-[#E5E5DF] bg-white hover:bg-[#F3F3EF] text-slate-600 hover:text-[#315CFF] transition-colors cursor-pointer"
      >
        <Bell size={15} />
        {hasUnread && (
          <span
            aria-label={`${notifications.length} reminders`}
            className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#315CFF] ring-2 ring-white"
          />
        )}
      </button>

      {open && (
        <div className="fixed sm:absolute right-3 sm:right-0 left-3 sm:left-auto top-16 sm:top-full sm:mt-2 sm:w-96 bg-white border border-slate-200 rounded-2xl shadow-2xl z-[9995] overflow-hidden">
          {/* Header */}
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2 bg-[#FAFAF8]">
            <div className="flex items-center gap-2">
              <Sparkles size={14} className="text-[#315CFF]" />
              <span className="text-xs font-extrabold text-[#171717]">Research Reminders</span>
            </div>
            <div className="flex items-center gap-2">
              {hasUnread && (
                <button
                  type="button"
                  onClick={() => dismissNotification(notifications.map((n) => n.id))}
                  className="text-[11px] font-bold text-[#315CFF] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <CheckCheck size={12} />
                  <span>Mark all read</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close reminders"
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="max-h-[60dvh] overflow-y-auto divide-y divide-slate-100">
            {!enabled ? (
              <div className="p-5 text-center space-y-2">
                <p className="text-xs font-bold text-slate-700">In-app reminders are muted</p>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  You can turn helpful research nudges back on anytime in Settings.
                </p>
              </div>
            ) : loading && notifications.length === 0 ? (
              <div className="p-5 text-center text-xs text-slate-500 font-medium">
                Checking your workspace...
              </div>
            ) : notifications.length === 0 ? (
              <div className="p-6 text-center space-y-1.5">
                <p className="text-xs font-bold text-slate-700">You&apos;re all caught up</p>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  We&apos;ll nudge you here when new papers arrive in your field or you have work waiting.
                </p>
              </div>
            ) : (
              notifications.map((notif) => {
                const meta = TYPE_META[notif.type] || TYPE_META.mentor;
                const IconComp = meta.icon;
                return (
                  <div
                    key={notif.id}
                    className="p-3.5 hover:bg-slate-50/70 transition-colors flex items-start gap-3"
                  >
                    <div
                      className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${meta.bg}`}
                    >
                      <IconComp size={15} />
                    </div>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-extrabold text-[#171717] leading-snug">
                          {notif.title}
                        </p>
                        <button
                          type="button"
                          onClick={() => dismissNotification(notif.id)}
                          aria-label="Dismiss reminder"
                          className="p-0.5 text-slate-400 hover:text-slate-700 rounded cursor-pointer shrink-0"
                        >
                          <X size={13} />
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-600 leading-relaxed font-medium">
                        {notif.message}
                      </p>
                      <button
                        type="button"
                        onClick={() => handleActionClick(notif)}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#315CFF] hover:underline cursor-pointer pt-0.5"
                      >
                        <span>{notif.cta_label || 'Open'}</span>
                        <ArrowRight size={11} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="px-4 py-2.5 border-t border-slate-100 bg-[#FAFAF8] flex items-center justify-between">
            <span className="text-[10px] font-semibold text-slate-400">
              Calm reminders · zero spam
            </span>
            <Link
              to="/settings?tab=notifications"
              onClick={() => setOpen(false)}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 hover:text-[#315CFF]"
            >
              <SettingsIcon size={12} />
              <span>Preferences</span>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationBell;
