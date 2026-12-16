import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X, Share2, Lock, Users, Link2, Globe, UserPlus, Trash2,
  Loader2, Sparkles, EyeOff, UserCheck, BookOpen
} from 'lucide-react';
import { toast } from 'sonner';
import { BASE_URL } from '../utils/api';
import { trackEvent } from '../utils/analytics';
import { supabase } from '../supabaseClient';
import { buildShareUrl, deriveCleanShareTitle } from '../utils/shareUtils';
import SocialShareButtons from './SocialShareButtons';

const ACCESS_MODES = [
  {
    id: 'private',
    title: 'Private (Only You)',
    desc: 'Only your account can view or edit.',
    icon: Lock,
    badge: 'Default',
  },
  {
    id: 'assigned',
    title: 'Assigned Collaborators',
    desc: 'Only invited teammates or advisors. Hidden from Google.',
    icon: Users,
    badge: 'noindex',
  },
  {
    id: 'unlisted',
    title: 'Unlisted Share Link',
    desc: 'Anyone with the exact link can read. Hidden from Google.',
    icon: Link2,
    badge: 'noindex',
  },
  {
    id: 'public',
    title: 'Publish to Public Research Library',
    desc: 'Clean academic URL indexed by Google & Related Research.',
    icon: Globe,
    badge: 'SEO Indexed',
  },
];

