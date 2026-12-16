import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Users,
  Sparkles,
  Zap,
  FileText,
  PenTool,
  Mail,
  Copy,
  Check,
  Pause,
  Play,
  Trash2,
  Clock,
  Lock,
  BookOpen,
  MessageSquare,
  ArrowRight,
  LogOut,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ExternalLink,
  Search,
  Download,
  RefreshCw,
} from 'lucide-react';
import WorkspaceLayout from '../components/WorkspaceLayout';
import SEOHead from '../components/SEOHead';
import { supabase } from '../supabaseClient';
import { BASE_URL } from '../utils/api';
import { trackEvent } from '../utils/analytics';

const ACTION_LABELS = {
  zaps: 'Research Agent',
  pdf_upload: 'PDF Upload',
  writing_check: 'Writing Check',
  writing_polish: 'Writing Polish',
  export: 'Export',
  search: 'Paper Search',
  bookmark: 'Saved Paper',
};

export default function FamilySharePage({ user, profile, onLogout }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const inviteToken = (searchParams.get('invite') || '').trim();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [overview, setOverview] = useState(null);
  const [activeTab, setActiveTab] = useState('activity');

  // Group Setup / Rename
  const [groupNameInput, setGroupNameInput] = useState('My Research Family');
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [renaming, setRenaming] = useState(false);

  // Invites
  const [inviteEmail, setInviteEmail] = useState('');
  const [sendingInvite, setSendingInvite] = useState(false);
  const [lastJoinUrl, setLastJoinUrl] = useState('');
  const [copiedJoinUrl, setCopiedJoinUrl] = useState(false);

  // Accept Invite
  const [acknowledged, setAcknowledged] = useState(true);
  const [accepting, setAccepting] = useState(false);

  // Member actions
  const [busyMemberId, setBusyMemberId] = useState(null);
  const [busyInviteId, setBusyInviteId] = useState(null);
  const [leaving, setLeaving] = useState(false);

  const getToken = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    return session?.access_token || '';
  }, []);

  const loadOverview = useCallback(async () => {
    if (!user?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError('');
    const controller = new AbortController();
    let didTimeout = false;
    const timer = setTimeout(() => {
      didTimeout = true;
      controller.abort();
    }, 20000);
    try {
      const token = await getToken();
      if (!token) {
        setLoadError('Your session expired. Please sign in again.');
        return;
      }
      const qs = inviteToken ? `?invite=${encodeURIComponent(inviteToken)}` : '';
      const res = await fetch(`${BASE_URL}/api/family/overview${qs}`, {
        signal: controller.signal,
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || 'Could not load Family Share details.');
      }
      const data = await res.json();
      setOverview(data);
      if (data?.group?.group_name) {
        setGroupNameInput(data.group.group_name);
      }
    } catch (err) {
      const msg =
        err?.name === 'AbortError' && didTimeout
          ? 'Request timed out (20s). The server may be waking up — please retry.'
          : err.message || 'Could not load Family Share workspace.';
      setLoadError(msg);
      toast.error(msg);
    } finally {
      clearTimeout(timer);
      setLoading(false);
    }
  }, [user?.id, inviteToken, getToken]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadOverview();
    }, 0);
    return () => clearTimeout(t);
  }, [loadOverview]);

  const notifySidebar = () => {
    window.dispatchEvent(new Event('scholarhub:family-updated'));
    window.dispatchEvent(new Event('profileUpdated'));
  };

  const handleCreateOrRenameGroup = async (e, isRename = false) => {
    e.preventDefault();
    const cleanName = groupNameInput.trim() || 'My Research Family';
    if (isRename) setRenaming(true);
    else setCreatingGroup(true);

    try {
      const token = await getToken();
      const res = await fetch(`${BASE_URL}/api/family/group`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ group_name: cleanName }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Could not save Family Share group.');
      toast.success(isRename ? 'Group name updated!' : 'Family Share group created!');
      notifySidebar();
      await loadOverview();
    } catch (err) {
      toast.error(err.message || 'Could not update group.');
    } finally {
      setCreatingGroup(false);
      setRenaming(false);
    }
  };

  const handleSendInvite = async (e) => {
    e.preventDefault();
    const cleanEmail = inviteEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      toast.warning('Please enter a valid email address.');
      return;
    }
    setSendingInvite(true);
    try {
      const token = await getToken();
      const res = await fetch(`${BASE_URL}/api/family/invite`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ email: cleanEmail }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Could not send invitation.');
      setInviteEmail('');
      setLastJoinUrl(data.join_url || '');
      trackEvent('share', 'growth', 'family_invite', 1);
      toast.success(
        data.email_sent
          ? `Invitation email sent to ${cleanEmail}!`
          : `Invitation link ready for ${cleanEmail} — copy and share below.`
      );
      await loadOverview();
    } catch (err) {
      toast.error(err.message || 'Invitation failed.');
    } finally {
      setSendingInvite(false);
    }
  };

  const handleAcceptInvite = async () => {
    if (!inviteToken) return;
    if (!acknowledged) {
      toast.warning('Please confirm the shared quota transparency note first.');
      return;
    }
    setAccepting(true);
    try {
      const token = await getToken();
      const res = await fetch(`${BASE_URL}/api/family/accept`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          token: inviteToken,
          acknowledged_transparency: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Could not join Family Share group.');
      toast.success(`Joined ${data.group_name || 'Family Share'}! Shared Pro access is now active.`);
      notifySidebar();
      navigate('/family-share', { replace: true });
    } catch (err) {
      toast.error(err.message || 'Could not accept invitation.');
    } finally {
      setAccepting(false);
    }
  };

  const handleTogglePause = async (member) => {
    setBusyMemberId(member.id);
    try {
      const token = await getToken();
      const res = await fetch(`${BASE_URL}/api/family/members/${member.id}/toggle-pause`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Could not update member access.');
      toast.success(
        data.status === 'paused'
          ? `${member.full_name} paused from shared pool.`
          : `${member.full_name} resumed on shared pool.`
      );
      notifySidebar();
      await loadOverview();
    } catch (err) {
      toast.error(err.message || 'Action failed.');
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleRemoveMember = async (member) => {
    setBusyMemberId(member.id);
    try {
      const token = await getToken();
      const res = await fetch(`${BASE_URL}/api/family/members/${member.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Could not remove member.');
      toast.info(data.message || 'Member removed cleanly.');
      notifySidebar();
      await loadOverview();
    } catch (err) {
      toast.error(err.message || 'Could not remove member.');
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleRevokeInvite = async (inviteId) => {
    setBusyInviteId(inviteId);
    try {
      const token = await getToken();
      const res = await fetch(`${BASE_URL}/api/family/invitations/${inviteId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Could not revoke invitation.');
      toast.info('Invitation revoked and seat freed.');
      await loadOverview();
    } catch (err) {
      toast.error(err.message || 'Revoke failed.');
    } finally {
      setBusyInviteId(null);
    }
  };

  const handleLeaveGroup = async () => {
    setLeaving(true);
    try {
      const token = await getToken();
      const res = await fetch(`${BASE_URL}/api/family/leave`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Could not leave group.');
      toast.info(data.message || 'You left the Family Share group.');
      notifySidebar();
      await loadOverview();
    } catch (err) {
      toast.error(err.message || 'Could not leave group.');
    } finally {
      setLeaving(false);
    }
  };

  const handleChatWithPaper = (paper) => {
    const payload = {
      id: paper.pmid || paper.id,
      pmid: paper.pmid,
      title: paper.title,
      journal: paper.journal,
      source: paper.source,
      url: paper.url,
      ...(paper.full_metadata || {}),
    };
    try {
      sessionStorage.removeItem('auditor_messages');
      sessionStorage.removeItem('auditor_sessionId');
      sessionStorage.setItem('auditor_activePapers', JSON.stringify([payload]));
      sessionStorage.setItem('auditor_activeWorkflow', 'chat');
      sessionStorage.setItem('auditor_autoTrigger', 'chat');
      sessionStorage.setItem('auditor_chatInitiated', 'true');
    } catch {
      // Ignore storage errors
    }
    navigate('/auditor');
  };

  const copyJoinUrl = () => {
    if (!lastJoinUrl) return;
    navigator.clipboard.writeText(lastJoinUrl);
    setCopiedJoinUrl(true);
    toast.success('Invitation link copied!');
    setTimeout(() => setCopiedJoinUrl(false), 2000);
  };

  const invitePreview = overview?.invite_preview || null;
  const group = overview?.group || null;
  const pool = overview?.pool || null;
  const seats = overview?.seats || null;
  const members = overview?.members || [];
  const pendingInvites = overview?.pending_invites || [];
  const activityFeed = overview?.activity_feed || [];
  const sharedPapers = overview?.shared_papers || [];
  const sharedSessions = overview?.shared_sessions || [];

  const isPersonalPro = Boolean(overview?.is_personal_pro);
  const inGroup = Boolean(overview?.in_group && group);

  return (
    <WorkspaceLayout user={user} profile={profile} onLogout={onLogout}>
      <SEOHead
        title="Family & Study Share | ScholarHub AI"
        description="Share your Pro research pool with up to 3 teammates or family members with separate logins and transparent group usage."
        canonicalPath="/family-share"
        robots="noindex, nofollow"
      />

      <div className="min-h-full bg-[#FAFAF8] text-[#0F172A] px-4 sm:px-8 py-8">
        <div className="max-w-5xl mx-auto space-y-6">
          {/* Editorial Page Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#E5E5DF] pb-5">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#315CFF] mb-1">
                <Users size={14} />
                <span>Shared Pro Plan</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#0F172A]">
                Family &amp; Study Share
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                1 Pro Owner + up to 3 invited partners sharing one unified quota pool with separate logins and full activity visibility.
              </p>
            </div>
            {inGroup && (
              <div className="flex items-center gap-2 self-start sm:self-auto">
                <span className="px-3 py-1.5 rounded-full text-xs font-semibold bg-white border border-[#E5E5DF] text-[#0F172A] tabular-nums">
                  {members.length} / {(group.max_invited_members || 3) + 1} Active Seats
                </span>
              </div>
            )}
          </div>

          {loading ? (
            <div className="bg-white border border-[#E5E5DF] rounded-2xl p-12 flex flex-col items-center justify-center gap-3 text-slate-500">
              <Loader2 size={24} className="animate-spin text-[#315CFF]" />
              <span className="text-sm font-medium">Loading Family Share pool...</span>
            </div>
          ) : loadError && !overview ? (
            <div className="bg-white border border-[#E5E5DF] rounded-2xl p-10 flex flex-col items-center justify-center gap-3 text-center">
              <AlertCircle size={28} className="text-rose-500" />
              <div className="text-base font-semibold text-[#0F172A]">Could not load Family Share</div>
              <p className="text-sm text-slate-600 max-w-md">{loadError}</p>
              <button
                type="button"
                onClick={loadOverview}
                className="mt-1 px-4 py-2 rounded-xl bg-[#315CFF] hover:bg-[#2547d0] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw size={13} />
                <span>Retry</span>
              </button>
            </div>
          ) : (
            <>
              {/* ── 1. Invitation Acceptance Card (when arriving via ?invite=TOKEN) ── */}
              {inviteToken && invitePreview && (
                <div className="bg-white border border-[#315CFF]/30 rounded-2xl p-6 shadow-xs space-y-4">
                  {invitePreview.valid ? (
                    <>
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#315CFF] flex items-center justify-center shrink-0">
                          <Users size={20} />
                        </div>
                        <div className="space-y-1">
                          <h2 className="text-lg font-semibold text-[#0F172A]">
                            Invitation to join {invitePreview.group_name}
                          </h2>
                          <p className="text-sm text-slate-600">
                            Invited by <strong className="text-[#0F172A]">{invitePreview.owner_name}</strong> for{' '}
                            <span className="font-medium text-[#0F172A]">{invitePreview.invited_email}</span>
                          </p>
                        </div>
                      </div>

                      <div className="p-4 rounded-xl bg-[#FAFAF8] border border-[#E5E5DF] text-xs sm:text-sm text-slate-700 leading-relaxed">
                        <strong className="text-[#0F172A]">Shared Transparency Agreement:</strong> Inside this Family Share group, all members draw from{' '}
                        <strong>{invitePreview.owner_name}&apos;s</strong> single Pro quota pool and can see each other&apos;s credit usage, activity feed, and group research papers.
                      </div>

                      {!invitePreview.email_matches ? (
                        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900 flex items-start gap-2.5">
                          <AlertCircle size={16} className="shrink-0 mt-0.5 text-amber-600" />
                          <span>
                            You are currently signed in as <strong>{user?.email}</strong>, but this invite was sent to{' '}
                            <strong>{invitePreview.invited_email}</strong>. Sign in with that invited email to accept.
                          </span>
                        </div>
                      ) : !invitePreview.owner_is_pro ? (
                        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900">
                          The group Owner&apos;s Pro subscription is currently inactive or expired.
                        </div>
                      ) : (
                        <div className="space-y-4">
                          <label className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={acknowledged}
                              onChange={(e) => setAcknowledged(e.target.checked)}
                              className="mt-0.5 rounded border-slate-300 text-[#315CFF] focus:ring-[#315CFF]"
                            />
                            <span>
                              I understand all members share one Pro quota pool and can view group activity, usage breakdown, and shared research papers.
                            </span>
                          </label>

                          <div className="flex flex-wrap items-center gap-3">
                            <button
                              type="button"
                              onClick={handleAcceptInvite}
                              disabled={accepting || !acknowledged || inGroup}
                              className="px-5 py-2.5 rounded-xl bg-[#315CFF] hover:bg-[#2547d0] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-50 inline-flex items-center gap-2"
                            >
                              {accepting ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}
                              <span>Accept &amp; Join</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => navigate('/family-share', { replace: true })}
                              className="px-4 py-2.5 rounded-xl bg-white border border-[#E5E5DF] hover:bg-slate-50 text-slate-700 text-sm font-medium transition-colors cursor-pointer"
                            >
                              Decline
                            </button>
                            {inGroup && (
                              <span className="text-xs text-amber-700 font-medium">
                                Leave your current group first to accept a new invitation.
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1">
                        <h3 className="text-base font-semibold text-[#0F172A]">Invitation Unavailable</h3>
                        <p className="text-sm text-slate-600">{invitePreview.reason || 'This invitation link is no longer valid.'}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate('/family-share', { replace: true })}
                        className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* ── 2. Free / Starter User Upsell View ── */}
              {!inGroup && !isPersonalPro && (
                <div className="bg-white border border-[#E5E5DF] rounded-2xl p-6 sm:p-8 space-y-6">
                  <div className="max-w-2xl space-y-2">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50 text-[#315CFF] text-xs font-semibold">
                      <Sparkles size={13} />
                      <span>Included With Pro</span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-semibold text-[#0F172A]">
                      Share your Pro research workspace with up to 3 partners
                    </h2>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Invite co-authors, labmates, or family members to share one unified Pro quota pool — without ever sharing passwords.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="p-4 rounded-xl bg-[#FAFAF8] border border-[#E5E5DF] space-y-1.5">
                      <Zap size={18} className="text-[#315CFF]" />
                      <div className="text-sm font-semibold text-[#0F172A]">1 Unified Pro Pool</div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Everyone gets 100 papers/search, Deep Research Agent mode, and Writing Studio drawn transparently from one Pro balance.
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-[#FAFAF8] border border-[#E5E5DF] space-y-1.5">
                      <Users size={18} className="text-[#315CFF]" />
                      <div className="text-sm font-semibold text-[#0F172A]">Separate Private Logins</div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Up to 4 people total (Owner + 3 invited members), each using their own email with zero login conflicts.
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-[#FAFAF8] border border-[#E5E5DF] space-y-1.5">
                      <BookOpen size={18} className="text-[#315CFF]" />
                      <div className="text-sm font-semibold text-[#0F172A]">Transparent Feed &amp; Control</div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        See exact per-member credit spend, recent saved papers, and pause or resume any member in one click.
                      </p>
                    </div>
                  </div>

                  <div>
                    <Link
                      to="/pricing"
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-sm font-medium transition-colors"
                    >
                      <span>Upgrade to Pro to Unlock Family Share</span>
                      <ArrowRight size={16} />
                    </Link>
                  </div>
                </div>
              )}

              {/* ── 3. Pro Owner Setup Card (First Time Creating Group) ── */}
              {!inGroup && isPersonalPro && (
                <form
                  onSubmit={(e) => handleCreateOrRenameGroup(e, false)}
                  className="bg-white border border-[#E5E5DF] rounded-2xl p-6 sm:p-8 space-y-5"
                >
                  <div className="space-y-1">
                    <h2 className="text-xl font-semibold text-[#0F172A]">Create Your Family / Study Share Group</h2>
                    <p className="text-sm text-slate-600">
                      As a Pro subscriber, you can invite up to 3 thesis partners or family members to share your Pro pool.
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3 max-w-lg">
                    <input
                      type="text"
                      value={groupNameInput}
                      onChange={(e) => setGroupNameInput(e.target.value)}
                      maxLength={80}
                      placeholder="e.g. Thesis Study Group"
                      className="flex-1 px-4 py-2.5 rounded-xl bg-[#FAFAF8] border border-[#E5E5DF] text-sm outline-none focus:border-[#315CFF]"
                    />
                    <button
                      type="submit"
                      disabled={creatingGroup}
                      className="px-5 py-2.5 rounded-xl bg-[#315CFF] hover:bg-[#2547d0] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2 shrink-0"
                    >
                      {creatingGroup ? <Loader2 size={15} className="animate-spin" /> : <Users size={15} />}
                      <span>Create Group</span>
                    </button>
                  </div>
                </form>
              )}

              {/* ── 4. Active Family Share Hub ── */}
              {inGroup && pool && (
                <div className="space-y-6">
                  {/* Paused / Expired Owner Notices */}
                  {!group.owner_is_pro && (
                    <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-sm text-amber-900 flex items-start gap-3">
                      <AlertCircle size={18} className="shrink-0 mt-0.5 text-amber-600" />
                      <div>
                        <strong>Shared Pro pool paused:</strong> The group Owner&apos;s Pro plan is currently inactive or expired. Members have safely reverted to their own personal plan balances until renewed.
                      </div>
                    </div>
                  )}

                  {group.my_status === 'paused' && (
                    <div className="p-4 rounded-2xl bg-slate-100 border border-slate-300 text-sm text-slate-800 flex items-start gap-3">
                      <Pause size={18} className="shrink-0 mt-0.5 text-slate-600" />
                      <div>
                        <strong>Your access is paused:</strong> The Owner temporarily paused your shared pool access. Your personal saved papers and account history remain untouched on your personal plan.
                      </div>
                    </div>
                  )}

                  {/* Shared Pool Header Card */}
                  <div className="bg-white border border-[#E5E5DF] rounded-2xl p-6 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-lg sm:text-xl font-semibold text-[#0F172A]">{group.group_name}</h2>
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#FAFAF8] border border-[#E5E5DF] text-slate-700">
                            {group.is_owner ? 'Owner Pool' : `Shared by ${group.owner_name}`}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          All active group usage draws from one unified Pro pool managed by {group.owner_name}.
                        </p>
                      </div>

                      {group.is_owner ? (
                        <form onSubmit={(e) => handleCreateOrRenameGroup(e, true)} className="flex items-center gap-2">
                          <input
                            type="text"
                            value={groupNameInput}
                            onChange={(e) => setGroupNameInput(e.target.value)}
                            maxLength={80}
                            className="px-3 py-1.5 rounded-lg bg-[#FAFAF8] border border-[#E5E5DF] text-xs font-medium outline-none focus:border-[#315CFF]"
                            aria-label="Group Name"
                          />
                          <button
                            type="submit"
                            disabled={renaming}
                            className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-[#0F172A] cursor-pointer disabled:opacity-50"
                          >
                            {renaming ? 'Saving...' : 'Rename'}
                          </button>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={handleLeaveGroup}
                          disabled={leaving}
                          className="px-3.5 py-2 rounded-xl bg-white border border-[#E5E5DF] hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-xs font-medium text-slate-700 transition-colors cursor-pointer inline-flex items-center gap-1.5 self-start sm:self-auto"
                        >
                          {leaving ? <Loader2 size={13} className="animate-spin" /> : <LogOut size={13} />}
                          <span>Leave Group</span>
                        </button>
                      )}
                    </div>

                    {/* Unified Pool Metrics */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="p-4 rounded-xl bg-[#FAFAF8] border border-[#E5E5DF] md:col-span-2 space-y-2.5">
                        <div className="flex items-center justify-between text-xs sm:text-sm">
                          <span className="font-medium text-slate-700 inline-flex items-center gap-1.5">
                            <Zap size={14} className="text-[#315CFF]" /> Shared Weekly AI Credits
                          </span>
                          <span className="font-semibold text-[#0F172A] tabular-nums">
                            {pool.compute_credits.toLocaleString()} / {pool.total_credits.toLocaleString()} Zaps left ({pool.remaining_pct}%)
                          </span>
                        </div>
                        <div className="w-full h-2.5 bg-slate-200/80 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-[width] duration-300 ${
                              pool.low_credits_warning ? 'bg-amber-500' : 'bg-[#315CFF]'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(0, pool.remaining_pct))}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {pool.used_credits.toLocaleString()} Zaps spent across all group members this weekly cycle
                        </p>
                      </div>

                      <div className="p-4 rounded-xl bg-[#FAFAF8] border border-[#E5E5DF] flex flex-col justify-between gap-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-600 inline-flex items-center gap-1.5 font-medium">
                            <FileText size={13} className="text-slate-500" /> Shared PDFs Today
                          </span>
                          <span className="font-semibold text-[#0F172A] tabular-nums">
                            {pool.daily_pdfs_used} / {pool.daily_pdfs_limit}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-xs pt-2 border-t border-[#E5E5DF]">
                          <span className="text-slate-600 inline-flex items-center gap-1.5 font-medium">
                            <Download size={13} className="text-slate-500" /> Group Exports
                          </span>
                          <span className="font-semibold text-[#0F172A] tabular-nums">
                            {pool.export_count}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Soft Low-Credits Upsell Banner */}
                    {pool.low_credits_warning && (
                      <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm text-amber-900">
                        <span>
                          <strong>Shared pool running low:</strong> Any member can upgrade to their own personal Starter or Pro pool anytime without leaving the study group.
                        </span>
                        <Link
                          to="/pricing"
                          className="px-3.5 py-1.5 rounded-lg bg-[#0F172A] text-white text-xs font-medium shrink-0 self-start sm:self-auto"
                        >
                          View Personal Plans &rarr;
                        </Link>
                      </div>
                    )}
                  </div>

                  {/* Two-Column Middle: Per-Member Usage Breakdown + Owner Invite Panel */}
                  <div className={`grid grid-cols-1 ${group.is_owner ? 'lg:grid-cols-12' : ''} gap-6`}>
                    {/* Members Breakdown */}
                    <div className={`${group.is_owner ? 'lg:col-span-7' : ''} bg-white border border-[#E5E5DF] rounded-2xl p-6 space-y-4`}>
                      <div className="flex items-center justify-between">
                        <h3 className="text-base font-semibold text-[#0F172A]">Member Usage Breakdown (7 Days)</h3>
                        <span className="text-xs text-slate-500">Transparent spend</span>
                      </div>

                      <div className="space-y-3">
                        {members.map((m) => (
                          <div
                            key={m.id}
                            className="p-4 rounded-xl bg-[#FAFAF8] border border-[#E5E5DF] space-y-3"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-semibold text-[#0F172A] truncate">
                                    {m.full_name} {m.is_me ? '(You)' : ''}
                                  </span>
                                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                                    m.role === 'owner'
                                      ? 'bg-indigo-50 text-[#315CFF] border-indigo-200'
                                      : m.status === 'paused'
                                      ? 'bg-slate-100 text-slate-600 border-slate-300'
                                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  }`}>
                                    {m.role === 'owner' ? 'Owner' : m.status === 'paused' ? 'Paused' : 'Active'}
                                  </span>
                                </div>
                                <div className="text-xs text-slate-500 truncate mt-0.5">{m.email}</div>
                              </div>

                              {group.is_owner && m.role !== 'owner' && (
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleTogglePause(m)}
                                    disabled={busyMemberId === m.id}
                                    title={m.status === 'paused' ? 'Resume pool access' : 'Pause pool access'}
                                    className="px-2.5 py-1 rounded-lg bg-white border border-[#E5E5DF] hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer inline-flex items-center gap-1 disabled:opacity-50"
                                  >
                                    {m.status === 'paused' ? <Play size={12} /> : <Pause size={12} />}
                                    <span>{m.status === 'paused' ? 'Resume' : 'Pause'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveMember(m)}
                                    disabled={busyMemberId === m.id}
                                    title="Remove member (30-day seat cooldown)"
                                    className="p-1.5 rounded-lg bg-white border border-[#E5E5DF] hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-slate-500 cursor-pointer disabled:opacity-50"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                              )}
                            </div>

                            {/* Horizontal Zap Share Bar */}
                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="text-slate-600 tabular-nums">
                                  <strong className="text-[#0F172A]">{m.zaps_spent.toLocaleString()}</strong> Zaps ({m.zaps_pct}% of spent pool)
                                </span>
                                <div className="flex items-center gap-3 text-[11px] text-slate-500 tabular-nums">
                                  <span>{m.pdf_uploads} PDFs</span>
                                  <span>{m.writing_checks + m.writing_polishes} Writing</span>
                                  <span>{m.searches} Searches</span>
                                </div>
                              </div>
                              <div className="w-full h-1.5 bg-slate-200/80 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-[#315CFF] rounded-full transition-[width] duration-300"
                                  style={{ width: `${Math.min(100, Math.max(0, m.zaps_pct))}%` }}
                                />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Cooldown Locked Seats Notice */}
                      {seats?.locked_slots > 0 && (
                        <div className="p-3.5 rounded-xl bg-slate-50 border border-[#E5E5DF] space-y-1.5">
                          <div className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5">
                            <Lock size={13} className="text-slate-500" />
                            <span>{seats.locked_slots} seat{seats.locked_slots > 1 ? 's' : ''} in 30-day anti-rotation cooldown</span>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {(seats.locked_slot_details || []).map((slot, idx) => (
                              <span key={slot.member_id || idx} className="text-[11px] text-slate-600 bg-white px-2.5 py-0.5 rounded-md border border-[#E5E5DF] tabular-nums">
                                Unlocks {new Date(slot.slot_locked_until).toLocaleDateString()}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Owner Invite Box */}
                    {group.is_owner && (
                      <div className="lg:col-span-5 bg-white border border-[#E5E5DF] rounded-2xl p-6 space-y-5">
                        <div className="flex items-center justify-between">
                          <h3 className="text-base font-semibold text-[#0F172A]">Invite Member</h3>
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FAFAF8] border border-[#E5E5DF] text-slate-700 tabular-nums">
                            {seats?.occupied_total || 0} / {group.max_invited_members || 3} seats used
                          </span>
                        </div>

                        <p className="text-xs text-slate-600 leading-relaxed">
                          Invited members sign in with their own email and immediately share your Pro pool.
                        </p>

                        <form onSubmit={handleSendInvite} className="space-y-3">
                          <input
                            type="email"
                            value={inviteEmail}
                            onChange={(e) => setInviteEmail(e.target.value)}
                            placeholder="partner@university.edu"
                            disabled={(seats?.occupied_total || 0) >= (group.max_invited_members || 3)}
                            className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAFAF8] border border-[#E5E5DF] text-sm outline-none focus:border-[#315CFF] disabled:opacity-60"
                          />
                          <button
                            type="submit"
                            disabled={sendingInvite || (seats?.occupied_total || 0) >= (group.max_invited_members || 3)}
                            className="w-full py-2.5 px-4 rounded-xl bg-[#315CFF] hover:bg-[#2547d0] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2"
                          >
                            {sendingInvite ? <Loader2 size={15} className="animate-spin" /> : <Mail size={15} />}
                            <span>Send Invite</span>
                          </button>
                        </form>

                        {lastJoinUrl && (
                          <div className="p-3 rounded-xl bg-[#FAFAF8] border border-[#E5E5DF] space-y-2">
                            <div className="text-[11px] font-semibold text-slate-600">Latest Invite Link (expires in 7 days)</div>
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                readOnly
                                value={lastJoinUrl}
                                className="flex-1 text-xs font-mono bg-white border border-[#E5E5DF] rounded-lg px-2.5 py-1.5 text-slate-700"
                              />
                              <button
                                type="button"
                                onClick={copyJoinUrl}
                                className="px-3 py-1.5 rounded-lg bg-[#0F172A] text-white text-xs font-medium cursor-pointer inline-flex items-center gap-1"
                              >
                                {copiedJoinUrl ? <Check size={13} /> : <Copy size={13} />}
                                <span>{copiedJoinUrl ? 'Copied' : 'Copy'}</span>
                              </button>
                            </div>
                          </div>
                        )}

                        {pendingInvites.length > 0 && (
                          <div className="space-y-2 pt-2 border-t border-[#E5E5DF]">
                            <div className="text-xs font-semibold text-slate-600">Pending Invitations</div>
                            <div className="space-y-2">
                              {pendingInvites.map((inv) => (
                                <div key={inv.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#FAFAF8] border border-[#E5E5DF] text-xs">
                                  <div className="min-w-0">
                                    <div className="font-medium text-[#0F172A] truncate">{inv.invited_email}</div>
                                    <div className="text-[11px] text-slate-500">
                                      Expires {new Date(inv.expires_at).toLocaleDateString()}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleRevokeInvite(inv.id)}
                                    disabled={busyInviteId === inv.id}
                                    className="px-2.5 py-1 rounded-lg bg-white border border-[#E5E5DF] hover:bg-rose-50 hover:text-rose-700 text-[11px] font-medium text-slate-700 cursor-pointer shrink-0"
                                  >
                                    {busyInviteId === inv.id ? '...' : 'Revoke'}
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Activity Log & Shared Workspace Tabs */}
                  <div className="bg-white border border-[#E5E5DF] rounded-2xl overflow-hidden">
                    <div className="flex items-center gap-1 px-4 pt-3 border-b border-[#E5E5DF] bg-[#FAFAF8]">
                      <button
                        type="button"
                        onClick={() => setActiveTab('activity')}
                        className={`px-4 py-2.5 text-xs sm:text-sm font-medium border-b-2 transition-colors cursor-pointer inline-flex items-center gap-2 ${
                          activeTab === 'activity'
                            ? 'border-[#315CFF] text-[#0F172A]'
                            : 'border-transparent text-slate-500 hover:text-[#0F172A]'
                        }`}
                      >
                        <Clock size={14} />
                        <span>Activity &amp; Spend Log</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('workspace')}
                        className={`px-4 py-2.5 text-xs sm:text-sm font-medium border-b-2 transition-colors cursor-pointer inline-flex items-center gap-2 ${
                          activeTab === 'workspace'
                            ? 'border-[#315CFF] text-[#0F172A]'
                            : 'border-transparent text-slate-500 hover:text-[#0F172A]'
                        }`}
                      >
                        <BookOpen size={14} />
                        <span>Group Saved Papers &amp; Sessions</span>
                      </button>
                    </div>

                    {activeTab === 'activity' ? (
                      <div className="p-6">
                        {activityFeed.length === 0 ? (
                          <div className="text-center py-8 text-sm text-slate-500">
                            No shared pool activity recorded in the last 7 days yet.
                          </div>
                        ) : (
                          <div className="divide-y divide-[#E5E5DF]">
                            {activityFeed.map((ev) => (
                              <div key={ev.id} className="py-3 flex items-center justify-between gap-4 text-xs sm:text-sm">
                                <div className="min-w-0 flex items-center gap-3">
                                  <span className="w-7 h-7 rounded-lg bg-[#FAFAF8] border border-[#E5E5DF] flex items-center justify-center text-slate-600 shrink-0">
                                    {ev.action_type === 'zaps' ? (
                                      <Zap size={13} className="text-[#315CFF]" />
                                    ) : ev.action_type === 'pdf_upload' ? (
                                      <FileText size={13} />
                                    ) : ev.action_type === 'search' ? (
                                      <Search size={13} />
                                    ) : (
                                      <PenTool size={13} />
                                    )}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="text-[#0F172A] truncate">
                                      <strong>{ev.actor_name}</strong> used {ACTION_LABELS[ev.action_type] || ev.action_type}
                                      {ev.detail ? ` — ${ev.detail}` : ''}
                                    </div>
                                    <div className="text-[11px] text-slate-500">
                                      {ev.created_at ? new Date(ev.created_at).toLocaleString() : ''}
                                    </div>
                                  </div>
                                </div>
                                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FAFAF8] border border-[#E5E5DF] text-[#0F172A] tabular-nums shrink-0">
                                  {ev.action_type === 'zaps' ? `-${ev.amount} Zaps` : `${ev.amount}×`}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="p-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
                        {/* Group Saved Papers */}
                        <div className="space-y-3">
                          <h4 className="text-sm font-semibold text-[#0F172A]">Recent Group Saved Papers</h4>
                          {sharedPapers.length === 0 ? (
                            <p className="text-xs text-slate-500 py-4">No saved papers across active group members yet.</p>
                          ) : (
                            <div className="space-y-2.5">
                              {sharedPapers.map((p) => (
                                <div key={p.id} className="p-3.5 rounded-xl bg-[#FAFAF8] border border-[#E5E5DF] space-y-2">
                                  <div className="text-xs sm:text-sm font-medium text-[#0F172A] line-clamp-2">{p.title}</div>
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                                    <span>
                                      Saved by <strong>{p.saved_by_name}</strong>{p.journal ? ` • ${p.journal}` : ''}
                                    </span>
                                    <div className="flex items-center gap-2">
                                      {p.pmid && (
                                        <Link
                                          to={`/paper/${encodeURIComponent(p.pmid)}`}
                                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white border border-[#E5E5DF] hover:bg-slate-50 text-[#0F172A] font-medium"
                                        >
                                          <ExternalLink size={11} /> Open
                                        </Link>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => handleChatWithPaper(p)}
                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#315CFF] hover:bg-[#2547d0] text-white font-medium cursor-pointer"
                                      >
                                        <MessageSquare size={11} /> Chat
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Group Research Sessions */}
                        <div className="space-y-3">
                          <h4 className="text-sm font-semibold text-[#0F172A]">Recent Research Sessions</h4>
                          {sharedSessions.length === 0 ? (
                            <p className="text-xs text-slate-500 py-4">No research sessions across active group members yet.</p>
                          ) : (
                            <div className="space-y-2.5">
                              {sharedSessions.map((s) => (
                                <div key={s.id} className="p-3.5 rounded-xl bg-[#FAFAF8] border border-[#E5E5DF] space-y-1">
                                  <div className="text-xs sm:text-sm font-medium text-[#0F172A] truncate">{s.title}</div>
                                  <div className="text-[11px] text-slate-500 flex items-center justify-between">
                                    <span>By <strong>{s.owner_name}</strong> • {s.papers_count} papers</span>
                                    <span>{s.updated_at ? new Date(s.updated_at).toLocaleDateString() : ''}</span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </WorkspaceLayout>
  );
}
