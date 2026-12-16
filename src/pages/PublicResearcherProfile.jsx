import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  UserCheck, BookOpen, Library, Building2, GraduationCap, ArrowRight, Lock
} from 'lucide-react';
import { BASE_URL } from '../utils/api';
import SEOHead from '../components/SEOHead';
import logo from '../assets/images/logo.png';

export default function PublicResearcherProfile() {
  const { username } = useParams();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!username) return;
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const res = await fetch(`${BASE_URL}/api/public/researchers/${encodeURIComponent(username)}`);
        if (!res.ok) throw new Error('Public researcher profile is private or not found.');
        const data = await res.json();
        if (active) setProfile(data);
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [username]);

  if (loading) {
    return (
      <div className="min-h-screen w-full overflow-x-hidden bg-[#FAFAF8] px-4 py-12">
        <div className="max-w-4xl mx-auto space-y-6 animate-pulse">
          <div className="bg-white border border-[#E5E5DF] rounded-3xl p-8 space-y-4">
            <div className="h-8 bg-slate-200 rounded w-1/2" />
            <div className="h-4 bg-slate-100 rounded w-1/3" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="min-h-screen w-full overflow-x-hidden bg-[#FAFAF8] flex items-center justify-center p-6">
        <SEOHead title="Researcher Profile Unavailable | ScholarHub AI" robots="noindex, nofollow" />
        <div className="max-w-md w-full bg-white border border-[#E5E5DF] rounded-3xl p-8 text-center space-y-4">
          <Lock size={24} className="mx-auto text-slate-400" />
          <h1 className="text-xl font-black">This link is private or no longer available</h1>
          <p className="text-sm text-slate-600">{error || 'This researcher has not enabled a public portfolio.'}</p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <Link to="/research" className="inline-flex px-5 py-2.5 bg-[#315CFF] text-white rounded-xl text-xs font-bold">
              Find Papers
            </Link>
            <Link to="/" className="inline-flex px-4 py-2.5 bg-slate-100 text-slate-700 rounded-xl text-xs font-bold">
              Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const canonicalPath = `/researcher/${profile.username}`;
  const reports = profile.published_reports || [];
  const collections = profile.published_collections || [];

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#FAFAF8] text-[#171717] pb-20">
      <SEOHead
        title={`${profile.display_name} (@${profile.username}) — Research Portfolio | ScholarHub AI`}
        description={profile.bio || `Published literature reviews and curated paper collections in ${profile.academic_field}.`}
        canonicalPath={canonicalPath}
        robots="index, follow"
        ogType="profile"
        ogImage={`https://scholarhub-ai.com/api/public/og-card/researcher/${profile.username}`}
        schemaJson={{
          '@context': 'https://schema.org',
          '@type': 'ProfilePage',
          mainEntity: {
            '@type': 'Person',
            name: profile.display_name,
            description: profile.bio || profile.academic_field,
          },
          url: `https://scholarhub-ai.com${canonicalPath}`,
        }}
      />

      <header className="bg-white border-b border-[#E5E5DF]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <img src={logo} alt="ScholarHub AI" className="w-8 h-8 rounded-lg object-contain" />
            <span className="font-black text-sm">ScholarHub AI</span>
          </Link>
          <Link
            to="/auth"
            className="px-4 py-2 rounded-xl bg-[#315CFF] hover:bg-[#2547d0] text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <span>Build Your Research</span>
            <ArrowRight size={13} />
          </Link>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-8 space-y-8">
        <section className="bg-white border border-[#E5E5DF] rounded-3xl p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-blue-50 border border-blue-200 text-[#315CFF] flex items-center justify-center shrink-0">
              <UserCheck size={26} />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-black text-[#171717]">{profile.display_name}</h1>
              <p className="text-xs font-bold text-slate-500">@{profile.username}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <span className="px-3 py-1 rounded-full bg-blue-50 text-[#315CFF] border border-blue-200 inline-flex items-center gap-1">
              <GraduationCap size={13} /> {profile.academic_status} · {profile.academic_field}
            </span>
            {profile.institution && (
              <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700 inline-flex items-center gap-1">
                <Building2 size={13} /> {profile.institution}
              </span>
            )}
          </div>

          {profile.bio && <p className="text-sm text-slate-600 leading-relaxed">{profile.bio}</p>}
        </section>

        <section className="space-y-4">
          <h2 className="text-base font-black text-[#171717] flex items-center gap-2">
            <BookOpen size={17} className="text-[#315CFF]" />
            <span>Published Research Reports ({reports.length})</span>
          </h2>
          {reports.length === 0 ? (
            <div className="bg-white border border-[#E5E5DF] rounded-2xl p-6 text-xs font-semibold text-slate-500">
              No reports published to the public library yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {reports.map((rep) => (
                <Link
                  key={rep.public_slug}
                  to={`/r/${rep.public_slug}`}
                  className="bg-white border border-[#E5E5DF] hover:border-[#315CFF] rounded-2xl p-5 space-y-2 transition-all group"
                >
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="text-[#315CFF]">{rep.discipline}</span>
                    <span className="text-slate-400">{rep.paper_count} Sources</span>
                  </div>
                  <h3 className="text-sm font-extrabold text-[#171717] group-hover:text-[#315CFF]">{rep.title}</h3>
                  {rep.summary && <p className="text-xs text-slate-500 line-clamp-2">{rep.summary}</p>}
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-4">
          <h2 className="text-base font-black text-[#171717] flex items-center gap-2">
            <Library size={17} className="text-emerald-600" />
            <span>Published Paper Collections ({collections.length})</span>
          </h2>
          {collections.length === 0 ? (
            <div className="bg-white border border-[#E5E5DF] rounded-2xl p-6 text-xs font-semibold text-slate-500">
              No public reading lists shared yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {collections.map((col) => (
                <Link
                  key={col.public_slug}
                  to={`/collections/${col.public_slug}`}
                  className="bg-white border border-[#E5E5DF] hover:border-emerald-500 rounded-2xl p-5 space-y-2 transition-all group"
                >
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="text-emerald-700">{col.discipline}</span>
                    <span className="text-slate-400">{col.paper_count} Papers</span>
                  </div>
                  <h3 className="text-sm font-extrabold text-[#171717] group-hover:text-emerald-700">{col.title}</h3>
                  {col.description && <p className="text-xs text-slate-500 line-clamp-2">{col.description}</p>}
                </Link>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
