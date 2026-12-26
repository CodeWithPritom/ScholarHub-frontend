import { useState, useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  Menu, X, Library, User, ChevronDown, Settings, ShieldAlert,
  LogOut, MessageCircle, Megaphone, GraduationCap, Database,
  BookOpen, Shield, Activity, Sparkles, Eye, PenTool
} from 'lucide-react'
import logo from '../assets/images/logo.png'

const Navbar = ({ user, profile, onLogout, transparent = false }) => {
  const [isScrolled, setIsScrolled] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [featuresOpen, setFeaturesOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 16)
    }
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (!e.target.closest('.nav-dropdown-trigger') && !e.target.closest('.nav-dropdown-menu')) {
        setFeaturesOpen(false)
      }
    }
    document.addEventListener('click', handleOutsideClick)
    return () => document.removeEventListener('click', handleOutsideClick)
  }, [])

  const closeMenus = () => {
    setMobileMenuOpen(false)
    setDropdownOpen(false)
    setFeaturesOpen(false)
  }

  const redirectTarget =
    location.pathname !== '/'
      ? encodeURIComponent(`${location.pathname}${location.search || ''}`)
      : ''
  const loginHref = redirectTarget ? `/auth?redirect=${redirectTarget}` : '/auth'
  const signupHref = redirectTarget
    ? `/auth?mode=register&redirect=${redirectTarget}`
    : '/auth?mode=register'

  const handleFeaturesClick = () => {
    if (location.pathname === '/') {
      const el = document.getElementById('features')
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' })
        setFeaturesOpen(false)
        return
      }
    }
    setFeaturesOpen((prev) => !prev)
  }

  const isAdmin =
    profile?.role === 'admin' || user?.email === 'arupbhowmikpritom@gmail.com'

  return (
    <>
      <header
        className={`fixed top-0 left-0 right-0 z-[100] transition-colors duration-200 ${
          isScrolled || !transparent || mobileMenuOpen
            ? 'bg-[#FAFAF8]/95 backdrop-blur-md border-b border-[#E5E5DF]'
            : 'bg-[#FAFAF8]/85 backdrop-blur-sm border-b border-transparent'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="h-16 flex items-center justify-between gap-4">
            {/* Left: Brand Logo */}
            <Link
              to="/"
              onClick={closeMenus}
              className="flex items-center gap-2.5 shrink-0"
            >
              <img src={logo} alt="ScholarHub AI" className="h-8 w-8 object-contain" />
              <span className="text-base sm:text-lg font-semibold tracking-tight text-[#0F172A]">
                ScholarHub <span className="text-[#315CFF]">AI</span>
              </span>
            </Link>

            {/* Center: 4 Clean Links */}
            <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
              <div className="relative">
                <button
                  type="button"
                  onClick={handleFeaturesClick}
                  className="nav-dropdown-trigger inline-flex items-center gap-1 text-sm font-medium text-slate-700 hover:text-[#0F172A] transition-colors cursor-pointer"
                >
                  <span>Features</span>
                  {location.pathname !== '/' && (
                    <ChevronDown
                      size={14}
                      className={`text-slate-500 transition-transform duration-150 ${featuresOpen ? 'rotate-180' : ''}`}
                    />
                  )}
                </button>

                {featuresOpen && location.pathname !== '/' && (
                  <div className="nav-dropdown-menu absolute left-1/2 -translate-x-1/2 top-full mt-3 w-80 bg-white border border-slate-200/90 rounded-xl p-2 shadow-lg z-[110] flex flex-col gap-0.5 text-left">
                    <Link
                      to="/features/agent"
                      onClick={closeMenus}
                      className="flex items-start gap-3 p-2.5 rounded-lg hover:bg-slate-50 transition-colors"
                    >
                      <Sparkles size={16} strokeWidth={1.75} className="text-[#315CFF] shrink-0 mt-0.5" />
                      <div>
                        <div className="text-xs font-semibold text-[#0F172A]">Research Agent</div>
                        <div className="text-[11px] text-slate-500">Guided mentor, shortlists and evidence tables</div>
                      </div>
                    </Link>
                    <Link
                      to="/features/discovery"
                      onClick={closeMenus}
                      className="flex items-start gap-3 p-2.5 rounded-lg hover:bg-slate-50 transition-colors"
                    >
                      <Database size={16} strokeWidth={1.75} className="text-[#315CFF] shrink-0 mt-0.5" />
                      <div>
                        <div className="text-xs font-semibold text-[#0F172A]">Find Papers</div>
                        <div className="text-[11px] text-slate-500">Search 9+ databases with Q1–Q4 rankings</div>
                      </div>
                    </Link>
                    <Link
                      to="/features/auditor"
                      onClick={closeMenus}
                      className="flex items-start gap-3 p-2.5 rounded-lg hover:bg-slate-50 transition-colors"
                    >
                      <Shield size={16} strokeWidth={1.75} className="text-[#315CFF] shrink-0 mt-0.5" />
                      <div>
                        <div className="text-xs font-semibold text-[#0F172A]">Literature Review</div>
                        <div className="text-[11px] text-slate-500">Verify claims and export structured matrices</div>
                      </div>
                    </Link>
                    <Link
                      to="/features/vision-rag"
                      onClick={closeMenus}
                      className="flex items-start gap-3 p-2.5 rounded-lg hover:bg-slate-50 transition-colors"
                    >
                      <Eye size={16} strokeWidth={1.75} className="text-[#315CFF] shrink-0 mt-0.5" />
                      <div>
                        <div className="text-xs font-semibold text-[#0F172A]">Chat with PDFs</div>
                        <div className="text-[11px] text-slate-500">Analyze PDFs up to 25 MB with figure links</div>
                      </div>
                    </Link>
                    <Link
                      to="/writing-studio"
                      onClick={closeMenus}
                      className="flex items-start gap-3 p-2.5 rounded-lg hover:bg-slate-50 transition-colors"
                    >
                      <PenTool size={16} strokeWidth={1.75} className="text-[#315CFF] shrink-0 mt-0.5" />
                      <div>
                        <div className="text-xs font-semibold text-[#0F172A]">Writing Studio</div>
                        <div className="text-[11px] text-slate-500">Audit originality, clarity &amp; citation integrity</div>
                      </div>
                    </Link>
                    <Link
                      to="/academy"
                      onClick={closeMenus}
                      className="flex items-start gap-3 p-2.5 rounded-lg hover:bg-slate-50 transition-colors"
                    >
                      <BookOpen size={16} strokeWidth={1.75} className="text-[#315CFF] shrink-0 mt-0.5" />
                      <div>
                        <div className="text-xs font-semibold text-[#0F172A]">Research Guides</div>
                        <div className="text-[11px] text-slate-500">Practical playbooks across academic tracks</div>
                      </div>
                    </Link>
                  </div>
                )}
              </div>

              <Link
                to="/research"
                onClick={closeMenus}
                className={`text-sm font-medium transition-colors ${
                  location.pathname.startsWith('/research') && !location.pathname.startsWith('/research-dna')
                    ? 'text-[#315CFF] font-semibold'
                    : 'text-slate-700 hover:text-[#0F172A]'
                }`}
              >
                Find Papers
              </Link>

              <Link
                to="/opportunities"
                onClick={closeMenus}
                className={`text-sm font-medium transition-colors ${
                  location.pathname.startsWith('/opportunities')
                    ? 'text-[#315CFF] font-semibold'
                    : 'text-slate-700 hover:text-[#0F172A]'
                }`}
              >
                Scholarships
              </Link>

              <Link
                to="/pricing"
                onClick={closeMenus}
                className={`text-sm font-medium transition-colors ${
                  location.pathname === '/pricing'
                    ? 'text-[#315CFF] font-semibold'
                    : 'text-slate-700 hover:text-[#0F172A]'
                }`}
              >
                Pricing
              </Link>
            </nav>

            {/* Right: Auth / Profile Actions */}
            <div className="flex items-center gap-2.5 shrink-0">
              <div className="hidden md:flex items-center gap-2.5">
                {user ? (
                  <>
                    {location.pathname !== '/' && (
                      <Link
                        to="/"
                        onClick={closeMenus}
                        className="px-3.5 py-2 text-xs font-semibold text-slate-700 hover:text-[#0F172A] border border-slate-200 rounded-lg bg-white hover:bg-slate-50 transition-colors"
                      >
                        Open Workspace
                      </Link>
                    )}
                    <div
                      className="relative"
                      onMouseEnter={() => setDropdownOpen(true)}
                      onMouseLeave={() => setDropdownOpen(false)}
                    >
                      <button
                        type="button"
                        onClick={() => setDropdownOpen((prev) => !prev)}
                        className="flex items-center gap-2 px-3 py-2 bg-white hover:bg-slate-50 rounded-lg border border-slate-200 transition-colors cursor-pointer"
                      >
                        <User size={14} className="text-slate-700" />
                        <span className="text-xs font-semibold text-[#0F172A] max-w-[120px] truncate">
                          {user.email?.split('@')[0]}
                        </span>
                        <ChevronDown size={14} className="text-slate-500" />
                      </button>

                      <div
                        className={`absolute right-0 top-full mt-1.5 w-48 bg-white border border-slate-200 shadow-lg rounded-xl p-1.5 transition-[opacity,transform] duration-150 ${
                          dropdownOpen ? 'opacity-100 visible translate-y-0' : 'opacity-0 invisible translate-y-1 pointer-events-none'
                        }`}
                      >
                        <Link
                          to="/profile"
                          onClick={closeMenus}
                          className="flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
                        >
                          <User size={14} /> Account
                        </Link>
                        <Link
                          to="/settings"
                          onClick={closeMenus}
                          className="flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
                        >
                          <Settings size={14} /> Settings
                        </Link>
                        {isAdmin && (
                          <Link
                            to="/admin"
                            onClick={closeMenus}
                            className="flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-amber-700 hover:bg-amber-50 rounded-lg transition-colors"
                          >
                            <ShieldAlert size={14} /> Admin Panel
                          </Link>
                        )}
                        <a
                          href="https://wa.me/8801853343176?text=Hello%20ScholarHub%20Admin,%20I%20need%20account%20assistance."
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={closeMenus}
                          className="flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
                        >
                          <MessageCircle size={14} /> Support
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            closeMenus()
                            onLogout?.()
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 rounded-lg transition-colors text-left cursor-pointer"
                        >
                          <LogOut size={14} /> Log Out
                        </button>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        closeMenus()
                        navigate(loginHref)
                      }}
                      className="px-4 py-2 text-sm font-medium text-slate-800 border border-slate-300 bg-white hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                    >
                      Log In
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        closeMenus()
                        navigate(signupHref)
                      }}
                      className="px-4 py-2 text-sm font-medium text-white bg-[#0F172A] hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                    >
                      Sign Up Free
                    </button>
                  </>
                )}
              </div>

              {/* Mobile Toggle Button */}
              <button
                type="button"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                className="md:hidden p-2 rounded-lg border border-slate-200 bg-white text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Drawer */}
      <div
        className={`fixed inset-0 z-[95] bg-slate-900/40 backdrop-blur-xs transition-opacity duration-200 md:hidden ${
          mobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={() => setMobileMenuOpen(false)}
      >
        <div
          className={`absolute right-0 top-0 bottom-0 w-4/5 max-w-sm bg-white border-l border-slate-200 transition-transform duration-200 ${
            mobileMenuOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="pt-20 pb-8 px-6 flex flex-col h-full overflow-y-auto">
            <div className="space-y-6 flex-1">
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-slate-400 block px-2">Core Workspace</span>
                <Link
                  to="/research"
                  onClick={closeMenus}
                  className="flex items-center gap-2.5 px-2 py-2 rounded-lg text-sm font-medium text-slate-800 hover:bg-slate-100"
                >
                  <Database size={16} strokeWidth={1.75} className="text-slate-600" />
                  <span>Find Papers</span>
                </Link>
                <Link
                  to="/features/agent"
                  onClick={closeMenus}
                  className="flex items-center gap-2.5 px-2 py-2 rounded-lg text-sm font-medium text-slate-800 hover:bg-slate-100"
                >
                  <Sparkles size={16} strokeWidth={1.75} className="text-slate-600" />
                  <span>Research Agent</span>
                </Link>
                <Link
                  to="/writing-studio"
                  onClick={closeMenus}
                  className="flex items-center gap-2.5 px-2 py-2 rounded-lg text-sm font-medium text-slate-800 hover:bg-slate-100"
                >
                  <PenTool size={16} strokeWidth={1.75} className="text-slate-600" />
                  <span>Writing Studio</span>
                </Link>
                <Link
                  to="/opportunities"
                  onClick={closeMenus}
                  className="flex items-center gap-2.5 px-2 py-2 rounded-lg text-sm font-medium text-slate-800 hover:bg-slate-100"
                >
                  <GraduationCap size={16} strokeWidth={1.75} className="text-slate-600" />
                  <span>Scholarships &amp; Grants</span>
                </Link>
              </div>

              <div className="space-y-1.5 pt-4 border-t border-slate-100">
                <span className="text-xs font-semibold text-slate-400 block px-2">Explore</span>
                <Link
                  to="/datasets"
                  onClick={closeMenus}
                  className="flex items-center gap-2.5 px-2 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  <Database size={16} strokeWidth={1.75} className="text-slate-500" />
                  <span>Public Datasets</span>
                </Link>
                <Link
                  to="/news"
                  onClick={closeMenus}
                  className="flex items-center gap-2.5 px-2 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  <Megaphone size={16} strokeWidth={1.75} className="text-slate-500" />
                  <span>Research News</span>
                </Link>
                <Link
                  to="/academy"
                  onClick={closeMenus}
                  className="flex items-center gap-2.5 px-2 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  <BookOpen size={16} strokeWidth={1.75} className="text-slate-500" />
                  <span>Research Guides</span>
                </Link>
                {user && (
                  <Link
                    to="/trials"
                    onClick={closeMenus}
                    className="flex items-center gap-2.5 px-2 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <Activity size={16} strokeWidth={1.75} className="text-slate-500" />
                    <span>Clinical Trials</span>
                  </Link>
                )}
                <Link
                  to="/pricing"
                  onClick={closeMenus}
                  className="block px-2 py-2 rounded-lg text-sm font-medium text-slate-800 hover:bg-slate-100"
                >
                  Pricing
                </Link>
                <Link
                  to="/about"
                  onClick={closeMenus}
                  className="block px-2 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  About
                </Link>
              </div>
            </div>

            <div className="pt-6 border-t border-slate-200 mt-6">
              {user ? (
                <div className="space-y-1.5">
                  <Link
                    to="/library"
                    onClick={closeMenus}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <Library size={16} /> Saved Papers
                  </Link>
                  <Link
                    to="/profile"
                    onClick={closeMenus}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <User size={16} /> Account
                  </Link>
                  <Link
                    to="/settings"
                    onClick={closeMenus}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <Settings size={16} /> Settings
                  </Link>
                  {isAdmin && (
                    <Link
                      to="/admin"
                      onClick={closeMenus}
                      className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-amber-700 bg-amber-50"
                    >
                      <ShieldAlert size={16} /> Admin Panel
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      closeMenus()
                      onLogout?.()
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-red-600 hover:bg-red-50 text-left cursor-pointer"
                  >
                    <LogOut size={16} /> Log Out
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      closeMenus()
                      navigate(signupHref)
                    }}
                    className="w-full py-3 bg-[#0F172A] hover:bg-slate-800 text-white rounded-lg text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Sign Up Free
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      closeMenus()
                      navigate(loginHref)
                    }}
                    className="w-full py-3 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-lg text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Log In
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

export default Navbar
