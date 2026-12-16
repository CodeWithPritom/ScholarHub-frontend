import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, Bot } from 'lucide-react';
import WorkspaceLayout from '../components/WorkspaceLayout';
import ModuleSidebar from '../components/intelligence/ModuleSidebar';
import LessonCard from '../components/intelligence/LessonCard';
import SEOHead from '../components/SEOHead';
import { BASE_URL } from '../utils/api';
import { supabase } from '../supabaseClient';

const AcademyHub = ({ user, profile, onLogout }) => {
  const navigate = useNavigate();

  // Database-backed Research Guides & Playbooks (clean English default)
  const [modules, setModules] = useState([]);
  const [lessonsMap, setLessonsMap] = useState({});
  const [currentModuleId, setCurrentModuleId] = useState('literature-review');
  const [currentLessonId, setCurrentLessonId] = useState(null);
  const [currentLesson, setCurrentLesson] = useState(null);

  const [loading, setLoading] = useState(true);
  const [loadingLesson, setLoadingLesson] = useState(false);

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

  const fetchModuleLessons = useCallback(async (modId) => {
    if (!modId) return;
    try {
      const headers = await getAuthHeader();
      const res = await fetch(`${BASE_URL}/api/intelligence/academy/lessons/${modId}`, { headers });
      if (res.ok) {
        const data = await res.json();
        const lesList = data.lessons || [];
        setLessonsMap(prev => ({ ...prev, [modId]: lesList }));

        if (lesList.length > 0 && modId === currentModuleId && !currentLessonId) {
          setCurrentLessonId(lesList[0].id);
        }
      } else {
        setLessonsMap(prev => ({ ...prev, [modId]: prev[modId] || [] }));
      }
    } catch (e) {
      console.error(`[AcademyHub] Error fetching lessons for ${modId}:`, e);
      setLessonsMap(prev => ({ ...prev, [modId]: prev[modId] || [] }));
    }
  }, [currentModuleId, currentLessonId]);

  const fetchModules = useCallback(async () => {
    try {
      setLoading(true);
      const headers = await getAuthHeader();
      const res = await fetch(`${BASE_URL}/api/intelligence/academy/modules`, { headers });
      if (res.ok) {
        const data = await res.json();
        const mods = data.modules || [];
        setModules(mods);

        if (mods.length > 0) {
          const validMod = mods.find((m) => m.id === currentModuleId) ? currentModuleId : mods[0].id;
          setCurrentModuleId(validMod);
          fetchModuleLessons(validMod);
        }
      }
    } catch (e) {
      console.error('[AcademyHub] Error fetching modules:', e);
    } finally {
      setLoading(false);
    }
  }, [currentModuleId, fetchModuleLessons]);

  const fetchLessonDetail = useCallback(async (lesId) => {
    if (!lesId) return;
    try {
      setLoadingLesson(true);
      const headers = await getAuthHeader();
      const res = await fetch(`${BASE_URL}/api/intelligence/academy/lesson/${lesId}`, { headers });
      if (res.ok) {
        const data = await res.json();
        setCurrentLesson(data.lesson || null);
      }
    } catch (e) {
      console.error(`[AcademyHub] Error fetching lesson detail ${lesId}:`, e);
    } finally {
      setLoadingLesson(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) fetchModules();
    });
    return () => { active = false; };
  }, [fetchModules, user?.id]);

  useEffect(() => {
    let active = true;
    if (currentModuleId) {
      Promise.resolve().then(() => {
        if (active) fetchModuleLessons(currentModuleId);
      });
    }
    return () => { active = false; };
  }, [currentModuleId, fetchModuleLessons]);

  useEffect(() => {
    let active = true;
    if (currentLessonId) {
      Promise.resolve().then(() => {
        if (active) fetchLessonDetail(currentLessonId);
      });
    }
    return () => { active = false; };
  }, [currentLessonId, fetchLessonDetail]);

  const handleSelectLesson = (modId, lesId) => {
    setCurrentModuleId(modId);
    setCurrentLessonId(lesId);
  };

  const handleToggleProgress = async (lesId, newStatus) => {
    try {
      const headers = await getAuthHeader();
      const res = await fetch(`${BASE_URL}/api/intelligence/academy/progress`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...headers
        },
        body: JSON.stringify({ lesson_id: lesId, completed: newStatus })
      });

      if (res.ok) {
        fetchModules();
        fetchModuleLessons(currentModuleId);
        if (currentLesson && currentLesson.id === lesId) {
          setCurrentLesson(prev => prev ? { ...prev, completed: newStatus } : prev);
        }
      }
    } catch (e) {
      console.error('[AcademyHub] Error toggling progress:', e);
    }
  };

  const academySchema = {
    "@context": "https://schema.org",
    "@type": "Course",
    "name": currentLesson?.title || "Research Guides & Academic Playbooks | ScholarHub AI",
    "description": currentLesson?.description || "Actionable English research playbooks covering literature reviews, PRISMA screening, citation integrity, professor outreach, and grants.",
    "provider": {
      "@type": "Organization",
      "name": "ScholarHub AI",
      "url": "https://scholarhub-ai.com"
    },
    "educationalLevel": currentLesson?.difficulty || "Beginner to Advanced",
    "hasCourseInstance": {
      "@type": "CourseInstance",
      "courseMode": "Online",
      "url": `https://scholarhub-ai.com/academy?module=${currentModuleId}${currentLessonId ? `&lesson=${currentLessonId}` : ''}`
    }
  };

  const handleOpenAIMentor = () => {
    if (!user) {
      navigate('/auth?redirect=/academy');
      return;
    }
    window.dispatchEvent(new CustomEvent('toggle-support-bot', {
      detail: {
        lessonTitle: currentLesson?.title || 'Research Methodology & Academic Writing Playbooks',
        lessonContent: currentLesson?.content_md || 'Literature Review Mastery, Systematic Screening, Citation Integrity, Professor Outreach, and Grants.'
      }
    }));
  };

  return (
    <WorkspaceLayout user={user} profile={profile} onLogout={onLogout} hideNav={true}>
      <SEOHead
        title={`${currentLesson?.title ? `${currentLesson.title} | ` : ''}Research Guides & Playbooks | ScholarHub AI`}
        description={currentLesson?.description || "Master literature reviews, systematic screening, citation integrity, supervisor outreach, and scholarship proposals with practical English playbooks."}
        canonicalPath={`/academy${currentLessonId ? `?module=${currentModuleId}&lesson=${currentLessonId}` : ''}`}
        schemaJson={academySchema}
      />
      <div className="w-full px-4 sm:px-6 md:px-8 2xl:px-12 space-y-6 py-4">

        {/* Header Section */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-slate-200/80">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200/60">
                Research Guides &amp; Playbooks
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#171717] tracking-tight">
              Academic Research Playbooks
            </h1>
            <p className="mt-1.5 text-xs sm:text-sm text-slate-600 leading-relaxed font-normal max-w-2xl">
              Discipline-neutral guides for literature reviews, PRISMA screening, citation integrity, contacting professors, and winning research grants.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleOpenAIMentor}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs transition-all shadow-2xs cursor-pointer shrink-0"
            >
              <Bot size={16} />
              <span>Ask AI Mentor</span>
            </button>
          </div>
        </div>

        {/* Playbooks Dual Layout */}
        {loading ? (
          <div className="flex flex-col lg:flex-row gap-8">
            <div className="w-full lg:w-80 h-96 rounded-2xl bg-white border border-slate-200/80 p-5 animate-pulse" />
            <div className="flex-1 h-96 rounded-2xl bg-white border border-slate-200/80 p-5 animate-pulse" />
          </div>
        ) : (
          <div className="flex flex-col lg:flex-row items-start gap-8">
            <ModuleSidebar
              modules={modules}
              currentModuleId={currentModuleId}
              currentLessonId={currentLessonId}
              lessonsMap={lessonsMap}
              onSelectLesson={handleSelectLesson}
              onToggleProgress={handleToggleProgress}
              onExpandModule={(modId) => fetchModuleLessons(modId)}
              user={user}
            />

            <div className="flex-1 w-full">
              {loadingLesson ? (
                <div className="flex h-96 flex-col items-center justify-center rounded-2xl border border-slate-200/80 bg-white p-8 animate-pulse">
                  <Loader2 size={28} className="animate-spin text-slate-600 mb-2" />
                  <span className="text-xs font-medium text-slate-700">Loading Research Guide...</span>
                </div>
              ) : (
                <LessonCard
                  lesson={currentLesson}
                  user={user}
                  profile={profile}
                  onToggleProgress={handleToggleProgress}
                  onOpenMentor={handleOpenAIMentor}
                />
              )}
            </div>
          </div>
        )}

      </div>
    </WorkspaceLayout>
  );
};

export default AcademyHub;
