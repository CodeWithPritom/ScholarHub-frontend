import React, { useState, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { toast } from 'sonner'
import { supabase } from './supabaseClient'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  ArrowLeft, LogOut, User, Library, Search, Bookmark, 
  Trash2, FolderPlus, Folder, Calendar, BookOpen, Database, 
  Check, AlertCircle, Loader2, ExternalLink, Pencil, X, Settings, ChevronDown, Copy, CheckCircle, Sparkles, Share2, Globe, Link2, MessageSquare
} from 'lucide-react'
import WorkspaceLayout from './components/WorkspaceLayout'
import SocialShareButtons from './components/SocialShareButtons'
import { BASE_URL } from './utils/api'
import { buildShareUrl } from './utils/shareUtils'
import { getDisplayJournal, normalizeQuartile, getQuartileBadgeClasses } from './utils/urlSafety'
import { 
  copyFormattedCitation,
  getPreferredCitationStyle,
  getCitationStyleLabel,
  generateBibTeX, 
  generateRIS, 
  generateAPABibliographyText, 
  generateExcelCSV, 
  generateStructuredJSON, 
  downloadFile 
} from './utils/citationUtils'

const getExternalUrl = (paper) => {
  if (!paper) return '';
  const directUrl = paper.url || paper.full_metadata?.url || paper.redirection_url || '';
  if (typeof directUrl === 'string' && /^https?:\/\//i.test(directUrl.trim())) {
    // Ignore bogus PubMed links saved previously for non-PubMed DOIs
    if (!(directUrl.includes('pubmed.ncbi.nlm.nih.gov') && (paper.doi || paper.full_metadata?.doi) && paper.source && paper.source !== 'ncbi' && paper.source !== 'pubmed')) {
      return directUrl.trim();
    }
  }
  const doi = (paper.doi || paper.full_metadata?.doi || '').trim().replace(/^https?:\/\/doi\.org\//i, '');
  if (doi) return `https://doi.org/${doi}`;
  const pmid = String(paper.pmid || '').trim();
  const source = String(paper.source || paper.full_metadata?.source || '').toLowerCase();
  if (source === 'arxiv' && pmid) return `https://arxiv.org/abs/${pmid}`;
  if ((source === 'scholar' || source === 'semantic_scholar') && pmid) return `https://www.semanticscholar.org/paper/${pmid}`;
  if ((source === 'ncbi' || source === 'pubmed' || /^\d+$/.test(pmid)) && pmid) {
    return `https://pubmed.ncbi.nlm.nih.gov/${pmid}`;
  }
  return `https://scholar.google.com/scholar?q=${encodeURIComponent(paper.title || pmid || '')}`;
};

const MyLibrary = ({ user, profile, onLogout }) => {
  const navigate = useNavigate()
  const [bookmarks, setBookmarks] = useState([])
  const [albums, setAlbums] = useState([])
  const [selectedAlbum, setSelectedAlbum] = useState(null) // null means 'General'
  
  const [loading, setLoading] = useState(true)
  const [removingBookmark, setRemovingBookmark] = useState(null)
  const [selectedDetailPaper, setSelectedDetailPaper] = useState(null)
  const [showExportMenu, setShowExportMenu] = useState(false)
  
  // Album Management
  const [isCreatingAlbum, setIsCreatingAlbum] = useState(false)
  const [newAlbumName, setNewAlbumName] = useState('')
  const [editingAlbum, setEditingAlbum] = useState(null)
  const [editAlbumName, setEditAlbumName] = useState('')
  const [deletingAlbum, setDeletingAlbum] = useState(null)
  const [showZoteroGuide, setShowZoteroGuide] = useState(false)
  const [shareModalOpen, setShareModalOpen] = useState(false)
  const [shareVis, setShareVis] = useState('unlisted')
  const [shareShowAuthor, setShareShowAuthor] = useState(false)
  const [shareDesc, setShareDesc] = useState('')
  const [sharingSaving, setSharingSaving] = useState(false)
  const [sharedColResult, setSharedColResult] = useState(null)
  const [selectedBookmarkIds, setSelectedBookmarkIds] = useState([])

  const normalizeSavedPaperForAuditor = (bookmark) => {
    const meta = bookmark?.full_metadata || {}
    return {
      ...meta,
      pmid: meta.pmid || bookmark?.pmid || 'N/A',
      title: meta.title || bookmark?.title || 'Untitled Paper',
      journal: getDisplayJournal(meta) || getDisplayJournal(bookmark) || '',
      doi: meta.doi || bookmark?.doi || '',
      abstract: meta.abstract || bookmark?.abstract || '',
      citationCount: Number(meta.citationCount ?? bookmark?.citationCount ?? 0),
      pdf_url: meta.pdf_url || bookmark?.pdf_url || null,
      pdf_sources: meta.pdf_sources || [],
      full_text_url: meta.full_text_url || bookmark?.full_text_url || null,
      url: meta.url || bookmark?.url || getExternalUrl(bookmark),
      sources: meta.sources || (bookmark?.source ? [bookmark.source] : []),
      source: meta.source || bookmark?.source || '',
      full_metadata: meta,
    }
  }

  const toggleBookmarkSelect = (bookmarkId) => {
    setSelectedBookmarkIds(prev =>
      prev.includes(bookmarkId)
        ? prev.filter(id => id !== bookmarkId)
        : [...prev, bookmarkId]
    )
  }

  const launchInResearchAgent = (bookmarksList, mode = 'chat') => {
    const papers = (bookmarksList || []).map(normalizeSavedPaperForAuditor).filter(p => p.title)
    if (papers.length === 0) {
      return toast.error('Select at least 1 saved paper first.')
    }
    const targetWorkflow = mode === 'systematic' ? 'systematic' : 'chat'
    try {
      sessionStorage.removeItem('auditor_messages')
      sessionStorage.removeItem('auditor_sessionId')
      sessionStorage.setItem('auditor_activePapers', JSON.stringify(papers))
      sessionStorage.setItem('auditor_activeWorkflow', targetWorkflow)
      sessionStorage.setItem('auditor_autoTrigger', targetWorkflow)
      sessionStorage.setItem('auditor_chatInitiated', 'true')
    } catch {
      // Ignore storage restrictions
    }
    navigate('/auditor')
  }

  const handlePublishCollection = async (nextVis = shareVis, nextShowAuthor = shareShowAuthor) => {
    const papers = filteredBookmarks.map(b => b.full_metadata || b);
    if (!papers.length) return toast.error('Add at least 1 paper before sharing.');
    setSharingSaving(true);
    setSharedColResult(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const albumTitle = selectedAlbum === null
        ? 'Curated Academic Reading List'
        : (albums.find(a => a.id === selectedAlbum)?.name || 'Curated Reading List');
      const res = await fetch(`${BASE_URL}/api/share/collections`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({
          album_id: selectedAlbum || null,
          title: albumTitle,
          description: shareDesc || `Curated reading list of ${papers.length} peer-reviewed papers.`,
          discipline: profile?.academic_field || user?.user_metadata?.academic_field || 'Academic Research',
          visibility: nextVis,
          show_author_name: nextShowAuthor,
          papers: papers.slice(0, 50),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.public_slug) {
        throw new Error(data.detail || 'Could not share collection.');
      }
      setShareVis(data.visibility || nextVis);
      setShareShowAuthor(Boolean(data.show_author_name));
      const resolvedUrl = buildShareUrl(`/collections/${data.public_slug}`);
      setSharedColResult({ ...data, share_url: resolvedUrl });
      toast.success((data.visibility || nextVis) === 'public' ? 'Collection published to Public Research Library!' : 'Shareable collection link updated!');
    } catch (err) {
      toast.error(err?.message || 'Could not save share link.');
    } finally {
      setSharingSaving(false);
    }
  };

  const showToast = (message, type = 'success') => {
    if (type === 'success') toast.success(message)
    else toast.error(message)
  }

  const copyCitation = async (paper) => {
    const prefStyle = getPreferredCitationStyle();
    await copyFormattedCitation(paper.full_metadata || paper, prefStyle);
    toast.success(`Formatted ${getCitationStyleLabel(prefStyle)} citation copied!`);
  };

  const handleExportRIS = (targetPapers = null) => {
    const list = targetPapers || filteredBookmarks.map(b => b.full_metadata || b);
    if (!list || list.length === 0) return toast.error('No papers to export.');
    const risData = generateRIS(list);
    downloadFile(risData, `ScholarHub_Zotero_Sync_${Date.now()}.ris`, 'application/x-research-info-systems;charset=utf-8;');
    toast.success(`Exported ${list.length} paper(s) to Zotero/Mendeley (.ris)!`);
  };

  const handleExportBibTeX = (targetPapers = null) => {
    const list = targetPapers || filteredBookmarks.map(b => b.full_metadata || b);
    if (!list || list.length === 0) return toast.error('No papers to export.');
    const bibData = generateBibTeX(list);
    downloadFile(bibData, `ScholarHub_BibTeX_${Date.now()}.bib`, 'application/x-bibtex;charset=utf-8;');
    toast.success(`Exported ${list.length} paper(s) to BibTeX (.bib)!`);
  };

  const handleCopyAllBibTeX = () => {
    const list = filteredBookmarks.map(b => b.full_metadata || b);
    if (!list || list.length === 0) return toast.error('No papers to copy.');
    const bibData = generateBibTeX(list);
    navigator.clipboard.writeText(bibData);
    toast.success(`Copied BibTeX for ${list.length} paper(s) to clipboard!`);
  };

  useEffect(() => {
    window.scrollTo(0, 0)
    fetchData()
  }, [])

  const fetchData = async () => {
    setLoading(true)
    try {
      const [bookmarksRes, albumsRes] = await Promise.all([
        supabase.from('bookmarks').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
        supabase.from('albums').select('*').eq('user_id', user.id).order('name')
      ])

      if (bookmarksRes.error) throw bookmarksRes.error
      if (albumsRes.error) throw albumsRes.error

      setBookmarks(bookmarksRes.data || [])
      setAlbums(albumsRes.data || [])
    } catch (err) {
      console.error('Error fetching data:', err)
      showToast('Failed to load library.', 'error')
    } finally {
      setLoading(false)
    }
  }

  const handleRemoveBookmark = async (id, pmid) => {
    setRemovingBookmark(pmid)
    try {
      const { error } = await supabase.from('bookmarks').delete().eq('id', id)
      if (error) throw error
      setBookmarks(prev => prev.filter(b => b.id !== id))
      showToast('Paper removed.')
    } catch (err) {
      console.error('Error removing bookmark:', err)
      showToast('Failed to remove.', 'error')
    } finally {
      setRemovingBookmark(null)
    }
  }

  const handleCreateAlbum = async (e) => {
    e.preventDefault()
    if (!newAlbumName.trim()) return
    try {
      const { data, error } = await supabase
        .from('albums')
        .insert({ user_id: user.id, name: newAlbumName.trim() })
        .select()
        .single()
      if (error) throw error
      setAlbums(prev => [...prev, data].sort((a, b) => a.name.localeCompare(b.name)))
      setNewAlbumName('')
      setIsCreatingAlbum(false)
      showToast('Album created.')
    } catch (err) {
      showToast('Failed to create album.', 'error')
    }
  }

  const handleRenameAlbum = async (id) => {
    if (!editAlbumName.trim()) return
    try {
      const { error } = await supabase
        .from('albums')
        .update({ name: editAlbumName.trim() })
        .eq('id', id)
      if (error) throw error
      setAlbums(prev => prev.map(a => a.id === id ? { ...a, name: editAlbumName.trim() } : a).sort((a, b) => a.name.localeCompare(b.name)))
      setEditingAlbum(null)
      showToast('Album renamed.')
    } catch (err) {
      showToast('Failed to rename.', 'error')
    }
  }

  const handleDeleteAlbum = async (id) => {
    setDeletingAlbum(id)
    try {
      const { error } = await supabase.from('albums').delete().eq('id', id)
      if (error) throw error
      setAlbums(prev => prev.filter(a => a.id !== id))
      setBookmarks(prev => prev.map(b => b.album_id === id ? { ...b, album_id: null } : b))
      if (selectedAlbum === id) setSelectedAlbum(null)
      showToast('Album deleted.')
    } catch (err) {
      showToast('Failed to delete album.', 'error')
    } finally {
      setDeletingAlbum(null)
    }
  }

  const filteredBookmarks = bookmarks.filter(b => b.album_id === selectedAlbum)

  return (
    <WorkspaceLayout user={user} profile={profile} onLogout={onLogout}>
      {/* Saved Papers Header */}
      <div data-tour="library-header" className="mb-8 bg-white rounded-[12px] p-6 border border-[#E5E5DF] shadow-sm text-[#171717] flex flex-col sm:flex-row items-center justify-between gap-6 overflow-hidden relative">
        <div className="flex items-center gap-4 relative z-10">
          <div className="w-12 h-12 rounded-[8px] bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 border border-emerald-100 shadow-xs">
            <Library size={24} className="text-emerald-500" />
          </div>
          <div>
            <h1 className="text-base font-bold text-[#171717] tracking-tight">Saved Papers</h1>
            <p className="text-[11px] font-semibold text-slate-700 mt-1">
              You have saved <span className="font-bold text-emerald-600">{bookmarks.length}</span> out of <span className="font-bold text-[#171717]">200</span> papers in your library.
            </p>
          </div>
        </div>
        <div className="flex-1 w-full max-w-md flex flex-col gap-2 relative z-10 shrink-0">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Usage</span>
            <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest">{Math.round((bookmarks.length / 200) * 100)}%</span>
          </div>
          <div className="w-full h-2 bg-[#F3F3EF] rounded-full overflow-hidden">
            <div 
              className="h-full bg-emerald-500 rounded-full transition-all duration-1000"
              style={{ width: `${Math.min(100, Math.max(0, (bookmarks.length / 200) * 100))}%` }}
            />
          </div>
        </div>
      </div>

      <div className="w-full h-full flex flex-col md:flex-row gap-10">
        
        {/* Sidebar */}
        <aside data-tour="library-collections" className="w-full md:w-64 shrink-0 flex flex-col gap-6">
          <div className="bg-white rounded-3xl p-6 border border-slate-200/60 shadow-sm">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest">Collections</h3>
              <button 
                onClick={() => setIsCreatingAlbum(!isCreatingAlbum)}
                className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center hover:bg-blue-600 hover:text-white transition-all"
              >
                <FolderPlus size={14} />
              </button>
            </div>

            <AnimatePresence>
              {isCreatingAlbum && (
                <motion.form 
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  onSubmit={handleCreateAlbum}
                  className="mb-4 overflow-hidden"
                >
                  <div className="flex gap-2">
                    <input
                      autoFocus
                      type="text"
                      value={newAlbumName}
                      onChange={(e) => setNewAlbumName(e.target.value)}
                      placeholder="Album name"
                      className="flex-1 w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:border-blue-400 focus:ring-1 focus:ring-blue-400 outline-none"
                    />
                    <button type="submit" disabled={!newAlbumName.trim()} className="px-3 bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-blue-700 disabled:opacity-50">
                      Add
                    </button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>

            <div className="space-y-1">
              <button
                onClick={() => setSelectedAlbum(null)}
                className={`w-full flex items-center justify-between px-4 py-3 rounded-xl transition-all ${
                  selectedAlbum === null 
                    ? 'bg-blue-600 text-white shadow-lg shadow-blue-200 font-bold' 
                    : 'text-slate-600 hover:bg-slate-50 font-semibold'
                }`}
              >
                <div className="flex items-center gap-3 text-sm">
                  <Library size={16} /> General
                </div>
                <span className={`text-[10px] px-2 py-0.5 rounded-md ${selectedAlbum === null ? 'bg-blue-500 text-white' : 'bg-slate-100 text-slate-500'}`}>
                  {bookmarks.filter(b => b.album_id === null).length}
                </span>
              </button>

              {albums.map(album => (
                <div key={album.id} className="group relative">
                  {editingAlbum === album.id ? (
                    <div className="flex gap-2 px-2 py-2">
                      <input
                        autoFocus
                        type="text"
                        value={editAlbumName}
                        onChange={(e) => setEditAlbumName(e.target.value)}
                        className="flex-1 w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                        onKeyDown={(e) => e.key === 'Enter' && handleRenameAlbum(album.id)}
                      />
                      <button onClick={() => handleRenameAlbum(album.id)} className="p-1.5 bg-green-100 text-green-700 rounded-lg"><Check size={14}/></button>
                      <button onClick={() => setEditingAlbum(null)} className="p-1.5 bg-slate-100 text-slate-600 rounded-lg"><X size={14}/></button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setSelectedAlbum(album.id)}
                      className={`w-full flex items-center justify-between px-4 py-3 rounded-xl transition-all ${
                        selectedAlbum === album.id 
                          ? 'bg-blue-600 text-white shadow-lg shadow-blue-200 font-bold' 
                          : 'text-slate-600 hover:bg-slate-50 font-semibold'
                      }`}
                    >
                      <div className="flex items-center gap-3 text-sm truncate pr-2">
                        <Folder size={16} className="shrink-0" /> <span className="truncate">{album.name}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className={`text-[10px] px-2 py-0.5 rounded-md ${selectedAlbum === album.id ? 'bg-blue-500 text-white' : 'bg-slate-100 text-slate-500'}`}>
                          {bookmarks.filter(b => b.album_id === album.id).length}
                        </span>
                        
                        {/* Hover Actions */}
                        <div className={`hidden group-hover:flex items-center gap-1 ${selectedAlbum === album.id ? 'text-blue-200' : 'text-slate-400'}`}>
                          <div 
                            onClick={(e) => { e.stopPropagation(); setEditAlbumName(album.name); setEditingAlbum(album.id); }}
                            className="p-1 hover:bg-black/10 rounded cursor-pointer"
                          >
                            <Pencil size={12} />
                          </div>
                          <div 
                            onClick={(e) => { e.stopPropagation(); handleDeleteAlbum(album.id); }}
                            className="p-1 hover:bg-red-500 hover:text-white rounded cursor-pointer transition-colors"
                          >
                            {deletingAlbum === album.id ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                          </div>
                        </div>
                      </div>
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </aside>

        {/* Content Area */}
        <div className="flex-1">

          <div className="mb-8 flex items-start justify-between gap-4">
            <div>
              <h2 className="text-3xl md:text-4xl font-black text-slate-900 tracking-tight leading-[0.95] mb-2">
                {selectedAlbum === null ? 'All Saved Papers' : albums.find(a => a.id === selectedAlbum)?.name || 'Collection'}
              </h2>
              <p className="text-sm font-bold text-slate-400 uppercase tracking-widest">
                {filteredBookmarks.length} {filteredBookmarks.length === 1 ? 'Paper' : 'Papers'}
              </p>
            </div>

            {filteredBookmarks.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShareModalOpen(true);
                    handlePublishCollection(shareVis, shareShowAuthor);
                  }}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
                  title="Share or publish this collection with 1-click APA/BibTeX export"
                >
                  <Share2 size={14} />
                  <span>Share Collection</span>
                </button>

                <button
                  type="button"
                  data-tour="library-agent-btn"
                  onClick={() => {
                    const chosen = selectedBookmarkIds.length > 0
                      ? filteredBookmarks.filter(b => selectedBookmarkIds.includes(b.id))
                      : filteredBookmarks
                    launchInResearchAgent(chosen, 'chat')
                  }}
                  className="px-3.5 py-2 bg-[#315CFF] hover:bg-[#2547d0] text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
                  title="Send saved papers straight to Research Agent"
                >
                  <Sparkles size={14} />
                  <span>
                    {selectedBookmarkIds.length > 0
                      ? `Chat with Selected (${selectedBookmarkIds.length})`
                      : 'Open in Research Agent'}
                  </span>
                </button>

                {/* Zotero & Mendeley Bridge 1-Click Buttons */}
                <div data-tour="library-citations" className="hidden sm:flex items-center gap-1.5 p-1 bg-slate-100/90 rounded-2xl border border-slate-200/80">
                  <button
                    onClick={() => handleExportRIS()}
                    className="px-3 py-1.5 bg-white hover:bg-purple-50 text-purple-700 hover:border-purple-200 border border-slate-200/80 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                    title="Export Research Information Systems file for Zotero, Mendeley & EndNote"
                  >
                    <span>📁</span> <span>Zotero (.ris)</span>
                  </button>

                  <button
                    onClick={() => handleExportBibTeX()}
                    className="px-3 py-1.5 bg-white hover:bg-indigo-50 text-indigo-700 hover:border-indigo-200 border border-slate-200/80 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                    title="Export BibTeX file for LaTeX, Overleaf & Typst"
                  >
                    <span>📜</span> <span>BibTeX (.bib)</span>
                  </button>

                  <button
                    onClick={handleCopyAllBibTeX}
                    className="px-2.5 py-1.5 hover:bg-white text-slate-600 hover:text-slate-900 rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                    title="Copy all BibTeX citations to clipboard"
                  >
                    <Copy size={13} />
                  </button>

                  <button
                    onClick={() => setShowZoteroGuide(true)}
                    className="px-2 py-1.5 text-[11px] font-bold text-slate-500 hover:text-purple-700 hover:bg-white rounded-xl transition-colors cursor-pointer"
                    title="How to sync with Zotero Desktop"
                  >
                    <AlertCircle size={13} />
                  </button>
                </div>

                <div className="relative">
                  <button
                    onClick={() => setShowExportMenu(!showExportMenu)}
                    className="px-4 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer shadow-sm"
                  >
                    More Formats <ChevronDown size={14} />
                  </button>

                {showExportMenu && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setShowExportMenu(false)} />
                    <div className="absolute right-0 top-full mt-2 w-64 bg-white border border-slate-200 rounded-2xl shadow-2xl p-2 z-50 animate-fadeIn space-y-1">
                      <button
                        onClick={() => {
                          setShowExportMenu(false);
                          const papers = filteredBookmarks.map(b => b.full_metadata || b);
                          const csvData = generateExcelCSV(papers);
                          downloadFile(csvData, `Library_Collection_${Date.now()}.csv`, 'text/csv;charset=utf-8;');
                          toast.success('Collection exported to Excel CSV!');
                        }}
                        className="w-full text-left px-3 py-2 text-xs font-bold text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 rounded-lg flex items-center justify-between cursor-pointer"
                      >
                        <span className="flex items-center gap-2">📊 <span>Excel Spreadsheet (.csv)</span></span>
                      </button>
                      <button
                        onClick={() => {
                          setShowExportMenu(false);
                          const papers = filteredBookmarks.map(b => b.full_metadata || b);
                          const bibData = generateBibTeX(papers);
                          downloadFile(bibData, `Library_Collection_${Date.now()}.bib`, 'application/x-bibtex;charset=utf-8;');
                          toast.success('BibTeX Bibliography downloaded!');
                        }}
                        className="w-full text-left px-3 py-2 text-xs font-bold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 rounded-lg flex items-center justify-between cursor-pointer"
                      >
                        <span className="flex items-center gap-2">📚 <span>BibTeX Bibliography (.bib)</span></span>
                      </button>
                      <button
                        onClick={() => {
                          setShowExportMenu(false);
                          const papers = filteredBookmarks.map(b => b.full_metadata || b);
                          const risData = generateRIS(papers);
                          downloadFile(risData, `Library_Collection_${Date.now()}.ris`, 'application/x-research-info-systems;charset=utf-8;');
                          toast.success('RIS Citations downloaded!');
                        }}
                        className="w-full text-left px-3 py-2 text-xs font-bold text-slate-700 hover:bg-purple-50 hover:text-purple-700 rounded-lg flex items-center justify-between cursor-pointer"
                      >
                        <span className="flex items-center gap-2">🔖 <span>RIS Citation File (.ris)</span></span>
                      </button>
                      <button
                        onClick={() => {
                          setShowExportMenu(false);
                          const papers = filteredBookmarks.map(b => b.full_metadata || b);
                          const apaData = generateAPABibliographyText(papers);
                          downloadFile(apaData, `Library_APA_Bibliography_${Date.now()}.txt`, 'text/plain;charset=utf-8;');
                          toast.success('APA 7th Bibliography downloaded!');
                        }}
                        className="w-full text-left px-3 py-2 text-xs font-bold text-slate-700 hover:bg-cyan-50 hover:text-cyan-700 rounded-lg flex items-center justify-between cursor-pointer"
                      >
                        <span className="flex items-center gap-2">📖 <span>APA Bibliography (.txt)</span></span>
                      </button>
                      <button
                        onClick={() => {
                          setShowExportMenu(false);
                          const papers = filteredBookmarks.map(b => b.full_metadata || b);
                          const jsonData = generateStructuredJSON(papers);
                          downloadFile(jsonData, `Library_Collection_${Date.now()}.json`, 'application/json;charset=utf-8;');
                          toast.success('Structured JSON downloaded!');
                        }}
                        className="w-full text-left px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 hover:text-slate-900 rounded-lg flex items-center justify-between cursor-pointer"
                      >
                        <span className="flex items-center gap-2">💾 <span>Structured JSON (.json)</span></span>
                      </button>
                    </div>
                  </>
                )}
                </div>
              </div>
            )}
          </div>

          {loading ? (
            <div className="flex flex-col items-center gap-6 py-32">
              <div className="relative">
                <div className="w-16 h-16 border-4 border-blue-100 border-t-blue-600 rounded-full animate-spin"></div>
                <div className="absolute inset-0 flex items-center justify-center">
                  <Library size={20} className="text-blue-600" />
                </div>
              </div>
            </div>
          ) : filteredBookmarks.length === 0 ? (
            <div className="text-center py-20 bg-white rounded-[3.5rem] border-2 border-dashed border-slate-200 shadow-sm">
              <div className="w-20 h-20 bg-blue-50 text-blue-300 rounded-[2rem] flex items-center justify-center mx-auto mb-6">
                <Bookmark size={32} />
              </div>
              <h4 className="text-2xl font-black text-slate-900 mb-3 tracking-tight">Empty Album</h4>
              <p className="text-slate-400 max-w-xs mx-auto font-bold mb-8 uppercase tracking-widest text-[10px]">
                Search for papers and save them to this collection.
              </p>
              <button 
                onClick={() => navigate('/')}
                className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-black uppercase tracking-[0.2em] rounded-xl transition-all shadow-xl shadow-blue-200 inline-flex items-center gap-2"
              >
                <Search size={14} />
                Find Papers
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 px-2">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={filteredBookmarks.length > 0 && filteredBookmarks.every(b => selectedBookmarkIds.includes(b.id))}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedBookmarkIds(filteredBookmarks.map(b => b.id))
                      } else {
                        setSelectedBookmarkIds([])
                      }
                    }}
                    className="w-4 h-4 rounded border-slate-300 text-[#315CFF] accent-[#315CFF] cursor-pointer"
                  />
                  <span>Select All ({filteredBookmarks.length})</span>
                </label>

                {selectedBookmarkIds.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-black text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-lg">
                      {selectedBookmarkIds.length} Selected
                    </span>
                    <button
                      type="button"
                      onClick={() => launchInResearchAgent(
                        filteredBookmarks.filter(b => selectedBookmarkIds.includes(b.id)),
                        'chat'
                      )}
                      className="px-3 py-1.5 bg-[#315CFF] hover:bg-[#2547d0] text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs"
                    >
                      <MessageSquare size={13} /> Chat with Paper{selectedBookmarkIds.length > 1 ? 's' : ''}
                    </button>
                    <button
                      type="button"
                      onClick={() => launchInResearchAgent(
                        filteredBookmarks.filter(b => selectedBookmarkIds.includes(b.id)),
                        'systematic'
                      )}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs"
                    >
                      <Sparkles size={13} /> Systematic Review
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedBookmarkIds([])}
                      className="px-2 py-1.5 text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                )}
              </div>

              {filteredBookmarks.map((bookmark, idx) => {
                const displayJournal = getDisplayJournal(bookmark.full_metadata || bookmark);
                const displayQuartile = normalizeQuartile(bookmark.full_metadata || bookmark);
                const citCount = Number(bookmark.full_metadata?.citationCount ?? bookmark.citationCount ?? 0);
                const isChecked = selectedBookmarkIds.includes(bookmark.id);
                return (
                <motion.div
                  key={bookmark.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: idx * 0.03 }}
                  exit={{ opacity: 0 }}
                  className={`group bg-white rounded-3xl border shadow-sm hover:shadow-[0_16px_48px_-12px_rgba(0,0,0,0.08)] transition-all duration-300 p-6 flex items-start gap-4 sm:gap-6 cursor-pointer ${
                    isChecked ? 'border-blue-500 ring-2 ring-blue-100' : 'border-slate-200/60 hover:border-blue-300'
                  }`}
                  onClick={() => setSelectedDetailPaper(bookmark)}
                >
                  <div className="pt-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleBookmarkSelect(bookmark.id)}
                      aria-label={`Select ${bookmark.title}`}
                      className="w-4 h-4 rounded border-slate-300 text-[#315CFF] accent-[#315CFF] cursor-pointer"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-lg font-black text-slate-900 leading-snug mb-3 group-hover:text-blue-600 transition-colors">
                      {bookmark.title}
                    </h3>
                    <div className="flex flex-wrap items-center gap-3">
                      {displayJournal && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[9px] font-black bg-blue-50 text-blue-600 border border-blue-100 uppercase tracking-widest">
                          <BookOpen size={10} />
                          {displayJournal}
                        </span>
                      )}
                      {displayQuartile && (
                        <span className={`inline-flex items-center justify-center px-2 py-0.5 rounded-lg text-[9px] font-black border uppercase tracking-widest ${getQuartileBadgeClasses(displayQuartile)}`}>
                          {displayQuartile}
                        </span>
                      )}
                      {citCount > 0 && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[9px] font-black bg-amber-50 text-amber-700 border border-amber-200 uppercase tracking-widest">
                          {citCount.toLocaleString()} Citations
                        </span>
                      )}
                      {(bookmark.full_metadata?.verified_metadata || bookmark.full_metadata?.sources?.length > 1) && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[9px] font-black bg-indigo-50 border border-indigo-100 text-indigo-750 uppercase tracking-widest shadow-sm">
                          <CheckCircle size={10} className="text-indigo-500" />
                          Verified
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1.5 text-[9px] font-black text-slate-400 uppercase tracking-widest">
                        <Database size={10} />
                        {bookmark.full_metadata?.doi ? `DOI: ${bookmark.full_metadata.doi}` : /^\d+$/.test(String(bookmark.pmid || '')) ? `PMID: ${bookmark.pmid}` : `ID: ${bookmark.pmid || '—'}`}
                      </span>
                    </div>
                  </div>

                  <div className="shrink-0 flex flex-col gap-2" onClick={(e) => e.stopPropagation()}>
                    <a
                      href={getExternalUrl(bookmark)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center text-slate-400 hover:bg-blue-50 hover:border-blue-200 hover:text-blue-600 transition-all"
                      title="Open Original Paper"
                    >
                      <ExternalLink size={16} />
                    </a>
                    <button
                      onClick={() => handleRemoveBookmark(bookmark.id, bookmark.pmid)}
                      disabled={removingBookmark === bookmark.pmid}
                      className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center text-slate-400 hover:bg-red-50 hover:border-red-200 hover:text-red-600 transition-all disabled:opacity-50"
                      title="Remove Bookmark"
                    >
                      {removingBookmark === bookmark.pmid ? (
                        <Loader2 size={16} className="animate-spin" />
                      ) : (
                        <Trash2 size={16} />
                      )}
                    </button>
                  </div>
                </motion.div>
              );})}
            </div>
          )}
        </div>
      </div>
      {/* Modal: Paper Detail */}
      <AnimatePresence>
        {selectedDetailPaper && (
          <div 
            className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/70 backdrop-blur-sm p-3 sm:p-6 flex min-h-full items-center justify-center animate-in fade-in duration-200"
            onClick={() => setSelectedDetailPaper(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-2xl bg-slate-50 border border-slate-200 rounded-3xl flex flex-col max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] shadow-2xl overflow-hidden text-slate-900 my-auto overscroll-contain"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="p-4 sm:p-6 border-b border-slate-200 bg-white flex items-start justify-between shrink-0 gap-4">
                <div className="flex-1 min-w-0">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold uppercase tracking-wider mb-2">
                    {selectedDetailPaper.source || 'Database'} Record
                  </span>
                  {(() => {
                    const modalQ = normalizeQuartile(selectedDetailPaper.full_metadata || selectedDetailPaper);
                    return modalQ ? (
                      <span className={`ml-2 inline-flex items-center px-2 py-0.5 rounded-md border text-[9px] font-black uppercase tracking-wider ${getQuartileBadgeClasses(modalQ)}`}>
                        SJR {modalQ}
                      </span>
                    ) : null;
                  })()}
                  {(selectedDetailPaper.full_metadata?.verified_metadata || selectedDetailPaper.full_metadata?.sources?.length > 1) && (
                    <span className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-750 text-[9px] font-black uppercase tracking-wider shadow-sm">
                      <CheckCircle size={10} className="text-indigo-500" />
                      Verified Metadata
                    </span>
                  )}
                  <h3 className="text-lg sm:text-xl font-black text-slate-900 leading-snug">
                    {selectedDetailPaper.title}
                  </h3>
                </div>
                <button
                  onClick={() => setSelectedDetailPaper(null)}
                  className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  aria-label="Close modal"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Body */}
              <div className="p-6 flex-1 overflow-y-auto space-y-6">
                {/* Authors */}
                {selectedDetailPaper.full_metadata?.authors && (
                  <div>
                    <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Authors</h4>
                    <p className="text-sm font-semibold text-slate-700">
                      {Array.isArray(selectedDetailPaper.full_metadata.authors) 
                        ? selectedDetailPaper.full_metadata.authors.join(', ') 
                        : selectedDetailPaper.full_metadata.authors}
                    </p>
                  </div>
                )}

                {/* Metadata Grid */}
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  <div className="p-3 bg-white border border-slate-200/60 rounded-2xl">
                    <h5 className="text-[9px] font-black text-slate-400 uppercase tracking-wider mb-1">Journal</h5>
                    <p className="text-xs font-bold text-slate-700 truncate" title={selectedDetailPaper.journal || '—'}>
                      {selectedDetailPaper.journal || '—'}
                    </p>
                  </div>
                  <div className="p-3 bg-white border border-slate-200/60 rounded-2xl">
                    <h5 className="text-[9px] font-black text-slate-400 uppercase tracking-wider mb-1">Year / Date</h5>
                    <p className="text-xs font-bold text-slate-700">
                      {selectedDetailPaper.full_metadata?.date || selectedDetailPaper.full_metadata?.year || '—'}
                    </p>
                  </div>
                  <div className="p-3 bg-white border border-slate-200/60 rounded-2xl">
                    <h5 className="text-[9px] font-black text-slate-400 uppercase tracking-wider mb-1">DOI</h5>
                    <p className="text-xs font-bold text-slate-700 truncate" title={selectedDetailPaper.full_metadata?.doi || '—'}>
                      {selectedDetailPaper.full_metadata?.doi || '—'}
                    </p>
                  </div>
                  <div className="p-3 bg-white border border-slate-200/60 rounded-2xl">
                    <h5 className="text-[9px] font-black text-slate-400 uppercase tracking-wider mb-1">Citations</h5>
                    <p className="text-xs font-bold text-slate-700">
                      {selectedDetailPaper.full_metadata?.citationCount ?? selectedDetailPaper.full_metadata?.citations ?? '—'}
                    </p>
                  </div>
                  <div className="p-3 bg-white border border-slate-200/60 rounded-2xl">
                    <h5 className="text-[9px] font-black text-slate-400 uppercase tracking-wider mb-1">Journal Quartile</h5>
                    <p className="text-xs font-bold text-slate-700">
                      {selectedDetailPaper.full_metadata?.journal_quartile || selectedDetailPaper.full_metadata?.sjrQuartile || '—'}
                    </p>
                  </div>
                  <div className="p-3 bg-white border border-slate-200/60 rounded-2xl">
                    <h5 className="text-[9px] font-black text-slate-400 uppercase tracking-wider mb-1">
                      {/^\d+$/.test(String(selectedDetailPaper.pmid || '')) ? 'PMID' : 'Record ID'}
                    </h5>
                    <p className="text-xs font-bold text-slate-700 truncate">
                      {selectedDetailPaper.pmid || '—'}
                    </p>
                  </div>
                </div>

                {/* Abstract */}
                <div>
                  <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Abstract</h4>
                  <div className="p-4 bg-white border border-slate-200/60 rounded-2xl text-xs font-medium text-slate-600 leading-relaxed max-h-60 overflow-y-auto pr-2">
                    {selectedDetailPaper.full_metadata?.abstract || 'No abstract available for this paper.'}
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="p-4 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between shrink-0 gap-3">
                <a
                  href={getExternalUrl(selectedDetailPaper)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <ExternalLink size={14} />
                  View Original
                </a>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => {
                      const paperObj = selectedDetailPaper
                      setSelectedDetailPaper(null)
                      launchInResearchAgent([paperObj], 'chat')
                    }}
                    className="px-4 py-2.5 bg-[#315CFF] hover:bg-[#2547d0] text-white rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs"
                  >
                    <MessageSquare size={14} />
                    Chat with Paper
                  </button>
                  <button
                    onClick={() => copyCitation(selectedDetailPaper)}
                    className="px-4 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-600 hover:text-slate-800 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <Copy size={14} />
                    Copy Citation
                  </button>
                  <button
                    onClick={() => setSelectedDetailPaper(null)}
                    className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}

        {/* ─── Zotero & Mendeley Sync Guide Modal ─── */}
        {showZoteroGuide && (
          <div 
            className="fixed inset-0 z-50 overflow-y-auto p-3 sm:p-6 bg-slate-900/70 backdrop-blur-sm flex min-h-full items-center justify-center animate-in fade-in duration-200"
            onClick={() => setShowZoteroGuide(false)}
          >
            <div 
              className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-lg w-full p-5 sm:p-6 space-y-5 max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto my-auto overscroll-contain"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center font-black text-sm">
                    Z/M
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-900 leading-tight">
                      Zotero & Mendeley 1-Click Sync Bridge
                    </h3>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">
                      Direct reference ecosystem for PhD & graduate researchers
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setShowZoteroGuide(false)}
                  className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-900 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X size={15} />
                </button>
              </div>

              <div className="space-y-3 text-xs text-slate-700 font-medium">
                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/70 flex items-start gap-3">
                  <span className="w-5 h-5 rounded-full bg-purple-600 text-white font-black text-[11px] flex items-center justify-center shrink-0 mt-0.5">1</span>
                  <div>
                    <strong className="text-slate-900 block">Download .RIS or .BIB File</strong>
                    Click <strong>"Zotero (.ris)"</strong> or <strong>"BibTeX (.bib)"</strong> above to download your full active library collection.
                  </div>
                </div>

                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/70 flex items-start gap-3">
                  <span className="w-5 h-5 rounded-full bg-purple-600 text-white font-black text-[11px] flex items-center justify-center shrink-0 mt-0.5">2</span>
                  <div>
                    <strong className="text-slate-900 block">Drag & Drop into Zotero / Mendeley</strong>
                    Simply drag the downloaded <code className="bg-purple-100 text-purple-800 px-1.5 py-0.5 rounded font-mono text-[10px]">.ris</code> file directly into the Zotero or Mendeley window.
                  </div>
                </div>

                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/70 flex items-start gap-3">
                  <span className="w-5 h-5 rounded-full bg-purple-600 text-white font-black text-[11px] flex items-center justify-center shrink-0 mt-0.5">3</span>
                  <div>
                    <strong className="text-slate-900 block">Instant Metadata & Full Citation Sync</strong>
                    Zotero will automatically index all author names, journal titles, DOIs, publication years, and abstract notes!
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
                <button
                  onClick={() => {
                    setShowZoteroGuide(false);
                    handleExportRIS();
                  }}
                  className="w-full py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-sm flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>📁 Download Zotero .RIS Now</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>

      {shareModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-3xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Share2 size={18} className="text-emerald-600" />
                <h3 className="text-base font-black text-slate-900">Share Paper Collection</h3>
              </div>
              <button type="button" onClick={() => setShareModalOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <input
              type="text"
              value={shareDesc}
              onChange={(e) => setShareDesc(e.target.value)}
              placeholder="Short description for readers (optional)..."
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium outline-none focus:border-[#315CFF]"
            />

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handlePublishCollection('unlisted', shareShowAuthor)}
                className={`p-3 rounded-2xl border text-left cursor-pointer ${shareVis === 'unlisted' ? 'border-[#315CFF] bg-blue-50/70' : 'border-slate-200'}`}
              >
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                  <Link2 size={14} className="text-[#315CFF]" /> Unlisted Link
                </div>
                <p className="text-[11px] text-slate-500 mt-1">Only link holders · Hidden from Google</p>
              </button>
              <button
                type="button"
                onClick={() => handlePublishCollection('public', shareShowAuthor)}
                className={`p-3 rounded-2xl border text-left cursor-pointer ${shareVis === 'public' ? 'border-emerald-600 bg-emerald-50/70' : 'border-slate-200'}`}
              >
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                  <Globe size={14} className="text-emerald-600" /> Publish to Library
                </div>
                <p className="text-[11px] text-slate-500 mt-1">SEO URL indexed on Google Search</p>
              </button>
            </div>

            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer">
              <span>Show my display name (otherwise Anonymous Researcher)</span>
              <input
                type="checkbox"
                checked={shareShowAuthor}
                onChange={(e) => handlePublishCollection(shareVis, e.target.checked)}
                className="w-4 h-4 accent-[#315CFF]"
              />
            </label>

            {sharingSaving ? (
              <div className="py-4 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
                <Loader2 size={14} className="animate-spin text-[#315CFF]" /> Saving link...
              </div>
            ) : sharedColResult?.share_url ? (
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                <p className="text-[11px] font-mono text-slate-600 truncate">{sharedColResult.share_url}</p>
                <SocialShareButtons
                  url={sharedColResult.share_url}
                  shareText={`Curated research reading list (${sharedColResult.paper_count} papers) on ScholarHub AI`}
                />
              </div>
            ) : null}
          </div>
        </div>
      )}
    </WorkspaceLayout>
  )
}

export default MyLibrary
