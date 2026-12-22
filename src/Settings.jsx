import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { supabase } from './supabaseClient'
import { BASE_URL, fetchWithTimeout } from './utils/api'
import { getSessionAccessTokenSafe, invalidateWorkspaceCache } from './utils/workspaceCache'
import { buildShareUrl } from './utils/shareUtils'
import { handlePasswordResetDeviceOverride } from './utils/deviceSync'
import { validatePassword } from './utils/passwordPolicy'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  User, Lock, Mail, Loader2, Save, Compass, X, ShieldCheck, 
  Database, Laptop, Smartphone, Check, Eye, EyeOff, FileDown, 
  Trash2, Key, GraduationCap, Building2, BookOpen, ExternalLink,
  HelpCircle, RotateCcw, ArrowRight, Bell, Send, Sparkles, Globe, PlayCircle
} from 'lucide-react'
import WorkspaceLayout from './components/WorkspaceLayout'
import InterestSelector from './components/intelligence/InterestSelector'
import {
  getPreferredCitationStyle,
  SUPPORTED_CITATION_STYLES
} from './utils/citationUtils'
import {
  canPersistPreferences,
  getEffectiveConsent,
  openCookiePreferences,
  subscribeToConsentChanges,
} from './utils/cookieConsent'
import {
  PORTAL_GUIDE_LIST,
  hasSeenPageGuide,
  resetPageGuide,
  resetAllPageGuides
} from './utils/pageGuideConfig'
import {
  fetchWelcomeTutorialConfig,
  isValidYoutubeVideoId,
  openFounderWelcomeModal
} from './utils/welcomeTutorial'

const ACADEMIC_STATUS_OPTIONS = [
  'Undergraduate Student',
  'Master\'s Candidate',
  'Ph.D. Researcher',
  'Postdoctoral Fellow',
  'Assistant Professor',
  'Principal Investigator / Professor',
  'Industry Researcher',
  'Independent Researcher'
]

const CUSTOM_FIELD_OPTION = 'Other (Custom Field)'

const ACADEMIC_FIELDS = [
  'Genetic Eng. & Biotech (GEB)',
  'Pharmacy & Pharmacology',
  'Computer Science & AI',
  'Medicine & Biomedical Sciences',
  'Physics & Astronomy',
  'Chemistry & Materials Science',
  'Engineering & Technology',
  'Business, Finance & Economics',
  'Social & Behavioral Sciences',
  'Psychology & Neuroscience',
  'Law & Legal Studies',
  'Public Policy & International Relations',
  'Environmental Sciences',
  'Mathematics & Statistics',
  'Humanities, Arts & History',
  'Education & Pedagogy',
  CUSTOM_FIELD_OPTION
]

const FIELD_TO_DISCIPLINES_MAP = {
  'Genetic Eng. & Biotech (GEB)': ['Molecular Biology & Genetics', 'Genomics & Precision Medicine'],
  'Pharmacy & Pharmacology': ['Pharmacology & Drug Discovery'],
  'Computer Science & AI': ['Artificial Intelligence & Machine Learning', 'Data Science & Big Data Analytics'],
  'Medicine & Biomedical Sciences': ['Clinical Medicine & Epidemiology', 'Public Health & Global Medicine'],
  'Physics & Astronomy': ['Quantum Computing & Physics', 'Astrophysics & Cosmology'],
  'Chemistry & Materials Science': ['Organic & Inorganic Chemistry', 'Materials Science & Nanotechnology'],
  'Engineering & Technology': ['Structural Engineering & Smart Materials', 'Robotics & Autonomous Systems'],
  'Business, Finance & Economics': ['Econometrics & Microeconomics', 'Macroeconomics & Monetary Policy'],
  'Social & Behavioral Sciences': ['Social Psychology & Sociology'],
  'Psychology & Neuroscience': ['Neuroscience & Brain Science', 'Cognitive Science & Psychology'],
  'Law & Legal Studies': ['Philosophy of Mind & AI Ethics'],
  'Public Policy & International Relations': ['Macroeconomics & Monetary Policy'],
  'Environmental Sciences': ['Climate Change & Environmental Science'],
  'Mathematics & Statistics': ['Applied Mathematics & Chaos Theory', 'Data Science & Big Data Analytics'],
  'Humanities, Arts & History': ['Social Psychology & Sociology'],
  'Education & Pedagogy': ['Developmental Psychology'],
}

const CITATION_STYLES = [
  { id: 'apa', name: 'APA 7th Edition (Author, Year)' },
  { id: 'ieee', name: 'IEEE (Numbered References)' },
  { id: 'mla', name: 'MLA 9th Edition' },
  { id: 'chicago', name: 'Chicago (Notes & Bibliography)' },
  { id: 'harvard', name: 'Harvard Reference Format' },
  { id: 'bibtex', name: 'BibTeX (LaTeX / Zotero)' }
]

