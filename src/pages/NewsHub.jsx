import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { 
  Newspaper, RefreshCw, Loader2, Sparkles, Filter, 
  ChevronRight, Compass, Settings
} from 'lucide-react';
import WorkspaceLayout from '../components/WorkspaceLayout';
import NewsCard from '../components/intelligence/NewsCard';
import CategoryFilter from '../components/intelligence/CategoryFilter';
import InterestSelector from '../components/intelligence/InterestSelector';
import SEOHead from '../components/SEOHead';
import { BASE_URL } from '../utils/api';
import { supabase } from '../supabaseClient';

const NewsHub = ({ user, profile, onLogout, liveUsersCount }) => {
  const navigate = useNavigate();

  // News states
  const [articles, setArticles] = useState([]);
  const [featuredArticles, setFeaturedArticles] = useState([]);
  const [activeCategory, setActiveCategory] = useState('all');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [isMember, setIsMember] = useState(!!user);

  // Interest onboarding states
  const [userInterests, setUserInterests] = useState(null);
  const [showOnboarding, setShowOnboarding] = useState(false);

  // Helper to fetch auth token for backend request
  const getAuthHeader = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token) {
        return { Authorization: `Bearer ${session.access_token}` };
      }
    } catch (e) {
      /* ignore */
    }
    return {};
  };

  // Check user interests on load
  const checkUserInterests = useCallback(async () => {
    if (!user) return;
    try {
      const headers = await getAuthHeader();
      const res = await fetch(`${BASE_URL}/api/intelligence/user-interests`, { headers });
      if (res.ok) {
        const data = await res.json();
        const interestsObj = data.interests;
        setUserInterests(interestsObj);

        // Show onboarding modal if user has no stored interests or empty disciplines array
        if (!interestsObj || !interestsObj.disciplines || interestsObj.disciplines.length === 0) {
          setShowOnboarding(true);
        }
      }
    } catch (e) {
      console.warn('[NewsHub] Error checking user interests:', e);
    }
  }, [user?.id]);

  // Save User Interests
  const handleSaveInterests = async (selectedDisciplines) => {
    try {
      const headers = await getAuthHeader();
      const res = await fetch(`${BASE_URL}/api/intelligence/user-interests`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...headers
        },
        body: JSON.stringify({ disciplines: selectedDisciplines })
      });

      if (res.ok) {
        setShowOnboarding(false);
        setUserInterests({ disciplines: selectedDisciplines });
        // Refresh feed
        fetchNews(1, activeCategory, false);
      }
    } catch (e) {
      console.error('[NewsHub] Error saving interests:', e);
    }
  };

  // Fetch Featured Articles
  const fetchFeatured = useCallback(async () => {
    try {
      const headers = await getAuthHeader();
      const res = await fetch(`${BASE_URL}/api/intelligence/news/featured`, { headers });
      if (res.ok) {
        const data = await res.json();
        setFeaturedArticles(data.featured || []);
        if (data.is_member !== undefined) setIsMember(data.is_member);
      }
    } catch (e) {
      console.warn('[NewsHub] Error fetching featured news:', e);
    }
  }, []);

  // Fetch News Feed
  const fetchNews = useCallback(async (pageNum = 1, category = 'all', append = false) => {
    try {
      if (pageNum === 1) setLoading(true);
      else setLoadingMore(true);

      const headers = await getAuthHeader();
      const categoryParam = category !== 'all' ? `&category=${category}` : '';
      const url = `${BASE_URL}/api/intelligence/news?page=${pageNum}&limit=12${categoryParam}`;

      const res = await fetch(url, { headers });
      if (res.ok) {
        const data = await res.json();
        const newItems = data.articles || [];
        setHasMore(data.has_more || false);
        if (data.is_member !== undefined) setIsMember(data.is_member);

        if (append) {
          setArticles(prev => [...prev, ...newItems]);
        } else {
          setArticles(newItems);
        }
      }
    } catch (e) {
      console.error('[NewsHub] Error fetching news feed:', e);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    fetchFeatured();
    fetchNews(1, activeCategory, false);
    checkUserInterests();
  }, [activeCategory, fetchFeatured, fetchNews, checkUserInterests, user?.id]);

  // Handle Category Change
  const handleCategoryChange = (catId) => {
    setActiveCategory(catId);
    setPage(1);
  };

  // Handle Load More
  const handleLoadMore = () => {
    const nextPage = page + 1;
    setPage(nextPage);
    fetchNews(nextPage, activeCategory, true);
  };

  // Handle Manual Feed Refresh (re-queries latest persisted feed without privileged ingestion trigger)
  const handleTriggerRefresh = async () => {
    setRefreshing(true);
    try {
      await fetchNews(1, activeCategory, false);
      await fetchFeatured();
    } catch (e) {
      console.error('[NewsHub] Refresh error:', e);
    } finally {
      setRefreshing(false);
    }
  };

  // Construct Dynamic Schema.org JSON-LD for Search Engines
  const newsSchema = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "name": "Global Research Intelligence & Breakthrough Scientific News | ScholarHub AI",
    "url": "https://scholarhub-ai.com/news",
    "description": "Autonomously aggregated and AI-summarized research news across ScienceDaily, MIT News, Phys.org, IEEE Spectrum, The Conversation, LSE, Carbon Brief, and Harvard Gazette.",
    "mainEntity": {
      "@type": "ItemList",
      "itemListElement": articles.slice(0, 15).map((art, idx) => ({
        "@type": "ListItem",
        "position": idx + 1,
        "item": {
          "@type": "NewsArticle",
          "headline": art.title,
          "description": art.ai_summary || art.description || art.title,
          "url": `https://scholarhub-ai.com/news?id=${art.id}`,
          "datePublished": art.published_at || new Date().toISOString(),
          "author": {
            "@type": "Organization",
            "name": art.source_name || "Scientific Journal"
          },
          "publisher": {
            "@type": "Organization",
            "name": "ScholarHub AI",
            "logo": {
              "@type": "ImageObject",
              "url": "https://scholarhub-ai.com/logo.png"
            }
          }
        }
      }))
    }
  };

  return (
    <WorkspaceLayout user={user} profile={profile} onLogout={onLogout} hideNav={true}>
      <SEOHead
        title="Scientific Discoveries & Research Intelligence Feed | ScholarHub AI"
        description="Explore real-time autonomous AI summaries of scientific breakthroughs across computer science, engineering, renewable energy, economics, and physics."
        canonicalPath="/news"
        schemaJson={newsSchema}
      />
      <div className="w-full px-4 sm:px-6 md:px-8 2xl:px-12 space-y-8 pt-6 pb-12">
        
        {/* 1. Header Section */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-slate-200/90">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-[10px] font-black uppercase tracking-widest text-indigo-700">
                <Sparkles size={11} className="text-indigo-600 animate-pulse" />
                <span>⚡ LIVE BREAKTHROUGH FEED</span>
              </span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-black text-slate-900 tracking-tight">
              Scientific Discoveries & News
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed font-medium max-w-2xl">
              Autonomously aggregated research updates across computer science, engineering, renewable energy, economics, law, and humanities from <strong className="text-slate-800">ScienceDaily</strong>, <strong className="text-slate-800">MIT News</strong>, <strong className="text-slate-800">Phys.org</strong>, <strong className="text-slate-800">Carbon Brief</strong>, <strong className="text-slate-800">The Conversation</strong>, and <strong className="text-slate-800">LSE</strong>.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {user && (
              <button
                onClick={() => setShowOnboarding(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold shadow-sm transition-all cursor-pointer hover:border-slate-300"
              >
                <Compass size={15} className="text-indigo-600" />
                <span>Personalize Interests</span>
              </button>
            )}

            <button
              onClick={handleTriggerRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white hover:bg-slate-800 text-xs font-bold transition-all shadow-md cursor-pointer disabled:opacity-60"
            >
              <RefreshCw size={14} className={refreshing ? 'animate-spin text-white' : 'text-white'} />
              <span>{refreshing ? 'Refreshing...' : 'Refresh Feeds'}</span>
            </button>
          </div>
        </div>

        {/* 2. Guest Preview Box */}
        {!user && (
          <div className="rounded-2xl bg-gradient-to-r from-indigo-900 via-slate-900 to-slate-950 p-6 sm:p-8 text-white flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-xl border border-slate-800">
            <div className="space-y-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-indigo-400 block">
                Guest Scholar Access
              </span>
              <h2 className="text-lg sm:text-xl font-black text-white tracking-tight">
                Unlock Neural AI Summaries for Global Discoveries
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-xl font-medium">
                Join ScholarHub AI to access multi-paper comparative analysis, executive AI summaries, and automated research tracking.
              </p>
            </div>
            <button
              onClick={() => navigate('/auth')}
              className="px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black uppercase tracking-wider transition-all shadow-lg shadow-indigo-500/20 flex items-center gap-2 shrink-0 cursor-pointer"
            >
              <span>Sign Up Free</span>
              <ChevronRight size={15} />
            </button>
          </div>
        )}

        {/* 3. Category Filters */}
        <div className="space-y-3">
          <CategoryFilter
            activeCategory={activeCategory}
            onChange={handleCategoryChange}
          />

          {/* Personalization Active Status */}
          {user && (
            <div className="flex items-center justify-between text-xs text-slate-500 pt-1 font-semibold">
              <span>
                Active Personalization: <strong className="text-slate-800">{userInterests?.disciplines?.length ? `${userInterests.disciplines.length} topics selected` : 'All Topics'}</strong>
              </span>
            </div>
          )}
        </div>

        {/* 4. Article Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-64 rounded-2xl bg-white border border-slate-200/80 p-5 animate-pulse flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="h-4 w-1/3 rounded bg-slate-100" />
                  <div className="h-6 w-3/4 rounded bg-slate-200" />
                  <div className="h-16 w-full rounded bg-slate-100" />
                </div>
              </div>
            ))}
          </div>
        ) : articles.length === 0 ? (
          <div className="rounded-2xl border border-slate-200/80 bg-white p-12 text-center space-y-3">
            <Newspaper size={28} className="mx-auto text-slate-600" />
            <h4 className="text-base font-bold text-slate-800">No News Items Found</h4>
            <p className="text-xs text-slate-700 max-w-xs mx-auto leading-relaxed">
              No articles matched this category. Click 'Refresh Feeds' above to fetch latest publications.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {articles.map((art, idx) => (
              <div key={art.id} className={idx === 0 ? "md:col-span-2 md:row-span-2" : ""}>
                <NewsCard article={art} user={user} />
              </div>
            ))}
          </div>
        )}

        {/* 5. Load More Button */}
        {!loading && hasMore && (
          <div className="pt-4 text-center">
            <button
              onClick={handleLoadMore}
              disabled={loadingMore}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-2xs transition-all cursor-pointer disabled:opacity-60"
            >
              {loadingMore ? (
                <>
                  <Loader2 size={14} className="animate-spin text-slate-700" />
                  <span>Loading More...</span>
                </>
              ) : (
                <span>Load More Discoveries</span>
              )}
            </button>
          </div>
        )}

        {/* First-Time Interest Onboarding Modal Overlay */}
        {showOnboarding && user && (
          <InterestSelector
            initialSelected={userInterests?.disciplines || []}
            onSave={handleSaveInterests}
            onClose={() => setShowOnboarding(false)}
            isModal={true}
          />
        )}

      </div>
    </WorkspaceLayout>
  );
};

export default NewsHub;