export const ShareModal = ({
  isOpen,
  onClose,
  sessionId,
  sessionTitle,
  discipline = '',
  paperCount = 0,
  papers = [],
  chatHistory = [],
  workflow = 'research',
}) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [persisted, setPersisted] = useState(false);
  const [visibility, setVisibility] = useState('private');
  const [showAuthorName, setShowAuthorName] = useState(false);
  const [authorDisplayName, setAuthorDisplayName] = useState('Anonymous Researcher');
  const [publicSlug, setPublicSlug] = useState(null);
  const [shareToken, setShareToken] = useState(null);
  const [members, setMembers] = useState([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('viewer');
  const [isAddingMember, setIsAddingMember] = useState(false);

  const fallbackTitle = deriveCleanShareTitle({
    explicitTitle: sessionTitle,
    messages: chatHistory,
    activePapers: papers,
  });
  const [customTitle, setCustomTitle] = useState(fallbackTitle);
  const [savedTitle, setSavedTitle] = useState(fallbackTitle);

  const fetchShareConfig = useCallback(async () => {
    if (!sessionId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const res = await fetch(`${BASE_URL}/api/share/${sessionId}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        const serverVis = data.visibility === 'restricted' ? 'assigned' : (data.visibility || 'private');
        const resolvedTitle = deriveCleanShareTitle({
          explicitTitle: data.title || sessionTitle,
          messages: chatHistory,
          activePapers: papers,
        });
        setVisibility(serverVis);
        setShowAuthorName(Boolean(data.show_author_name));
        setAuthorDisplayName(data.author_display_name || 'Anonymous Researcher');
        setPublicSlug(data.public_slug || null);
        setShareToken(data.share_token || null);
        setMembers(data.members || []);
        setCustomTitle(resolvedTitle);
        setSavedTitle(resolvedTitle);
        setPersisted(Boolean(data.configured && (data.public_slug || data.share_token)));
      }
    } catch {
      // Quiet fallback to private defaults
    } finally {
      setLoading(false);
    }
  }, [sessionId, sessionTitle, chatHistory, papers]);

  useEffect(() => {
    if (isOpen && sessionId) {
      const t = setTimeout(() => { fetchShareConfig(); }, 0);
      return () => clearTimeout(t);
    }
  }, [isOpen, sessionId, fetchShareConfig]);

  const saveShareSettings = async (
    nextVis = visibility,
    nextShowAuthor = showAuthorName,
    overrideTitle = customTitle
  ) => {
    if (!sessionId) {
      toast.error('Please save or run your session first before sharing.');
      return;
    }
    const cleanTargetTitle = deriveCleanShareTitle({
      explicitTitle: overrideTitle,
      messages: chatHistory,
      activePapers: papers,
    });
    setSaving(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const res = await fetch(`${BASE_URL}/api/share`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          session_id: sessionId,
          visibility: nextVis,
          is_public: nextVis === 'public',
          preview_enabled: true,
          show_author_name: nextShowAuthor,
          discipline: discipline || undefined,
          title: cleanTargetTitle,
          papers: Array.isArray(papers) && papers.length ? papers : undefined,
          chat_history: Array.isArray(chatHistory) && chatHistory.length ? chatHistory : undefined,
          workflow: workflow || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Could not update share settings.');

      const resolvedVis = data.visibility || nextVis;
      const resolvedTitle = data.title || cleanTargetTitle;
      setVisibility(resolvedVis);
      setShowAuthorName(Boolean(data.show_author_name));
      setShareToken(data.share_token || null);
      setPublicSlug(data.public_slug || null);
      setAuthorDisplayName(data.author_display_name || 'Anonymous Researcher');
      setMembers(data.members || []);
      setCustomTitle(resolvedTitle);
      setSavedTitle(resolvedTitle);
      setPersisted(Boolean(data.public_slug || data.share_token));

      if (resolvedVis === 'public') {
        trackEvent('share', 'growth', 'public', 1);
        toast.success('Published to ScholarHub Public Research Library!');
      } else {
        if (resolvedVis !== 'private') {
          trackEvent('share', 'growth', resolvedVis, 1);
        }
        toast.success(`Sharing saved (${resolvedVis.toUpperCase()})`);
      }
    } catch (err) {
      toast.error(err.message || 'Failed to save sharing settings. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    if (!inviteEmail.trim() || !inviteEmail.includes('@')) {
      toast.error('Please enter a valid collaborator email address.');
      return;
    }
    setIsAddingMember(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(`${BASE_URL}/api/share/members`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({
          session_id: sessionId,
          email: inviteEmail.trim(),
          access_level: inviteRole,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Could not add collaborator.');
      setMembers(data.members || []);
      setInviteEmail('');
      if (visibility === 'private') {
        setVisibility('assigned');
      }
      toast.success('Collaborator invited successfully!');
    } catch (err) {
      toast.error(err.message || 'Failed to invite collaborator.');
    } finally {
      setIsAddingMember(false);
    }
  };

  const handleRemoveMember = async (memberId) => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(`${BASE_URL}/api/share/members/${memberId}`, {
        method: 'DELETE',
        headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
      });
      if (!res.ok) throw new Error('Could not remove member.');
      setMembers((prev) => prev.filter((m) => m.id !== memberId));
      toast.success('Collaborator removed.');
    } catch (err) {
      toast.error(err.message);
    }
  };

  if (!isOpen) return null;

  const shareSlug = publicSlug || shareToken;
  const shareUrl = persisted && shareSlug ? buildShareUrl(`/r/${shareSlug}`) : '';
  const isLinkShareable = visibility !== 'private' && persisted && Boolean(shareUrl);
  const titleDirty = customTitle.trim() !== savedTitle.trim() && customTitle.trim().length >= 3;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 10 }}
          className="relative w-full max-w-2xl bg-white rounded-3xl border border-[#E5E5DF] shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
        >
          {/* Header */}
          <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-[#FAFAF8]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#315CFF] border border-blue-100 flex items-center justify-center">
                <Share2 size={18} />
              </div>
              <div>
                <h2 className="text-base font-black text-[#171717]">Share &amp; Publish Research</h2>
                <p className="text-xs text-slate-500 font-medium truncate max-w-[340px]">
                  {savedTitle || fallbackTitle}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>

          {/* Body */}
          <div className="p-6 space-y-5 overflow-y-auto">
            {loading ? (
              <div className="py-12 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
                <Loader2 size={16} className="animate-spin text-[#315CFF]" />
                <span>Loading share settings...</span>
              </div>
            ) : (
              <>
                {/* Editable Share Title */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-black uppercase tracking-wider text-slate-500 block">
                    Report Share Title &amp; URL Slug
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={customTitle}
                      onChange={(e) => setCustomTitle(e.target.value)}
                      maxLength={140}
                      placeholder="e.g. DeepISP End-to-End Image Processing Literature Review"
                      className="flex-1 px-3.5 py-2 bg-[#FAFAF8] border border-slate-200 rounded-xl text-xs font-semibold text-[#171717] outline-none focus:border-[#315CFF]"
                    />
                    {titleDirty && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => saveShareSettings(visibility, showAuthorName, customTitle)}
                        className="px-3.5 py-2 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        Save Title
                      </button>
                    )}
                  </div>
                </div>

                {/* 4 Access Modes */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                      Choose Visibility &amp; Privacy
                    </span>
                    {saving && (
                      <span className="text-[11px] font-bold text-[#315CFF] inline-flex items-center gap-1">
                        <Loader2 size={12} className="animate-spin" /> Saving...
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {ACCESS_MODES.map((m) => {
                      const Icon = m.icon;
                      const active = visibility === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          disabled={saving}
                          onClick={() => saveShareSettings(m.id, showAuthorName, customTitle)}
                          className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer disabled:opacity-60 ${
                            active
                              ? 'border-[#315CFF] bg-blue-50/60 ring-2 ring-blue-500/15'
                              : 'border-slate-200 hover:border-slate-300 bg-white'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <div className="flex items-center gap-2">
                              <Icon size={15} className={active ? 'text-[#315CFF]' : 'text-slate-500'} />
                              <span className="text-xs font-extrabold text-[#171717]">{m.title}</span>
                            </div>
                            <span
                              className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${
                                m.id === 'public'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {m.badge}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 leading-snug">{m.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Attribution Toggle (Defaults to Anonymous Researcher) */}
                {(visibility === 'unlisted' || visibility === 'public') && (
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      {showAuthorName ? (
                        <UserCheck size={16} className="text-emerald-600 shrink-0" />
                      ) : (
                        <EyeOff size={16} className="text-slate-500 shrink-0" />
                      )}
                      <div>
                        <p className="text-xs font-bold text-[#171717]">
                          Author Attribution: <span className="text-[#315CFF]">{showAuthorName ? authorDisplayName : 'Anonymous Researcher'}</span>
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Defaults to Anonymous for privacy. Emails and account IDs are never exposed.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => saveShareSettings(visibility, !showAuthorName)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors shrink-0 cursor-pointer ${
                        showAuthorName
                          ? 'bg-[#315CFF] text-white border-[#315CFF]'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {showAuthorName ? 'Showing Name' : 'Show My Name'}
                    </button>
                  </div>
                )}

                {/* Assigned Collaborators Box */}
                {visibility === 'assigned' && (
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                    <p className="text-xs font-extrabold text-[#171717]">
                      Invite Collaborators or Faculty Advisors
                    </p>
                    <form onSubmit={handleAddMember} className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="email"
                        value={inviteEmail}
                        onChange={(e) => setInviteEmail(e.target.value)}
                        placeholder="colleague@university.edu"
                        className="flex-1 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium outline-none focus:border-[#315CFF]"
                      />
                      <select
                        value={inviteRole}
                        onChange={(e) => setInviteRole(e.target.value)}
                        className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none"
                      >
                        <option value="viewer">Can View (Read-only)</option>
                        <option value="editor">Can Prompt &amp; Edit</option>
                      </select>
                      <button
                        type="submit"
                        disabled={isAddingMember}
                        className="px-4 py-2 bg-[#315CFF] hover:bg-[#2547d0] text-white rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {isAddingMember ? <Loader2 size={13} className="animate-spin" /> : <UserPlus size={13} />}
                        <span>Invite</span>
                      </button>
                    </form>

                    {members.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        {members.map((mem) => (
                          <div key={mem.id} className="flex items-center justify-between px-3 py-2 bg-white rounded-xl border border-slate-200/80 text-xs">
                            <span className="font-semibold text-slate-700 truncate">{mem.email}</span>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                                {mem.access_level || 'viewer'}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleRemoveMember(mem.id)}
                                className="text-slate-400 hover:text-rose-600 cursor-pointer"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Live Social Preview Card + Distribution Buttons */}
                {isLinkShareable && (
                  <div className="space-y-3 pt-1">
                    <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 block">
                      Live Link Preview (WhatsApp, LinkedIn &amp; X)
                    </span>

                    <div className="rounded-2xl border border-slate-200 overflow-hidden bg-slate-900 text-white p-4 space-y-2 shadow-sm">
                      <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-blue-300">
                        <span className="inline-flex items-center gap-1">
                          <Sparkles size={11} /> {discipline || 'Academic Research'}
                        </span>
                        <span className="text-emerald-300 inline-flex items-center gap-1">
                          <BookOpen size={11} /> {paperCount} Peer-Reviewed Sources
                        </span>
                      </div>
                      <p className="text-sm font-black leading-snug text-white line-clamp-2">
                        {savedTitle || fallbackTitle}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {shareUrl} · By {showAuthorName ? authorDisplayName : 'Anonymous Researcher'}
                      </p>
                    </div>

                    {saving ? (
                      <div className="py-2 flex items-center gap-2 text-xs font-bold text-slate-500">
                        <Loader2 size={14} className="animate-spin text-[#315CFF]" />
                        <span>Saving link to database...</span>
                      </div>
                    ) : (
                      <SocialShareButtons
                        url={shareUrl}
                        shareText={`Literature review synthesis (${paperCount || 'verified'} peer-reviewed sources): ${savedTitle || fallbackTitle}`}
                      />
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default ShareModal;