const Settings = ({ user }) => {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const initialTab = searchParams.get('tab') || 'profile'

  // Navigation Tabs: 'profile', 'intelligence', 'security', 'data', 'notifications', 'tutorials'
  const [activeTab, setActiveTab] = useState(initialTab)
  
  // Loading & Saving States
  const [loading, setLoading] = useState(true)
  const [savingProfile, setSavingProfile] = useState(false)
  const [savingSecurity, setSavingSecurity] = useState(false)
  const [exportingData, setExportingData] = useState(false)
  
  // Tab 1: Profile & Academic Identity
  const [fullName, setFullName] = useState('')
  const [academicStatus, setAcademicStatus] = useState('')
  const [academicField, setAcademicField] = useState('')
  const [customAcademicField, setCustomAcademicField] = useState('')
  const [institution, setInstitution] = useState('')
  const [orcidId, setOrcidId] = useState('')
  const [googleScholarUrl, setGoogleScholarUrl] = useState('')

  // Tab 2: Research Intelligence & Feeds
  const [userInterests, setUserInterests] = useState({ disciplines: [], keywords: [] })
  const [showInterestModal, setShowInterestModal] = useState(false)
  const [citationStyle, setCitationStyle] = useState(() => getPreferredCitationStyle())

  // Tab 3: Security & Connected Devices
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [devices, setDevices] = useState([])

  // Tab 4: Live Cookie & Privacy Consent State
  const [cookieConsentState, setCookieConsentState] = useState(() => getEffectiveConsent())

  useEffect(() => {
    return subscribeToConsentChanges((nextConsent) => {
      setCookieConsentState(nextConsent)
    })
  }, [])

  // Tab 5: Interactive Tutorials
  const [guideStateVersion, setGuideStateVersion] = useState(0)
  const [tutorialsRestarted, setTutorialsRestarted] = useState(false)
  const [founderTutorialConfig, setFounderTutorialConfig] = useState(null)

  useEffect(() => {
    let active = true
    if (activeTab === 'tutorials') {
      fetchWelcomeTutorialConfig().then((cfg) => {
        if (active) setFounderTutorialConfig(cfg || null)
      })
    }
    return () => { active = false }
  }, [activeTab])

  // Tab 6: Weekly Digest & In-App Reminder Preferences
  const [weeklyDigestEnabled, setWeeklyDigestEnabled] = useState(true)
  const [inAppRemindersEnabled, setInAppRemindersEnabled] = useState(true)
  const [savingPrefs, setSavingPrefs] = useState(false)
  const [isFounderAdmin, setIsFounderAdmin] = useState(false)
  const [autoSendEnabled, setAutoSendEnabled] = useState(false)
  const [dailyCap, setDailyCap] = useState(65)
  const [previewField, setPreviewField] = useState('')
  const [sendingPreview, setSendingPreview] = useState(false)
  const [previewResult, setPreviewResult] = useState(null)

  // Opt-In Public Researcher Profile (/researcher/<username>) — OFF by default
  const [publicProfileEnabled, setPublicProfileEnabled] = useState(false)
  const [publicUsername, setPublicUsername] = useState('')
  const [publicBio, setPublicBio] = useState('')
  const [savingPublicProfile, setSavingPublicProfile] = useState(false)

  useEffect(() => {
    const urlTab = searchParams.get('tab')
    if (urlTab && ['profile', 'intelligence', 'security', 'data', 'notifications', 'tutorials'].includes(urlTab)) {
      Promise.resolve().then(() => setActiveTab(urlTab))
    }
  }, [searchParams])

  const userId = user?.id
  const userRef = useRef(user)
  const hasLoadedOnceRef = useRef(false)
  useEffect(() => {
    userRef.current = user
  }, [user])

  // Fetch Connected Devices
  const fetchDevices = useCallback(async () => {
    const uid = userRef.current?.id
    if (!uid) return
    try {
      const { data } = await Promise.race([
        supabase
          .from('user_devices')
          .select('*')
          .eq('user_id', uid)
          .order('created_at', { ascending: false }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Devices query timeout')), 10000)),
      ])
      if (data) setDevices(data)
    } catch (e) {
      console.error("Error fetching devices:", e)
    }
  }, [])

  // Fetch Profile & User Metadata (single token lookup + parallel bounded fetches)
  const fetchProfile = useCallback(async () => {
    const currentUser = userRef.current
    const uid = currentUser?.id
    if (!uid) {
      setLoading(false)
      return
    }
    try {
      if (!hasLoadedOnceRef.current) {
        setLoading(true)
      }

      const token = await getSessionAccessTokenSafe()
      const authHeaders = token ? { Authorization: `Bearer ${token}` } : null
      const withCap = (promise, ms = 10000) =>
        Promise.race([
          promise,
          new Promise((_, reject) => setTimeout(() => reject(new Error('Settings query timeout')), ms)),
        ])

      const [, profileRes, prefRes, pubRes, intRes] = await Promise.allSettled([
        fetchDevices(),
        withCap(
          supabase
            .from('profiles')
            .select('full_name, academic_field, academic_status, institution, orcid_id, google_scholar_url')
            .eq('id', uid)
            .maybeSingle(),
          10000
        ),
        authHeaders
          ? fetchWithTimeout(`${BASE_URL}/api/retention/preferences`, { headers: authHeaders }, 12000)
          : Promise.resolve(null),
        authHeaders
          ? fetchWithTimeout(`${BASE_URL}/api/profile/public-settings`, { headers: authHeaders }, 12000)
          : Promise.resolve(null),
        authHeaders
          ? fetchWithTimeout(`${BASE_URL}/api/intelligence/user-interests`, { headers: authHeaders }, 12000)
          : Promise.resolve(null),
      ])

      const profile =
        profileRes.status === 'fulfilled' && !profileRes.value?.error
          ? profileRes.value?.data
          : null

      const meta = currentUser?.user_metadata || {}
      const loadedName = profile?.full_name || meta.full_name || meta.name || ''
      const loadedField = profile?.academic_field || meta.academic_field || ''
      const loadedStatus = profile?.academic_status || meta.academic_status || ''
      const presetFieldsOnly = ACADEMIC_FIELDS.filter((f) => f !== CUSTOM_FIELD_OPTION)

      setFullName(loadedName)
      setAcademicStatus(loadedStatus)
      if (loadedField && !presetFieldsOnly.includes(loadedField)) {
        setAcademicField(CUSTOM_FIELD_OPTION)
        setCustomAcademicField(loadedField)
      } else {
        setAcademicField(loadedField)
        setCustomAcademicField('')
      }

      setInstitution(profile?.institution || meta.institution || '')
      setOrcidId(profile?.orcid_id || meta.orcid_id || '')
      setGoogleScholarUrl(profile?.google_scholar_url || meta.google_scholar_url || '')

      if (prefRes.status === 'fulfilled' && prefRes.value?.ok) {
        try {
          const pData = await prefRes.value.json()
          setWeeklyDigestEnabled(pData.weekly_digest_enabled !== false)
          setInAppRemindersEnabled(pData.in_app_reminders_enabled !== false)
          setIsFounderAdmin(Boolean(pData.is_admin))
          setAutoSendEnabled(Boolean(pData.auto_send_enabled))
          if (pData.daily_cap) setDailyCap(pData.daily_cap)
        } catch (e) {
          console.error('Error parsing retention preferences:', e)
        }
      }

      if (pubRes.status === 'fulfilled' && pubRes.value?.ok) {
        try {
          const pubData = await pubRes.value.json()
          setPublicProfileEnabled(Boolean(pubData.public_profile_enabled))
          setPublicUsername(pubData.public_username || '')
          setPublicBio(pubData.public_bio || '')
        } catch {
          // quiet fallback
        }
      }

      if (intRes.status === 'fulfilled' && intRes.value?.ok) {
        try {
          const intData = await intRes.value.json()
          if (intData.interests) setUserInterests(intData.interests)
        } catch (e) {
          console.error('Error parsing user interests:', e)
        }
      }

      if (profileRes.status === 'rejected') {
        console.warn('Settings profile query failed/timed out:', profileRes.reason)
      }
    } catch (err) {
      console.error('Error loading settings:', err)
      toast.error('Some account settings could not be refreshed.')
    } finally {
      hasLoadedOnceRef.current = true
      setLoading(false)
    }
  }, [fetchDevices])

  useEffect(() => {
    let active = true
    window.scrollTo(0, 0)
    if (userId) {
      Promise.resolve().then(() => {
        if (active) fetchProfile()
      })
    } else {
      navigate('/auth')
    }
    return () => { active = false }
  }, [userId, navigate, fetchProfile])

  // Save Tab 1: Profile & Identity
  const handleSaveProfile = async (e) => {
    e.preventDefault()
    const effectiveField = academicField === CUSTOM_FIELD_OPTION
      ? customAcademicField.trim()
      : academicField.trim()

    if (academicField === CUSTOM_FIELD_OPTION && !effectiveField) {
      toast.error('Please enter your custom academic field.')
      return
    }

    const cleanOrcid = orcidId.trim()
    const cleanScholar = googleScholarUrl.trim()
    const cleanInstitution = institution.trim()

    setSavingProfile(true)

    try {
      const token = await getSessionAccessTokenSafe()
      if (!token) throw new Error('Your session expired. Please sign in again.')

      // 1. Commit strictly whitelisted fields to public.profiles FIRST via server endpoint
      const saveRes = await fetchWithTimeout(`${BASE_URL}/api/auth/profile`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          full_name: fullName.trim(),
          academic_field: effectiveField,
          academic_status: academicStatus.trim(),
          institution: cleanInstitution,
          orcid_id: cleanOrcid,
          google_scholar_url: cleanScholar
        })
      }, 15000)

      const saveData = await saveRes.json().catch(() => ({}))
      if (!saveRes.ok) {
        throw new Error(saveData.detail || 'Failed to update academic profile.')
      }

      // 2. Sync Supabase Auth User Metadata non-fatally AFTER DB commit (prevents USER_UPDATED race)
      try {
        await supabase.auth.updateUser({
          data: {
            full_name: fullName.trim(),
            academic_field: effectiveField,
            academic_status: academicStatus.trim(),
            institution: cleanInstitution,
            orcid_id: cleanOrcid,
            google_scholar_url: cleanScholar
          }
        })
      } catch (authErr) {
        console.warn('[Settings] Auth metadata mirror skipped (DB saved):', authErr)
      }

      // 3. Bidirectional sync with user_interests for News Hub, Digest & Opportunities
      if (effectiveField) {
        const mappedDiscs = FIELD_TO_DISCIPLINES_MAP[effectiveField] || [effectiveField]
        const existingDiscs = Array.isArray(userInterests?.disciplines) ? userInterests.disciplines : []
        const mergedDiscs = [...new Set([...mappedDiscs, ...existingDiscs])].slice(0, 7)
        const existingKws = Array.isArray(userInterests?.keywords) ? userInterests.keywords : []
        const mergedKws = [...new Set([effectiveField, ...existingKws])].slice(0, 10)

        setUserInterests((prev) => ({ ...prev, disciplines: mergedDiscs, keywords: mergedKws }))
        try {
          await fetch(`${BASE_URL}/api/intelligence/user-interests`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              disciplines: mergedDiscs,
              keywords: mergedKws,
              preferred_types: userInterests?.preferred_types || []
            })
          })
        } catch (syncErr) {
          console.warn('[Settings] Could not sync research interests:', syncErr)
        }
      }

      // 4. Invalidate cached workspace entitlements & dispatch global sync events
      invalidateWorkspaceCache('all')
      window.dispatchEvent(new Event('credits_updated'))
      window.dispatchEvent(new Event('profileUpdated'))
      toast.success('Academic profile & research interests synced!')
    } catch (err) {
      console.error('Profile update error:', err)
      toast.error(err.message || 'Failed to update profile.')
    } finally {
      setSavingProfile(false)
    }
  }

  const handleSavePublicProfileSettings = async () => {
    setSavingPublicProfile(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) throw new Error('Authentication required')
      const res = await fetch(`${BASE_URL}/api/profile/public-settings`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          public_profile_enabled: publicProfileEnabled,
          public_username: publicUsername.trim(),
          public_bio: publicBio.trim()
        })
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.detail || 'Could not update Public Profile settings.')
      setPublicProfileEnabled(Boolean(data.public_profile_enabled))
      setPublicUsername(data.public_username || '')
      setPublicBio(data.public_bio || '')
      toast.success(data.public_profile_enabled ? 'Public Researcher Profile saved & enabled!' : 'Public Researcher Profile saved (currently private).')
    } catch (err) {
      toast.error(err.message || 'Failed to save Public Profile settings.')
    } finally {
      setSavingPublicProfile(false)
    }
  }

  // Save Tab 2: Intelligence & Preferences
  const handleUnpickInterest = async (disc) => {
    const updated = (userInterests.disciplines || []).filter(d => d !== disc)
    setUserInterests(prev => ({ ...prev, disciplines: updated }))
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (session?.access_token) {
        await fetch(`${BASE_URL}/api/intelligence/user-interests`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session.access_token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ disciplines: updated })
        })
        toast.success('Research interest removed')
      }
    } catch (e) {
      console.error('Error updating interests:', e)
    }
  }

  const handleSaveInterestsFromModal = async (newDisciplines) => {
    const existingKws = Array.isArray(userInterests?.keywords) ? userInterests.keywords : []
    setUserInterests(prev => ({ ...prev, disciplines: newDisciplines }))
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (session?.access_token) {
        await fetch(`${BASE_URL}/api/intelligence/user-interests`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session.access_token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            disciplines: newDisciplines,
            keywords: existingKws,
            preferred_types: userInterests?.preferred_types || []
          })
        })
        window.dispatchEvent(new Event('profileUpdated'))
        toast.success('Research interests updated')
      }
    } catch (e) {
      console.error('Error saving interests:', e)
    } finally {
      setShowInterestModal(false)
    }
  }

  const handleSaveCitationStyle = (styleId) => {
    const clean = SUPPORTED_CITATION_STYLES.includes(styleId) ? styleId : 'apa'
    setCitationStyle(clean)
    if (canPersistPreferences()) {
      localStorage.setItem('scholarhub_citation_style', clean)
      toast.success('Default citation format updated')
    } else {
      toast.info('Citation format applied for this session. Enable Workspace Preferences in Cookie Preferences to save across visits.')
    }
  }

  // Save Tab 3: Security & Password Update
  const handleSaveSecurity = async (e) => {
    e.preventDefault()
    
    const pwdCheck = validatePassword(password)
    if (!pwdCheck.isValid) {
      toast.error(pwdCheck.errorMessage)
      return
    }

    if (password !== confirmPassword) {
      toast.error('Passwords do not match.')
      return
    }

    setSavingSecurity(true)
    try {
      const { error: passError } = await supabase.auth.updateUser({ password })
      if (passError) throw passError
      
      // Override device sessions on password reset for security
      await handlePasswordResetDeviceOverride(user.id)
      
      setPassword('')
      setConfirmPassword('')
      toast.success('Password updated successfully! Other sessions secured.')
    } catch (err) {
      console.error('Security update error:', err)
      toast.error(err.message || 'Failed to update password.')
    } finally {
      setSavingSecurity(false)
    }
  }

  // Save Tab 4: Export Library Data
  const handleExportUserData = async () => {
    setExportingData(true)
    try {
      // 1. Fetch all user bookmarks
      const { data: bookmarks } = await supabase
        .from('bookmarks')
        .select('*')
        .eq('user_id', user.id)

      // 2. Fetch all user audit records
      const { data: audits } = await supabase
        .from('audit_history')
        .select('*')
        .eq('user_id', user.id)

      const exportPayload = {
        scholarhub_version: '2.0.0',
        export_date: new Date().toISOString(),
        user: {
          id: user.id,
          email: user.email,
          full_name: fullName,
          academic_field: academicField,
          academic_status: academicStatus
        },
        saved_papers_count: bookmarks?.length || 0,
        saved_papers: bookmarks || [],
        audit_history_count: audits?.length || 0,
        audit_history: audits || []
      }

      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(exportPayload, null, 2))
      const downloadAnchor = document.createElement('a')
      downloadAnchor.setAttribute("href", dataStr)
      downloadAnchor.setAttribute("download", `scholarhub_library_export_${new Date().toISOString().split('T')[0]}.json`)
      document.body.appendChild(downloadAnchor)
      downloadAnchor.click()
      downloadAnchor.remove()

      toast.success('Library data exported as JSON!')
    } catch (err) {
      console.error('Export error:', err)
      toast.error('Failed to export data.')
    } finally {
      setExportingData(false)
    }
  }

  // Clear Application Cache
  const handleClearCache = () => {
    localStorage.removeItem('scholarhub_search_history')
    localStorage.removeItem('scholarhub_draft_notes')
    toast.success('Local application cache cleared.')
  }

  const handleToggleRetentionPref = async (fieldKey, nextVal) => {
    if (savingPrefs) return
    const prevDigest = weeklyDigestEnabled
    const prevBell = inAppRemindersEnabled
    if (fieldKey === 'weekly_digest_enabled') setWeeklyDigestEnabled(nextVal)
    if (fieldKey === 'in_app_reminders_enabled') setInAppRemindersEnabled(nextVal)

    setSavingPrefs(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) throw new Error('Session expired')
      const res = await fetch(`${BASE_URL}/api/retention/preferences`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ [fieldKey]: nextVal })
      })
      if (!res.ok) throw new Error('Could not save preference')
      window.dispatchEvent(new Event('scholarhub:reminders-updated'))
      toast.success(
        fieldKey === 'weekly_digest_enabled'
          ? (nextVal ? 'Weekly Discipline Digest enabled.' : 'Weekly Discipline Digest paused.')
          : (nextVal ? 'In-app reminders enabled.' : 'In-app reminders muted.')
      )
    } catch (err) {
      setWeeklyDigestEnabled(prevDigest)
      setInAppRemindersEnabled(prevBell)
      toast.error(err.message || 'Could not update preference.')
    } finally {
      setSavingPrefs(false)
    }
  }

  const handleSendTestDigest = async () => {
    if (sendingPreview) return
    setSendingPreview(true)
    setPreviewResult(null)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) throw new Error('Session expired')
      const res = await fetch(`${BASE_URL}/api/retention/digest/send-test`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          override_field: previewField.trim() || null
        })
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.detail || 'Could not send test digest email.')
      setPreviewResult(data)
      toast.success(`Test Weekly Digest sent to ${data.recipient}!`)
    } catch (err) {
      toast.error(err.message || 'Failed to send test digest.')
    } finally {
      setSendingPreview(false)
    }
  }

  const handleRestartAllTutorials = () => {
    resetAllPageGuides(user?.id)
    setGuideStateVersion((v) => v + 1)
    setTutorialsRestarted(true)
    toast.success("Tutorials enabled! You'll see the step-by-step guide again as you visit each page.")
  }

  const handleLaunchPortalTutorial = (portalItem) => {
    resetPageGuide(user?.id, portalItem.key)
    setGuideStateVersion((v) => v + 1)
    navigate(portalItem.route)
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FDFDFC] flex flex-col items-center justify-center gap-4">
        <div className="relative">
          <div className="w-14 h-14 border-4 border-blue-100 border-t-blue-600 rounded-full animate-spin"></div>
          <div className="absolute inset-0 flex items-center justify-center">
            <User size={20} className="text-blue-600" />
          </div>
        </div>
        <span className="text-xs font-black text-slate-600 uppercase tracking-[0.25em] animate-pulse">Loading Settings...</span>
      </div>
    )
  }

  const tabs = [
    { id: 'profile', label: 'Academic Identity', icon: <User size={16} />, desc: 'Personal info & institution' },
    { id: 'intelligence', label: 'Research Feeds', icon: <Compass size={16} />, desc: 'Niche interests & citations' },
    { id: 'notifications', label: 'Emails & Reminders', icon: <Bell size={16} />, desc: 'Weekly digest & bell nudges' },
    { id: 'security', label: 'Security & Devices', icon: <ShieldCheck size={16} />, desc: 'Password & active sessions' },
    { id: 'data', label: 'Data & Privacy', icon: <Database size={16} />, desc: 'Export library & cache' },
    { id: 'tutorials', label: 'Tutorials', icon: <HelpCircle size={16} />, desc: 'Interactive page guides' }
  ]

  return (
    <WorkspaceLayout user={user}>
      <div className="max-w-6xl mx-auto w-full space-y-8 pb-16">
        
        {/* ─── Settings Header ─── */}
        <div className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                Account & Research Settings
              </h1>
              <p className="text-xs sm:text-sm font-medium text-slate-500 mt-1">
                Customize your academic identity, literature intelligence feeds, and security preferences.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-500 bg-slate-100 border border-slate-200 px-3 py-1.5 rounded-xl">
                {user.email}
              </span>
            </div>
          </div>

          {/* Tab Selector Navigation Pills */}
          <div className="flex items-center gap-1.5 sm:gap-2 mt-8 overflow-x-auto pb-1 scrollbar-none border-b border-slate-100">
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    setActiveTab(tab.id)
                    setSearchParams({ tab: tab.id }, { replace: true })
                  }}
                  className={`flex items-center gap-2 px-3.5 sm:px-4 py-2.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                    isActive 
                      ? 'bg-slate-900 text-white shadow-xs' 
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <span className={isActive ? 'text-blue-400' : 'text-slate-400'}>
                    {tab.icon}
                  </span>
                  <span>{tab.label}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* ─── Active Tab Content Panels ─── */}
        <div className="w-full">
          <AnimatePresence mode="wait">
            
            {/* ══════════════ TAB 1: ACADEMIC IDENTITY ══════════════ */}
            {activeTab === 'profile' && (
              <motion.div
                key="tab-profile"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 md:p-10 shadow-xs"
              >
                <div className="flex items-center gap-3 mb-8 pb-4 border-b border-slate-100">
                  <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                    <User size={20} />
                  </div>
                  <div>
                    <h2 className="text-lg font-black text-slate-900 tracking-tight">Academic Identity & Affiliation</h2>
                    <p className="text-xs font-medium text-slate-500">How you appear across research teams, papers, and supervisor outreach.</p>
                  </div>
                </div>

                <form onSubmit={handleSaveProfile} className="space-y-6 max-w-3xl">
                  
                  {/* Full Name & Email */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div className="space-y-2">
                      <label className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                        <User size={13} className="text-blue-500" />
                        Full Name
                      </label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. Dr. Jane Doe"
                        className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 outline-none focus:border-blue-500 focus:bg-white transition-all placeholder:text-slate-300"
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                        <Mail size={13} className="text-blue-500" />
                        Email Address
                      </label>
                      <input
                        type="email"
                        value={user.email}
                        readOnly
                        className="w-full px-4 py-3 bg-slate-100 border border-slate-200/80 rounded-xl text-sm font-semibold text-slate-500 outline-none cursor-not-allowed opacity-80"
                      />
                    </div>
                  </div>

                  {/* Academic Status & Field */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div className="space-y-2">
                      <label className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                        <GraduationCap size={13} className="text-indigo-500" />
                        Academic Status / Role
                      </label>
                      <select
                        value={academicStatus}
                        onChange={(e) => setAcademicStatus(e.target.value)}
                        className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 outline-none focus:border-blue-500 focus:bg-white transition-all cursor-pointer"
                      >
                        <option value="">Select status...</option>
                        {ACADEMIC_STATUS_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                        {academicStatus && !ACADEMIC_STATUS_OPTIONS.includes(academicStatus) && (
                          <option value={academicStatus}>{academicStatus}</option>
                        )}
                      </select>
                      <p className="text-[11px] font-medium text-slate-500 leading-normal">
                        Used to tailor Research Agent explanations, grant matches, and lab roles.
                      </p>
                    </div>

                    <div className="space-y-2">
                      <label className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                        <Compass size={13} className="text-blue-500" />
                        Primary Academic Field
                      </label>
                      <select
                        value={academicField}
                        onChange={(e) => setAcademicField(e.target.value)}
                        className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 outline-none focus:border-blue-500 focus:bg-white transition-all cursor-pointer"
                      >
                        <option value="">Select primary discipline...</option>
                        {ACADEMIC_FIELDS.map((fld) => (
                          <option key={fld} value={fld}>{fld}</option>
                        ))}
                      </select>
                      {academicField === CUSTOM_FIELD_OPTION && (
                        <input
                          type="text"
                          value={customAcademicField}
                          onChange={(e) => setCustomAcademicField(e.target.value)}
                          placeholder="Enter your specific discipline (e.g. Urban Planning, Islamic Finance)"
                          className="w-full mt-2 px-4 py-2.5 bg-white border border-blue-300 rounded-xl text-sm font-bold text-slate-900 outline-none focus:border-blue-500 transition-all placeholder:text-slate-400"
                        />
                      )}
                      <p className="text-[11px] font-medium text-slate-500 leading-normal">
                        Automatically syncs with your Research News feed, Weekly Digest, and AI prompts.
                      </p>
                    </div>
                  </div>

                  {/* Institution & Lab */}
                  <div className="space-y-2">
                    <label className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <Building2 size={13} className="text-emerald-500" />
                      University / Institution / Lab Affiliation
                    </label>
                    <input
                      type="text"
                      value={institution}
                      onChange={(e) => setInstitution(e.target.value)}
                      placeholder="e.g. Harvard University, Dept. of Genetics"
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 outline-none focus:border-blue-500 focus:bg-white transition-all placeholder:text-slate-300"
                    />
                  </div>

                  {/* ORCID iD & Google Scholar */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div className="space-y-2">
                      <label className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                        <BookOpen size={13} className="text-violet-500" />
                        ORCID iD
                      </label>
                      <input
                        type="text"
                        value={orcidId}
                        onChange={(e) => setOrcidId(e.target.value)}
                        placeholder="0000-0002-1825-0097"
                        className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 outline-none focus:border-blue-500 focus:bg-white transition-all placeholder:text-slate-300"
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                        <ExternalLink size={13} className="text-amber-500" />
                        Google Scholar Profile URL
                      </label>
                      <input
                        type="url"
                        value={googleScholarUrl}
                        onChange={(e) => setGoogleScholarUrl(e.target.value)}
                        placeholder="https://scholar.google.com/citations?user=..."
                        className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 outline-none focus:border-blue-500 focus:bg-white transition-all placeholder:text-slate-300"
                      />
                    </div>
                  </div>

                  <div className="pt-4">
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="px-6 py-3.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-black uppercase tracking-wider rounded-xl transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      {savingProfile ? (
                        <>
                          <Loader2 size={16} className="animate-spin" />
                          <span>Saving Changes...</span>
                        </>
                      ) : (
                        <>
                          <Save size={16} />
                          <span>Save Academic Profile</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>

                {/* Opt-In Public Researcher Portfolio (/researcher/<username>) */}
                <div className="mt-8 pt-8 border-t border-slate-200 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                        <Globe size={16} className="text-[#315CFF]" />
                        <span>Opt-In Public Researcher Profile</span>
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Off by default. When enabled, showcases ONLY reports &amp; collections you explicitly publish to the Public Research Library. Never exposes emails, private sessions, or labs.
                      </p>
                    </div>
                    <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-100 border border-slate-200 text-xs font-extrabold text-slate-800 cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={publicProfileEnabled}
                        onChange={(e) => setPublicProfileEnabled(e.target.checked)}
                        className="w-4 h-4 accent-[#315CFF]"
                      />
                      <span>{publicProfileEnabled ? 'Publicly Enabled' : 'Private (Off)'}</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-black uppercase tracking-wider text-slate-600">
                        Public Username Handle
                      </label>
                      <input
                        type="text"
                        value={publicUsername}
                        onChange={(e) => setPublicUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))}
                        placeholder="e.g. arup-research"
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 outline-none focus:border-[#315CFF]"
                      />
                      {publicProfileEnabled && publicUsername && (
                        <a
                          href={buildShareUrl(`/researcher/${publicUsername}`)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] font-bold text-[#315CFF] hover:underline inline-flex items-center gap-1"
                        >
                          {buildShareUrl(`/researcher/${publicUsername}`)} <ExternalLink size={11} />
                        </a>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[11px] font-black uppercase tracking-wider text-slate-600">
                        Short Public Bio (Optional)
                      </label>
                      <input
                        type="text"
                        value={publicBio}
                        onChange={(e) => setPublicBio(e.target.value)}
                        placeholder="Focus areas or research summary (max 280 chars)"
                        maxLength={280}
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 outline-none focus:border-[#315CFF]"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleSavePublicProfileSettings}
                    disabled={savingPublicProfile}
                    className="px-5 py-2.5 bg-[#315CFF] hover:bg-[#2547d0] disabled:opacity-50 text-white rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                  >
                    {savingPublicProfile ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                    <span>Save Public Profile Settings</span>
                  </button>
                </div>
              </motion.div>
            )}

            {/* ══════════════ TAB 2: RESEARCH INTELLIGENCE ══════════════ */}
            {activeTab === 'intelligence' && (
              <motion.div
                key="tab-intelligence"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 md:p-10 shadow-xs space-y-8"
              >
                <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
                  <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
                    <Compass size={20} />
                  </div>
                  <div>
                    <h2 className="text-lg font-black text-slate-900 tracking-tight">Research Intelligence & Personalization</h2>
                    <p className="text-xs font-medium text-slate-500">Fine-tune your automated paper discovery feeds and default citation outputs.</p>
                  </div>
                </div>

                {/* Research Disciplines Manager */}
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-black text-slate-900">Active Research Disciplines & Topics</h3>
                      <p className="text-xs font-medium text-slate-500">These topics power your personalized Academic News Hub and trending paper alerts.</p>
                    </div>

                    <button
                      onClick={() => setShowInterestModal(true)}
                      className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer shrink-0"
                    >
                      + Add / Manage Topics
                    </button>
                  </div>

                  {userInterests.disciplines && userInterests.disciplines.length > 0 ? (
                    <div className="flex flex-wrap gap-2 pt-2">
                      {userInterests.disciplines.map((item) => (
                        <span
                          key={item}
                          className="inline-flex items-center gap-2 rounded-xl bg-slate-100 border border-slate-200/90 px-3.5 py-2 text-xs font-bold text-slate-800 shadow-2xs"
                        >
                          <span>{item}</span>
                          <button
                            onClick={() => handleUnpickInterest(item)}
                            className="text-slate-400 hover:text-red-600 transition-colors cursor-pointer"
                            title="Remove topic"
                          >
                            <X size={13} />
                          </button>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-400 font-medium bg-slate-50">
                      No personalized research disciplines chosen yet. Click "+ Add / Manage Topics" above to curate your feed.
                    </div>
                  )}
                </div>

                {/* Citation Format Preference */}
                <div className="space-y-4 pt-6 border-t border-slate-100">
                  <div>
                    <h3 className="text-sm font-black text-slate-900">Default Citation Format</h3>
                    <p className="text-xs font-medium text-slate-500">Applied automatically across paper detail views and BibTeX exports.</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {CITATION_STYLES.map((style) => {
                      const isSelected = citationStyle === style.id
                      return (
                        <button
                          key={style.id}
                          type="button"
                          onClick={() => handleSaveCitationStyle(style.id)}
                          className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                            isSelected 
                              ? 'bg-blue-50/60 border-blue-500 text-blue-950 font-black shadow-xs ring-1 ring-blue-500' 
                              : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 font-bold'
                          }`}
                        >
                          <span className="text-xs">{style.name}</span>
                          {isSelected && <Check size={16} className="text-blue-600 shrink-0" />}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Interest Selector Modal */}
                {showInterestModal && (
                  <InterestSelector
                    initialSelected={userInterests.disciplines || []}
                    onSave={handleSaveInterestsFromModal}
                    onClose={() => setShowInterestModal(false)}
                    isModal={true}
                  />
                )}
              </motion.div>
            )}

            {/* ══════════════ TAB 3: SECURITY & SESSIONS ══════════════ */}
            {activeTab === 'security' && (
              <motion.div
                key="tab-security"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 md:p-10 shadow-xs space-y-8"
              >
                <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
                  <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                    <ShieldCheck size={20} />
                  </div>
                  <div>
                    <h2 className="text-lg font-black text-slate-900 tracking-tight">Security & Device Sessions</h2>
                    <p className="text-xs font-medium text-slate-500">Manage password credentials and active device authorizations.</p>
                  </div>
                </div>

                {/* Update Password Form */}
                <form onSubmit={handleSaveSecurity} className="space-y-5 max-w-xl">
                  <h3 className="text-sm font-black text-slate-900">Change Account Password</h3>

                  <div className="space-y-2">
                    <label className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <Key size={13} className="text-blue-500" />
                      New Password
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="At least 6 characters"
                        minLength={6}
                        className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 outline-none focus:border-blue-500 focus:bg-white transition-all placeholder:text-slate-300 pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <Lock size={13} className="text-blue-500" />
                      Confirm New Password
                    </label>
                    <input
                      type="password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-type new password"
                      minLength={6}
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 outline-none focus:border-blue-500 focus:bg-white transition-all placeholder:text-slate-300"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={savingSecurity}
                    className="px-6 py-3.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-black uppercase tracking-wider rounded-xl transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {savingSecurity ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        <span>Updating Password...</span>
                      </>
                    ) : (
                      <>
                        <Lock size={16} />
                        <span>Update Password & Re-authenticate</span>
                      </>
                    )}
                  </button>
                </form>

                {/* Active Sessions List */}
                <div className="space-y-4 pt-6 border-t border-slate-100">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-black text-slate-900">Registered Devices ({devices.length} / 2)</h3>
                      <p className="text-xs font-medium text-slate-500">Revoke sessions you no longer recognize.</p>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {devices.map((dev) => {
                      const isCurrent = dev.device_id === localStorage.getItem('scholarhub_device_id')
                      const isMobile = dev.device_name?.toLowerCase().includes('mobile') || dev.device_name?.toLowerCase().includes('phone')

                      return (
                        <div key={dev.device_id} className={`flex items-center justify-between p-4 rounded-2xl border ${
                          isCurrent ? 'bg-blue-50/50 border-blue-200' : 'bg-slate-50 border-slate-200/80'
                        }`}>
                          <div className="flex items-center gap-3">
                            <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                              isCurrent ? 'bg-blue-600 text-white shadow-xs shadow-blue-200' : 'bg-slate-200 text-slate-700'
                            }`}>
                              {isMobile ? <Smartphone size={16} /> : <Laptop size={16} />}
                            </div>
                            <div>
                              <div className="text-xs font-black text-slate-900 flex items-center gap-2">
                                <span>{dev.device_name || 'Authorized Device'}</span>
                                {isCurrent && (
                                  <span className="text-[9px] font-black uppercase text-blue-600 bg-blue-100 px-2 py-0.5 rounded-full">
                                    Current
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] font-medium text-slate-400">ID: {dev.device_id.substring(0, 12)}...</span>
                            </div>
                          </div>

                          {!isCurrent && (
                            <button
                              onClick={async () => {
                                const { error } = await supabase.from('user_devices').delete().eq('device_id', dev.device_id).eq('user_id', user.id)
                                if (!error) {
                                  setDevices(devices.filter(d => d.device_id !== dev.device_id))
                                  toast.success("Device revoked.")
                                } else {
                                  toast.error("Failed to revoke device.")
                                }
                              }}
                              className="p-2 text-red-500 hover:bg-red-50 rounded-xl transition-colors cursor-pointer"
                              title="Revoke session"
                            >
                              <X size={16} />
                            </button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>

              </motion.div>
            )}

            {/* ══════════════ TAB 4: DATA & PRIVACY ══════════════ */}
            {activeTab === 'data' && (
              <motion.div
                key="tab-data"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 md:p-10 shadow-xs space-y-8"
              >
                <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
                  <div className="w-10 h-10 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
                    <Database size={20} />
                  </div>
                  <div>
                    <h2 className="text-lg font-black text-slate-900 tracking-tight">Data Management & Privacy Retention</h2>
                    <p className="text-xs font-medium text-slate-500">Export your research library or clear local application memory.</p>
                  </div>
                </div>

                {/* Export Library Data */}
                <div className="p-6 bg-slate-50 border border-slate-200/80 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h3 className="text-sm font-black text-slate-900">Export Research Library & Audits</h3>
                    <p className="text-xs font-medium text-slate-500">Download a full JSON archive of all your bookmarked papers, notes, and audit history.</p>
                  </div>

                  <button
                    onClick={handleExportUserData}
                    disabled={exportingData}
                    className="px-5 py-3 bg-[#315CFF] hover:bg-[#2547d0] text-white text-xs font-black uppercase tracking-wider rounded-xl transition-all shadow-xs flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {exportingData ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        <span>Generating JSON...</span>
                      </>
                    ) : (
                      <>
                        <FileDown size={16} />
                        <span>Export Library (JSON)</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Clear Local Cache */}
                <div className="p-6 bg-slate-50 border border-slate-200/80 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h3 className="text-sm font-black text-slate-900">Clear Local Application Cache</h3>
                    <p className="text-xs font-medium text-slate-500">Cleans temporary search keywords and unsaved local drafts from your browser storage.</p>
                  </div>

                  <button
                    onClick={handleClearCache}
                    className="px-5 py-3 bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-2 shrink-0 cursor-pointer"
                  >
                    <Trash2 size={15} />
                    <span>Clear Local Cache</span>
                  </button>
                </div>

                {/* Cookie & Privacy Preferences */}
                <div className="p-6 bg-[#FAFAF8] border border-slate-200/80 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-2">
                    <h3 className="text-sm font-black text-slate-900">Cookie &amp; Privacy Preferences</h3>
                    <p className="text-xs font-medium text-slate-500">
                      Control optional workspace preferences and analytics cookies at any time. Essential authentication and security cookies stay active.
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                        cookieConsentState.analytics
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}>
                        Analytics: {cookieConsentState.analytics ? 'Enabled' : 'Disabled'}
                      </span>
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                        cookieConsentState.preferences
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}>
                        Workspace Preferences: {cookieConsentState.preferences ? 'Enabled' : 'Disabled'}
                      </span>
                      {cookieConsentState.gpcApplied && !cookieConsentState.hasExplicitChoice && (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                          Global Privacy Control Active
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={openCookiePreferences}
                    className="px-5 py-3 bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 shrink-0 cursor-pointer"
                  >
                    <ShieldCheck size={15} />
                    <span>Manage Cookie Preferences</span>
                  </button>
                </div>

                {/* Legal / Terms */}
                <div className="pt-4 text-xs font-medium text-slate-500 flex flex-wrap gap-4">
                  <span>ScholarHub strictly adheres to GDPR & academic data sovereignty.</span>
                  <a href="/terms" className="text-blue-600 font-bold hover:underline">Terms of Service</a>
                  <a href="/privacy" className="text-blue-600 font-bold hover:underline">Privacy Policy</a>
                </div>

              </motion.div>
            )}

            {/* ══════════════ TAB 5: TUTORIALS & PAGE GUIDES ══════════════ */}
            {activeTab === 'tutorials' && (
              <motion.div
                key="tab-tutorials"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 md:p-10 shadow-xs space-y-6"
              >
                <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
                  <div className="w-10 h-10 rounded-2xl bg-blue-50 text-[#315CFF] flex items-center justify-center font-bold shrink-0">
                    <HelpCircle size={20} />
                  </div>
                  <div>
                    <h2 className="text-lg font-black text-slate-900 tracking-tight">Interactive Tutorials &amp; Page Guides</h2>
                    <p className="text-xs font-medium text-slate-500">Replay our short step-by-step walkthroughs anytime you want a refresher.</p>
                  </div>
                </div>

                {/* Restart All Tutorials Card */}
                <div className="p-5 sm:p-6 bg-slate-50 border border-slate-200/80 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h3 className="text-sm font-black text-slate-900">Restart All Page Walkthroughs</h3>
                    <p className="text-xs font-medium text-slate-500 max-w-xl">
                      Skipped the welcome tours earlier? Reset them here so each portal gently walks you through its key features on your next visit.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleRestartAllTutorials}
                    className="px-5 py-3 bg-[#315CFF] hover:bg-[#2547d0] text-white text-xs font-black uppercase tracking-wider rounded-xl transition-all shadow-xs flex items-center justify-center gap-2 shrink-0 cursor-pointer"
                  >
                    <RotateCcw size={15} />
                    <span>Restart All Tutorials</span>
                  </button>
                </div>

                {tutorialsRestarted && (
                  <div className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                    <Check size={15} className="text-emerald-600 shrink-0" />
                    <span>Tutorials enabled! You&apos;ll see the step-by-step guide again as you visit each page.</span>
                  </div>
                )}

                {founderTutorialConfig?.is_enabled && isValidYoutubeVideoId(founderTutorialConfig.youtube_video_id) && (
                  <div className="p-5 sm:p-6 bg-[#FAFAF8] border border-slate-200/90 rounded-2xl space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-[10px] font-extrabold uppercase tracking-wider text-[#315CFF]">
                          <Sparkles size={11} /> A Quick Note from the Founder
                        </span>
                        <h3 className="text-base font-black text-[#0F172A] tracking-tight">
                          {founderTutorialConfig.title || 'Founder Walkthrough'}
                        </h3>
                        {(founderTutorialConfig.founder_name || founderTutorialConfig.founder_role) && (
                          <p className="text-xs font-semibold text-slate-500">
                            {founderTutorialConfig.founder_name}
                            {founderTutorialConfig.founder_name && founderTutorialConfig.founder_role ? ' · ' : ''}
                            {founderTutorialConfig.founder_role}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => openFounderWelcomeModal()}
                        className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-bold rounded-xl transition-colors inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <PlayCircle size={14} />
                        <span>Open Larger View</span>
                      </button>
                    </div>

                    {founderTutorialConfig.welcome_message && (
                      <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed font-medium">
                        {founderTutorialConfig.welcome_message}
                      </p>
                    )}

                    <div className="w-full max-w-2xl aspect-video rounded-xl overflow-hidden border border-slate-200 bg-slate-950 shadow-xs">
                      <iframe
                        src={`https://www.youtube-nocookie.com/embed/${founderTutorialConfig.youtube_video_id}?rel=0&modestbranding=1`}
                        title={founderTutorialConfig.title || 'Founder Walkthrough Video'}
                        referrerPolicy="strict-origin-when-cross-origin"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        className="w-full h-full border-0"
                      />
                    </div>
                  </div>
                )}

                {/* Quick 1-Click Launchers for Each Core Portal */}
                <div className="space-y-3" data-guide-version={guideStateVersion}>
                  <h3 className="text-xs font-black text-slate-500 uppercase tracking-wider">
                    Launch a Specific Portal Guide
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {PORTAL_GUIDE_LIST.map((item) => {
                      const alreadySeen = hasSeenPageGuide(user?.id, item.key)
                      return (
                        <div
                          key={item.key}
                          className="p-4 rounded-2xl border border-slate-200/90 bg-white flex flex-col justify-between gap-3 hover:border-blue-300 transition-colors"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-extrabold text-slate-900">{item.title}</span>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                  alreadySeen
                                    ? 'bg-slate-100 text-slate-600 border-slate-200'
                                    : 'bg-blue-50 text-[#315CFF] border-blue-200'
                                }`}
                              >
                                {alreadySeen ? `Completed · ${item.stepCount} steps` : `Ready to show · ${item.stepCount} steps`}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 leading-relaxed font-medium">
                              {item.summary}
                            </p>
                          </div>

                          <div className="flex justify-end pt-1">
                            <button
                              type="button"
                              onClick={() => handleLaunchPortalTutorial(item)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer"
                            >
                              <span>Launch Guide</span>
                              <ArrowRight size={13} />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>

                <p className="text-xs font-medium text-slate-500 pt-1">
                  Tip: You can also click the <strong className="text-slate-700">Guide (?)</strong> button in the top bar of any workspace to replay that page&apos;s walkthrough right on the spot.
                </p>
              </motion.div>
            )}

            {/* ══════════════ TAB 6: EMAILS & IN-APP REMINDERS ══════════════ */}
            {activeTab === 'notifications' && (
              <motion.div
                key="tab-notifications"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 md:p-10 shadow-xs space-y-6"
              >
                <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
                  <div className="w-10 h-10 rounded-2xl bg-blue-50 text-[#315CFF] flex items-center justify-center font-bold shrink-0">
                    <Bell size={20} />
                  </div>
                  <div>
                    <h2 className="text-lg font-black text-slate-900 tracking-tight">Email &amp; Reminder Preferences</h2>
                    <p className="text-xs font-medium text-slate-500">Control your weekly research brief and gentle in-app reminders. Login &amp; security emails are never turned off.</p>
                  </div>
                </div>

                {/* Toggle 1: Weekly Discipline Digest & Reminder Email */}
                <div className="p-5 sm:p-6 bg-slate-50 border border-slate-200/80 rounded-2xl flex items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Mail size={15} className="text-[#315CFF] shrink-0" />
                      <h3 className="text-sm font-black text-slate-900">Weekly Discipline Digest &amp; Reminder Email</h3>
                    </div>
                    <p className="text-xs font-medium text-slate-500 max-w-xl">
                      One calm email per week (every 7 days from your signup date) with 2–3 fresh papers in your field and a quick workspace reminder. Automatically pauses after 4 weeks of inactivity.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={weeklyDigestEnabled}
                    disabled={savingPrefs}
                    onClick={() => handleToggleRetentionPref('weekly_digest_enabled', !weeklyDigestEnabled)}
                    className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                      weeklyDigestEnabled ? 'bg-[#315CFF]' : 'bg-slate-300'
                    } disabled:opacity-50`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-sm transition duration-200 ${
                        weeklyDigestEnabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Toggle 2: In-App Reminder Bell & Nudges */}
                <div className="p-5 sm:p-6 bg-slate-50 border border-slate-200/80 rounded-2xl flex items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Bell size={15} className="text-emerald-600 shrink-0" />
                      <h3 className="text-sm font-black text-slate-900">In-App Reminder Bell &amp; Nudges</h3>
                    </div>
                    <p className="text-xs font-medium text-slate-500 max-w-xl">
                      Show helpful reminders in the top-bar bell (unfinished Research Agent sessions, saved papers ready for synthesis, and credit refresh notices).
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={inAppRemindersEnabled}
                    disabled={savingPrefs}
                    onClick={() => handleToggleRetentionPref('in_app_reminders_enabled', !inAppRemindersEnabled)}
                    className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                      inAppRemindersEnabled ? 'bg-emerald-600' : 'bg-slate-300'
                    } disabled:opacity-50`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-sm transition duration-200 ${
                        inAppRemindersEnabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Founder Preview Card (Admin/Founder Only) */}
                {isFounderAdmin && (
                  <div className="p-5 sm:p-6 bg-blue-50/60 border border-blue-200 rounded-2xl space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Sparkles size={16} className="text-[#315CFF]" />
                        <h3 className="text-sm font-black text-slate-900">Founder Digest Preview &amp; Safety Status</h3>
                      </div>
                      <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full border ${
                        autoSendEnabled
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}>
                        {autoSendEnabled ? `Auto-Send Active · Cap ${dailyCap}/day` : `Auto-Send Paused (Preview Mode) · Cap ${dailyCap}/day`}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 font-medium leading-relaxed">
                      Send a live test Weekly Digest email strictly to your own inbox (<strong>{user.email}</strong>) to inspect layout on Gmail &amp; mobile and verify the 0-credit Research Agent links before turning on automated sending.
                    </p>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                      <input
                        type="text"
                        value={previewField}
                        onChange={(e) => setPreviewField(e.target.value)}
                        placeholder={`Discipline to preview (leave blank for: ${academicField || 'your profile field'})`}
                        className="flex-1 px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#315CFF]"
                      />
                      <button
                        type="button"
                        onClick={handleSendTestDigest}
                        disabled={sendingPreview}
                        className="px-4 py-2.5 bg-[#315CFF] hover:bg-[#2547d0] disabled:opacity-50 text-white rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer shrink-0 shadow-xs"
                      >
                        {sendingPreview ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                        <span>{sendingPreview ? 'Sending Preview...' : 'Send Test Digest to My Inbox'}</span>
                      </button>
                    </div>

                    {previewResult && (
                      <div className="p-3.5 bg-white border border-blue-200 rounded-xl space-y-1.5 text-xs">
                        <p className="font-bold text-emerald-700">
                          Sent to {previewResult.recipient} ({previewResult.papers_count} papers matched to {previewResult.field_used})
                        </p>
                        <p className="text-[11px] text-slate-600">
                          <strong>Subject:</strong> {previewResult.subject}
                        </p>
                      </div>
                    )}
                  </div>
                )}

              </motion.div>
            )}

          </AnimatePresence>
        </div>

      </div>
    </WorkspaceLayout>
  )
}

export default Settings
