import React, { useState, useEffect, useCallback } from 'react';
import {
  Building2,
  Folder,
  FileText,
  Upload,
  Plus,
  Users,
  Activity,
  Sparkles,
  BookOpen,
  MessageSquare,
  Download,
  Trash2,
  Copy,
  UserPlus,
  AlertTriangle,
  Loader2,
  X,
  HardDrive,
  Crown,
  Send,
  FileDown,
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import WorkspaceLayout from '../components/WorkspaceLayout';
import SEOHead from '../components/SEOHead';
import { supabase } from '../supabaseClient';
import { BASE_URL, fetchWithTimeout } from '../utils/api';
import { fetchLabAccess, invalidateWorkspaceCache } from '../utils/workspaceCache';

const formatBytesMB = (bytes = 0) => {
  const b = Number(bytes || 0);
  if (b >= 1024 * 1024 * 1024) return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
};

const ResearchLab = ({ user, profile, onLogout }) => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [accessInfo, setAccessInfo] = useState(null);
  const [loadingAccess, setLoadingAccess] = useState(true);
  const [joiningToken, setJoiningToken] = useState(false);

  const [labs, setLabs] = useState([]);
  const [selectedLabId, setSelectedLabId] = useState('');
  const [overview, setOverview] = useState(null);
  const [loadingOverview, setLoadingOverview] = useState(false);

  // 4 Calm Academic Tabs: library | reports | activity | members
  const [activeTab, setActiveTab] = useState('library');
  const [selectedFolder, setSelectedFolder] = useState('All');
  const [customFolders, setCustomFolders] = useState([]);

  // Create Lab Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newLabForm, setNewLabForm] = useState({ name: '', institution: '', department: '', description: '' });
  const [creatingLab, setCreatingLab] = useState(false);

  // Add Paper Modal & PDF Upload
  const [addPaperOpen, setAddPaperOpen] = useState(false);
  const [paperForm, setPaperForm] = useState({ title: '', folder_name: 'General', doi: '', url: '', summary: '' });
  const [uploadingPdf, setUploadingPdf] = useState(false);

  // Selected Item Drawer (Notes & Reader)
  const [activeItem, setActiveItem] = useState(null);
  const [noteInput, setNoteInput] = useState('');
  const [postingNote, setPostingNote] = useState(false);

  // Invite Modal / Bar
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('member');
  const [generatedInviteUrl, setGeneratedInviteUrl] = useState('');
  const [creatingInvite, setCreatingInvite] = useState(false);

  const getHeaders = useCallback(async (isMultipart = false) => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const h = {};
    if (!isMultipart) h['Content-Type'] = 'application/json';
    if (session?.access_token) h['Authorization'] = `Bearer ${session.access_token}`;
    return h;
  }, []);

  const loadMyLabs = useCallback(
    async (preferLabId = null) => {
      try {
        const headers = await getHeaders();
        const res = await fetch(`${BASE_URL}/api/research-lab/my-labs`, { headers });
        if (!res.ok) return;
        const data = await res.json();
        const list = data.labs || [];
        setLabs(list);
        if (preferLabId) {
          setSelectedLabId(preferLabId);
        } else if (list.length > 0 && !list.some((l) => l.id === selectedLabId)) {
          setSelectedLabId(list[0].id);
        }
      } catch {
        // quiet
      }
    },
    [getHeaders, selectedLabId]
  );

  const loadOverview = useCallback(
    async (labId) => {
      if (!labId) {
        setOverview(null);
        return;
      }
      setLoadingOverview(true);
      try {
        const headers = await getHeaders();
        const res = await fetchWithTimeout(`${BASE_URL}/api/research-lab/${labId}/overview`, { headers }, 45000);
        if (!res.ok) throw new Error('Could not load Research Lab workspace.');
        const data = await res.json();
        setOverview(data);
        if (activeItem) {
          const refreshed = (data.items || []).find((i) => i.id === activeItem.id);
          if (refreshed) setActiveItem(refreshed);
        }
      } catch (err) {
        toast.error(err.message || 'Failed to load lab details.');
      } finally {
        setLoadingOverview(false);
      }
    },
    [getHeaders, activeItem]
  );

  // Initial access check + handle /lab/join?token=... invite acceptance
  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    (async () => {
      setLoadingAccess(true);
      try {
        const headers = await getHeaders();
        const joinToken = searchParams.get('token');
        let joinedLabId = null;

        if (joinToken) {
          setJoiningToken(true);
          const jRes = await fetch(`${BASE_URL}/api/research-lab/join`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ token: joinToken }),
          });
          const jData = await jRes.json().catch(() => ({}));
          if (!jRes.ok) {
            toast.error(jData.detail || 'Could not accept Research Lab invitation.');
          } else {
            joinedLabId = jData.lab_id;
            invalidateWorkspaceCache('lab');
            if (jData.unlocked_pro) {
              toast.success(`Welcome to ${jData.lab_name}! Pro access is now active for your account.`);
              window.dispatchEvent(new Event('credits_updated'));
              window.dispatchEvent(new Event('scholarhub:lab-access-updated'));
            } else {
              toast.success(`Joined ${jData.lab_name}!`);
              window.dispatchEvent(new Event('scholarhub:lab-access-updated'));
            }
          }
          setSearchParams({}, { replace: true });
          setJoiningToken(false);
        }

        const acc = await fetchLabAccess(user.id, { force: Boolean(joinToken) });
        if (!cancelled && acc) {
          setAccessInfo(acc);
          if (acc.can_access) {
            await loadMyLabs(joinedLabId);
          }
        }
      } finally {
        if (!cancelled) {
          setLoadingAccess(false);
          setJoiningToken(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  useEffect(() => {
    if (selectedLabId && accessInfo?.can_access) {
      loadOverview(selectedLabId);
    }
  }, [selectedLabId, accessInfo?.can_access]);

  const handleCreateLab = async (e) => {
    e.preventDefault();
    if (!newLabForm.name.trim() || creatingLab) return;
    setCreatingLab(true);
    try {
      const headers = await getHeaders();
      const res = await fetch(`${BASE_URL}/api/research-lab/create`, {
        method: 'POST',
        headers,
        body: JSON.stringify(newLabForm),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Could not create Research Lab.');
      toast.success(`Created "${data.lab.name}"!`);
      setCreateOpen(false);
      setNewLabForm({ name: '', institution: '', department: '', description: '' });
      await loadMyLabs(data.lab.id);
    } catch (err) {
      toast.error(err.message || 'Lab creation failed.');
    } finally {
      setCreatingLab(false);
    }
  };

  const handleUploadPdf = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedLabId) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      toast.error('Please upload a PDF (.pdf) file.');
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      toast.error('PDF exceeds the 25 MB per-file limit.');
      return;
    }
    setUploadingPdf(true);
    try {
      const headers = await getHeaders(true);
      const fd = new FormData();
      fd.append('file', file);
      fd.append('folder_name', selectedFolder === 'All' ? 'General' : selectedFolder);
      fd.append('title', file.name.replace(/\.pdf$/i, ''));

      const res = await fetch(`${BASE_URL}/api/research-lab/${selectedLabId}/upload-pdf`, {
        method: 'POST',
        headers,
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Failed to upload PDF.');
      toast.success('PDF saved permanently to Research Lab cloud storage!');
      await loadOverview(selectedLabId);
    } catch (err) {
      toast.error(err.message || 'PDF upload failed.');
    } finally {
      setUploadingPdf(false);
    }
  };

  const handleAddPaper = async (e) => {
    e.preventDefault();
    if (!paperForm.title.trim() || !selectedLabId) return;
    try {
      const headers = await getHeaders();
      const res = await fetch(`${BASE_URL}/api/research-lab/${selectedLabId}/items`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          item_type: 'paper',
          folder_name: paperForm.folder_name.trim() || 'General',
          title: paperForm.title.trim(),
          summary: paperForm.summary.trim(),
          metadata: { doi: paperForm.doi.trim(), url: paperForm.url.trim() },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Failed to add paper.');
      toast.success('Paper added to shared Lab collection.');
      setAddPaperOpen(false);
      setPaperForm({ title: '', folder_name: 'General', doi: '', url: '', summary: '' });
      await loadOverview(selectedLabId);
    } catch (err) {
      toast.error(err.message || 'Failed to add paper.');
    }
  };

  const handleDownloadPdf = async (item) => {
    try {
      const headers = await getHeaders();
      const res = await fetch(`${BASE_URL}/api/research-lab/${selectedLabId}/items/${item.id}/download`, { headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.download_url) throw new Error(data.detail || 'Could not generate download link.');
      window.open(data.download_url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      toast.error(err.message || 'Download failed.');
    }
  };

  const handleDeleteItem = async (item) => {
    try {
      const headers = await getHeaders();
      const res = await fetch(`${BASE_URL}/api/research-lab/${selectedLabId}/items/${item.id}`, {
        method: 'DELETE',
        headers,
      });
      if (!res.ok) throw new Error('Could not delete item.');
      toast.success('Removed item from Lab.');
      if (activeItem?.id === item.id) setActiveItem(null);
      await loadOverview(selectedLabId);
    } catch (err) {
      toast.error(err.message || 'Failed to delete item.');
    }
  };

  const handlePostNote = async (e) => {
    e.preventDefault();
    if (!noteInput.trim() || !activeItem || postingNote) return;
    setPostingNote(true);
    try {
      const headers = await getHeaders();
      const res = await fetch(`${BASE_URL}/api/research-lab/${selectedLabId}/items/${activeItem.id}/notes`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ note: noteInput.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Could not post comment.');
      setNoteInput('');
      toast.success('Advisor/peer note added.');
      await loadOverview(selectedLabId);
    } catch (err) {
      toast.error(err.message || 'Comment failed.');
    } finally {
      setPostingNote(false);
    }
  };

  const handleExportReportDocx = async (item) => {
    try {
      const { Document, Packer, Paragraph, TextRun, HeadingLevel } = await import('docx');
      const blocks = (item.content || item.summary || '')
        .split(/\n{2,}/)
        .map((b) => b.trim())
        .filter(Boolean)
        .map(
          (b) =>
            new Paragraph({
              spacing: { after: 160, line: 280 },
              children: [new TextRun({ text: b, font: 'Georgia', size: 22 })],
            })
        );
      const doc = new Document({
        sections: [
          {
            children: [
              new Paragraph({
                heading: HeadingLevel.HEADING_1,
                spacing: { after: 200 },
                children: [new TextRun({ text: item.title || 'Shared Lab Report', bold: true, font: 'Georgia', size: 28 })],
              }),
              ...blocks,
            ],
          },
        ],
      });
      const blob = await Packer.toBlob(doc);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(item.title || 'Lab_Report').replace(/[^a-z0-9]/gi, '_').slice(0, 40)}.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast.success('Exported to Word (.docx)!');
    } catch {
      toast.error('Word export failed.');
    }
  };

  const handleOpenInAgent = (item) => {
    const paperObj = {
      id: item.id,
      pmid: item.metadata?.doi || item.id,
      title: item.title,
      journal: item.metadata?.journal || 'Research Lab Source',
      year: item.metadata?.year || '',
      doi: item.metadata?.doi || '',
      url: item.metadata?.url || '',
      abstract: (item.content || item.summary || '').slice(0, 2000),
      source: item.item_type === 'pdf' ? 'lab_pdf' : 'lab_paper',
    };
    try {
      sessionStorage.removeItem('auditor_messages');
      sessionStorage.removeItem('auditor_sessionId');
      sessionStorage.removeItem('auditor_autoTrigger');
      sessionStorage.setItem('auditor_activePapers', JSON.stringify([paperObj]));
      sessionStorage.setItem('auditor_activeWorkflow', 'chat');
    } catch {}
    navigate('/auditor');
  };

  const handleCreateInvite = async (e) => {
    e.preventDefault();
    if (!selectedLabId || creatingInvite) return;
    setCreatingInvite(true);
    try {
      const headers = await getHeaders();
      const res = await fetch(`${BASE_URL}/api/research-lab/${selectedLabId}/invite`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ email: inviteEmail.trim(), role: inviteRole }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Could not generate invite.');
      setGeneratedInviteUrl(data.invite_url);
      if (data.email_sent) {
        toast.success(`Invitation emailed to ${inviteEmail.trim()}!`);
      } else {
        toast.success('Expiring 7-day invite link ready to copy!');
      }
      setInviteEmail('');
    } catch (err) {
      toast.error(err.message || 'Invite failed.');
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleRemoveMember = async (targetUserId) => {
    try {
      const headers = await getHeaders();
      const res = await fetch(`${BASE_URL}/api/research-lab/${selectedLabId}/members/${targetUserId}`, {
        method: 'DELETE',
        headers,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Could not remove member.');
      toast.success(targetUserId === user.id ? 'You left the Research Lab.' : 'Member removed.');
      window.dispatchEvent(new Event('credits_updated'));
      await loadMyLabs();
      if (targetUserId !== user.id) await loadOverview(selectedLabId);
    } catch (err) {
      toast.error(err.message || 'Action failed.');
    }
  };

  if (loadingAccess || joiningToken) {
    return (
      <WorkspaceLayout user={user} profile={profile} onLogout={onLogout}>
        <div className="py-24 flex flex-col items-center justify-center gap-3 text-slate-600">
          <Loader2 size={28} className="animate-spin text-[#315CFF]" />
          <p className="text-xs font-bold">
            {joiningToken ? 'Joining Research Lab...' : 'Loading Research Lab...'}
          </p>
        </div>
      </WorkspaceLayout>
    );
  }

  // Safe Preview Gate when RESEARCH_LAB_PUBLIC_ENABLED=false and user isn't admin or invited member
  if (!accessInfo?.can_access) {
    return (
      <WorkspaceLayout user={user} profile={profile} onLogout={onLogout}>
        <div className="max-w-xl mx-auto py-16 px-4 text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-indigo-50 border border-indigo-100 text-[#315CFF] flex items-center justify-center mx-auto">
            <Building2 size={26} />
          </div>
          <div className="space-y-2">
            <span className="inline-block px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-[11px] font-extrabold uppercase tracking-wider">
              Preview Rollout · Coming Soon
            </span>
            <h1 className="text-2xl sm:text-3xl font-black text-[#171717]">Research Lab</h1>
            <p className="text-sm text-slate-600 leading-relaxed font-medium">
              Shared folders, 25 MB cloud PDF storage, advisor feedback on papers &amp; reports, and university lab Pro seats are currently in closed faculty testing.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="px-5 py-2.5 bg-[#315CFF] hover:bg-[#2547d0] text-white text-xs font-bold rounded-xl cursor-pointer"
            >
              Back to Home
            </button>
          </div>
        </div>
      </WorkspaceLayout>
    );
  }

  const activeLab = overview?.lab || labs.find((l) => l.id === selectedLabId) || null;
  const allFolders = Array.from(new Set([...(overview?.folders || ['General']), ...customFolders]));
  const items = overview?.items || [];
  const libraryItems = items.filter((i) => i.item_type === 'paper' || i.item_type === 'pdf');
  const reportItems = items.filter((i) => i.item_type === 'report' || i.item_type === 'draft');
  const filteredLibraryItems =
    selectedFolder === 'All' ? libraryItems : libraryItems.filter((i) => (i.folder_name || 'General') === selectedFolder);

  return (
    <WorkspaceLayout user={user} profile={profile} onLogout={onLogout}>
      <SEOHead title="Research Lab | ScholarHub AI" canonicalPath="/lab" />

      <div className="max-w-6xl mx-auto pb-24 space-y-6">
        {/* Top Lab Switcher & Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-100 text-[10px] font-extrabold uppercase tracking-wider text-[#315CFF]">
                <Building2 size={11} />
                Research Lab
              </span>
              {activeLab?.grants_pro && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-extrabold text-emerald-700">
                  <Crown size={11} />
                  {activeLab.plan_tier === 'partner_pro' ? 'Partner Pro Lab' : 'Paid Lab Pro'}
                </span>
              )}
              {activeLab && !activeLab.grants_pro && (
                <span className="px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-600">
                  Free Study Group (3 seats · 50 MB · Personal tiers apply)
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-[#171717] tracking-tight">
              {activeLab ? activeLab.name : 'Your Research Labs'}
            </h1>
            {activeLab?.institution && (
              <p className="text-xs font-semibold text-slate-500">
                {activeLab.institution}{activeLab.department ? ` · ${activeLab.department}` : ''}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {labs.length > 1 && (
              <select
                value={selectedLabId}
                onChange={(e) => setSelectedLabId(e.target.value)}
                className="px-3 py-2 bg-white border border-[#E5E5DF] rounded-xl text-xs font-bold text-[#171717] outline-none"
              >
                {labs.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="px-3.5 py-2 bg-[#171717] hover:bg-slate-800 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus size={14} />
              <span>New Lab / Study Group</span>
            </button>
          </div>
        </div>

        {/* Calm 7-Day Expiry Notice Banner */}
        {activeLab?.expiring_soon && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-amber-900">
              <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong className="font-extrabold">
                  Lab Pro access expires in {activeLab.days_until_expiry} day{activeLab.days_until_expiry === 1 ? '' : 's'}.
                </strong>{' '}
                Renew your Lab plan or ask ScholarHub Admin to extend your semester Partner Lab so everyone keeps Pro access uninterrupted. Personal saved papers &amp; sessions always stay safe.
              </div>
            </div>
          </div>
        )}

        {/* Empty State if user has no labs yet */}
        {labs.length === 0 ? (
          <div className="bg-white border border-[#E5E5DF] rounded-3xl p-8 sm:p-12 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#315CFF] flex items-center justify-center mx-auto">
              <Building2 size={24} />
            </div>
            <h2 className="text-lg font-black text-[#171717]">Create Your First Research Lab</h2>
            <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
              Start a free 3-seat study group for sharing papers &amp; PDFs (up to 50 MB), or apply for a verified Faculty Partner Pro Lab to unlock Pro Research Agent &amp; Writing Studio for your thesis team.
            </p>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="px-5 py-2.5 bg-[#315CFF] hover:bg-[#2547d0] text-white rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
            >
              <Plus size={14} />
              <span>Create Research Lab</span>
            </button>
          </div>
        ) : (
          <>
            {/* 4 Clean Tabs */}
            <div data-tour="lab-tabs" className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-[#E5E5DF]">
              {[
                { id: 'library', label: 'Shared Library & PDFs', icon: BookOpen, count: libraryItems.length },
                { id: 'reports', label: 'Shared Reports & Drafts', icon: Sparkles, count: reportItems.length },
                { id: 'activity', label: 'Activity Feed', icon: Activity, count: null },
                { id: 'members', label: 'Members & Plan', icon: Users, count: activeLab?.active_members },
              ].map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`px-4 py-2.5 rounded-t-xl text-xs font-bold inline-flex items-center gap-2 shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#315CFF] text-white'
                        : 'text-slate-600 hover:bg-white hover:text-[#171717]'
                    }`}
                  >
                    <Icon size={14} />
                    <span>{t.label}</span>
                    {t.count !== null && t.count !== undefined && (
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                          active ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-700'
                        }`}
                      >
                        {t.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {loadingOverview && !overview ? (
              <div className="py-16 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                <Loader2 size={16} className="animate-spin text-[#315CFF]" />
                <span>Syncing Lab items...</span>
              </div>
            ) : (
              <>
                {/* ─── TAB 1: SHARED LIBRARY & PDFs ─── */}
                {activeTab === 'library' && (
                  <div data-tour="lab-library" className="grid grid-cols-1 lg:grid-cols-4 gap-5 items-start">
                    {/* Folders Column */}
                    <div className="bg-white border border-[#E5E5DF] rounded-2xl p-4 space-y-2">
                      <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                        <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                          Folders
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const name = window.prompt('New folder / thesis chapter name:');
                            if (name && name.trim()) {
                              const clean = name.trim().slice(0, 60);
                              setCustomFolders((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
                              setSelectedFolder(clean);
                            }
                          }}
                          className="text-[11px] font-bold text-[#315CFF] hover:underline cursor-pointer"
                        >
                          + Folder
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedFolder('All')}
                        className={`w-full text-left px-3 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                          selectedFolder === 'All' ? 'bg-blue-50 text-[#315CFF]' : 'text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        All Items ({libraryItems.length})
                      </button>
                      {allFolders.map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setSelectedFolder(f)}
                          className={`w-full text-left px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer ${
                            selectedFolder === f ? 'bg-blue-50 text-[#315CFF]' : 'text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <Folder size={13} className="shrink-0" />
                          <span className="truncate">{f}</span>
                        </button>
                      ))}
                    </div>

                    {/* Items List + Actions */}
                    <div className="lg:col-span-3 space-y-4">
                      <div className="bg-white border border-[#E5E5DF] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                        <span className="text-xs font-bold text-slate-600">
                          Persistent Cloud PDFs (up to 25 MB) &amp; Shared Papers
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="px-3.5 py-2 rounded-xl bg-[#315CFF] hover:bg-[#2547d0] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                            {uploadingPdf ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
                            <span>{uploadingPdf ? 'Uploading PDF...' : 'Upload PDF (25 MB)'}</span>
                            <input type="file" accept=".pdf" onChange={handleUploadPdf} disabled={uploadingPdf} className="hidden" />
                          </label>
                          <button
                            type="button"
                            onClick={() => setAddPaperOpen(true)}
                            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Plus size={13} />
                            <span>Add Paper</span>
                          </button>
                        </div>
                      </div>

                      {filteredLibraryItems.length === 0 ? (
                        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-8 text-center text-xs text-slate-500">
                          No PDFs or papers in <strong>{selectedFolder}</strong> yet. Upload a PDF or add a paper above.
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {filteredLibraryItems.map((item) => (
                            <div
                              key={item.id}
                              onClick={() => setActiveItem(item)}
                              className="bg-white border border-[#E5E5DF] hover:border-blue-300 rounded-2xl p-4 flex items-start justify-between gap-3 cursor-pointer transition-colors"
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                                      item.item_type === 'pdf'
                                        ? 'bg-cyan-50 text-cyan-700 border border-cyan-200'
                                        : 'bg-blue-50 text-[#315CFF] border border-blue-200'
                                    }`}
                                  >
                                    {item.item_type === 'pdf' ? 'Cloud PDF' : 'Paper'}
                                  </span>
                                  <span className="text-[10px] font-bold text-slate-400">
                                    {item.folder_name || 'General'} · by {item.added_by_name || 'Member'}
                                  </span>
                                </div>
                                <h3 className="text-sm font-extrabold text-[#171717] leading-snug">{item.title}</h3>
                                {item.summary && <p className="text-xs text-slate-500 line-clamp-2">{item.summary}</p>}
                              </div>

                              <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 bg-slate-100 px-2 py-1 rounded-lg">
                                  <MessageSquare size={12} /> {item.note_count || 0}
                                </span>
                                {item.item_type === 'pdf' && (
                                  <button
                                    type="button"
                                    onClick={() => handleDownloadPdf(item)}
                                    title="Download PDF"
                                    className="p-2 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-600 hover:text-[#315CFF] cursor-pointer"
                                  >
                                    <Download size={14} />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleOpenInAgent(item)}
                                  title="Open in Research Agent"
                                  className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold cursor-pointer"
                                >
                                  Open in Agent
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* ─── TAB 2: SHARED REPORTS & DRAFTS ─── */}
                {activeTab === 'reports' && (
                  <div className="space-y-3">
                    {reportItems.length === 0 ? (
                      <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center space-y-2">
                        <p className="text-sm font-bold text-slate-700">No shared reports or drafts yet</p>
                        <p className="text-xs text-slate-500 max-w-md mx-auto">
                          Run a review in <strong>Research Agent</strong> or polish a section in <strong>Writing Studio</strong>, then click <strong>Share to Lab</strong> in one click.
                        </p>
                      </div>
                    ) : (
                      reportItems.map((item) => (
                        <div
                          key={item.id}
                          onClick={() => setActiveItem(item)}
                          className="bg-white border border-[#E5E5DF] hover:border-blue-300 rounded-2xl p-4 sm:p-5 flex items-start justify-between gap-4 cursor-pointer"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                                {item.item_type === 'report' ? 'Research Agent Report' : 'Writing Studio Draft'}
                              </span>
                              <span className="text-[11px] text-slate-400 font-semibold">
                                {item.folder_name || 'General'} · by {item.added_by_name}
                              </span>
                            </div>
                            <h3 className="text-sm font-extrabold text-[#171717]">{item.title}</h3>
                            <p className="text-xs text-slate-500 line-clamp-2">{item.summary}</p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg">
                              <MessageSquare size={12} /> {item.note_count || 0} notes
                            </span>
                            <button
                              type="button"
                              onClick={() => handleExportReportDocx(item)}
                              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <FileDown size={13} /> Word
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* ─── TAB 3: ACTIVITY FEED ─── */}
                {activeTab === 'activity' && (
                  <div className="bg-white border border-[#E5E5DF] rounded-2xl divide-y divide-slate-100">
                    {(overview?.activity || []).length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-500">No recent team activity recorded yet.</div>
                    ) : (
                      (overview?.activity || []).map((ev) => (
                        <div key={ev.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                          <div>
                            <strong className="text-[#171717]">{ev.actor_name || 'Member'}</strong>{' '}
                            <span className="text-slate-600">{ev.action}</span>
                            {ev.detail && <span className="text-slate-500"> — &ldquo;{ev.detail}&rdquo;</span>}
                          </div>
                          <span className="text-[11px] text-slate-400 shrink-0">
                            {new Date(ev.created_at).toLocaleDateString()}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* ─── TAB 4: MEMBERS & PLAN ─── */}
                {activeTab === 'members' && activeLab && (
                  <div data-tour="lab-members" className="space-y-5">
                    {/* Seat & Cloud Storage Meters */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="bg-white border border-[#E5E5DF] rounded-2xl p-5 space-y-2.5">
                        <div className="flex items-center justify-between text-xs font-extrabold">
                          <span className="flex items-center gap-1.5 text-[#171717]">
                            <Users size={15} className="text-[#315CFF]" />
                            Lab Seats Used
                          </span>
                          <span>
                            {activeLab.active_members} / {activeLab.seat_limit} seats
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full bg-[#315CFF] rounded-full"
                            style={{ width: `${Math.min(100, (activeLab.active_members / Math.max(1, activeLab.seat_limit)) * 100)}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {activeLab.grants_pro
                            ? `Active members receive their own isolated Pro quotas.${activeLab.days_until_expiry ? ` Expires in ${activeLab.days_until_expiry} days.` : ''}`
                            : 'Free Study Groups share papers & PDFs without unlocking Pro AI quotas.'}
                        </p>
                      </div>

                      <div className="bg-white border border-[#E5E5DF] rounded-2xl p-5 space-y-2.5">
                        <div className="flex items-center justify-between text-xs font-extrabold">
                          <span className="flex items-center gap-1.5 text-[#171717]">
                            <HardDrive size={15} className="text-emerald-600" />
                            Persistent Cloud PDF Storage
                          </span>
                          <span>
                            {formatBytesMB(activeLab.storage_used_bytes)} / {formatBytesMB(activeLab.storage_limit_bytes)}
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full bg-emerald-500 rounded-full"
                            style={{ width: `${Math.min(100, (activeLab.storage_used_bytes / Math.max(1, activeLab.storage_limit_bytes)) * 100)}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-slate-500">
                          Stored permanently in encrypted cloud storage (survives all server restarts).
                        </p>
                      </div>
                    </div>

                    {/* Invite Form (Lead / PI only) */}
                    {activeLab.my_role === 'lead' && (
                      <div className="bg-white border border-[#E5E5DF] rounded-2xl p-5 space-y-3">
                        <h3 className="text-sm font-extrabold text-[#171717] flex items-center gap-2">
                          <UserPlus size={16} className="text-[#315CFF]" />
                          Invite Students or Co-Advisors
                        </h3>
                        <form onSubmit={handleCreateInvite} className="flex flex-col sm:flex-row gap-2.5">
                          <input
                            type="email"
                            value={inviteEmail}
                            onChange={(e) => setInviteEmail(e.target.value)}
                            placeholder="Optional email to send invite (or leave blank for shareable link)"
                            className="flex-1 px-3.5 py-2 bg-[#FAFAF8] border border-slate-200 rounded-xl text-xs font-medium outline-none focus:border-[#315CFF]"
                          />
                          <select
                            value={inviteRole}
                            onChange={(e) => setInviteRole(e.target.value)}
                            className="px-3 py-2 bg-[#FAFAF8] border border-slate-200 rounded-xl text-xs font-bold outline-none"
                          >
                            <option value="member">Member (Student / Researcher)</option>
                            <option value="lead">Lab Lead / Co-PI</option>
                          </select>
                          <button
                            type="submit"
                            disabled={creatingInvite}
                            className="px-4 py-2 bg-[#315CFF] hover:bg-[#2547d0] text-white rounded-xl text-xs font-bold cursor-pointer shrink-0"
                          >
                            {creatingInvite ? 'Generating...' : 'Generate Invite Link'}
                          </button>
                        </form>

                        {generatedInviteUrl && (
                          <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl flex items-center justify-between gap-2 text-xs">
                            <span className="truncate font-mono text-[11px] text-slate-800">{generatedInviteUrl}</span>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(generatedInviteUrl);
                                toast.success('Invite link copied!');
                              }}
                              className="px-2.5 py-1 bg-white border border-blue-200 rounded-lg text-[11px] font-bold text-[#315CFF] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                            >
                              <Copy size={12} /> Copy
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Member Roster */}
                    <div className="bg-white border border-[#E5E5DF] rounded-2xl divide-y divide-slate-100">
                      {(overview?.members || []).map((m) => (
                        <div key={m.user_id} className="p-4 flex items-center justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-extrabold text-[#171717]">{m.full_name}</span>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                  m.role === 'lead' ? 'bg-indigo-50 text-indigo-700' : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {m.role === 'lead' ? 'Lab Lead / PI' : 'Member'}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500">
                              {m.email}{m.academic_field ? ` · ${m.academic_field}` : ''}
                            </p>
                          </div>

                          {(activeLab.my_role === 'lead' || m.user_id === user.id) && (
                            <button
                              type="button"
                              onClick={() => handleRemoveMember(m.user_id)}
                              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-red-50 text-slate-600 hover:text-red-600 text-[11px] font-bold cursor-pointer"
                            >
                              {m.user_id === user.id ? 'Leave Lab' : 'Remove'}
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>

      {/* Item Reader + Advisor/Peer Notes Modal Drawer */}
      {activeItem && (
        <div className="fixed inset-0 z-[10005] bg-slate-900/60 backdrop-blur-xs flex justify-end" onClick={() => setActiveItem(null)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white h-full shadow-2xl flex flex-col overflow-hidden text-[#171717]"
          >
            <div className="p-5 border-b border-slate-100 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <span className="text-[10px] font-black uppercase text-[#315CFF] tracking-wider">
                  {activeItem.folder_name} · {activeItem.item_type}
                </span>
                <h3 className="text-base font-black text-[#171717] leading-snug mt-0.5">{activeItem.title}</h3>
              </div>
              <button type="button" onClick={() => setActiveItem(null)} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {(activeItem.content || activeItem.summary) && (
                <div className="p-4 rounded-2xl bg-[#FAFAF8] border border-[#E5E5DF] text-xs text-slate-700 leading-relaxed whitespace-pre-wrap max-h-64 overflow-y-auto">
                  {activeItem.content || activeItem.summary}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {activeItem.item_type === 'pdf' && (
                  <button
                    type="button"
                    onClick={() => handleDownloadPdf(activeItem)}
                    className="px-3.5 py-2 rounded-xl bg-[#315CFF] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download size={13} /> Download PDF
                  </button>
                )}
                {(activeItem.item_type === 'report' || activeItem.item_type === 'draft') && (
                  <button
                    type="button"
                    onClick={() => handleExportReportDocx(activeItem)}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileDown size={13} /> Export Word
                  </button>
                )}
                {(activeItem.item_type === 'paper' || activeItem.item_type === 'pdf') && (
                  <button
                    type="button"
                    onClick={() => handleOpenInAgent(activeItem)}
                    className="px-3.5 py-2 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-bold cursor-pointer"
                  >
                    Open in Research Agent
                  </button>
                )}
                {(activeLab?.my_role === 'lead' || activeItem.added_by === user.id) && (
                  <button
                    type="button"
                    onClick={() => handleDeleteItem(activeItem)}
                    className="px-3 py-2 rounded-xl bg-red-50 text-red-600 text-xs font-bold inline-flex items-center gap-1 ml-auto cursor-pointer"
                  >
                    <Trash2 size={13} /> Delete
                  </button>
                )}
              </div>

              {/* Advisor & Peer Notes Thread */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-500">
                  Advisor &amp; Peer Notes ({activeItem.notes?.length || 0})
                </h4>
                <div className="space-y-2">
                  {(activeItem.notes || []).length === 0 ? (
                    <p className="text-xs text-slate-400">No notes yet. Leave feedback for your team below.</p>
                  ) : (
                    (activeItem.notes || []).map((n) => (
                      <div key={n.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                        <div className="flex items-center justify-between text-[10px] font-bold">
                          <span className="text-[#171717]">
                            {n.author_name}{' '}
                            {n.author_role === 'lead' && (
                              <span className="text-[#315CFF] ml-1">(Lead / Advisor)</span>
                            )}
                          </span>
                          <span className="text-slate-400">{new Date(n.created_at).toLocaleDateString()}</span>
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed">{n.note}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            <form onSubmit={handlePostNote} className="p-4 border-t border-slate-100 flex items-center gap-2 bg-[#FAFAF8]">
              <input
                type="text"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="Write an advisor note or peer comment..."
                className="flex-1 px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs outline-none focus:border-[#315CFF]"
              />
              <button
                type="submit"
                disabled={postingNote || !noteInput.trim()}
                className="p-2.5 rounded-xl bg-[#315CFF] hover:bg-[#2547d0] disabled:opacity-50 text-white cursor-pointer"
              >
                <Send size={15} />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Create Lab Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-[10010] bg-slate-900/60 flex items-center justify-center p-4" onClick={() => setCreateOpen(false)}>
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateLab}
            className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-[#171717]">Create Research Lab / Study Group</h3>
              <button type="button" onClick={() => setCreateOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X size={16} />
              </button>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Starts as a Free Study Group (up to 3 members, 50 MB cloud storage). Paid or Partner Pro Labs can be activated by ScholarHub Admin.
            </p>
            <input
              type="text"
              required
              value={newLabForm.name}
              onChange={(e) => setNewLabForm({ ...newLabForm, name: e.target.value })}
              placeholder="Lab or Thesis Group Name (e.g., Urban Climate Lab)"
              className="w-full px-3.5 py-2.5 bg-[#FAFAF8] border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:border-[#315CFF]"
            />
            <input
              type="text"
              value={newLabForm.institution}
              onChange={(e) => setNewLabForm({ ...newLabForm, institution: e.target.value })}
              placeholder="University / Institution (optional)"
              className="w-full px-3.5 py-2.5 bg-[#FAFAF8] border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:border-[#315CFF]"
            />
            <input
              type="text"
              value={newLabForm.department}
              onChange={(e) => setNewLabForm({ ...newLabForm, department: e.target.value })}
              placeholder="Department (optional)"
              className="w-full px-3.5 py-2.5 bg-[#FAFAF8] border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:border-[#315CFF]"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 rounded-xl bg-slate-100 text-xs font-bold">
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingLab || !newLabForm.name.trim()}
                className="px-4 py-2 rounded-xl bg-[#315CFF] text-white text-xs font-bold cursor-pointer"
              >
                {creatingLab ? 'Creating...' : 'Create Lab'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Paper Modal */}
      {addPaperOpen && (
        <div className="fixed inset-0 z-[10010] bg-slate-900/60 flex items-center justify-center p-4" onClick={() => setAddPaperOpen(false)}>
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleAddPaper}
            className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-[#171717]">Add Paper to Shared Collection</h3>
              <button type="button" onClick={() => setAddPaperOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X size={16} />
              </button>
            </div>
            <input
              type="text"
              required
              value={paperForm.title}
              onChange={(e) => setPaperForm({ ...paperForm, title: e.target.value })}
              placeholder="Paper title"
              className="w-full px-3.5 py-2.5 bg-[#FAFAF8] border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:border-[#315CFF]"
            />
            <input
              type="text"
              value={paperForm.folder_name}
              onChange={(e) => setPaperForm({ ...paperForm, folder_name: e.target.value })}
              placeholder="Folder (e.g., Chapter 2)"
              className="w-full px-3.5 py-2.5 bg-[#FAFAF8] border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:border-[#315CFF]"
            />
            <input
              type="text"
              value={paperForm.doi}
              onChange={(e) => setPaperForm({ ...paperForm, doi: e.target.value })}
              placeholder="DOI (optional)"
              className="w-full px-3.5 py-2.5 bg-[#FAFAF8] border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:border-[#315CFF]"
            />
            <textarea
              rows={3}
              value={paperForm.summary}
              onChange={(e) => setPaperForm({ ...paperForm, summary: e.target.value })}
              placeholder="Key takeaway or why this matters for the lab..."
              className="w-full px-3.5 py-2.5 bg-[#FAFAF8] border border-slate-200 rounded-xl text-xs font-medium outline-none focus:border-[#315CFF]"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAddPaperOpen(false)} className="px-4 py-2 rounded-xl bg-slate-100 text-xs font-bold">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#315CFF] text-white text-xs font-bold cursor-pointer">
                Add to Lab
              </button>
            </div>
          </form>
        </div>
      )}
    </WorkspaceLayout>
  );
};

export default ResearchLab;
