import { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Dna, Sparkles, Award, BookOpen, Layers, Users, ExternalLink,
  GraduationCap, Compass, Share2, Download, Search,
  ArrowUpRight, Activity, Copy, X, Clock, Check, QrCode, Eye, EyeOff
} from 'lucide-react';
import WorkspaceLayout from '../components/WorkspaceLayout';
import { supabase } from '../supabaseClient';
import { toast } from 'sonner';
import { BASE_URL } from '../utils/api';
import { buildShareUrl } from '../utils/shareUtils';
import { resolveEffectiveTier } from '../utils/workspaceCache';
import { ProfessorOutreachModal } from '../components/dna/ProfessorOutreachModal';

const COLOR_PALETTE = [
  { color: 'bg-indigo-600', text: 'text-indigo-600' },
  { color: 'bg-blue-600', text: 'text-blue-600' },
  { color: 'bg-violet-600', text: 'text-violet-600' },
  { color: 'bg-emerald-600', text: 'text-emerald-600' },
  { color: 'bg-amber-600', text: 'text-amber-600' }
];

export default function ResearchDNAPage({ user, profile, onLogout }) {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [userProfile, setUserProfile] = useState(null);
  const [bookmarks, setBookmarks] = useState([]);
  const [auditCount, setAuditCount] = useState(0);
  const [userInterests, setUserInterests] = useState({ disciplines: [], keywords: [] });

  // Advisor finder & AI outreach modal state
  const [advisorQueryInput, setAdvisorQueryInput] = useState('');
  const [liveFaculty, setLiveFaculty] = useState([]);
  const [facultyLoading, setFacultyLoading] = useState(false);
  const [facultyPage, setFacultyPage] = useState(1);
  const facultyPerPage = 4;

  const [selectedProfessorForOutreach, setSelectedProfessorForOutreach] = useState(null);
  const [isOutreachModalOpen, setIsOutreachModalOpen] = useState(false);

  // Share Modal state
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [creatingShare, setCreatingShare] = useState(false);
  const [showAuthorName, setShowAuthorName] = useState(false);
  const [shareToken, setShareToken] = useState('');
  const [shareExpiresAt, setShareExpiresAt] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadResearchData() {
      let currentUserId = user?.id;
      const { data: { session } } = await supabase.auth.getSession();
      if (!currentUserId) currentUserId = session?.user?.id;
      const accessToken = session?.access_token || null;

      if (!currentUserId) {
        if (active) setLoading(false);
        return;
      }

      try {
        if (active) setLoading(true);
        const [profRes, bmRes, auditHead, intRes] = await Promise.all([
          supabase
            .from('profiles')
            .select('full_name, academic_field, academic_status, user_tier')
            .eq('id', currentUserId)
            .maybeSingle(),
          supabase
            .from('bookmarks')
            .select('id, title, authors, journal, year, doi, pmid, category, full_metadata, created_at')
            .eq('user_id', currentUserId)
            .order('created_at', { ascending: false }),
          supabase
            .from('audit_history')
            .select('id', { count: 'exact', head: true })
            .eq('user_id', currentUserId),
          accessToken
            ? fetch(`${BASE_URL}/api/intelligence/user-interests`, {
                headers: { Authorization: `Bearer ${accessToken}` }
              }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
            : Promise.resolve(null),
        ]);

        if (!active) return;
        if (profRes?.data) setUserProfile(profRes.data);
        else if (profile) setUserProfile(profile);

        if (Array.isArray(bmRes?.data)) setBookmarks(bmRes.data);
        if (typeof auditHead?.count === 'number') setAuditCount(auditHead.count);
        if (intRes?.interests) {
          setUserInterests({
            disciplines: intRes.interests.disciplines || [],
            keywords: intRes.interests.keywords || []
          });
        }
      } catch (err) {
        console.error('Error loading Research Interests:', err);
      } finally {
        if (active) setLoading(false);
      }
    }

    loadResearchData();
    return () => { active = false; };
  }, [user?.id, profile]);

  const academicField = userProfile?.academic_field || profile?.academic_field || 'Academic Research';
  const userTier = resolveEffectiveTier({
    profile: userProfile ? { ...profile, ...userProfile } : profile,
    user,
  }).effectiveTier.toUpperCase();
  const userName = userProfile?.full_name || user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Researcher';

  // ─── 1. REAL QUARTILE BREAKDOWN (Q1–Q4 from saved paper metadata) ───
  const quartileStats = useMemo(() => {
    const counts = { Q1: 0, Q2: 0, Q3: 0, Q4: 0 };
    bookmarks.forEach((b) => {
      const meta = b.full_metadata || {};
      const q = String(meta.quartile || meta.sjr_quartile || '').toUpperCase().trim();
      if (Object.prototype.hasOwnProperty.call(counts, q)) {
        counts[q] += 1;
      }
    });
    return counts;
  }, [bookmarks]);

  // ─── 2. REAL TOPIC / KEYWORD FOCUS VECTORS (Never fall back to journal names!) ───
  const focusTopics = useMemo(() => {
    const counts = {};
    const addTopic = (raw, weight = 1) => {
      const clean = String(raw || '').trim();
      if (!clean || clean.length < 2) return;
      const lower = clean.toLowerCase();
      if (['general', 'dataset', 'opportunity', 'article', 'preprint', 'peer reviewed'].includes(lower)) return;
      counts[clean] = (counts[clean] || 0) + weight;
    };

    if (academicField && academicField !== 'Academic Research' && academicField !== 'Not Specified') {
      addTopic(academicField, 3);
    }
    (userInterests.disciplines || []).forEach((d) => addTopic(d, 2));
    (userInterests.keywords || []).forEach((k) => addTopic(k, 2));

    bookmarks.forEach((b) => {
      const meta = b.full_metadata || {};
      const candList = [
        ...(Array.isArray(meta.topics) ? meta.topics : []),
        ...(Array.isArray(meta.keywords) ? meta.keywords : []),
        ...(Array.isArray(meta.tags) ? meta.tags : []),
        ...(Array.isArray(meta.concepts) ? meta.concepts : []),
        ...(Array.isArray(meta.mesh_terms) ? meta.mesh_terms : []),
      ];
      candList.forEach((t) => {
        const label = typeof t === 'object' ? (t.display_name || t.name || '') : t;
        addTopic(label, 1);
      });
      if (b.category && b.category !== 'general' && b.category !== 'dataset' && b.category !== 'opportunity') {
        addTopic(b.category, 1);
      }
    });

    const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const totalWeight = entries.reduce((sum, [, w]) => sum + w, 0) || 1;
    return entries.map(([name, count], idx) => ({
      name,
      count,
      percentage: Math.round((count / totalWeight) * 100),
      color: COLOR_PALETTE[idx % COLOR_PALETTE.length].color,
    }));
  }, [academicField, userInterests, bookmarks]);

  const topTopicNames = useMemo(() => focusTopics.map((t) => t.name), [focusTopics]);

  // ─── 3. LIVE OPENALEX SUPERVISOR SEARCH (Across all fields & abbreviations) ───
  const fetchLiveFaculty = useCallback(async (customQuery = '') => {
    const fallbackKw = (userInterests.keywords || [])[0] || (userInterests.disciplines || [])[0] || '';
    const effectiveQuery = (customQuery || (academicField !== 'Academic Research' && academicField !== 'Not Specified' ? academicField : fallbackKw)).trim();
    if (!effectiveQuery) {
      setLiveFaculty([]);
      return;
    }

    setFacultyLoading(true);
    setFacultyPage(1);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) {
        setLiveFaculty([]);
        return;
      }

      const res = await fetch(`${BASE_URL}/api/intelligence/supervisors/search`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ query: effectiveQuery, limit: 12 })
      });
      if (res.ok) {
        const data = await res.json();
        const mapped = (data.supervisors || []).map((s) => ({
          id: s.id,
          name: s.name,
          title: s.is_active ? 'Active Principal Investigator' : 'Research Investigator',
          institution: s.institution || 'Research Institution',
          country: s.country || null,
          orcid: s.orcid || null,
          hIndex: typeof s.h_index === 'number' ? s.h_index : null,
          worksCount: typeof s.works_count === 'number' ? s.works_count : null,
          citations: typeof s.citations === 'number' ? s.citations : null,
          topics: Array.isArray(s.topics) ? s.topics.slice(0, 3) : [],
          focus: Array.isArray(s.topics) && s.topics.length > 0 ? s.topics.join(', ') : effectiveQuery,
          scholarUrl: s.orcid_url || s.openalex_url || `https://openalex.org/authors`,
          openalexUrl: s.openalex_url,
        }));
        setLiveFaculty(mapped);
      } else {
        setLiveFaculty([]);
      }
    } catch (err) {
      console.error('Failed to fetch live advisors:', err);
      setLiveFaculty([]);
    } finally {
      setFacultyLoading(false);
    }
  }, [academicField, userInterests]);

  useEffect(() => {
    let active = true;
    if (!loading) {
      Promise.resolve().then(() => {
        if (active) fetchLiveFaculty();
      });
    }
    return () => { active = false; };
  }, [loading, fetchLiveFaculty]);

  const handleAdvisorSearchSubmit = (e) => {
    e.preventDefault();
    fetchLiveFaculty(advisorQueryInput);
  };

  // ─── 4. ZERO-PII SHARE PROFILE VIA BACKEND (/api/public/dna) ───
  const publishOrRefreshShareLink = async (nextShowName = showAuthorName) => {
    setCreatingShare(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        toast.error('Please sign in to generate a public Research Interests link.');
        return;
      }

      const res = await fetch(`${BASE_URL}/api/public/dna`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`
        },
        body: JSON.stringify({
          user_name: userName,
          academic_field: academicField,
          show_author_name: nextShowName,
          topics: topTopicNames,
          faculty: liveFaculty.slice(0, 8),
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.share_token) throw new Error(data.detail || 'Could not publish public link.');

      setShareToken(data.share_token);
      setShareExpiresAt(data.expires_at || '');
      setIsShareModalOpen(true);
    } catch (err) {
      toast.error(err.message || 'Could not create public Research Interests link.');
    } finally {
      setCreatingShare(false);
    }
  };

  const handleShareDNA = () => {
    publishOrRefreshShareLink(showAuthorName);
  };

  const handleToggleAuthorAttribution = (checked) => {
    setShowAuthorName(checked);
    if (isShareModalOpen) {
      publishOrRefreshShareLink(checked);
    }
  };

  const publicShareUrl = shareToken ? buildShareUrl(`/dna/${shareToken}`) : '';
  const expirationDate = useMemo(() => {
    if (!shareExpiresAt) return '1 Year';
    return new Date(shareExpiresAt).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  }, [shareExpiresAt]);

  const handleCopyLink = () => {
    if (!publicShareUrl) return;
    navigator.clipboard.writeText(publicShareUrl);
    setCopiedLink(true);
    toast.success('Public 1-Year Research Interests link copied!');
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleDownloadSocialBadge = () => {
    if (!publicShareUrl) return;
    toast.info('Generating Portfolio Card with QR Code...');
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, 1200, 630);
    grad.addColorStop(0, '#0B0F19');
    grad.addColorStop(0.5, '#1E1B4B');
    grad.addColorStop(1, '#090D16');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1200, 630);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, 1152, 582);

    ctx.fillStyle = '#A7F3D0';
    ctx.font = '900 16px sans-serif';
    ctx.fillText('SCHOLARHUB AI • VERIFIED RESEARCH INTERESTS PORTFOLIO', 80, 90);

    const cardOwner = showAuthorName ? userName : 'Anonymous Researcher';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 44px sans-serif';
    ctx.fillText(`${cardOwner}`, 80, 155);

    ctx.fillStyle = '#38BDF8';
    ctx.font = '700 22px sans-serif';
    ctx.fillText(academicField, 80, 200);

    const boxes = [
      { label: 'SAVED PAPERS', val: `${bookmarks.length}`, sub: `${quartileStats.Q1} Q1 • ${quartileStats.Q2} Q2`, color: '#34D399' },
      { label: 'RESEARCH SESSIONS', val: `${auditCount}`, sub: 'Completed Analyses', color: '#818CF8' },
      { label: 'MATCHED ADVISORS', val: `${liveFaculty.length}`, sub: 'OpenAlex PIs Found', color: '#C084FC' },
    ];
    boxes.forEach((b, idx) => {
      const x = 80 + idx * 350;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(x, 250, 320, 190);
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 2;
      ctx.strokeRect(x, 250, 320, 190);

      ctx.fillStyle = '#9CA3AF';
      ctx.font = '700 14px sans-serif';
      ctx.fillText(b.label, x + 28, 290);

      ctx.fillStyle = b.color;
      ctx.font = '900 58px sans-serif';
      ctx.fillText(b.val, x + 28, 362);

      ctx.fillStyle = '#E2E8F0';
      ctx.font = '600 14px sans-serif';
      ctx.fillText(b.sub, x + 28, 405);
    });

    ctx.fillStyle = '#34D399';
    ctx.font = '700 16px sans-serif';
    ctx.fillText(`Valid until ${expirationDate} • Zero PII Exposed`, 80, 515);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 15px sans-serif';
    ctx.fillText('Scan QR Code to inspect live research focus & bibliography', 80, 550);

    const qrImg = new Image();
    qrImg.crossOrigin = 'anonymous';
    qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(publicShareUrl)}&margin=2`;
    qrImg.onload = () => {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(985, 465, 135, 135);
      ctx.drawImage(qrImg, 990, 470, 125, 125);
      const link = document.createElement('a');
      link.download = `ScholarHub_Research_Portfolio.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      toast.success('Portfolio Card downloaded!');
    };
    qrImg.onerror = () => {
      const link = document.createElement('a');
      link.download = `ScholarHub_Research_Portfolio.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      toast.success('Portfolio Card downloaded!');
    };
  };

  return (
    <WorkspaceLayout user={user} profile={profile} onLogout={onLogout}>
      <div className="min-h-screen bg-[#F8FAF9] p-4 sm:p-6 lg:p-8 space-y-8 max-w-7xl mx-auto">

        {/* TOP HERO BANNER */}
        <div className="relative rounded-3xl bg-slate-900 border border-slate-800 text-white p-6 sm:p-10 shadow-xl overflow-hidden">
          <div className="absolute -top-24 -right-24 w-96 h-96 bg-indigo-600/20 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-24 -left-24 w-96 h-96 bg-violet-600/20 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-violet-500/10 border border-violet-500/30 text-violet-300 text-xs font-bold uppercase tracking-wider">
                <Dna size={14} className="text-violet-400" />
                <span>Verified Academic Portfolio</span>
              </div>

              <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-white">
                {userName}&apos;s Research Interests
              </h1>

              <p className="text-xs sm:text-sm text-slate-300 font-medium leading-relaxed">
                Real-time summary of your saved literature, journal quartile distribution, research sessions, and active OpenAlex faculty advisors in your field.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <div className="px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 flex items-center gap-2">
                  <GraduationCap size={14} className="text-indigo-400" />
                  <span>{academicField}</span>
                </div>
                <div className="px-3 py-1.5 rounded-xl bg-indigo-950/80 border border-indigo-700/50 text-xs font-bold text-indigo-300 flex items-center gap-2">
                  <Award size={14} className="text-amber-400" />
                  <span>{userTier} TIER</span>
                </div>
                <div className="px-3 py-1.5 rounded-xl bg-emerald-950/80 border border-emerald-700/50 text-xs font-bold text-emerald-300 flex items-center gap-2">
                  <BookOpen size={14} className="text-emerald-400" />
                  <span>{bookmarks.length} Saved Papers</span>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
              <button
                onClick={handleShareDNA}
                disabled={creatingShare}
                className="px-5 py-3 bg-white hover:bg-slate-100 text-slate-900 rounded-2xl text-xs font-bold transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Share2 size={16} />
                <span>{creatingShare ? 'Preparing Link...' : 'Share Profile'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* 4 HONEST, REAL KPI CARDS (Zero fabricated numbers) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs space-y-2">
            <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase tracking-wider">
              <span>Saved Papers &amp; Quartiles</span>
              <BookOpen size={16} className="text-indigo-600" />
            </div>
            <div className="text-2xl font-black text-slate-900">
              {bookmarks.length} {bookmarks.length === 1 ? 'Paper' : 'Papers'}
            </div>
            <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
              {['Q1', 'Q2', 'Q3', 'Q4'].map((q) => (
                <span key={q} className={`px-2 py-0.5 rounded border ${quartileStats[q] > 0 ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-50 text-slate-400 border-slate-200'}`}>
                  {q}: {quartileStats[q]}
                </span>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs space-y-2">
            <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase tracking-wider">
              <span>Research Sessions</span>
              <Activity size={16} className="text-emerald-600" />
            </div>
            <div className="text-2xl font-black text-slate-900">
              {auditCount} {auditCount === 1 ? 'Session' : 'Sessions'}
            </div>
            <p className="text-[11px] text-slate-500 font-medium">
              {auditCount === 0 ? 'No Research Agent sessions recorded yet' : 'Verified analyses stored in history'}
            </p>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs space-y-2">
            <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase tracking-wider">
              <span>Active Research Focus</span>
              <Compass size={16} className="text-violet-600" />
            </div>
            <div className="text-base font-black text-slate-900 truncate" title={academicField}>
              {academicField}
            </div>
            <p className="text-[11px] text-slate-500 font-medium truncate">
              {topTopicNames.length > 0 ? `Top topics: ${topTopicNames.slice(0, 3).join(', ')}` : 'Update field or interests in Settings'}
            </p>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs space-y-2">
            <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase tracking-wider">
              <span>Matched Active Advisors</span>
              <Users size={16} className="text-amber-600" />
            </div>
            <div className="text-2xl font-black text-slate-900">
              {facultyLoading ? '...' : liveFaculty.length}
            </div>
            <p className="text-[11px] text-slate-500 font-medium">
              {facultyLoading
                ? 'Searching OpenAlex authors...'
                : liveFaculty.length > 0
                  ? 'Live OpenAlex investigators matched'
                  : 'No matched OpenAlex advisors yet'}
            </p>
          </div>
        </div>

        {/* REAL RESEARCH FOCUS TOPICS & QUARTILE / SAVED SUMMARY */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 shadow-xs space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <Layers size={18} className="text-indigo-600" /> Research Topics &amp; Discipline Alignment
                </h3>
                <p className="text-xs text-slate-500 font-medium mt-0.5">Derived strictly from your Settings field, synced interests, and saved-paper topics</p>
              </div>
            </div>

            {focusTopics.length === 0 ? (
              <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200/80 text-center space-y-3">
                <h4 className="text-sm font-black text-slate-900">No Topic Keywords Found Yet</h4>
                <p className="text-xs text-slate-500 font-medium max-w-sm mx-auto leading-relaxed">
                  Set your Primary Academic Field in Settings or bookmark papers in Find Papers to map your research focus.
                </p>
                <a
                  href={`/research?q=${encodeURIComponent(academicField)}`}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all"
                >
                  <span>Search {academicField} Papers</span>
                  <ArrowUpRight size={13} />
                </a>
              </div>
            ) : (
              <div className="space-y-3.5">
                {focusTopics.map((item) => (
                  <div key={item.name} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                      <span className="flex items-center gap-2 truncate">
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${item.color}`} />
                        <span className="truncate">{item.name}</span>
                      </span>
                      <span className="font-mono text-slate-500 shrink-0">{item.percentage}% weight</span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full ${item.color} rounded-full transition-all duration-700`}
                        style={{ width: `${item.percentage}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* SAVED LIBRARY PREVIEW */}
          <div className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 shadow-xs space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <BookOpen size={18} className="text-emerald-600" /> Recent Saved Papers
                </h3>
                <p className="text-xs text-slate-500 font-medium mt-0.5">Real entries saved in your ScholarHub Library</p>
              </div>
              <span className="text-xs font-mono font-bold text-slate-500">{bookmarks.length} total</span>
            </div>

            {bookmarks.length === 0 ? (
              <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200/80 text-center space-y-3">
                <p className="text-xs text-slate-500 font-medium">No papers saved in your library yet.</p>
                <button
                  onClick={() => navigate(`/research?q=${encodeURIComponent(academicField)}`)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  <Search size={13} />
                  <span>Find Papers</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {bookmarks.slice(0, 8).map((b) => {
                  const title = b.title || b.full_metadata?.title || 'Untitled Research Paper';
                  const authors = b.authors || b.full_metadata?.authors || 'Authors unavailable';
                  const journal = b.journal || b.full_metadata?.journal || '';
                  const year = b.year || b.full_metadata?.year || '';
                  const q = (b.full_metadata?.quartile || '').toUpperCase();
                  return (
                    <div key={b.id} className="p-3 bg-slate-50 rounded-2xl border border-slate-200/70 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 line-clamp-1">{title}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                          {authors}{journal ? ` • ${journal}` : ''}{year ? ` (${year})` : ''}
                        </div>
                      </div>
                      {q && (
                        <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded text-[10px] font-black shrink-0">
                          {q}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* LIVE OPENALEX SUPERVISOR FINDER */}
        <div className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 shadow-xs space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-[10px] font-black uppercase tracking-widest text-indigo-700 mb-1">
                <Users size={12} /> LIVE OPENALEX &amp; ORCID ADVISOR DISCOVERY
              </div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900">
                Active Professors, PIs &amp; Research Advisors
              </h2>
              <p className="text-xs text-slate-500 font-medium">
                Live OpenAlex topic lookup for <strong className="text-slate-700">{advisorQueryInput || academicField}</strong> with verified h-index, citations, and institutions.
              </p>
            </div>

            <form onSubmit={handleAdvisorSearchSubmit} className="flex items-center gap-2 shrink-0">
              <input
                type="text"
                value={advisorQueryInput}
                onChange={(e) => setAdvisorQueryInput(e.target.value)}
                placeholder={`Filter topic (e.g. ${academicField})`}
                className="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500 w-56 sm:w-64"
              />
              <button
                type="submit"
                disabled={facultyLoading}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {facultyLoading ? 'Searching...' : 'Search'}
              </button>
            </form>
          </div>

          {facultyLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {[1, 2].map((n) => (
                <div key={n} className="bg-slate-50 border border-slate-200/90 rounded-2xl p-6 space-y-4 animate-pulse">
                  <div className="h-4 bg-slate-200 rounded w-1/2" />
                  <div className="h-3 bg-slate-200 rounded w-2/3" />
                  <div className="h-16 bg-slate-200/70 rounded-xl" />
                </div>
              ))}
            </div>
          ) : liveFaculty.length === 0 ? (
            <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200/80 text-center space-y-2">
              <p className="text-xs font-bold text-slate-700">No OpenAlex researchers found for &ldquo;{advisorQueryInput || academicField}&rdquo;.</p>
              <p className="text-[11px] text-slate-500 font-medium">Try searching a specific research keyword above (e.g., Machine Learning, Renewable Energy, Econometrics) or updating your discipline in Settings.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {liveFaculty.slice((facultyPage - 1) * facultyPerPage, facultyPage * facultyPerPage).map((fac) => (
                <div key={fac.id || fac.name} className="bg-slate-50/80 hover:bg-slate-50 border border-slate-200/90 rounded-2xl p-5 space-y-4 transition-all hover:shadow-md flex flex-col">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <h3 className="text-sm font-black text-slate-900 truncate">{fac.name}</h3>
                      <div className="text-xs font-bold text-indigo-600">{fac.title}</div>
                      <div className="text-[11px] text-slate-600 font-medium flex items-center gap-1">
                        <GraduationCap size={13} className="text-slate-400 shrink-0" />
                        <span className="truncate">{fac.institution}{fac.country ? ` (${fac.country})` : ''}</span>
                      </div>
                    </div>

                    {fac.orcid && (
                      <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold shrink-0">
                        ORCID Verified
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed font-medium bg-white p-3 rounded-xl border border-slate-200/70">
                    <strong className="text-slate-900 block mb-0.5">OpenAlex Research Topics:</strong>
                    {fac.focus}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-3 font-mono text-[11px] text-slate-600">
                      <span>h-index: <strong>{fac.hIndex ?? '—'}</strong></span>
                      <span>•</span>
                      <span>Citations: <strong>{fac.citations != null ? fac.citations.toLocaleString() : '—'}</strong></span>
                      <span>•</span>
                      <span>Works: <strong>{fac.worksCount != null ? fac.worksCount.toLocaleString() : '—'}</strong></span>
                    </div>
                  </div>

                  <div className="mt-auto pt-3 border-t border-slate-200/60 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => {
                          setSelectedProfessorForOutreach(fac);
                          setIsOutreachModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
                      >
                        <Sparkles size={13} />
                        <span>Draft Outreach Email</span>
                      </button>

                      <button
                        onClick={() => navigate(`/research?q=${encodeURIComponent(`${fac.name} ${fac.topics[0] || ''}`.trim())}`)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold cursor-pointer"
                      >
                        <BookOpen size={12} />
                        <span>Explore Papers</span>
                      </button>
                    </div>

                    <a
                      href={fac.scholarUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold"
                    >
                      <span>{fac.orcid ? 'ORCID' : 'OpenAlex'}</span>
                      <ExternalLink size={12} />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}

          {liveFaculty.length > facultyPerPage && (
            <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">
                Showing {((facultyPage - 1) * facultyPerPage) + 1}–{Math.min(facultyPage * facultyPerPage, liveFaculty.length)} of {liveFaculty.length} Active Advisors
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setFacultyPage((prev) => Math.max(prev - 1, 1))}
                  disabled={facultyPage === 1}
                  className="px-3 py-1.5 bg-white hover:bg-slate-50 disabled:opacity-40 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Previous
                </button>
                <span className="text-xs font-mono font-bold text-slate-600 px-2">
                  {facultyPage} / {Math.ceil(liveFaculty.length / facultyPerPage)}
                </span>
                <button
                  onClick={() => setFacultyPage((prev) => Math.min(prev + 1, Math.ceil(liveFaculty.length / facultyPerPage)))}
                  disabled={facultyPage >= Math.ceil(liveFaculty.length / facultyPerPage)}
                  className="px-3 py-1.5 bg-white hover:bg-slate-50 disabled:opacity-40 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>

        {/* ZERO-PII SHARE MODAL */}
        {isShareModalOpen && (
          <div className="fixed inset-0 z-[9999] overflow-y-auto bg-slate-950/80 backdrop-blur-md p-3 sm:p-6 md:p-8 flex justify-center items-start sm:items-center">
            <div className="bg-slate-900 border border-slate-800 text-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 space-y-6 shadow-2xl relative max-h-[calc(100dvh-2.5rem)] flex flex-col overflow-y-auto my-auto">
              <button
                onClick={() => setIsShareModalOpen(false)}
                className="absolute top-6 right-6 p-2 text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-full cursor-pointer"
              >
                <X size={18} />
              </button>

              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-black text-violet-400 uppercase tracking-widest">
                  <Share2 size={14} /> Zero-PII Public Academic Showcase
                </div>
                <h3 className="text-xl font-black text-white">Shareable Research Interests Portfolio</h3>
                <p className="text-xs text-slate-400 font-medium">
                  Generates a clean snapshot with your discipline, real paper counts, and matched advisors—never exposing email addresses or internal IDs.
                </p>
              </div>

              {/* Privacy Attribution Toggle */}
              <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-950 border border-slate-800">
                <div className="flex items-center gap-2.5">
                  {showAuthorName ? <Eye size={16} className="text-emerald-400" /> : <EyeOff size={16} className="text-slate-400" />}
                  <div>
                    <div className="text-xs font-bold text-white">
                      {showAuthorName ? `Showing Display Name (${userName})` : 'Default: Anonymous Researcher'}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Toggle if you want your public portfolio card to display your name.
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={showAuthorName}
                  onChange={(e) => handleToggleAuthorAttribution(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500 cursor-pointer"
                />
              </div>

              {/* Live Preview Card */}
              <div className="bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 border border-slate-800 rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black text-emerald-400 uppercase tracking-widest">SCHOLARHUB AI PORTFOLIO</span>
                  <span className="px-2 py-0.5 bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 rounded text-[9px] font-extrabold uppercase flex items-center gap-1">
                    <Clock size={10} /> Valid until {expirationDate}
                  </span>
                </div>

                <div>
                  <h4 className="text-lg font-black text-white">{showAuthorName ? userName : 'Anonymous Researcher'}</h4>
                  <p className="text-xs text-indigo-300 font-medium">{academicField}</p>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center pt-2">
                  <div className="p-2.5 bg-slate-900/80 rounded-xl border border-slate-800">
                    <span className="text-[9px] font-bold text-slate-400 block uppercase">SAVED PAPERS</span>
                    <span className="text-base font-black text-emerald-400">{bookmarks.length}</span>
                  </div>
                  <div className="p-2.5 bg-slate-900/80 rounded-xl border border-slate-800">
                    <span className="text-[9px] font-bold text-slate-400 block uppercase">SESSIONS</span>
                    <span className="text-base font-black text-indigo-400">{auditCount}</span>
                  </div>
                  <div className="p-2.5 bg-slate-900/80 rounded-xl border border-slate-800">
                    <span className="text-[9px] font-bold text-slate-400 block uppercase">ADVISORS</span>
                    <span className="text-base font-black text-violet-400">{liveFaculty.length}</span>
                  </div>
                </div>
              </div>

              {/* QR Code Card */}
              <div className="p-4 bg-slate-950 border border-slate-800 rounded-2xl flex flex-col sm:flex-row items-center gap-4">
                <div className="p-2.5 bg-white rounded-2xl border border-slate-700 shrink-0">
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(publicShareUrl)}&margin=2`}
                    alt="Research Interests QR Code"
                    className="w-24 h-24 object-contain"
                  />
                </div>
                <div className="space-y-1 text-center sm:text-left">
                  <span className="text-[10px] font-black text-violet-400 uppercase tracking-widest flex items-center justify-center sm:justify-start gap-1">
                    <QrCode size={13} /> SCANNABLE PORTFOLIO QR
                  </span>
                  <h5 className="text-sm font-black text-white">Shareable 1-Year Link</h5>
                  <p className="text-xs text-slate-400 font-medium">Scan with any phone camera or copy the link below for supervisors, CVs, and LinkedIn.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  onClick={handleDownloadSocialBadge}
                  className="py-3 px-4 bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold rounded-2xl text-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download size={16} /> Download Portfolio Card (PNG)
                </button>

                <button
                  onClick={handleCopyLink}
                  className="py-3 px-4 bg-violet-600 hover:bg-violet-500 text-white font-extrabold rounded-2xl text-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  {copiedLink ? <Check size={16} className="text-emerald-300" /> : <Copy size={16} />}
                  {copiedLink ? 'Link Copied!' : 'Copy Public Link'}
                </button>
              </div>

              <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs font-mono text-slate-300">
                <span className="truncate flex-1">{publicShareUrl}</span>
                <button
                  onClick={handleCopyLink}
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-[10px] font-bold uppercase shrink-0 cursor-pointer"
                >
                  Copy
                </button>
              </div>
            </div>
          </div>
        )}

        <ProfessorOutreachModal
          isOpen={isOutreachModalOpen}
          onClose={() => setIsOutreachModalOpen(false)}
          professor={selectedProfessorForOutreach}
          academicField={academicField}
          userName={userName}
          userTier={userTier}
          shareToken={shareToken}
        />
      </div>
    </WorkspaceLayout>
  );
}
