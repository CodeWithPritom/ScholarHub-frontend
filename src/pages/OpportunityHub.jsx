import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Award, Search, GraduationCap } from 'lucide-react';
import { toast } from 'sonner';
import WorkspaceLayout from '../components/WorkspaceLayout';
import OpportunityCard from '../components/intelligence/OpportunityCard';
import SupervisorDiscovery from '../components/intelligence/SupervisorDiscovery';
import SEOHead from '../components/SEOHead';
import { BASE_URL } from '../utils/api';
import { supabase } from '../supabaseClient';

const OPPORTUNITY_TYPES = [
  { id: 'all', label: 'All Positions' },
  { id: 'scholarship', label: 'Scholarships' },
  { id: 'fellowship', label: 'Fellowships' },
  { id: 'grant', label: 'Research Grants' },
  { id: 'phd', label: 'PhD Positions' },
  { id: 'postdoc', label: 'Postdocs' },
  { id: 'ra', label: 'Research Assistants' },
  { id: 'faculty', label: 'Faculty Jobs' },
  { id: 'supervisors', label: 'Find Supervisors & Labs' }
];

const OpportunityHub = ({ user, profile, onLogout }) => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialSearch = searchParams.get('search') || '';

  const [opportunities, setOpportunities] = useState([]);
  const [activeType, setActiveType] = useState('all');
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [loading, setLoading] = useState(true);
  const [savedOppKeys, setSavedOppKeys] = useState(() => new Set());

  const getAuthHeader = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token) {
        return { Authorization: `Bearer ${session.access_token}` };
      }
    } catch {
      /* ignore */
    }
    return {};
  };

  useEffect(() => {
    let active = true;
    const loadSavedOpps = async () => {
      if (!user?.id) {
        setSavedOppKeys(new Set());
        return;
      }
      try {
        const { data } = await supabase
          .from('bookmarks')
          .select('pmid')
          .eq('user_id', user.id)
          .eq('category', 'opportunity');
        if (active && Array.isArray(data)) {
          setSavedOppKeys(new Set(data.map((r) => r.pmid).filter(Boolean)));
        }
      } catch {
        // ignore
      }
    };
    loadSavedOpps();
    return () => { active = false; };
  }, [user?.id]);

  const fetchOpportunities = useCallback(async (type = 'all', query = '') => {
    if (type === 'supervisors') {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const headers = await getAuthHeader();
      const typeParam = type !== 'all' ? `&type=${encodeURIComponent(type)}` : '';
      const queryParam = query.trim() ? `&search=${encodeURIComponent(query.trim())}` : '';
      const url = `${BASE_URL}/api/intelligence/opportunities?limit=30${typeParam}${queryParam}`;

      const res = await fetch(url, { headers });
      if (res.ok) {
        const data = await res.json();
        setOpportunities(data.opportunities || []);
      }
    } catch (e) {
      console.error('[OpportunityHub] Fetch error:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) fetchOpportunities(activeType, initialSearch);
    });
    return () => { active = false; };
  }, [activeType, initialSearch, fetchOpportunities, user?.id]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchOpportunities(activeType, searchQuery);
  };

  const handleToggleSaveOpp = async (opp) => {
    if (!user?.id) {
      toast.info('Please sign in to save scholarships and grants.');
      navigate('/auth?redirect=/opportunities');
      return;
    }
    const key = `opp:${opp.id}`;
    const alreadySaved = savedOppKeys.has(key);
    try {
      if (alreadySaved) {
        const { error } = await supabase
          .from('bookmarks')
          .delete()
          .eq('user_id', user.id)
          .eq('pmid', key);
        if (error) throw error;
        setSavedOppKeys((prev) => {
          const next = new Set(prev);
          next.delete(key);
          return next;
        });
        toast.success('Removed opportunity from Saved Library.');
      } else {
        const { error } = await supabase
          .from('bookmarks')
          .insert([{
            user_id: user.id,
            pmid: key,
            title: opp.title || 'Funding Opportunity',
            authors: opp.organization || opp.source_name || 'Funding Agency',
            abstract: opp.description || '',
            journal: opp.funding || opp.opportunity_type || 'Funding',
            year: opp.deadline ? opp.deadline.slice(0, 4) : '',
            pub_date: opp.deadline || '',
            url: opp.apply_url || '',
            source: opp.source_name || 'opportunities',
            category: 'opportunity',
            full_metadata: { ...opp, item_type: 'opportunity' },
          }]);
        if (error) throw error;
        setSavedOppKeys((prev) => new Set(prev).add(key));
        toast.success('Saved opportunity to your Library!');
      }
    } catch (err) {
      console.error('[OpportunityHub] Save error:', err);
      toast.error('Could not update saved opportunity.');
    }
  };

  const oppSchema = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "name": "Global Scholarships, Fellowships & Research Grants | ScholarHub AI",
    "url": "https://scholarhub-ai.com/opportunities",
    "description": "Live research grants, fellowships, PhD funding, and international scholarships from Grants.gov, NSF, Scholars4Dev, and global university portals.",
    "mainEntity": {
      "@type": "ItemList",
      "itemListElement": opportunities.slice(0, 15).map((opp, idx) => ({
        "@type": "ListItem",
        "position": idx + 1,
        "item": {
          "@type": "JobPosting",
          "title": opp.title,
          "description": opp.description || opp.full_description || opp.title,
          "datePosted": opp.published_at || new Date().toISOString(),
          "validThrough": opp.deadline ? `${opp.deadline}T23:59:59Z` : undefined,
          "hiringOrganization": {
            "@type": "Organization",
            "name": opp.organization || opp.source_name || "Academic Institution"
          },
          "jobLocation": {
            "@type": "Place",
            "address": opp.location || "Global"
          },
          "url": `https://scholarhub-ai.com/opportunities?search=${encodeURIComponent((opp.title || '').slice(0, 80))}`
        }
      }))
    }
  };

  return (
    <WorkspaceLayout user={user} profile={profile} onLogout={onLogout} hideNav={true}>
      <SEOHead
        title="Scholarships, Fellowships & Research Grants | ScholarHub AI"
        description="Search live research grants, doctoral fellowships, and international scholarships from Grants.gov, NSF, and global funding portals."
        canonicalPath="/opportunities"
        schemaJson={oppSchema}
      />
      <div className="w-full px-4 sm:px-6 md:px-8 2xl:px-12 space-y-8 pt-6 pb-12">

        {/* Header Section */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-slate-200/90">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-black uppercase tracking-widest text-emerald-800">
              <Award size={11} className="text-emerald-600" />
              <span>LIVE FUNDING &amp; SCHOLARSHIPS</span>
            </span>
            <h1 className="text-2xl sm:text-4xl font-black text-slate-900 tracking-tight">
              Scholarships &amp; Research Grants
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed font-medium max-w-2xl">
              Live funding, doctoral fellowships, and international scholarships aggregated from <strong className="text-slate-800">Grants.gov</strong>, <strong className="text-slate-800">NSF</strong>, <strong className="text-slate-800">Scholars4Dev</strong>, and global university portals.
            </p>
          </div>

          {/* Search Box */}
          <form onSubmit={handleSearchSubmit} className="relative w-full md:w-96 shrink-0 flex gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                placeholder="Search by title, country, agency, field..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-xl py-2.5 pl-10 pr-4 text-xs font-bold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 shadow-sm"
              />
              <Search size={15} className="absolute left-3.5 top-3 text-slate-400" />
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer shrink-0"
            >
              Search
            </button>
          </form>
        </div>

        {/* Type Filter Pills */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {OPPORTUNITY_TYPES.map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveType(t.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeType === t.id
                  ? 'bg-slate-900 text-white shadow-md'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300 shadow-xs'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Grid Area */}
        {activeType === 'supervisors' ? (
          <SupervisorDiscovery />
        ) : loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-56 rounded-[12px] bg-white border border-[#E5E5DF]/80 p-5 animate-pulse flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="h-4 w-1/4 rounded bg-slate-100" />
                  <div className="h-6 w-3/4 rounded bg-slate-200" />
                  <div className="h-12 w-full rounded bg-slate-100" />
                </div>
              </div>
            ))}
          </div>
        ) : opportunities.length === 0 ? (
          <div className="rounded-[12px] border border-[#E5E5DF]/80 bg-white p-12 text-center space-y-3">
            <GraduationCap size={28} className="mx-auto text-slate-600" />
            <h4 className="text-base font-bold text-slate-800">No Matching Opportunities Found</h4>
            <p className="text-xs text-slate-700 max-w-sm mx-auto leading-relaxed">
              No active scholarships or grants match your current filter. Try clearing the search or checking All Positions.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {opportunities.map((opp, idx) => (
              <div key={opp.id} className={idx === 0 ? "md:col-span-2 md:row-span-2" : ""}>
                <OpportunityCard
                  opportunity={opp}
                  user={user}
                  profile={profile}
                  isSaved={savedOppKeys.has(`opp:${opp.id}`)}
                  onToggleSave={handleToggleSaveOpp}
                />
              </div>
            ))}
          </div>
        )}

      </div>
    </WorkspaceLayout>
  );
};

export default OpportunityHub;
