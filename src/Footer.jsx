import { Link } from 'react-router-dom'
import { FaFacebook, FaLinkedin, FaGithub, FaYoutube } from 'react-icons/fa'
import logo from './assets/images/logo.png'
import { openCookiePreferences } from './utils/cookieConsent'

const Footer = () => {
  return (
    <footer className="bg-[#0F172A] pt-16 pb-10 text-slate-300 border-t border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10 mb-12">
          {/* Column 1: Brand & Overview */}
          <div className="space-y-4">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <img src={logo} alt="ScholarHub AI" className="h-8 w-8 object-contain" />
              <span className="text-lg font-semibold tracking-tight text-white">
                ScholarHub <span className="text-blue-400">AI</span>
              </span>
            </Link>
            <p className="text-sm text-slate-400 leading-relaxed">
              Academic discovery, literature organization, and citation management in one workspace for students, thesis writers, and faculty across disciplines.
            </p>
            <div className="flex items-center gap-3 pt-1">
              <a
                href="https://www.facebook.com/people/ScholarHub-AI-Advanced-Research-Discovery-Hub/61590477040942/"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Facebook"
                className="w-9 h-9 rounded-lg bg-slate-800/80 text-slate-300 flex items-center justify-center hover:bg-slate-700 hover:text-white transition-colors"
              >
                <FaFacebook size={16} />
              </a>
              <a
                href="https://www.linkedin.com/in/arup-bhowmik-pritom/"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="LinkedIn"
                className="w-9 h-9 rounded-lg bg-slate-800/80 text-slate-300 flex items-center justify-center hover:bg-slate-700 hover:text-white transition-colors"
              >
                <FaLinkedin size={16} />
              </a>
              <a
                href="https://github.com/CodeWithPritom"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="GitHub"
                className="w-9 h-9 rounded-lg bg-slate-800/80 text-slate-300 flex items-center justify-center hover:bg-slate-700 hover:text-white transition-colors"
              >
                <FaGithub size={16} />
              </a>
              <a
                href="https://www.youtube.com/@CodeWithPritom-360"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="YouTube"
                className="w-9 h-9 rounded-lg bg-slate-800/80 text-slate-300 flex items-center justify-center hover:bg-slate-700 hover:text-white transition-colors"
              >
                <FaYoutube size={16} />
              </a>
            </div>
          </div>

          {/* Column 2: Workspace */}
          <div>
            <h4 className="text-sm font-semibold text-white mb-4">Workspace</h4>
            <ul className="space-y-2.5 text-sm text-slate-400">
              <li><Link to="/research" className="hover:text-white transition-colors">Find Papers</Link></li>
              <li><Link to="/auditor" className="hover:text-white transition-colors">Research Agent</Link></li>
              <li><Link to="/writing-studio" className="hover:text-white transition-colors">Writing Studio</Link></li>
              <li><Link to="/opportunities" className="hover:text-white transition-colors">Scholarships &amp; Grants</Link></li>
              <li><Link to="/datasets" className="hover:text-white transition-colors">Public Datasets</Link></li>
            </ul>
          </div>

          {/* Column 3: Resources & Company */}
          <div>
            <h4 className="text-sm font-semibold text-white mb-4">Resources &amp; Company</h4>
            <ul className="space-y-2.5 text-sm text-slate-400">
              <li><Link to="/news" className="hover:text-white transition-colors">Research News</Link></li>
              <li><Link to="/academy" className="hover:text-white transition-colors">Research Guides</Link></li>
              <li><Link to="/pricing" className="hover:text-white transition-colors">Pricing</Link></li>
              <li><Link to="/about" className="hover:text-white transition-colors">About</Link></li>
              <li><Link to="/press" className="hover:text-white transition-colors">Press</Link></li>
            </ul>
          </div>

          {/* Column 4: Contact & Legal */}
          <div>
            <h4 className="text-sm font-semibold text-white mb-4">Contact &amp; Legal</h4>
            <ul className="space-y-2.5 text-sm text-slate-400">
              <li>
                <a
                  href="mailto:admin@scholarhub-ai.com"
                  className="text-blue-400 hover:text-blue-300 transition-colors"
                >
                  admin@scholarhub-ai.com
                </a>
              </li>
              <li><Link to="/privacy" className="hover:text-white transition-colors">Privacy Policy</Link></li>
              <li><Link to="/terms" className="hover:text-white transition-colors">Terms of Service</Link></li>
              <li><Link to="/refund" className="hover:text-white transition-colors">Refund Policy</Link></li>
              <li>
                <button
                  type="button"
                  onClick={openCookiePreferences}
                  className="hover:text-white transition-colors cursor-pointer text-left"
                >
                  Cookie Preferences
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} ScholarHub AI. All rights reserved.</p>
          <p>Grounded scholarly search &amp; academic synthesis platform.</p>
        </div>
      </div>
    </footer>
  )
}

export default Footer
