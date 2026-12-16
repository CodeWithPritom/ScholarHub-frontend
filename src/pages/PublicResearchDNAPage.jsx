import { useState, useEffect, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Dna, Award, BookOpen, Users, GraduationCap, Compass,
  ShieldCheck, Activity, AlertCircle, Clock, ExternalLink
} from 'lucide-react';
import { BASE_URL } from '../utils/api';
import SEOHead from '../components/SEOHead';

export default function PublicResearchDNAPage() {
  const { shareToken } = useParams();
  const [loading, setLoading] = useState(true);
  const [statusInfo, setStatusInfo] = useState({ valid: false, expired: false, expiresAt: null });
  const [payload, setPayload] = useState(null);

  useEffect(() => {
    let active = true;
    async function loadPublicDNA() {
      setLoading(true);
      try {
        const res = await fetch(`${BASE_URL}/api/public/dna/${encodeURIComponent(shareToken || '')}`);
        const data = await res.json().catch(() => ({}));
        if (!active) return;

        if (data && data.valid) {
          setStatusInfo({ valid: true, expired: false, expiresAt: data.expires_at || null });
          setPayload(data);
        } else if (data && data.expired) {
          setStatusInfo({ valid: false, expired: true, expiresAt: data.expires_at || null });
          setPayload(null);
        } else {
          setStatusInfo({ valid: false, expired: false, expiresAt: null });
          setPayload(null);
        }
      } catch (err) {
        console.error('Error fetching public Research Interests:', err);
        if (active) setStatusInfo({ valid: false, expired: false, expiresAt: null });
      } finally {
        if (active) setLoading(false);
      }
    }

    loadPublicDNA();
    return () => { active = false; };
  }, [shareToken]);

  const expirationDate = useMemo(() => {
    if (!statusInfo?.expiresAt) return '';
    return new Date(statusInfo.expiresAt).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  }, [statusInfo]);

  const noindexHead = (
    <SEOHead
      title="Shared Research Portfolio | ScholarHub AI"
      description="Private shared research interests portfolio snapshot on ScholarHub AI."
      canonicalPath={`/dna/${shareToken || ''}`}
      robots="noindex, nofollow"
    />
  );

  if (loading) {
    return (
      <div className="min-h-screen w-full overflow-x-hidden bg-slate-50 px-4 py-12">
        {noindexHead}
        <div className="max-w-5xl mx-auto space-y-6 animate-pulse">
          <div className="bg-white border border-slate-200 rounded-3xl p-8 space-y-4">
            <div className="h-6 bg-slate-200 rounded w-1/3" />
            <div className="h-4 bg-slate-100 rounded w-1/2" />
          </div>
        </div>
      </div>
    );
  }

  if (statusInfo.expired) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
        {noindexHead}
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-3xl p-8 text-center text-slate-900 space-y-4 shadow-xl">
          <div className="w-14 h-14 bg-rose-50 border border-rose-200 text-rose-600 rounded-2xl flex items-center justify-center mx-auto">
            <Clock size={28} />
          </div>
          <h2 className="text-xl font-black text-slate-900 tracking-tight">Portfolio Link Expired</h2>
          <p className="text-xs text-slate-600 leading-relaxed font-medium">
            This public Research Interests link has expired after 1 year to protect researcher privacy.
          </p>
          {expirationDate && (
            <div className="p-3 bg-slate-50 rounded-xl text-[11px] text-slate-600 font-mono border border-slate-200">
              Expired: {expirationDate}
            </div>
          )}
          <Link to="/auth" className="block w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-2xl text-xs transition-colors">
            Create Your Own Portfolio
          </Link>
        </div>
      </div>
    );
  }

  if (!statusInfo.valid || !payload) {
    return (
      <div className="min-h-screen w-full overflow-x-hidden flex items-center justify-center bg-slate-100 p-4">
        {noindexHead}
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-3xl p-8 text-center text-slate-900 space-y-4 shadow-xl">
          <div className="w-14 h-14 bg-amber-50 border border-amber-200 text-amber-600 rounded-2xl flex items-center justify-center mx-auto">
            <AlertCircle size={28} />
          </div>
          <h2 className="text-xl font-black text-slate-900 tracking-tight">This link is private or no longer available</h2>
          <p className="text-xs text-slate-600 leading-relaxed font-medium">
            The requested Research Interests share link is invalid, private, or removed.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <Link to="/research" className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs transition-colors">
              Find Papers
            </Link>
            <Link to="/" className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs transition-colors">
              Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const academicField = payload.academic_field || 'Academic Research';
  const userName = payload.user_name || 'Anonymous Researcher';
  const userTier = (payload.user_tier || 'free').toUpperCase();
  const stats = payload.stats || {};
  const topics = Array.isArray(payload.topics) ? payload.topics : [];
  const faculty = Array.isArray(payload.faculty) ? payload.faculty : [];
  const papers = Array.isArray(payload.papers) ? payload.papers : (Array.isArray(payload.bookmarks) ? payload.bookmarks : []);
  const savedPapersCount = typeof stats.saved_papers === 'number' ? stats.saved_papers : papers.length;

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-slate-50 text-slate-900">
      <SEOHead
        title={`${userName} — ${academicField} Portfolio | ScholarHub AI`}
        description="Zero-PII shared researcher interests portfolio snapshot on ScholarHub AI."
        canonicalPath={`/dna/${shareToken || ''}`}
        robots="noindex, nofollow"
      />
      <div className="bg-gradient-to-r from-indigo-50 via-slate-50 to-purple-50 border-b border-slate-200/80 py-3 px-4 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 font-bold text-slate-800">
          <ShieldCheck size={16} className="text-emerald-600 shrink-0" />
          <span>Public Research Interests Portfolio • ScholarHub AI</span>
          {expirationDate && (
            <span className="hidden md:inline-block px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] uppercase font-extrabold ml-2">
              Valid until {expirationDate}
            </span>
          )}
        </div>
        <Link to="/auth" className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold rounded-xl text-xs transition-all shrink-0">
          Join ScholarHub AI Free
        </Link>
      </div>

      <div className="p-4 sm:p-6 lg:p-8 space-y-8 max-w-7xl mx-auto">
        <div className="relative rounded-3xl bg-white border border-slate-200/90 text-slate-900 p-6 sm:p-10 shadow-sm overflow-hidden">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-bold uppercase tracking-wider">
              <Dna size={14} className="text-indigo-600" />
              <span>Zero-PII Verified Snapshot</span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-slate-900">
              {userName}&apos;s Research Portfolio
            </h1>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <div className="px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 flex items-center gap-2">
                <GraduationCap size={14} className="text-indigo-600" />
                <span>{academicField}</span>
              </div>
              <div className="px-3 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs font-bold text-indigo-700 flex items-center gap-2">
                <Award size={14} className="text-amber-600" />
                <span>{userTier} TIER</span>
              </div>
              <div className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 flex items-center gap-2">
                <BookOpen size={14} className="text-emerald-600" />
                <span>{savedPapersCount} Saved Papers</span>
              </div>
            </div>
          </div>
        </div>

        {/* REAL STATS GRID */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200/90 rounded-2xl p-5 space-y-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">SAVED PAPERS &amp; QUARTILES</span>
            <div className="text-3xl font-black text-indigo-600">{savedPapersCount}</div>
            <p className="text-xs text-slate-500 font-medium">
              Q1: {stats.q1_count || 0} • Q2: {stats.q2_count || 0} • Q3: {stats.q3_count || 0} • Q4: {stats.q4_count || 0}
            </p>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-2xl p-5 space-y-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">RESEARCH SESSIONS</span>
            <div className="text-3xl font-black text-emerald-600 flex items-center gap-2">
              <Activity size={22} />
              <span>{stats.research_sessions || 0}</span>
            </div>
            <p className="text-xs text-slate-500 font-medium">Completed literature analyses</p>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-2xl p-5 space-y-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">RESEARCH FOCUS</span>
            <div className="text-base font-black text-slate-900 truncate flex items-center gap-1.5">
              <Compass size={16} className="text-violet-600 shrink-0" />
              <span className="truncate">{academicField}</span>
            </div>
            <p className="text-xs text-slate-500 font-medium truncate">
              {topics.length > 0 ? topics.slice(0, 3).join(', ') : academicField}
            </p>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-2xl p-5 space-y-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">MATCHED ADVISORS</span>
            <div className="text-3xl font-black text-purple-600">{faculty.length}</div>
            <p className="text-xs text-slate-500 font-medium">OpenAlex faculty snapshot</p>
          </div>
        </div>

        {/* FOCUS TOPICS */}
        {topics.length > 0 && (
          <div className="bg-white border border-slate-200/90 rounded-3xl p-6 space-y-3 shadow-xs">
            <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider">Focus Keywords &amp; Topics</h3>
            <div className="flex flex-wrap gap-2">
              {topics.map((t) => (
                <span key={t} className="px-3 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs font-bold text-indigo-800">
                  {t}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* MATCHED ADVISORS SNAPSHOT */}
        <div className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 space-y-6 shadow-sm">
          <div className="border-b border-slate-100 pb-4 flex items-center justify-between">
            <div>
              <h3 className="text-lg font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <Users size={20} className="text-indigo-600" /> Matched OpenAlex Advisors
              </h3>
              <p className="text-xs text-slate-500 font-medium mt-0.5">Faculty matched at snapshot creation</p>
            </div>
            <span className="px-3 py-1 bg-indigo-50 border border-indigo-200 text-indigo-700 rounded-full text-xs font-bold uppercase">
              {faculty.length} Advisors
            </span>
          </div>

          {faculty.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400 font-medium">No advisor snapshot attached.</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {faculty.map((fac, idx) => (
                <div key={idx} className="p-5 bg-slate-50/70 rounded-2xl border border-slate-200/80 space-y-3">
                  <div>
                    <h4 className="font-bold text-slate-900 text-base">{fac.name}</h4>
                    <p className="text-xs text-slate-500 font-medium">{fac.institution}{fac.country ? ` (${fac.country})` : ''}</p>
                  </div>
                  {Array.isArray(fac.topics) && fac.topics.length > 0 && (
                    <p className="text-xs text-slate-700 font-medium bg-white p-3 rounded-xl border border-slate-200/80">
                      {fac.topics.join(', ')}
                    </p>
                  )}
                  <div className="flex items-center justify-between pt-1">
                    <div className="text-[11px] text-slate-500 font-medium">
                      h-index: <strong className="text-slate-900">{fac.h_index ?? '—'}</strong> • Citations: <strong className="text-slate-900">{fac.citations != null ? Number(fac.citations).toLocaleString() : '—'}</strong>
                    </div>
                    {(fac.orcid_url || fac.openalex_url) && (
                      <a
                        href={fac.orcid_url || fac.openalex_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold"
                      >
                        <span>{fac.orcid_url ? 'ORCID' : 'OpenAlex'}</span>
                        <ExternalLink size={12} />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* PUBLIC READING LIST */}
        <div className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 space-y-4 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <h3 className="text-lg font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <BookOpen size={20} className="text-indigo-600" /> Highlighted Saved Papers
            </h3>
            <span className="text-xs font-mono font-bold text-slate-500">{papers.length} shown</span>
          </div>

          {papers.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400 font-medium">No papers highlighted in this snapshot yet.</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {papers.map((p, idx) => (
                <div key={idx} className="p-3.5 bg-slate-50/70 rounded-2xl border border-slate-200/80 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 line-clamp-1">{p.title || 'Untitled Research Paper'}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                      {p.authors || 'Academic Authors'}{p.journal ? ` • ${p.journal}` : ''}{p.year ? ` (${p.year})` : ''}
                    </div>
                  </div>
                  {p.quartile && (
                    <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded text-[9px] font-bold uppercase shrink-0">
                      {p.quartile}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
