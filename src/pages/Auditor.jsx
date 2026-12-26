import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft, Search, Plus, ChevronDown, Check,
  BookOpen, FileUp, X, ExternalLink, RefreshCw, ChevronRight,
  Copy, Download, Layout, ZoomIn, ZoomOut, FileSpreadsheet, FolderPlus, Loader2, CheckCircle, Quote, Share2,
  Paperclip, Folder, AlertCircle, Lock, Mic, Sparkles, Pencil, FileText, ThumbsUp, ThumbsDown, Image as ImageIcon, Clock,
  Calculator, ShieldCheck, Award, AlertTriangle, Zap, PenTool, Building2
} from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '../supabaseClient';
import { BASE_URL, notifyCreditsUpdated } from '../utils/api';
import { deriveCleanShareTitle } from '../utils/shareUtils';
import { getOrCreateDeviceId } from '../utils/deviceSync';
import { trackEvent } from '../utils/analytics';
import { getQuotaResetInfo } from '../utils/quotaUtils';
import { fetchWorkspaceEntitlements, resolveEffectiveTier } from '../utils/workspaceCache';
import WorkspaceLayout from '../components/WorkspaceLayout';
import SEOHead from '../components/SEOHead';
import mermaid from 'mermaid';
import { TransformWrapper, TransformComponent } from 'react-zoom-pan-pinch';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { VisualDispatcher } from '../components/uve/VisualDispatcher';
import { MermaidDiagram } from '../components/MermaidDiagram';
import ShareToLabModal from '../components/ShareToLabModal';
import ChatInput from '../components/ChatInput';
import { ShareModal } from '../components/ShareModal';
import { StatsAdvisorModal } from '../components/tools/StatsAdvisorModal';
import { AIDisclosureModal } from '../components/tools/AIDisclosureModal';
import { ScientificPitchModal } from '../components/tools/ScientificPitchModal';
import { 
  downloadFile, 
  copyFormattedCitation,
  getPreferredCitationStyle,
  getCitationStyleLabel,
  generateBibTeX, 
  generateRIS, 
  generateAPABibliographyText, 
  generateExcelCSV, 
  generateStructuredJSON 
} from '../utils/citationUtils';

mermaid.initialize({
  startOnLoad: false,
  theme: 'base',
  themeVariables: {
    primaryColor: '#f8fafc',
    primaryBorderColor: '#e2e8f0',
    primaryTextColor: '#0f172a',
    lineColor: '#0f172a',
    secondaryColor: '#f1f5f9',
    tertiaryColor: '#e2e8f0',
    fontFamily: 'Inter, sans-serif'
  }
});

const MemoizedVisualDispatcher = React.memo(({ payload, sessionKey, onSourceClick }) => {
  return (
    <div className="min-h-[280px] sm:min-h-[360px] md:min-h-[420px] w-full not-prose my-3 sm:my-4 rounded-2xl flex items-center justify-center overflow-hidden">
      <VisualDispatcher key={sessionKey} payload={payload} onSourceClick={onSourceClick} />
    </div>
  );
}, (prevProps, nextProps) => {
  return prevProps.sessionKey === nextProps.sessionKey && 
         JSON.stringify(prevProps.payload) === JSON.stringify(nextProps.payload);
});

const WORKFLOW_MODES = [
  {
    id: 'research',
    label: 'Research Agent',
    shortLabel: 'Research Agent',
    subtitle: 'Guided AI mentor: refine your angle for free → shortlist papers → evidence review',
    badge: 'Guided Mentor',
  },
  {
    id: 'quick',
    label: 'Quick Lit Review',
    shortLabel: 'Quick Lit Review',
    subtitle: 'Fast citation-backed synthesis when you already have a specific question',
  },
  {
    id: 'systematic',
    label: 'Systematic Review',
    shortLabel: 'Systematic Review',
    subtitle: 'Structured multi-paper comparison matrix & research gap mapping',
  },
  {
    id: 'chat',
    label: 'Chat with PDFs',
    shortLabel: 'Chat with PDFs',
    subtitle: 'Deep Q&A across uploaded PDFs (up to 25 MB) & Saved Papers',
  },
];

const getFieldAwareStarters = (academicField = '') => {
  const cleanField = (academicField || '').trim();
  const f = cleanField.toLowerCase();
  if (/comp|cs|soft|ai|machine|data|cyber|tech|it\b|robot/.test(f)) {
    return [
      { tag: 'Computer Science · AI', prompt: 'Compare hallucination mitigation strategies in retrieval-augmented generation (RAG) systems for high-stakes enterprise tasks.' },
      { tag: 'Software Engineering · Systems', prompt: 'Evaluate benchmark metrics, latency tradeoffs, and privacy constraints of on-device vs cloud LLM deployment.' },
    ];
  }
  if (/bus|econ|fin|market|manag|acct|commerce|mba/.test(f)) {
    return [
      { tag: 'Business · Strategy', prompt: 'Synthesize empirical evidence on AI adoption outcomes and productivity gains across small and medium enterprises (SMEs).' },
      { tag: 'Economics · Finance', prompt: 'Compare methodological approaches for measuring supply-chain resilience and inflation pass-through in emerging markets.' },
    ];
  }
  if (/eng|mech|civil|elec|energy|chem|mater/.test(f)) {
    return [
      { tag: 'Engineering · Energy', prompt: 'Compare lifecycle cost, thermal stability, and degradation mechanisms in grid-scale lithium-iron-phosphate vs sodium-ion storage.' },
      { tag: 'Civil · Sustainability', prompt: 'Review machine-learning methods for structural health monitoring and predictive maintenance in aging infrastructure.' },
    ];
  }
  if (/soc|psych|edu|pol|law|human|hist|phil|ling|art/.test(f)) {
    return [
      { tag: 'Education · Social Sciences', prompt: 'Synthesize randomized and quasi-experimental studies on generative AI tutoring tools and student critical-thinking retention.' },
      { tag: 'Policy · Humanities', prompt: 'Compare regulatory governance frameworks for algorithmic transparency and accountability across major jurisdictions.' },
    ];
  }
  if (/med|bio|health|clinic|pharma|neuro|genet|life|dent/.test(f)) {
    return [
      { tag: 'Biomedical · Clinical', prompt: 'Evaluate randomized clinical evidence comparing biomarker-guided therapy vs standard care in treatment-resistant cohorts.' },
      { tag: 'Life Sciences · Diagnostics', prompt: 'Compare sensitivity, specificity, and external validation across multimodal diagnostic screening models.' },
    ];
  }
  // Dynamically adapt to custom "Other" disciplines entered during onboarding
  if (cleanField && !['other', 'general', 'general research', 'general academic research'].includes(f)) {
    return [
      { tag: `${cleanField} · Methodologies`, prompt: `Compare leading research methodologies, evaluation frameworks, and empirical findings in recent ${cleanField} studies.` },
      { tag: `${cleanField} · Research Gaps`, prompt: `Identify key contradictions, evidence limitations, and underexplored research gaps in ${cleanField} from 2021–2026.` },
    ];
  }
  return [
    { tag: 'Interdisciplinary · Methodology', prompt: 'Compare experimental and quasi-experimental research designs, sample size justifications, and common validity threats in recent studies.' },
    { tag: 'Literature Review · Research Gaps', prompt: 'Identify key contradictions, dataset limitations, and underexplored methodological gaps across peer-reviewed literature from 2021–2026.' },
  ];
};

const cleanInlineLatexToUnicode = (text = '') => {
  return String(text)
    .replace(/\$\$([\s\S]*?)\$\$/g, (_, eq) => eq.trim())
    .replace(/\$([^$\n]+?)\$/g, (_, eq) => eq.trim())
    .replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β')
    .replace(/\\gamma/g, 'γ')
    .replace(/\\delta/g, 'δ')
    .replace(/\\mu/g, 'μ')
    .replace(/\\sigma/g, 'σ')
    .replace(/\\pm/g, '±')
    .replace(/\\times/g, '×')
    .replace(/\\leq?/g, '≤')
    .replace(/\\geq?/g, '≥')
    .replace(/\\neq/g, '≠')
    .replace(/\\rightarrow|\\to/g, '→')
    .replace(/\\approx/g, '≈');
};

const buildDocxFormattedRuns = (rawText = '', forceBold = false) => {
  const cleaned = cleanInlineLatexToUnicode(
    String(rawText)
      .replace(/\[(\d+):\s*"([^"]+)"\]/g, '[$1]')
      .replace(/<br\s*\/?>/gi, ' ')
  );
  const tokens = cleaned.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).filter(Boolean);
  if (tokens.length === 0) return [new TextRun({ text: '', bold: forceBold })];
  return tokens.map((tok) => {
    if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
      return new TextRun({ text: tok.slice(2, -2), bold: true });
    }
    if (tok.startsWith('*') && tok.endsWith('*') && tok.length > 2) {
      return new TextRun({ text: tok.slice(1, -1), italics: true, bold: forceBold });
    }
    return new TextRun({ text: tok, bold: forceBold });
  });
};

const formatPaperIdentifier = (paper) => {
  if (!paper) return '—';
  const pmid = String(paper.pmid || '').trim();
  const doi = String(paper.doi || paper.full_metadata?.doi || '').trim();
  const source = String(paper.source || paper.full_metadata?.source || '').toLowerCase();
  const url = String(paper.url || paper.full_metadata?.url || '').toLowerCase();

  if (source === 'user_attachment' || String(paper.id || '').startsWith('att_')) {
    return 'Uploaded PDF';
  }
  if (source === 'arxiv' || /^\d{4}\.\d{4,5}(v\d+)?$/.test(pmid) || url.includes('arxiv.org/')) {
    return `arXiv ID: ${pmid || doi || 'Preprint'}`;
  }
  if (doi) {
    return `DOI: ${doi}`;
  }
  if (source === 'ncbi' || source === 'pubmed' || /^\d{6,9}$/.test(pmid)) {
    return `PMID: ${pmid}`;
  }
  if (pmid.startsWith('W') || source === 'openalex') {
    return `OpenAlex ID: ${pmid}`;
  }
  if (pmid) {
    return `Paper ID: ${pmid}`;
  }
  return '—';
};

const getFormattedTimestamp = () => {
  const now = new Date();
  return now.toLocaleString('en-US', {
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  });
};

const FollowUpSection = ({ suggestions = [], onSelect }) => {
  if (!Array.isArray(suggestions) || suggestions.length === 0) return null;
  return (
    <div className="w-full w-full 2xl:px-12 mx-auto mt-6 pt-6 border-t border-slate-200/80 animate-fadeIn">
      <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-2">
        <span>✨</span> Follow-up Questions
      </h3>
      <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden divide-y divide-slate-100 shadow-sm">
        {suggestions.map((suggestion, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => onSelect(suggestion)}
            className="w-full text-left px-4 py-3.5 hover:bg-slate-50 text-sm font-bold text-slate-700 hover:text-slate-900 transition-all flex items-center justify-between group cursor-pointer"
          >
            <span>{suggestion}</span>
            <ChevronRight size={14} className="text-slate-400 group-hover:text-slate-700 transition-colors" />
          </button>
        ))}
      </div>
    </div>
  );
};

const defaultMockPapers = [
  {
    pmid: "1",
    title: "Computer Vision and Image Processing: A Paper Review",
    journal: "International Journal for Research in Applied Science and Engineering Technology",
    journal_quartile: "Q1",
    citationCount: 260,
    abstract: "Computer vision has been studied from many perspectives. It expands from raw data recording techniques and ideas combining digital image processing, pattern recognition, machine learning and computer graphics. The wide usage has attracted many scholars to integrate with many disciplines and fields. This paper provides a survey of the recent technologies and theoretical concepts explaining the development of computer vision especially related to image processing using different areas of their field application. It used method of multi-range images and video to obtain necessary information, and another calls segmentation \"a critical step in image processing, computer vision, and pattern recognition.\""
  },
  {
    pmid: "2",
    title: "Computer Vision and Image Segmentation",
    journal: "International Journal for Research in Applied Science and Engineering Technology",
    journal_quartile: "Q1",
    citationCount: 2,
    abstract: "Abstract: Image segmentation is a critical step in image processing, computer vision, and pattern recognition, which involves dividing an image into different regions or segments. Image segmentation plays an essential role in many applications, such as object recognition, medical image analysis, autonomous driving, and robotics. This paper aims to provide an overview of image segmentation techniques, including traditional and deep learning-based approaches. The paper also discusses the challenges associated with image segmentation, such as noise, illumination variations, and occlusions. Finally, the paper provides a brief discussion on the evaluation metrics used to assess the performance of image segmentation algorithms."
  },
  {
    pmid: "3",
    title: "Digital signal processing techniques for image enhancement and restoration",
    journal: "Applied and Computational Engineering",
    journal_quartile: "Q1",
    citationCount: 4,
    abstract: "Digital image processing has become a fundamental tool in modern image processing, including image enhancement and restoration. This paper reviews important image enhancement and restoration techniques such as histogram equalization and application scenarios. Secondly, for image deconvolution and blind deconvolution techniques, this paper introduces deblurring techniques such as Richardson-Lucy deconvolution and blind deconvolution, and explores their possible future development directions."
  }
];

const mockAISummaries = {
  "1": "Reviews core preprocessing and extraction paradigms in computer vision, verifying segmentations.",
  "2": "Outlines deep learning vs traditional segmentation challenges (noise, illumination, occlusion).",
  "3": "Explains Richardson-Lucy deconvolution and histogram equalization for digital restoration."
};

const getPaperSummary = (paper) => {
  if (!paper) return '';
  if (mockAISummaries && paper.pmid && mockAISummaries[paper.pmid]) {
    return mockAISummaries[paper.pmid];
  }
  const raw = paper.abstract || paper.summary || paper.snippet || paper.description || paper.details || paper.full_metadata?.abstract || paper.full_metadata?.summary || paper.full_metadata?.snippet || paper.full_metadata?.description || '';
  if (raw && typeof raw === 'string' && raw.trim()) {
    const clean = raw.replace(/^Abstract:\s*/i, '').trim();
    return clean.length > 250 ? clean.slice(0, 250) + '...' : clean;
  }
  return 'Abstract preview not available for this indexed source.';
};

const cleanProps = ({ style, node, ...rest }) => {
  const validStyle = (style && typeof style === 'object' && !Array.isArray(style)) ? style : undefined;
  return validStyle ? { style: validStyle, ...rest } : rest;
};

const MessageEditBox = React.memo(({ initialText, onCancel, onSave }) => {
  const [text, setText] = useState(initialText);
  return (
    <div className="w-full flex flex-col gap-2 min-w-0 max-w-full">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="w-full p-3 bg-white border border-slate-300 rounded-xl text-sm outline-none focus:border-indigo-500 font-sans shadow-xs text-slate-800 resize-none break-words whitespace-pre-wrap [overflow-wrap:anywhere] [word-break:break-word] min-w-0"
        rows={3}
        autoFocus
      />
      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-xs font-bold transition-colors cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => {
            const trimmed = text.trim();
            if (trimmed) onSave(trimmed);
          }}
          className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer shadow-xs"
        >
          Save & Submit
        </button>
      </div>
    </div>
  );
});

/**
 * AuditorChatMessage — Highly optimized memoized message item
 * Prevents re-parsing Markdown, regexes, and subcomponents for past messages during streaming.
 */
const AuditorChatMessage = React.memo(({
  msg,
  originalIndex,
  isAnalyzing,
  isEditing,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  activePapers,
  onCitationClick,
  onRelevanceClick,
  onRatingFeedback,
  onDownloadMarkdown,
  onExportExcel,
  showRightPane,
  onToggleRightPane,
  onOpenWritingStudio,
  onShareToLab
}) => {
  const currentText = msg.content || '';

  // 1. Extract relevance entries line-by-line safely
  const relevanceEntries = useMemo(() => {
    const entries = [];
    const lines = currentText.split(/\r?\n/);
    for (let line of lines) {
      const trimmed = line.trim();
      if (!trimmed || (!trimmed.toUpperCase().includes('RELEVANCE:::') && !trimmed.toUpperCase().includes('RELEVANCE|') && !trimmed.toUpperCase().includes('RELEVANCE:'))) {
        continue;
      }
      const segs = trimmed.split(/:::|\||:/).map(s => s.trim()).filter(Boolean);
      if (segs.length > 0 && segs[0].toUpperCase() === 'RELEVANCE') {
        segs.shift();
      }
      if (segs.length < 2) continue;

      let title = segs[0] || 'Research Paper';
      let rawScore = segs[1] || '0';
      let reason = segs[2] || '';

      let cleanTitle = title.replace(/^[\-\*\d\.\s]+/, '').replace(/^\[|\]$/g, '').trim();
      if (!cleanTitle || cleanTitle.toLowerCase().includes('paper title') || cleanTitle.toLowerCase() === 'percentage' || cleanTitle.toLowerCase() === 'paper') {
        continue;
      }

      let paperNumMatch = title.match(/\[?(?:Paper\s*)?(\d+)\]?/i) || title.match(/^(\d+)[\.\:\-\s]/);
      let paperIdx = -1;
      if (paperNumMatch) {
        const parsedNum = parseInt(paperNumMatch[1], 10);
        if (parsedNum > 0 && parsedNum <= (activePapers?.length || 0)) {
          paperIdx = parsedNum - 1;
        }
      }
      if (paperIdx === -1 && entries.length < (activePapers?.length || 0)) {
        paperIdx = entries.length;
      }

      const matchedPaper = (paperIdx >= 0 && activePapers) ? activePapers[paperIdx] : null;
      const displayTitle = matchedPaper?.title || cleanTitle;
      const displayQuartile = matchedPaper?.journal_quartile || matchedPaper?.quartile;
      const displayPaperNumber = paperIdx >= 0 ? (paperIdx + 1) : (entries.length + 1);

      let scoreNum = parseInt(rawScore.replace(/[^0-9]/g, ''), 10);
      let reasonScoreNum = parseInt(reason.replace(/[^0-9]/g, ''), 10);

      if (isNaN(scoreNum) && !isNaN(reasonScoreNum)) {
        const temp = rawScore;
        rawScore = reason;
        reason = temp;
        scoreNum = reasonScoreNum;
      }

      if (isNaN(scoreNum)) {
        scoreNum = 85;
      }

      scoreNum = Math.max(0, Math.min(100, scoreNum));

      entries.push({
        paperIdx,
        paperNumber: displayPaperNumber,
        title: displayTitle,
        quartile: displayQuartile,
        paper: matchedPaper,
        score: scoreNum,
        reason: reason || 'High contextual relevance match.'
      });
    }
    return entries;
  }, [currentText, activePapers]);

  // 2. Clean mainContent: Strip explicit structured [Relevance Map] headers and raw RELEVANCE lines
  const processedContent = useMemo(() => {
    let mainContent = currentText
      .replace(/(?:^|\n)\s*(?:\[Relevance Map\]|###\s*Relevance Map|\*\*Relevance Map\*\*)[\s\S]*?(?=(?:---SUGGESTIONS---|```uve-json|```mermaid|$))/gi, '')
      .replace(/(?:^|\n)\s*RELEVANCE[^\n]*/gi, '')
      .trim();

    let text = mainContent
      .replace(/(^|[^\[])\[(\d+):\s*"([^"]+)"\]/g, (match, p1, p2, p3) => {
        return `${p1}[cite-${p2}-quote-${encodeURIComponent(p3)}](#cite-${p2}-quote-${encodeURIComponent(p3)})`;
      })
      .replace(/(^|[^\[])\[(\d+)\](?!\]|\()/g, '$1[cite-$2](#cite-$2)');

    // Auto-wrap visual blocks that exist outside existing code fences
    const parts = text.split(/(```[\s\S]*?```)/g);
    let result = parts.map((part, pIdx) => {
      if (pIdx % 2 === 1) return part;
      let p = part;
      if (!p.includes('```mermaid') && !p.includes('```uve-json') && !p.includes('```json')) {
        p = p.replace(
          /(?:^|\n)\s*(\{\s*"engine"\s*:\s*"[^"]+"[\s\S]*?\})\s*(?=\n|$)/g,
          (match, jsonBlock) => `\n\n\`\`\`uve-json\n${jsonBlock.trim()}\n\`\`\`\n\n`
        );
        p = p.replace(
          /(?:^|\n)\s*((?:graph|flowchart|sequenceDiagram|gantt|classDiagram)\s+(?:TD|LR|TB|RL)?[\s\S]*?)(?=\n\n\n|\n\s*\n\s*[A-Z#]|$)/gi,
          (match, mermaidBlock) => {
            if (mermaidBlock.includes('{"engine"')) return match;
            return `\n\n\`\`\`mermaid\n${mermaidBlock.trim()}\n\`\`\`\n\n`;
          }
        );
      }
      return p;
    }).join('');

    // 3. Normalize LaTeX math delimiters & protect table cell pipes inside math
    // Step A: Protect internal pipes in table math segments
    const lines = result.split(/\r?\n/);
    const mathNormalizedLines = lines.map(line => {
      const trimmed = line.trim();
      if (trimmed.startsWith('|') && trimmed.includes('|', 1)) {
        // Protect pipes inside \( ... \), \[ ... \], $$ ... $$, or $ ... $
        return line.replace(/(\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]|\$\$[\s\S]*?\$\$|\$[^\$\n]+?\$)/g, (mathBlock) => {
          return mathBlock.replace(/\|/g, '\\vert ');
        });
      }
      return line;
    });

    let mathText = mathNormalizedLines.join('\n');

    // Step B: Convert LaTeX block math \[ ... \] to $$ ... $$
    mathText = mathText.replace(/\\\[([\s\S]*?)\\\]/g, (match, eq) => `\n\n$$\n${eq.trim()}\n$$\n\n`);

    // Step C: Convert LaTeX inline math \( ... \) to $ ... $
    mathText = mathText.replace(/\\\(([\s\S]*?)\\\)/g, (match, eq) => `$${eq.trim()}$`);

    return mathText;
  }, [currentText]);

  return (
    <div className="w-full w-full 2xl:px-12 mx-auto flex flex-col gap-1.5">
      <div className={`flex flex-col gap-1.5 ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
        {msg.role === 'user' ? (
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-400/80 tracking-normal font-sans">
              {msg.timestamp || getFormattedTimestamp()}
            </span>
            {!isAnalyzing && !isEditing && (
              <button
                type="button"
                onClick={onStartEdit}
                title="Edit prompt & resubmit"
                className="p-1 text-slate-400 hover:text-indigo-600 rounded-full hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <Pencil size={11} />
              </button>
            )}
          </div>
        ) : (
          <span className="text-sm font-bold text-slate-400 uppercase tracking-widest">
            Research Agent
          </span>
        )}

        <div className={`p-4 rounded-2xl text-sm leading-relaxed border min-w-0 max-w-full break-words [overflow-wrap:anywhere] [word-break:break-word] ${msg.role === 'user'
          ? 'bg-slate-50 border-slate-200/60 text-slate-800 rounded-tr-none max-w-[85%] ml-auto'
          : 'bg-white border-slate-200/60 text-slate-855 rounded-tl-none font-normal shadow-xs w-full'
        }`}>
          {msg.role === 'user' && isEditing ? (
            <MessageEditBox
              initialText={msg.content}
              onCancel={onCancelEdit}
              onSave={onSaveEdit}
            />
          ) : (
            <div className={`prose prose-slate max-w-none text-sm leading-relaxed space-y-4 prose-headings:font-bold prose-headings:text-slate-800 prose-a:text-indigo-600 prose-a:no-underline hover:prose-a:underline prose-strong:text-indigo-900 prose-code:bg-slate-100 prose-code:text-slate-800 prose-code:px-1.5 prose-code:py-0.5 prose-code:rounded prose-code:before:content-none prose-code:after:content-none min-w-0 max-w-full break-words [overflow-wrap:anywhere] [word-break:break-word] ${msg.role === 'user' ? 'text-slate-800' : 'text-slate-700'}`}>
              <style>{`
                .prose table {
                  table-layout: auto !important;
                  min-width: 800px !important;
                }
              `}</style>

              {/* Retraction Warning Alert (Real Crossref Retraction Watch Check) */}
              {msg.role === 'assistant' && msg.retractions && Object.keys(msg.retractions).length > 0 && (
                <div className="mb-4 p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2.5 text-xs text-red-800 not-prose">
                  <AlertTriangle size={16} className="text-red-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <span className="font-extrabold uppercase tracking-wider block text-[10px] text-red-700">
                      Academic Integrity Alert — Retracted / Concern Notice Detected
                    </span>
                    {Object.entries(msg.retractions).map(([doi, info]) => (
                      <p key={doi} className="font-medium leading-snug">
                        DOI <span className="font-mono font-bold">{doi}</span>: {info.warning || 'Officially flagged in publisher metadata.'}
                      </p>
                    ))}
                  </div>
                </div>
              )}

              {/* AI Reasoning Console (Streaming CoT) */}
              {msg.rawThoughts && (
                <details 
                  className="mb-4 group bg-slate-50 border border-slate-200 rounded-xl overflow-hidden shadow-sm" 
                  open={msg.isStreaming}
                >
                  <summary className="px-4 py-3 cursor-pointer select-none font-bold text-xs uppercase tracking-wider text-slate-600 hover:text-slate-900 bg-white border-b border-transparent group-open:border-slate-200 flex items-center justify-between transition-colors">
                    <span className="flex items-center gap-2">
                      {msg.isStreaming ? (
                        <span className="flex items-center justify-center w-4 h-4">
                          <Loader2 size={12} className="text-emerald-500 animate-spin" />
                        </span>
                      ) : (
                        <span className="flex items-center justify-center w-4 h-4">
                          <CheckCircle size={12} className="text-slate-400" />
                        </span>
                      )}
                      ⚡ AI Reasoning
                    </span>
                    <ChevronDown size={14} className="text-slate-400 group-open:rotate-180 transition-transform" />
                  </summary>
                  <div className="p-4 text-[11px] font-mono text-slate-500 bg-slate-50/50 whitespace-pre-wrap max-h-[300px] overflow-y-auto leading-relaxed border-t border-slate-100">
                    {msg.rawThoughts}
                  </div>
                </details>
              )}

              <div className="overflow-x-auto w-full relative">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm, remarkMath]}
                  rehypePlugins={[rehypeKatex]}
                  components={{
                    a: ({ node, href, children, ...props }) => {
                      if (href && href.startsWith('#cite-')) {
                        const parts = href.replace('#cite-', '').split('-quote-');
                        const citationNum = parts[0];
                        let quote = null;
                        if (parts.length > 1) {
                          try {
                            quote = decodeURIComponent(parts[1]);
                          } catch (e) {
                            quote = parts[1];
                          }
                        }
                        
                        return (
                          <span className="inline-flex items-center gap-0.5 mx-0.5 relative -top-0.5">
                            <button
                              type="button"
                              className="inline-flex items-center justify-center px-1.5 py-0.5 bg-indigo-50 hover:bg-indigo-600 text-indigo-700 hover:text-white border border-indigo-200 hover:border-indigo-600 rounded text-[11px] font-bold transition-colors cursor-pointer shadow-xs no-underline"
                              onMouseEnter={() => {
                                const el = document.getElementById(`source-row-${parseInt(citationNum) - 1}`);
                                if (el) el.classList.add('bg-indigo-50/70', 'shadow-[inset_4px_0_0_0_#6366f1]');
                              }}
                              onMouseLeave={() => {
                                const el = document.getElementById(`source-row-${parseInt(citationNum) - 1}`);
                                if (el) el.classList.remove('bg-indigo-50/70', 'shadow-[inset_4px_0_0_0_#6366f1]');
                              }}
                              onClick={(e) => {
                                e.preventDefault();
                                onCitationClick(citationNum, quote);
                              }}
                              title={quote ? `Citation [${citationNum}]: "${quote}"` : `View paper #${citationNum}`}
                            >
                              [{citationNum}]
                            </button>
                          </span>
                        );
                      }
                      return <a href={href} target="_blank" rel="noopener noreferrer" {...props}>{children}</a>;
                    },
                    p: ({ node, children, ...props }) => {
                      const hasBlock = React.Children.toArray(children).some(
                        child => React.isValidElement(child) && (child.type === 'div' || child.type === 'section' || typeof child.type === 'object' || typeof child.type === 'function')
                      );
                      if (hasBlock) {
                        return <div className="my-2 leading-relaxed" {...props}>{children}</div>;
                      }
                      return <p className="my-2 leading-relaxed" {...props}>{children}</p>;
                    },
                    code: ({ node, inline, className, children, ...props }) => {
                      const match = /language-([\w-]+)/.exec(className || '');
                      const lang = match ? match[1].toLowerCase() : '';
                      const rawContent = String(children).replace(/\n$/, '').trim();

                      const isUveOrMermaid = !inline && (
                        lang === 'mermaid' || 
                        lang === 'uve-json' || 
                        lang === 'json-uve' || 
                        lang === 'uve' ||
                        lang === 'graph' ||
                        lang === 'flowchart' ||
                        (lang === 'json' && (rawContent.includes('"visualization"') || rawContent.includes('"engine"') || rawContent.includes('"nodes"') || rawContent.includes('"config"'))) ||
                        rawContent.includes('{"engine"') ||
                        rawContent.includes('"engine": "mermaid"') ||
                        rawContent.includes('"engine": "react-flow"') ||
                        rawContent.includes('"engine": "echarts"') ||
                        rawContent.includes('"engine": "d3"') ||
                        rawContent.startsWith('graph ') ||
                        rawContent.startsWith('graph\n') ||
                        rawContent.startsWith('flowchart ') ||
                        rawContent.startsWith('flowchart\n') ||
                        rawContent.startsWith('sequenceDiagram')
                      );

                      if (isUveOrMermaid) {
                        return (
                          <VisualDispatcher 
                            rawJson={rawContent} 
                            payload={rawContent}
                            onSourceClick={(paperIdx) => {
                              onCitationClick(paperIdx);
                            }} 
                          />
                        );
                      }
                      
                      return (
                        <code className={className} {...props}>
                          {children}
                        </code>
                      );
                    },
                    table: (props) => (
                      <div className="my-6 w-full overflow-x-auto rounded-2xl border border-slate-200/80 shadow-md bg-white">
                        <table className="w-full text-left text-xs border-collapse font-sans min-w-[700px]" {...cleanProps(props)} />
                      </div>
                    ),
                    thead: (props) => <thead className="bg-slate-100/90 text-slate-800 font-extrabold uppercase tracking-wider text-[11px] border-b border-slate-200" {...cleanProps(props)} />,
                    th: (props) => <th className="px-4 py-3 border-b border-slate-200 text-slate-800 font-black text-[11px] tracking-wider uppercase text-left bg-slate-50" {...cleanProps(props)} />,
                    td: (props) => {
                      const renderCellWithBreaks = (children) => {
                        if (!children) return children;
                        if (typeof children === 'string' && /<br\s*\/?>/i.test(children)) {
                          const parts = children.split(/<br\s*\/?>/gi);
                          return parts.map((part, i) => (
                            <React.Fragment key={i}>
                              {i > 0 && <br className="my-0.5" />}
                              {part}
                            </React.Fragment>
                          ));
                        }
                        if (Array.isArray(children)) {
                          return children.map((child, i) => {
                            if (typeof child === 'string' && /<br\s*\/?>/i.test(child)) {
                              const parts = child.split(/<br\s*\/?>/gi);
                              return (
                                <React.Fragment key={i}>
                                  {parts.map((part, pIdx) => (
                                    <React.Fragment key={pIdx}>
                                      {pIdx > 0 && <br className="my-0.5" />}
                                      {part}
                                    </React.Fragment>
                                  ))}
                                </React.Fragment>
                              );
                            }
                            return child;
                          });
                        }
                        return children;
                      };
                      return (
                        <td className="px-4 py-3.5 border-b border-slate-200/60 text-slate-700 leading-relaxed align-middle whitespace-normal text-xs" {...cleanProps(props)}>
                          {renderCellWithBreaks(props.children)}
                        </td>
                      );
                    }
                  }}
                >
                  {processedContent}
                </ReactMarkdown>
                {msg.isStreaming && (
                  <span className="inline-block w-2.5 h-4 ml-1 bg-indigo-600 animate-pulse rounded-xs align-middle" />
                )}
              </div>

              {msg.role === 'assistant' && !msg.isStreaming && msg.claimsAudit && msg.claimsAudit.total_claims > 0 && (
                <details className="mt-4 pt-3 border-t border-slate-100 group not-prose">
                  <summary className="cursor-pointer select-none flex flex-wrap items-center justify-between gap-2 text-xs py-1.5 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 transition-colors">
                    <span className="flex items-center gap-2 font-bold text-slate-700">
                      <ShieldCheck size={14} className="text-emerald-600 shrink-0" />
                      Source Verification ({msg.claimsAudit.grounding_rate}% grounded)
                    </span>
                    <div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-wider">
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Verified: {msg.claimsAudit.verified_count}
                      </span>
                      {msg.claimsAudit.partial_count > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                          Paraphrased: {msg.claimsAudit.partial_count}
                        </span>
                      )}
                      {msg.claimsAudit.unverified_count > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                          Unverified: {msg.claimsAudit.unverified_count}
                        </span>
                      )}
                      <ChevronDown size={13} className="text-slate-400 group-open:rotate-180 transition-transform" />
                    </div>
                  </summary>
                  <div className="mt-2.5 space-y-2 max-h-60 overflow-y-auto pr-1">
                    {(msg.claimsAudit.claims || []).map((cl, cIdx) => (
                      <div key={cIdx} className="p-2.5 rounded-lg bg-slate-50/70 border border-slate-200/60 text-[11px] space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] font-bold text-slate-500">Source [{cl.source_id}]</span>
                          <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider ${
                            cl.status === 'verified'
                              ? 'bg-emerald-100 text-emerald-800'
                              : cl.status === 'partial'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-rose-100 text-rose-800'
                          }`}>
                            {cl.status === 'verified' ? 'Verified' : cl.status === 'partial' ? 'Paraphrased' : 'Needs Check'}
                          </span>
                        </div>
                        <p className="text-slate-700 font-medium leading-snug">{cl.claim}</p>
                      </div>
                    ))}
                  </div>
                </details>
              )}

              {relevanceEntries.length > 0 && (
                <div className="mt-6 pt-5 border-t border-slate-100/85">
                  <div className="flex items-center gap-2 mb-4">
                    <div className="w-5 h-5 bg-indigo-50 rounded-md flex items-center justify-center">
                      <Sparkles size={12} className="text-indigo-600 animate-pulse" />
                    </div>
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Relevance Match Meter</span>
                  </div>
                  <div className="space-y-2.5">
                    {relevanceEntries.map((entry, idx) => (
                      <div 
                        key={entry.paperIdx >= 0 ? `rel-entry-${entry.paperIdx}` : `rel-entry-${idx}`}
                        className="p-2.5 rounded-xl hover:bg-slate-50 transition-colors border border-slate-100/80 hover:border-slate-200/80 cursor-pointer group bg-white shadow-2xs"
                        onClick={() => onRelevanceClick(entry)}
                      >
                        <div className="flex items-center justify-between mb-1.5 gap-2">
                          <div className="flex items-center gap-1.5 flex-1 min-w-0">
                            <span className="inline-flex items-center justify-center px-1.5 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded text-[10px] font-black shrink-0">
                              [{entry.paperNumber}]
                            </span>
                            {entry.quartile && (
                              <span className="inline-flex items-center justify-center px-1.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded text-[10px] font-black shrink-0 font-sans">
                                {entry.quartile}
                              </span>
                            )}
                            <p className="text-xs font-bold text-slate-800 leading-tight truncate group-hover:text-indigo-600 transition-colors">
                              {entry.title}
                            </p>
                          </div>
                          <span className="text-xs font-black text-indigo-600 shrink-0 font-mono">
                            {entry.score}%
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            style={{ width: `${entry.score}%` }}
                            className={`h-full rounded-full transition-all duration-1000 ${
                              entry.score >= 70 ? 'bg-indigo-500' : entry.score >= 40 ? 'bg-amber-500' : 'bg-slate-400'
                            }`}
                          />
                        </div>
                        {entry.reason && (
                          <p className="text-[11px] text-slate-500 mt-1.5 leading-snug">{entry.reason}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Response Utility Hub (only on real synthesis / Q&A answers, never on temporary status or system notices) */}
          {msg.role === 'assistant' && !msg.isSystemNotice && !msg.isMentorCoach && !msg.isStreaming && (
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 mt-4 pt-3 border-t border-slate-100/60 text-slate-500">
              {msg.thinkingTime && (
                <div className="text-xs font-medium text-slate-500 bg-slate-50 px-2 py-1 rounded-md mr-auto flex items-center gap-1.5 border border-slate-200 shadow-sm font-mono">
                  <AlertCircle size={12} />
                  Analyzed in {msg.thinkingTime.toFixed(1)}s
                </div>
              )}

              {/* Relevance Rating Controls */}
              <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1 ml-1">
                <button
                  type="button"
                  onClick={() => onRatingFeedback(5)}
                  className="p-1 hover:text-green-600 transition-colors cursor-pointer"
                  title="Rate Relevant (5 Stars)"
                >
                  <ThumbsUp size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => onRatingFeedback(1)}
                  className="p-1 hover:text-red-500 transition-colors cursor-pointer"
                  title="Rate Irrelevant (1 Star)"
                >
                  <ThumbsDown size={14} />
                </button>
              </div>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(msg.content);
                  toast.success('Response copied to clipboard!');
                }}
                title="Copy response to clipboard"
                className="flex items-center justify-center gap-1.5 p-2.5 sm:px-3 sm:py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200/80 hover:border-slate-300 text-slate-700 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all shadow-2xs cursor-pointer min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0"
              >
                <Copy size={16} className="text-slate-500 shrink-0" />
                <span className="hidden md:inline">Copy</span>
              </button>
              <button
                onClick={() => {
                  onDownloadMarkdown(msg.content, `audit-response-${originalIndex + 1}.md`);
                }}
                title="Download response as Markdown file"
                className="flex items-center justify-center gap-1.5 p-2.5 sm:px-3 sm:py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200/80 hover:border-slate-300 text-slate-700 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all shadow-2xs cursor-pointer min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0"
              >
                <Download size={16} className="text-slate-500 shrink-0" />
                <span className="hidden md:inline">Download</span>
              </button>
              <button
                onClick={onToggleRightPane}
                title={showRightPane ? 'Hide Sources Panel' : 'Show Sources Panel'}
                className="flex items-center justify-center gap-1.5 p-2.5 sm:px-3 sm:py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200/80 hover:border-slate-300 text-slate-700 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all shadow-2xs cursor-pointer min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0"
              >
                <Layout size={16} className="text-slate-500 shrink-0" />
                <span className="hidden md:inline">{showRightPane ? 'Hide Sources' : 'Show Sources'}</span>
              </button>
              {msg.content.includes('|') && msg.content.includes('---') && (
                <button
                  onClick={() => onExportExcel(msg.content)}
                  title="Export Markdown Table to Excel"
                  className="flex items-center justify-center gap-1.5 p-2.5 sm:px-3 sm:py-2 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 hover:border-emerald-300 text-emerald-700 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all shadow-2xs cursor-pointer min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0"
                >
                  <FileSpreadsheet size={16} className="shrink-0 text-emerald-600" />
                  <span className="hidden md:inline">Export Excel</span>
                </button>
              )}
              {onOpenWritingStudio && (
                <button
                  type="button"
                  onClick={() => onOpenWritingStudio(msg.content)}
                  title="Check phrasing patterns, originality & editorial clarity (0 credits)"
                  className="flex items-center justify-center gap-1.5 p-2.5 sm:px-3 sm:py-2 bg-blue-50 hover:bg-blue-100 border border-blue-200/90 hover:border-blue-300 text-[#315CFF] rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all shadow-2xs cursor-pointer min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0"
                >
                  <PenTool size={15} className="shrink-0" />
                  <span className="hidden sm:inline">Check Clarity &amp; Citations</span>
                </button>
              )}
              {onShareToLab && (
                <button
                  type="button"
                  onClick={() => onShareToLab(msg.content)}
                  title="Share this report with your Research Lab team"
                  className="flex items-center justify-center gap-1.5 p-2.5 sm:px-3 sm:py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200/90 hover:border-slate-300 text-slate-700 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all shadow-2xs cursor-pointer min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0"
                >
                  <Building2 size={15} className="shrink-0 text-[#315CFF]" />
                  <span className="hidden md:inline">Share to Lab</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}, (prevProps, nextProps) => {
  return (
    prevProps.msg.content === nextProps.msg.content &&
    prevProps.msg.isStreaming === nextProps.msg.isStreaming &&
    prevProps.msg.rawThoughts === nextProps.msg.rawThoughts &&
    prevProps.msg.thinkingTime === nextProps.msg.thinkingTime &&
    prevProps.msg.claimsAudit === nextProps.msg.claimsAudit &&
    prevProps.msg.retractions === nextProps.msg.retractions &&
    prevProps.isAnalyzing === nextProps.isAnalyzing &&
    prevProps.isEditing === nextProps.isEditing &&
    prevProps.showRightPane === nextProps.showRightPane &&
    prevProps.activePapers?.length === nextProps.activePapers?.length
  );
});

const Auditor = ({ user, profile: propProfile, onLogout }) => {
  const location = useLocation();
  const navigate = useNavigate();

  const [profile, setProfile] = useState(propProfile || null);
  const [entitlements, setEntitlements] = useState({ labAccess: null, familyOverview: null });

  useEffect(() => {
    if (propProfile) {
      setProfile(propProfile);
    } else if (user?.id) {
      supabase.from('profiles').select('*').eq('id', user.id).maybeSingle().then(({ data }) => {
        if (data) setProfile((prev) => ({ ...(prev || {}), ...data }));
      });
    }
  }, [propProfile, user]);

  useEffect(() => {
    const uid = user?.id;
    if (!uid) return undefined;
    let cancelled = false;
    const syncEnt = async ({ force = false } = {}) => {
      try {
        const res = await fetchWorkspaceEntitlements(uid, { force });
        if (!cancelled && res) {
          setEntitlements({ labAccess: res.labAccess || null, familyOverview: res.familyOverview || null });
        }
      } catch {
        // Non-blocking
      }
    };
    syncEnt({ force: false });
    const onRefresh = () => syncEnt({ force: true });
    window.addEventListener('scholarhub:family-updated', onRefresh);
    window.addEventListener('scholarhub:lab-access-updated', onRefresh);
    return () => {
      cancelled = true;
      window.removeEventListener('scholarhub:family-updated', onRefresh);
      window.removeEventListener('scholarhub:lab-access-updated', onRefresh);
    };
  }, [user?.id]);

  const userTier = resolveEffectiveTier({
    profile,
    user,
    labAccess: entitlements.labAccess,
    familyOverview: entitlements.familyOverview,
  }).effectiveTier;
  const maxComputeAccess = useMemo(() => {
    if (userTier === 'pro' || userTier === 'lifetime') return 'deep';
    if (userTier === 'starter') return 'advanced';
    return 'standard';
  }, [userTier]);

  // All state hooks
  const [messages, setMessages] = useState(() => {
    const saved = sessionStorage.getItem('auditor_messages');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return Array.isArray(parsed) ? parsed : [];
      } catch (e) {
        console.error(e);
        return [];
      }
    }
    return [];
  });
  const [sessionId, setSessionId] = useState(() => sessionStorage.getItem('auditor_sessionId') || null);
  const [query, setQuery] = useState('');
  const [highlightedSourceRow, setHighlightedSourceRow] = useState(null);
  const [activeWorkflow, setActiveWorkflow] = useState(() => sessionStorage.getItem('auditor_activeWorkflow') || 'research');
  const [researchEffort, setResearchEffort] = useState('standard');
  const [activePapers, setActivePapers] = useState(() => {
    const saved = sessionStorage.getItem('auditor_activePapers');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return Array.isArray(parsed) ? parsed : [];
      } catch (e) {
        console.error(e);
        return [];
      }
    }
    return [];
  });

  // PDF Attachments State & Active Session Attachment
  const [attachedFiles, setAttachedFiles] = useState([]);
  const [activeAttachment, setActiveAttachment] = useState(null);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadMeta, setUploadMeta] = useState(null);

  const handleRemoveAttachment = async () => {
    if (!activeAttachment) return;
    const attId = activeAttachment.id;
    const attName = activeAttachment.name || activeAttachment.file_name;
    setActiveAttachment(null);
    setActivePapers(prev => prev.filter(p => p.id !== attId && !p.title?.includes(attName)));
    toast.success('Attachment removed');

    try {
      const sessionToken = (await supabase.auth.getSession()).data.session?.access_token;
      if (attId) {
        await fetch(`${BASE_URL}/api/attachments/${attId}`, {
          method: 'DELETE',
          headers: sessionToken ? { 'Authorization': `Bearer ${sessionToken}` } : {}
        });
      }
    } catch (err) {
      console.error('Error removing attachment:', err);
    }
  };

  const loadAttachmentsForSession = async (targetSessionId) => {
    if (!targetSessionId) {
      setAttachedFiles([]);
      setActiveAttachment(null);
      return;
    }
    try {
      const sessionToken = (await supabase.auth.getSession()).data.session?.access_token;
      const res = await fetch(`${BASE_URL}/api/attachments/session/${encodeURIComponent(targetSessionId)}`, {
        headers: sessionToken ? { 'Authorization': `Bearer ${sessionToken}` } : {}
      });
      if (!res.ok) {
        setAttachedFiles([]);
        return;
      }
      const data = await res.json();
      const rows = Array.isArray(data?.attachments) ? data.attachments : [];
      setAttachedFiles(rows.map(att => ({
        id: att.id,
        name: att.file_name || att.name || 'Uploaded PDF',
        pages: att.pages_count || 1,
        chunks: att.chunks_count || 0,
        status: att.vector_status || 'vectorized',
        isScanned: Boolean(att.is_scanned_pdf),
        warning: att.is_scanned_pdf ? 'Scanned image PDF — no embedded text layer.' : null,
      })));
      setActiveAttachment(rows[0] ? { id: rows[0].id, name: rows[0].file_name || 'Uploaded PDF', pages: rows[0].pages_count || 1 } : null);
    } catch {
      setAttachedFiles([]);
      setActiveAttachment(null);
    }
  };

  // Phase 12 Research Gallery Lightbox State
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [galleryFigures, setGalleryFigures] = useState([]);
  const [activeGalleryTitle, setActiveGalleryTitle] = useState('');

  const openResearchGallery = async (attachmentId, fileName) => {
    try {
      const sessionToken = (await supabase.auth.getSession()).data.session?.access_token;
      const deviceId = getOrCreateDeviceId();
      const headers = {};
      if (sessionToken) headers['Authorization'] = `Bearer ${sessionToken}`;
      if (deviceId) headers['X-Device-ID'] = deviceId;

      const res = await fetch(`${BASE_URL}/api/attachments/${attachmentId}/gallery`, { headers });
      if (res.ok) {
        const data = await res.json();
        setGalleryFigures(data.figures || []);
        setActiveGalleryTitle(fileName);
        setGalleryOpen(true);
      }
    } catch (err) {
      console.error('Failed to open gallery:', err);
    }
  };

  // Phase 14 Manuscript Export & Feedback Helpers

  const handleExportManuscript = async (msgContent) => {
    try {
      const res = await fetch(`${BASE_URL}/api/export/manuscript`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: query || 'Academic Research Synthesis',
          grounded_answer: msgContent,
          cognitive_metadata: { intent: activeWorkflow, effort_level: researchEffort }
        })
      });
      if (res.ok) {
        const data = await res.json();
        const blob = new Blob([data.manuscript], { type: 'text/markdown' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = data.file_name || 'Manuscript_Export.md';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        toast.success('Manuscript Exported Successfully!');
      }
    } catch (err) {
      console.error('Export failed:', err);
      toast.error('Failed to export manuscript');
    }
  };

  const handleRatingFeedback = async (ratingVal) => {
    try {
      await fetch(`${BASE_URL}/api/feedback/relevance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: query || 'Audit Search', rating: ratingVal })
      });
      toast.success(`Thank you! Rated ${ratingVal}/5 stars.`);
    } catch (err) {
      console.error(err);
    }
  };



  const handlePdfFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 25 * 1024 * 1024) {
      toast.error(`File "${file.name}" exceeds maximum 25 MB size limit (${(file.size / (1024 * 1024)).toFixed(1)} MB).`);
      e.target.value = '';
      return;
    }

    setUploadingPdf(true);
    setUploadProgress(20);

    try {
      const sessionToken = (await supabase.auth.getSession()).data.session?.access_token;
      const deviceId = getOrCreateDeviceId();

      const formData = new FormData();
      formData.append('file', file);
      if (sessionId) {
        formData.append('session_id', sessionId);
      }
      if (sessionId) {
        formData.append('session_id', sessionId);
      }

      setUploadProgress(50);

      const headers = {};
      if (sessionToken) headers['Authorization'] = `Bearer ${sessionToken}`;
      if (deviceId) headers['X-Device-ID'] = deviceId;

      const res = await fetch(`${BASE_URL}/api/attachments/upload-file`, {
        method: 'POST',
        headers,
        body: formData
      });

      setUploadProgress(90);

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || 'Failed to upload and parse PDF');
      }

      const data = await res.json();
      setUploadProgress(100);
      if (data.is_scanned_pdf) {
        toast.warning(data.warning || 'Scanned image PDF detected — embedded text layer unavailable.');
      } else {
        toast.success(data.message || `Uploaded ${file.name}`);
      }

      setActiveAttachment({
        id: data.attachment_id,
        name: file.name,
        pages: data.pages_parsed || 1
      });

      setAttachedFiles(prev => [
        ...prev.filter(f => f.name !== file.name && f.id !== data.attachment_id),
        {
          id: data.attachment_id,
          name: file.name,
          pages: data.pages_parsed || 1,
          chunks: data.chunks_indexed,
          status: data.vector_status,
          isScanned: Boolean(data.is_scanned_pdf),
          warning: data.warning || null
        }
      ]);

      const extractedAbstract = data.abstract || data.full_text_preview || `Attached research document "${file.name}" (${data.pages_parsed || 1} pages).`;
      const newPdfPaper = {
        id: data.attachment_id || `att_${Date.now()}`,
        title: `[Uploaded PDF] ${file.name}`,
        abstract: extractedAbstract,
        full_text: data.full_text_preview || extractedAbstract,
        authors: ['Uploaded Document'],
        journal_quartile: 'Uploaded PDF',
        source: 'user_attachment',
        doi: '',
        url: ''
      };
      setActivePapers(prev => [newPdfPaper, ...prev.filter(p => p.id !== newPdfPaper.id)]);
      if (mentorStage === 'shortlist') {
        setShortlistPapers(prev => [newPdfPaper, ...prev.filter(p => p.id !== newPdfPaper.id)]);
      }
      setShowRightPane(true);
    } catch (err) {
      console.error('PDF Upload Error:', err);
      toast.error(err.message || 'Failed to parse and vectorize PDF');
    } finally {
      setTimeout(() => setUploadingPdf(false), 400);
      e.target.value = '';
    }
  };
  const [editingMsgIndex, setEditingMsgIndex] = useState(null);

  const handleStopGeneration = () => {
    if (activeRequestController.current) {
      try {
        activeRequestController.current.abort();
      } catch (e) {}
      activeRequestController.current = null;
    }
    isRequestInFlight.current = false;
    isRequesting.current = false;
    setIsAnalyzing(false);
    setSearchStatus('');
    setLiveProgressStep(null);
    if (thinkingIntervalRef.current) {
      clearInterval(thinkingIntervalRef.current);
      thinkingIntervalRef.current = null;
    }
    setMessages(prev => prev.map(m => m.isStreaming ? { ...m, isStreaming: false } : m));
    toast.info('Generation stopped by user.');
  };
  const [mentorStage, setMentorStage] = useState('idle');
  const [mentorTurns, setMentorTurns] = useState(0);
  const [mentorYearRange, setMentorYearRange] = useState('2021-2026');
  const [isCoaching, setIsCoaching] = useState(false);
  const [shortlistPapers, setShortlistPapers] = useState([]);
  const [shortlistQuery, setShortlistQuery] = useState('');
  const [shortlistRetractions, setShortlistRetractions] = useState({});
  const [isFetchingShortlist, setIsFetchingShortlist] = useState(false);
  const [liveProgressStep, setLiveProgressStep] = useState(null);
  const [labSharePayload, setLabSharePayload] = useState(null);
  const [chatInitiated, setChatInitiated] = useState(() => sessionStorage.getItem('auditor_chatInitiated') === 'true');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [thinkingTime, setThinkingTime] = useState(0);
  const [activeStep, setActiveStep] = useState('Initializing Deep Reasoning...');
  const thinkingIntervalRef = useRef(null);
  const thinkingTimeRef = useRef(0);
  const isRequesting = useRef(false);
  const isRequestInFlight = useRef(false);
  const activeRequestController = useRef(null);
  const [showRightPane, setShowRightPane] = useState(true);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 1024);
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [showLibraryModal, setShowLibraryModal] = useState(false);
  const [libraryPapers, setLibraryPapers] = useState([]);
  const [selectedLibraryPmids, setSelectedLibraryPmids] = useState([]);
  const [albums, setAlbums] = useState([]);
  const [selectedAlbumId, setSelectedAlbumId] = useState('all');
  const [librarySearchQuery, setLibrarySearchQuery] = useState('');
  const [selectedDetailPaper, setSelectedDetailPaper] = useState(null);
  const [showLibrarySaveModal, setShowLibrarySaveModal] = useState(false);
  const [selectedSaveAlbumId, setSelectedSaveAlbumId] = useState(null);
  const [newAlbumName, setNewAlbumName] = useState('');
  const [isSavingToLibrary, setIsSavingToLibrary] = useState(false);
  const [searchStatus, setSearchStatus] = useState('');
  const [cognitiveInfo, setCognitiveInfo] = useState(null);
  const [cognitiveStep, setCognitiveStep] = useState('');
  const [isRefining, setIsRefining] = useState(false);
  const [refineOriginalQuery, setRefineOriginalQuery] = useState('');
  const [refineDirections, setRefineDirections] = useState([]);
  const [isRefiningLoading, setIsRefiningLoading] = useState(false);
  const [showDynamicSuggestions, setShowDynamicSuggestions] = useState(false);
  const [hoveredCitation, setHoveredCitation] = useState(null);
  const [isExporting, setIsExporting] = useState(false);
  const [latentConnection, setLatentConnection] = useState(null);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showSourcesExportMenu, setShowSourcesExportMenu] = useState(false);
  const [showAttachmentMenu, setShowAttachmentMenu] = useState(false);
  const [showEffortMenu, setShowEffortMenu] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [exportCount, setExportCount] = useState(0);
  const [latestHistorySession, setLatestHistorySession] = useState(null);
  const [showWorkspaceLimitModal, setShowWorkspaceLimitModal] = useState(false);
  const [isStatsModalOpen, setIsStatsModalOpen] = useState(false);
  const [isDisclosureModalOpen, setIsDisclosureModalOpen] = useState(false);
  const [isPitchModalOpen, setIsPitchModalOpen] = useState(false);

  // Refs & Scroll Intent
  const recognitionRef = useRef(null);
  const attachmentMenuRef = useRef(null);
  const effortMenuRef = useRef(null);
  const messagesEndRef = useRef(null);
  const isUserScrolledUpRef = useRef(false);
  const [showScrollBottomBtn, setShowScrollBottomBtn] = useState(false);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 1024);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    // If pending analysis flag is left stale in sessionStorage on mount, clear it cleanly
    const isPending = sessionStorage.getItem('is_pending_analysis') === 'true';
    if (isPending && messages.length === 0) {
      sessionStorage.removeItem('is_pending_analysis');
      sessionStorage.removeItem('pending_query');
    }
  }, [messages.length]);

  const baseQueryBeforeSpeechRef = useRef('');

  const toggleVoiceRecognition = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast.error('Voice recognition is not supported in this browser. Please try Google Chrome, Microsoft Edge, or Safari.');
      return;
    }

    if (isListening) {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch (e) {}
      }
      setIsListening(false);
      toast.info('Voice dictation paused. You can edit your text or click Send.');
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = navigator.language || 'en-US';

      // Capture existing query so spoken words append seamlessly
      baseQueryBeforeSpeechRef.current = query ? query.trim() + ' ' : '';

      recognition.onstart = () => {
        setIsListening(true);
        toast.success('🎙️ Listening... Speak your research question!');
      };

      recognition.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        setIsListening(false);
        if (event.error === 'not-allowed' || event.error === 'permission-denied') {
          toast.error('Microphone permission was denied. Please allow microphone access in your browser.');
        } else if (event.error === 'network') {
          toast.error('Network connectivity issue during voice dictation.');
        } else if (event.error !== 'no-speech') {
          toast.error(`Voice dictation notice: ${event.error}`);
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognition.onresult = (event) => {
        let interimText = '';
        let finalText = '';

        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          if (res.isFinal) {
            finalText += res[0].transcript + ' ';
          } else {
            interimText += res[0].transcript;
          }
        }

        const spokenContent = (finalText + interimText).trim();
        if (spokenContent) {
          setQuery(baseQueryBeforeSpeechRef.current + spokenContent);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err) {
      console.error('Failed to initialize speech recognition:', err);
      setIsListening(false);
      toast.error('Could not activate microphone. Please check browser permissions.');
    }
  };

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch (e) {}
      }
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (attachmentMenuRef.current && !attachmentMenuRef.current.contains(event.target)) {
        setShowAttachmentMenu(false);
      }
      if (effortMenuRef.current && !effortMenuRef.current.contains(event.target)) {
        setShowEffortMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);


  useEffect(() => {
    if (!user) return;
    const fetchProfile = async () => {
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('academic_field, academic_status, max_compute_access, user_tier, export_count')
          .eq('id', user.id)
          .maybeSingle();
        if (!error && data) {
          setProfile((prev) => ({ ...(prev || {}), ...data }));
          setExportCount(data.export_count || 0);
        }
      } catch (err) {
        console.error('Error fetching profile in Auditor:', err);
      }
    };
    fetchProfile();
  }, [user]);

  const checkExportLimit = async () => {
    if (!user) return false;
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('export_count, user_tier, last_reset_date, plan_expiry_date')
        .eq('id', user.id)
        .maybeSingle();
      if (error || !data) throw error || new Error("Failed to fetch profile");
      
      const currentCount = data.export_count || 0;
      const tier = resolveEffectiveTier({
        profile: { ...(profile || {}), user_tier: data.user_tier || 'free' },
        user,
        labAccess: entitlements.labAccess,
        familyOverview: entitlements.familyOverview,
      }).effectiveTier;
      const limit = tier === 'pro' ? 100 : tier === 'starter' ? 50 : 10;
      
      if (currentCount >= limit) {
        // Calculate refresh days remaining (Unified 7-day rolling cycle)
        const quotaInfo = getQuotaResetInfo(data.last_reset_date, user?.created_at);
        const waitText = quotaInfo.label.toLowerCase();
        toast.error(`Export limit reached (${currentCount}/${limit}). Your quota will automatically refresh ${waitText}, or upgrade your plan for instant access.`);
        return false;
      }
      
      const newCount = currentCount + 1;
      const { error: patchError } = await supabase
        .from('profiles')
        .update({ export_count: newCount })
        .eq('id', user.id);
      if (patchError) throw patchError;
      
      setExportCount(newCount);
      return true;
    } catch (err) {
      console.error("Export limit check error:", err);
      toast.error("Failed to verify export limits.");
      return false;
    }
  };

  const generateManuscriptDOM = async () => {
    const documentTitle = messages.find(m => m.role === 'user')?.content || latestHistorySession?.title || query || 'ScholarHub Academic Research Synthesis';
    
    const container = document.createElement('div');
    container.id = 'export-manuscript-container';
    container.style.fontFamily = 'Georgia, serif';

    container.style.color = 'black';

    container.style.padding = '50px';

    container.style.width = '800px';

    container.style.lineHeight = '1.7';

    container.style.backgroundColor = '#ffffff';

    // Global CSS override satisfying html2canvas (forcing light theme, page-break guards, and removing oklch variable parsing errors)
    const styleOverride = document.createElement('style');
    styleOverride.textContent = `
      #export-manuscript-container, #export-manuscript-container * {
        color-scheme: light !important;
        --oklch-colors: none !important;
        color: black !important;
        background-color: #ffffff !important;
        border-color: #cbd5e1 !important;
      }
      #export-manuscript-container table,
      #export-manuscript-container img,
      #export-manuscript-container h1,
      #export-manuscript-container h2,
      #export-manuscript-container .export-section,
      #export-manuscript-container li {
        page-break-inside: avoid !important;
        break-inside: avoid !important;
      }
      #export-manuscript-container table {
        background-color: #ffffff !important;
        border-collapse: collapse !important;
        width: 100% !important;
        margin: 15px 0 !important;
      }
      #export-manuscript-container th {
        background-color: #f1f5f9 !important;
        color: #0f172a !important;
        border: 1px solid #94a3b8 !important;
        padding: 8px 12px !important;
        font-weight: bold !important;
        text-align: left !important;
        font-size: 10pt !important;
      }
      #export-manuscript-container td {
        background-color: #ffffff !important;
        color: #1e293b !important;
        border: 1px solid #cbd5e1 !important;
        padding: 8px 12px !important;
        font-size: 10pt !important;
      }
      #export-manuscript-container tr:nth-child(even) td {
        background-color: #f8fafc !important;
      }
      #export-manuscript-container sup {
        font-size: 8pt !important;
        color: #312e81 !important;
        font-weight: bold !important;
      }
    `;
    container.appendChild(styleOverride);

    // Document Header
    const titleEl = document.createElement('h1');
    titleEl.innerText = documentTitle.startsWith('Research Report:') ? documentTitle : `Research Report: ${documentTitle}`;
    titleEl.style.fontSize = '22pt';

    titleEl.style.textAlign = 'center';

    titleEl.style.marginBottom = '8px';

    titleEl.style.fontWeight = 'bold';

    titleEl.style.color = '#0f172a';
    container.appendChild(titleEl);

    // Metadata Sub-Header
    const metaEl = document.createElement('div');
    metaEl.style.textAlign = 'center';

    metaEl.style.fontSize = '10pt';

    metaEl.style.color = '#475569';

    metaEl.style.marginBottom = '25px';

    metaEl.style.borderBottom = '2px solid #cbd5e1';

    metaEl.style.paddingBottom = '12px';
    
    const escapeHtml = (str = '') =>
      String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    const authorName = escapeHtml(profile?.full_name || user?.user_metadata?.full_name || 'ScholarHub Researcher');
    const currentDate = escapeHtml(new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }));
    metaEl.innerHTML = `<strong>Author:</strong> ${authorName} &nbsp;|&nbsp; <strong>Date:</strong> ${currentDate} &nbsp;|&nbsp; <strong>Sources:</strong> ${activePapers.length} Papers`;
    container.appendChild(metaEl);

    // Query assistant chat bubbles from chat lane before generating outline
    const assistantBubbles = document.querySelectorAll('#auditor-chat-lane .prose');
    const lastBubble = assistantBubbles[assistantBubbles.length - 1];

    if (!lastBubble) {
      toast.error('No audit content found to export. Please start an audit first.');
      return null;
    }

    // Dynamic Report Outline (lists actual headings present — zero fabricated page numbers)
    const detectedHeadings = Array.from(lastBubble.querySelectorAll('h2, h3'))
      .map(el => el.innerText?.trim())
      .filter(Boolean);
    const hasVisuals = lastBubble.querySelectorAll('.not-prose canvas, .not-prose svg').length > 0;
    const outlineItems = [];
    if (hasVisuals) outlineItems.push('Visual Analysis & Process Diagrams');
    detectedHeadings.slice(0, 6).forEach(h => outlineItems.push(h));
    if (activePapers.length > 0) outlineItems.push(`Academic References (${activePapers.length} Sources)`);

    if (outlineItems.length > 0) {
      const tocBox = document.createElement('div');
      tocBox.className = 'export-section';
      tocBox.style.border = '1px solid #e2e8f0';
      tocBox.style.backgroundColor = '#f8fafc';
      tocBox.style.padding = '15px 20px';
      tocBox.style.borderRadius = '8px';
      tocBox.style.marginBottom = '30px';
      tocBox.style.fontSize = '10pt';
      tocBox.innerHTML = `<div style="font-weight: bold; font-size: 11pt; margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.05em; color: #1e293b;">Report Outline</div>` +
        outlineItems.map((item, idx) => `<div style="margin-bottom: 4px; color: #334155;">${idx + 1}. ${item.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>`).join('');
      container.appendChild(tocBox);
    }

    // Task 2: Visual Artifact Capture (Canvas / ECharts / ReactFlow / Mermaid SVG to Static PNG)
    try {
      const visualContainers = lastBubble.querySelectorAll('.not-prose');
      let chartCount = 0;

      for (const vizBox of visualContainers) {
        chartCount++;
        const canvasEl = vizBox.querySelector('canvas');
        const svgEl = vizBox.querySelector('svg');

        if (canvasEl) {
          try {
            const chartDataUrl = canvasEl.toDataURL('image/png');
            const imgEl = document.createElement('img');
            imgEl.src = chartDataUrl;
            imgEl.style.width = '100%';

            imgEl.style.maxWidth = '600px';

            imgEl.style.display = 'block';

            imgEl.style.margin = '15px auto';

            imgEl.style.borderRadius = '8px';

            imgEl.style.border = '1px solid #e2e8f0';

            const sectionHead = document.createElement('h2');
            sectionHead.innerText = `I.${chartCount} Visual Analysis Chart`;
            sectionHead.style.fontSize = '13pt';

            sectionHead.style.marginTop = '20px';

            sectionHead.style.marginBottom = '10px';

            sectionHead.style.borderBottom = '1px solid #cbd5e1';

            sectionHead.style.fontWeight = 'bold';
            
            const chartBlock = document.createElement('div');
            chartBlock.className = 'export-section';
            chartBlock.appendChild(sectionHead);
            chartBlock.appendChild(imgEl);
            container.appendChild(chartBlock);
          } catch (cErr) {
            console.warn('Skipped canvas capture:', cErr);
          }
        } else if (svgEl) {
          try {
            const rawSvgString = new XMLSerializer().serializeToString(svgEl);
            const svgString = rawSvgString
              .replace(/height="auto"/gi, 'height="100%"')
              .replace(/height="([0-9.]+)pt"/gi, 'height="100%"')
              .replace(/height="([0-9.]+)px"/gi, 'height="100%"');
            const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
            const URLObj = window.URL || window.webkitURL || window;
            const blobURL = URLObj.createObjectURL(svgBlob);

            const img = new Image();
            const p = new Promise((resolve) => {
              img.onload = () => {
                const canvas = document.createElement('canvas');
                canvas.width = svgEl.clientWidth ? svgEl.clientWidth * 2 : 1200;
                canvas.height = svgEl.clientHeight ? svgEl.clientHeight * 2 : 800;
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                
                const imgUrl = canvas.toDataURL('image/png');
                const imgEl = document.createElement('img');
                imgEl.src = imgUrl;
                imgEl.style.width = '100%';

                imgEl.style.maxWidth = '550px';

                imgEl.style.display = 'block';

                imgEl.style.margin = '15px auto';
                
                const sectionHead = document.createElement('h2');
                sectionHead.innerText = `I. PRISMA & Process Flow Diagram`;
                sectionHead.style.fontSize = '13pt';

                sectionHead.style.marginTop = '20px';

                sectionHead.style.marginBottom = '10px';

                sectionHead.style.borderBottom = '1px solid #cbd5e1';

                sectionHead.style.fontWeight = 'bold';

                const chartBlock = document.createElement('div');
                chartBlock.className = 'export-section';
                chartBlock.appendChild(sectionHead);
                chartBlock.appendChild(imgEl);
                container.appendChild(chartBlock);

                URLObj.revokeObjectURL(blobURL);
                resolve();
              };
              img.onerror = () => resolve();
            });
            img.src = blobURL;
            await p;
          } catch (sErr) {
            console.warn('Skipped SVG capture:', sErr);
          }
        }
      }
    } catch (visualErr) {
      console.warn('Skipping visual section due to capture issue:', visualErr);
    }

    // Section II: Evidence Table (Render-Before-Export Strategy)
    try {
      const tableEl = lastBubble.querySelector('table');
      if (tableEl) {
        const heading = document.createElement('h2');
        heading.innerText = 'II. Evidence Table (Comparison Matrix)';
        heading.style.fontSize = '13pt';

        heading.style.marginTop = '24px';

        heading.style.marginBottom = '12px';

        heading.style.borderBottom = '1px solid #cbd5e1';

        heading.style.paddingBottom = '4px';

        heading.style.fontWeight = 'bold';

        const tableClone = tableEl.cloneNode(true);
        tableClone.querySelectorAll('button').forEach(btn => {
          const txt = btn.innerText;
          const span = document.createElement('sup');
          span.innerText = `[${txt}]`;
          if (btn.parentNode) {
            btn.parentNode.replaceChild(span, btn);
          }
        });

        const tableBlock = document.createElement('div');
        tableBlock.className = 'export-section';
        tableBlock.appendChild(heading);
        tableBlock.appendChild(tableClone);
        container.appendChild(tableBlock);
      }
    } catch (tableErr) {
      console.warn('Skipping table section due to rendering issue:', tableErr);
    }

    // Section III: Synthesis Narrative
    try {
      const heading = document.createElement('h2');
      heading.innerText = 'III. Synthesis Narrative';
      heading.style.fontSize = '13pt';

      heading.style.marginTop = '24px';

      heading.style.marginBottom = '12px';

      heading.style.borderBottom = '1px solid #cbd5e1';

      heading.style.paddingBottom = '4px';

      heading.style.fontWeight = 'bold';
      
      const narrativeBlock = document.createElement('div');
      narrativeBlock.appendChild(heading);

      assistantBubbles.forEach(bubble => {
        const children = bubble.childNodes;
        children.forEach(child => {
          if (child.nodeType === Node.ELEMENT_NODE) {
            if (child.classList.contains('not-prose') || child.querySelector('table') || child.tagName === 'TABLE') {
              return;
            }
            const clone = child.cloneNode(true);
            if (clone.tagName === 'P') {
              clone.style.fontSize = '11pt';

              clone.style.marginBottom = '12px';

              clone.style.textAlign = 'justify';

              clone.style.fontFamily = 'Georgia, serif';
            }
            // Replace citation buttons with clean superscript numbers
            clone.querySelectorAll('button').forEach(btn => {
              const txt = btn.innerText;
              const span = document.createElement('sup');
              span.innerText = `[${txt}]`;
              if (btn.parentNode) {
                btn.parentNode.replaceChild(span, btn);
              }
            });
            narrativeBlock.appendChild(clone);
          }
        });
      });
      container.appendChild(narrativeBlock);
    } catch (narrativeErr) {
      console.warn('Skipping narrative section due to rendering issue:', narrativeErr);
    }

    // Section IV: References Section
    try {
      if (activePapers.length > 0) {
        const heading = document.createElement('h2');
        heading.innerText = 'IV. Academic References';
        heading.style.fontSize = '13pt';

        heading.style.marginTop = '30px';

        heading.style.marginBottom = '12px';

        heading.style.borderBottom = '1px solid #cbd5e1';

        heading.style.paddingBottom = '4px';

        heading.style.fontWeight = 'bold';

        const refList = document.createElement('ol');
        refList.style.fontSize = '10pt';

        refList.style.paddingLeft = '20px';

        refList.style.lineHeight = '1.6';

        activePapers.forEach((paper, idx) => {
          const li = document.createElement('li');
          li.style.marginBottom = '10px';
          
          let authors = 'Unknown Authors';
          if (paper.authors) {
            authors = typeof paper.authors === 'string' ? paper.authors : (Array.isArray(paper.authors) ? paper.authors.join(', ') : 'Unknown Authors');
          }
          const pubYearVal = paper.year || paper.journal_year || paper.full_metadata?.year || '';
          const year = pubYearVal ? `(${pubYearVal})` : '';
          const title = paper.title || 'Untitled';
          const journal = paper.journal || '';
          const safeAuthors = escapeHtml(authors);
          const safeYear = escapeHtml(year);
          const safeTitle = escapeHtml(title);
          const safeJournal = escapeHtml(journal);
          const rawDoi = String(paper.doi || '').trim().replace(/^https?:\/\/doi\.org\//i, '');
          const safeDoiHtml = rawDoi ? `DOI: ${escapeHtml(`https://doi.org/${encodeURI(rawDoi)}`)}` : '';
          
          li.innerHTML = `<strong>${safeAuthors}</strong> ${safeYear}. "${safeTitle}." <em>${safeJournal}</em>. <span style="color: #312e81;">${safeDoiHtml}</span>`;
          refList.appendChild(li);
        });

        const refBlock = document.createElement('div');
        refBlock.className = 'export-section';
        refBlock.appendChild(heading);
        refBlock.appendChild(refList);
        container.appendChild(refBlock);
      }
    } catch (refErr) {
      console.warn('Skipping references section due to rendering issue:', refErr);
    }

    return container;
  };

  const exportToPDF = async () => {
    setIsExporting(true);
    try {
      const element = await generateManuscriptDOM();
      if (!element) {
        setIsExporting(false);
        return;
      }
      document.body.appendChild(element);

      // Ensure all images are loaded before html2canvas capture
      const images = Array.from(element.querySelectorAll('img'));
      await Promise.all(
        images.map(img => {
          if (img.complete) return Promise.resolve();
          return new Promise(resolve => {
            img.onload = resolve;
            img.onerror = resolve;
          });
        })
      );

      const [{ jsPDF }, { default: html2canvas }] = await Promise.all([
        import('jspdf'),
        import('html2canvas')
      ]);

      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff'
      });
      
      document.body.removeChild(element);

      const imgData = canvas.toDataURL('image/jpeg', 0.95);
      const pdf = new jsPDF('p', 'mm', 'a4');
      const imgWidth = 210;
      const pageHeight = 297;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      let heightLeft = imgHeight;
      let position = 0;

      pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;

      while (heightLeft >= 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;
      }

      const filename = query ? `${query.replace(/[^a-z0-9]/gi, '_')}_Manuscript.pdf` : 'Research_Report.pdf';
      pdf.save(filename);
      toast.success('PDF downloaded successfully!');
    } catch (error) {
      console.error('PDF export failed:', error);
      toast.error('Failed to export PDF.');
    } finally {
      setIsExporting(false);
    }
  };

  const exportToWord = async () => {
    setIsExporting(true);
    try {
      const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, HeadingLevel, WidthType, ShadingType } = await import('docx');
      const authorDisplayName = profile?.full_name || user?.user_metadata?.full_name || 'ScholarHub Researcher';
      const reportTitle = messages.find(m => m.role === 'user')?.content || latestHistorySession?.title || query || 'ScholarHub Academic Research Synthesis';

      const sectionChildren = [
        new Paragraph({
          text: reportTitle.startsWith('Research Report:') ? reportTitle : `Research Report: ${reportTitle}`,
          heading: HeadingLevel.HEADING_1,
          spacing: { after: 180 },
        }),
        new Paragraph({
          children: [
            new TextRun({ text: `Prepared By: ${authorDisplayName}  |  Date: ${new Date().toLocaleDateString()}  |  Sources: ${activePapers.length} papers`, italics: true }),
          ],
          spacing: { after: 360 },
        }),
      ];

      const lastAssistantMessage = [...messages].reverse().find(m => m.role === 'assistant' && !m.isMentorCoach);

      if (lastAssistantMessage) {
        let cleanContent = String(lastAssistantMessage.content || '');
        cleanContent = cleanContent
          .replace(/(?:^|\n)\s*(?:\[Relevance Map\]|###\s*Relevance Map|\*\*Relevance Map\*\*)[\s\S]*$/gi, '')
          .replace(/(?:^|\n)\s*RELEVANCE[^\n]*/gi, '')
          .replace(/---SUGGESTIONS---[\s\S]*$/gi, '')
          .replace(/```mermaid[\s\S]*?```/g, '')
          .replace(/```uve-json[\s\S]*?```/g, '')
          .trim();

        const rawLines = cleanContent.split(/\r?\n/);
        let idx = 0;

        while (idx < rawLines.length) {
          const line = rawLines[idx].trim();
          if (!line) {
            idx++;
            continue;
          }

          // Group contiguous Markdown table lines into real Word Tables
          if (line.startsWith('|') && line.includes('|', 1)) {
            const tableLines = [];
            while (idx < rawLines.length && rawLines[idx].trim().startsWith('|')) {
              tableLines.push(rawLines[idx].trim());
              idx++;
            }

            const dataLines = tableLines.filter(l => !/^\|[\s:-]+\|/.test(l));
            if (dataLines.length > 0) {
              const colCount = dataLines[0].split('|').slice(1, -1).length || 1;
              const colWidth = Math.floor(9000 / colCount);
              const tableRows = dataLines.map((rowStr, rIdx) => {
                const rawCells = rowStr.split('|').slice(1, -1).map(c => c.trim());
                while (rawCells.length < colCount) rawCells.push('');
                const isHeader = rIdx === 0;
                return new TableRow({
                  tableHeader: isHeader,
                  children: rawCells.slice(0, colCount).map(cellText =>
                    new TableCell({
                      width: { size: colWidth, type: WidthType.DXA },
                      shading: isHeader ? { type: ShadingType.CLEAR, color: 'auto', fill: 'F1F5F9' } : undefined,
                      children: [
                        new Paragraph({
                          children: buildDocxFormattedRuns(cellText, isHeader),
                          spacing: { before: 60, after: 60 },
                        })
                      ],
                    })
                  ),
                });
              });

              sectionChildren.push(
                new Table({
                  rows: tableRows,
                  width: { size: 100, type: WidthType.PERCENTAGE },
                })
              );
              sectionChildren.push(new Paragraph({ text: '', spacing: { after: 140 } }));
            }
            continue;
          }

          if (line.startsWith('### ')) {
            sectionChildren.push(
              new Paragraph({
                text: cleanInlineLatexToUnicode(line.replace(/^###\s+/, '').trim()),
                heading: HeadingLevel.HEADING_3,
                spacing: { before: 220, after: 100 },
              })
            );
          } else if (line.startsWith('## ')) {
            sectionChildren.push(
              new Paragraph({
                text: cleanInlineLatexToUnicode(line.replace(/^##\s+/, '').trim()),
                heading: HeadingLevel.HEADING_2,
                spacing: { before: 260, after: 120 },
              })
            );
          } else if (line.startsWith('# ')) {
            sectionChildren.push(
              new Paragraph({
                text: cleanInlineLatexToUnicode(line.replace(/^#\s+/, '').trim()),
                heading: HeadingLevel.HEADING_1,
                spacing: { before: 280, after: 120 },
              })
            );
          } else if (/^[-*]\s+/.test(line)) {
            sectionChildren.push(
              new Paragraph({
                children: [
                  new TextRun({ text: '• ', bold: true }),
                  ...buildDocxFormattedRuns(line.replace(/^[-*]\s+/, '')),
                ],
                indent: { left: 360 },
                spacing: { after: 80 },
              })
            );
          } else {
            sectionChildren.push(
              new Paragraph({
                children: buildDocxFormattedRuns(line),
                spacing: { after: 120 },
              })
            );
          }
          idx++;
        }
      }

      if (activePapers.length > 0) {
        sectionChildren.push(
          new Paragraph({
            text: 'References',
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 320, after: 120 },
          })
        );

        activePapers.forEach((paper, idx) => {
          let authors = 'Unknown Authors';
          if (paper.authors) {
            authors = typeof paper.authors === 'string' ? paper.authors : (Array.isArray(paper.authors) ? paper.authors.join(', ') : 'Unknown Authors');
          }
          const pubYear = paper.year || paper.journal_year || paper.full_metadata?.year || '';
          const pubJournal = paper.journal || paper.full_metadata?.journal || '';
          const pubDoi = paper.doi || paper.full_metadata?.doi || '';
          sectionChildren.push(
            new Paragraph({
              children: [
                new TextRun({ text: `[${idx + 1}] `, bold: true }),
                new TextRun(`${authors}. `),
                new TextRun(pubYear ? `(${pubYear}). ` : ''),
                new TextRun({ text: `"${paper.title || 'Untitled'}". `, bold: true }),
                new TextRun({ text: pubJournal ? `${pubJournal}. ` : '', italics: true }),
                new TextRun(pubDoi ? `DOI: https://doi.org/${pubDoi}` : ''),
              ],
              spacing: { after: 100 },
            })
          );
        });
      }

      const doc = new Document({
        sections: [
          {
            properties: {},
            children: sectionChildren,
          },
        ],
      });

      const blob = await Packer.toBlob(doc);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const safeFileBase = (reportTitle || 'Research_Report').slice(0, 45).replace(/[^a-z0-9]/gi, '_');
      a.download = `${safeFileBase}_Manuscript.docx`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Word document downloaded successfully!');
    } catch (error) {
      console.error('Word export failed:', error);
      toast.error('Failed to export Word document.');
    } finally {
      setIsExporting(false);
    }
  };

  const generateManuscript = async (format) => {
    if (format === 'pdf') {
      await exportToPDF();
    } else if (format === 'word') {
      await exportToWord();
    }
  };

  const downloadMarkdown = (content, filename = 'audit-response.md') => {
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const formatCitation = (paper) => {
    let authors = 'Unknown authors';
    if (paper.authors) {
      if (typeof paper.authors === 'string') {
        authors = paper.authors;
      } else if (Array.isArray(paper.authors)) {
        authors = paper.authors[0] ? `${paper.authors[0]} et al.` : 'Unknown authors';
      }
    } else if (paper.full_authors && paper.full_authors.length > 0) {
      authors = paper.full_authors[0] ? `${paper.full_authors[0]} et al.` : 'Unknown authors';
    }
    const year = paper.year || paper.pub_date?.split('-')[0] || (paper.date && typeof paper.date === 'string' ? paper.date.split(' ').pop() : null) || 'n.d.';
    const title = paper.title || 'Untitled';
    const journal = paper.journal || 'Preprint';
    return `${authors} (${year}). ${title}. ${journal}.`;
  };

  const copyCitation = async (paper) => {
    const prefStyle = getPreferredCitationStyle();
    await copyFormattedCitation(paper.full_metadata || paper, prefStyle);
    toast.success(`Formatted ${getCitationStyleLabel(prefStyle)} citation copied!`);
  };

  const handleChatLaneWheel = (e) => {
    // If user scrolls UP with mouse wheel or trackpad, immediately detach auto-scroll lock
    if (e.deltaY < 0) {
      isUserScrolledUpRef.current = true;
      setShowScrollBottomBtn(true);
    }
  };

  const handleChatLaneTouchMove = () => {
    const container = document.getElementById('auditor-chat-lane');
    if (!container) return;
    const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
    if (distanceFromBottom > 30) {
      isUserScrolledUpRef.current = true;
      setShowScrollBottomBtn(true);
    }
  };

  const handleChatLaneScroll = (e) => {
    const container = e.currentTarget;
    if (!container) return;
    const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
    // Tight 30px threshold eliminates scroll fighting and jitter
    const isScrolledUp = distanceFromBottom > 30;
    if (isUserScrolledUpRef.current !== isScrolledUp) {
      isUserScrolledUpRef.current = isScrolledUp;
      setShowScrollBottomBtn(isScrolledUp);
    }
  };

  const scrollToBottom = (force = false) => {
    // Never auto-scroll if user is actively editing a message
    if (editingMsgIndex !== null && !force) {
      return;
    }
    const container = document.getElementById('auditor-chat-lane');
    if (!container) return;

    if (force) {
      isUserScrolledUpRef.current = false;
      setShowScrollBottomBtn(false);
      container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
      return;
    }

    if (!isUserScrolledUpRef.current) {
      requestAnimationFrame(() => {
        if (!isUserScrolledUpRef.current && container) {
          container.scrollTop = container.scrollHeight;
        }
      });
    }
  };

  useEffect(() => {
    if (chatInitiated && !isUserScrolledUpRef.current) {
      scrollToBottom();
    }
  }, [messages, isAnalyzing, chatInitiated]);

  useEffect(() => {
    if (user && showLibraryModal) {
      loadLibrary();
    }
  }, [user, showLibraryModal]);

  useEffect(() => {
    if (location.state?.reloadSession) {
      const session = location.state.reloadSession;
      const targetWf = session.workflow || 'chat';
      setSessionId(session.id);
      setAttachedFiles([]);
      setActiveAttachment(null);
      loadAttachmentsForSession(session.id);
      setQuery('');
      setActiveWorkflow(targetWf);
      setActivePapers(session.papers || []);
      setMessages(session.chat_history || []);
      setChatInitiated(true);

      // Hydrate sessionStorage immediately so persistence matches reloaded session
      try {
        sessionStorage.setItem('auditor_sessionId', session.id);
        sessionStorage.setItem('auditor_activeWorkflow', targetWf);
        sessionStorage.setItem('auditor_activePapers', JSON.stringify(session.papers || []));
        sessionStorage.setItem('auditor_chatInitiated', 'true');
        sessionStorage.setItem('auditor_messages', JSON.stringify(session.chat_history || []));
        const cacheKey = `auditor_cache_${session.id}`;
        sessionStorage.setItem(cacheKey, JSON.stringify({
          sessionId: session.id,
          activeWorkflow: targetWf,
          activePapers: session.papers || [],
          chatInitiated: true,
          messages: session.chat_history || [],
          updatedAt: Date.now()
        }));
      } catch (err) {
        console.warn('Error updating sessionStorage during session reload:', err);
      }

      // Clean state to avoid reloading again if they refresh
      window.history.replaceState({}, document.title);
    } else if (location.state?.selectedPapers && location.state.selectedPapers.length >= 1) {
      const targetWf = location.state?.workflow === 'systematic' ? 'systematic' : 'chat';
      setActiveWorkflow(targetWf);
      setActivePapers(location.state.selectedPapers);
      setMessages([]);
      setChatInitiated(true);
      setShowRightPane(true);
      try {
        sessionStorage.setItem('auditor_activeWorkflow', targetWf);
        sessionStorage.setItem('auditor_activePapers', JSON.stringify(location.state.selectedPapers));
        sessionStorage.setItem('auditor_chatInitiated', 'true');
      } catch {}
    } else if (location.state?.prefillQuery) {
      try {
        sessionStorage.removeItem('auditor_sessionId');
        sessionStorage.removeItem('auditor_messages');
        sessionStorage.removeItem('auditor_chatInitiated');
      } catch {}
      setSessionId(null);
      setAttachedFiles([]);
      setActiveAttachment(null);
      setMessages([]);
      setChatInitiated(false);
      setActiveWorkflow('research');
      setQuery(location.state.prefillQuery);
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);

  // Task 2: Persistence Layer (Local Redis Cache) Hydration Hook
  useEffect(() => {
    const currentSessionId = sessionId || sessionStorage.getItem('auditor_sessionId');
    if (currentSessionId) {
      const cacheKey = `auditor_cache_${currentSessionId}`;
      const cacheData = {
        sessionId: currentSessionId,
        activeWorkflow,
        activePapers,
        chatInitiated,
        messages,
        updatedAt: Date.now()
      };
      try {
        sessionStorage.setItem(cacheKey, JSON.stringify(cacheData));
        sessionStorage.setItem('auditor_sessionId', currentSessionId);
        sessionStorage.setItem('auditor_activeWorkflow', activeWorkflow);
        sessionStorage.setItem('auditor_activePapers', JSON.stringify(activePapers));
        sessionStorage.setItem('auditor_chatInitiated', chatInitiated ? 'true' : 'false');
        sessionStorage.setItem('auditor_messages', JSON.stringify(messages));
      } catch (err) {
        console.warn('SessionStorage Local Redis cache write error:', err);
      }
    }
  }, [sessionId, activeWorkflow, activePapers, chatInitiated, messages]);

  // Handle Zero-Credit Deep Links from Weekly Digest Emails, Shared Reports & Collections
  useEffect(() => {
    const params = new URLSearchParams(location.search || '');
    const digestTitle = params.get('digest_title');
    const resumeSessionId = params.get('resume_session');
    const incomingPrompt = params.get('prompt');
    const incomingCollection = params.get('collection');
    if (!digestTitle && !resumeSessionId && !incomingCollection && !incomingPrompt) return;

    if (incomingCollection && user?.id) {
      let cancelledCol = false;
      (async () => {
        try {
          const { data: { session } } = await supabase.auth.getSession();
          const res = await fetch(`${BASE_URL}/api/public/collections/${encodeURIComponent(incomingCollection)}`, {
            headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
          });
          if (!res.ok || cancelledCol) return;
          const colData = await res.json();
          const papers = colData.papers || [];
          if (!cancelledCol && papers.length > 0) {
            setActivePapers(papers);
            setShortlistPapers(papers);
            setShowRightPane(true);
            setChatInitiated(true);
            setActiveWorkflow('chat');
            if (incomingPrompt) setQuery(incomingPrompt);
            window.history.replaceState({}, document.title, '/auditor');
            toast.success(`Loaded ${papers.length} collection papers into Research Agent (0 credits).`);
          }
        } catch {
          // ignore
        }
      })();
      return () => { cancelledCol = true; };
    }

    if (digestTitle) {
      const digestPaper = {
        id: `digest_${Date.now()}`,
        pmid: params.get('digest_doi') || `digest_${Date.now()}`,
        title: digestTitle,
        journal: params.get('digest_journal') || 'Peer-Reviewed Journal',
        year: params.get('digest_year') || '',
        doi: params.get('digest_doi') || '',
        url: params.get('digest_url') || '',
        source: params.get('digest_source') || 'digest',
        abstract: '',
      };
      try {
        sessionStorage.removeItem('auditor_sessionId');
        sessionStorage.removeItem('auditor_messages');
        sessionStorage.removeItem('auditor_autoTrigger');
        sessionStorage.setItem('auditor_activePapers', JSON.stringify([digestPaper]));
        sessionStorage.setItem('auditor_activeWorkflow', 'research');
        sessionStorage.setItem('auditor_chatInitiated', 'true');
      } catch {}
      setSessionId(null);
      setAttachedFiles([]);
      setActiveAttachment(null);
      setMessages([]);
      setActiveWorkflow('research');
      setShortlistQuery(digestTitle);
      setShortlistPapers([digestPaper]);
      setActivePapers([digestPaper]);
      setMentorStage('shortlist');
      setChatInitiated(true);
      setShowRightPane(true);
      window.history.replaceState({}, document.title, '/auditor');
      toast.success('Paper loaded into your free shortlist (0 credits). Review or add papers before generating.');
      return;
    }

    if (resumeSessionId && user?.id) {
      let cancelled = false;
      (async () => {
        try {
          const { data, error } = await supabase
            .from('audit_history')
            .select('id, user_id, title, papers, chat_history, workflow, created_at, updated_at')
            .eq('id', resumeSessionId)
            .eq('user_id', user.id)
            .maybeSingle();
          if (cancelled || error || !data) return;
          const targetWf = data.workflow || 'research';
          setSessionId(data.id);
          setAttachedFiles([]);
          setActiveAttachment(null);
          loadAttachmentsForSession(data.id);
          setQuery(incomingPrompt || '');
          setActiveWorkflow(targetWf);
          setActivePapers(data.papers || []);
          setMessages(data.chat_history || []);
          setChatInitiated(true);
          try {
            sessionStorage.setItem('auditor_sessionId', data.id);
            sessionStorage.setItem('auditor_activeWorkflow', targetWf);
            sessionStorage.setItem('auditor_activePapers', JSON.stringify(data.papers || []));
            sessionStorage.setItem('auditor_chatInitiated', 'true');
            sessionStorage.setItem('auditor_messages', JSON.stringify(data.chat_history || []));
          } catch {}
          window.history.replaceState({}, document.title, '/auditor');
          toast.success('Session resumed (0 credits spent).');
        } catch (err) {
          console.error('Failed to resume session from reminder link:', err);
        }
      })();
      return () => {
        cancelled = true;
      };
    }
  }, [location.search, user?.id]);

  // On Mount: Check Local Redis cache FIRST to load state immediately and skip DB blink
  useEffect(() => {
    const params = new URLSearchParams(location.search || '');
    if (
      location.state?.reloadSession ||
      location.state?.prefillQuery ||
      location.state?.selectedPapers ||
      sessionStorage.getItem('auditor_autoTrigger') ||
      params.get('digest_title') ||
      params.get('resume_session') ||
      params.get('collection')
    ) return;

    const currentSessionId = sessionId || sessionStorage.getItem('auditor_sessionId');
    if (currentSessionId) {
      const cacheKey = `auditor_cache_${currentSessionId}`;
      const cached = sessionStorage.getItem(cacheKey);
      if (cached) {
        try {
          const parsed = JSON.parse(cached);
          if (parsed && parsed.messages && parsed.messages.length > 0) {
            setMessages(parsed.messages);
            if (parsed.activePapers) setActivePapers(parsed.activePapers);
            if (parsed.chatInitiated !== undefined) setChatInitiated(parsed.chatInitiated);
            if (parsed.activeWorkflow) setActiveWorkflow(parsed.activeWorkflow);
          }
        } catch (e) {
          console.warn('Failed to parse Local Redis cached session:', e);
        }
      }
    }
  }, []);

  // Auto-initiate Chat greeting when transitioning to chat workflow with active papers (Task 1)
  useEffect(() => {
    if (activeWorkflow === 'chat' && activePapers.length > 0 && messages.length === 0 && !chatInitiated) {
      setChatInitiated(true);
      setMessages([
        {
          role: 'assistant',
          content: `I'm ready to chat with your selected papers. What would you like to know about them?`,
          suggestions: [
            '📄 Perform a Literature Review',
            '🔍 Identify Research Gaps',
            '🔬 Summarize All Papers'
          ]
        }
      ]);
    }
  }, [activeWorkflow, activePapers, messages.length, chatInitiated]);

  useEffect(() => {
    if (!user) return;
    const fetchLatest = async () => {
      try {
        const { data, error } = await supabase
          .from('audit_history')
          .select('id, title, workflow, updated_at, papers, chat_history')
          .eq('user_id', user.id)
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (!error && data) setLatestHistorySession(data);
      } catch (e) {
        console.error('Failed to fetch latest session:', e);
      }
    };
    fetchLatest();
  }, [user]);

  const loadLibrary = async () => {
    try {
      const [bookmarksRes, albumsRes] = await Promise.all([
        supabase
          .from('bookmarks')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('albums')
          .select('*')
          .eq('user_id', user.id)
          .order('name')
      ]);

      if (bookmarksRes.error) throw bookmarksRes.error;
      if (albumsRes.error) throw albumsRes.error;

      setLibraryPapers(bookmarksRes.data || []);
      setAlbums(albumsRes.data || []);
    } catch (err) {
      console.error('Error loading library:', err);
    }
  };

  const handleConfirmSaveToLibrary = async () => {
    if (!user || !selectedDetailPaper) return;
    if (libraryPapers.length >= 200) {
      toast.warning('Library limit reached (200 papers). Remove papers to save more.');
      return;
    }
    setIsSavingToLibrary(true);
    try {
      const pmid = selectedDetailPaper.pmid || 'N/A';
      const title = selectedDetailPaper.title || 'No Title Available';
      const journal = selectedDetailPaper.journal || 'Unknown Journal';

      // Check if already bookmarked
      const { data: existing } = await supabase
        .from('bookmarks')
        .select('id')
        .eq('user_id', user.id)
        .eq('pmid', pmid)
        .maybeSingle();

      if (existing) {
        toast.info('This paper is already in your library.');
        setShowLibrarySaveModal(false);
        return;
      }

      let finalSource = selectedDetailPaper.source;
      if (!finalSource) {
        if (pmid.startsWith('W') || pmid.startsWith('10.')) finalSource = 'scholar';
        else if (journal.toLowerCase().includes('arxiv') || String(pmid).includes('.')) finalSource = 'arxiv';
        else finalSource = 'ncbi';
      }

      const fallbackExternal = finalSource === 'arxiv' && pmid
        ? `https://arxiv.org/abs/${pmid}`
        : selectedDetailPaper.doi
          ? `https://doi.org/${selectedDetailPaper.doi}`
          : (finalSource === 'ncbi' || finalSource === 'pubmed' || /^\d{6,9}$/.test(pmid))
            ? `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`
            : '';
      const finalUrl = selectedDetailPaper.redirection_url || selectedDetailPaper.url || fallbackExternal;
      const insertData = {
        user_id: user?.id,
        pmid,
        title,
        journal,
        source: finalSource,
        url: finalUrl,
        full_metadata: selectedDetailPaper // Save the entire paper object into the full_metadata JSONB column
      };
      if (selectedSaveAlbumId) {
        insertData.album_id = selectedSaveAlbumId;
      }

      const { error } = await supabase.from('bookmarks').insert(insertData);
      if (error) throw error;

      toast.success('Paper saved to library successfully!');
      loadLibrary(); // Reload the local library list
      setShowLibrarySaveModal(false);
    } catch (err) {
      console.error('Error saving paper to library:', err);
      toast.error('Failed to save paper to library.');
    } finally {
      setIsSavingToLibrary(false);
    }
  };

  const handlePdfUpload = async (file) => {
    if (!file) return;

    if (file.size > 25 * 1024 * 1024) {
      toast.error(`File "${file.name}" exceeds maximum 25 MB size limit (${(file.size / (1024*1024)).toFixed(1)} MB). Please select a smaller file.`);
      return;
    }

    setUploadingPdf(true);
    setUploadProgress(0);
    const totalMB = (file.size / (1024 * 1024)).toFixed(1);
    setUploadMeta({
      fileName: file.name,
      percent: 0,
      loadedMB: '0.0',
      totalMB,
      speedStr: '0 KB/s'
    });

    let lastLoaded = 0;
    let lastTime = Date.now();

    try {
      const formData = new FormData();
      formData.append('file', file);
      if (sessionId) {
        formData.append('session_id', sessionId);
      }

      const sessionToken = (await supabase.auth.getSession()).data.session?.access_token;
      const deviceId = getOrCreateDeviceId();

      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${BASE_URL}/api/attachments/upload-file`);
      if (sessionToken) xhr.setRequestHeader('Authorization', `Bearer ${sessionToken}`);
      if (deviceId) xhr.setRequestHeader('X-Device-ID', deviceId);

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          const percent = Math.round((event.loaded / event.total) * 100);
          const now = Date.now();
          const timeDiffSec = (now - lastTime) / 1000;

          let speedStr = 'Calculating...';
          if (timeDiffSec > 0.2) {
            const bytesDiff = event.loaded - lastLoaded;
            const bytesPerSec = bytesDiff / timeDiffSec;
            if (bytesPerSec >= 1024 * 1024) {
              speedStr = `${(bytesPerSec / (1024 * 1024)).toFixed(1)} MB/s`;
            } else {
              speedStr = `${Math.round(bytesPerSec / 1024)} KB/s`;
            }
            lastLoaded = event.loaded;
            lastTime = now;
          }

          const loadedMB = (event.loaded / (1024 * 1024)).toFixed(1);

          setUploadProgress(percent);
          setUploadMeta({
            fileName: file.name,
            percent,
            loadedMB,
            totalMB,
            speedStr
          });
        }
      };

      const uploadPromise = new Promise((resolve, reject) => {
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            try {
              resolve(JSON.parse(xhr.responseText));
            } catch (e) {
              reject(new Error('Invalid response format'));
            }
          } else {
            try {
              const err = JSON.parse(xhr.responseText);
              reject(new Error(err.detail || `Upload failed with status ${xhr.status}`));
            } catch (e) {
              reject(new Error(`Upload failed with status ${xhr.status}`));
            }
          }
        };
        xhr.onerror = () => reject(new Error('Network error during file upload'));
        xhr.send(formData);
      });

      const data = await uploadPromise;
      if (data.is_scanned_pdf) {
        toast.warning(data.warning || 'Scanned image PDF detected — embedded text layer unavailable.');
      } else {
        toast.success(data.message || `Document "${file.name}" attached successfully!`);
      }

      setActiveAttachment({
        id: data.attachment_id,
        name: file.name,
        pages: data.pages_parsed || 1
      });

      setAttachedFiles(prev => [
        ...prev.filter(f => f.name !== file.name && f.id !== data.attachment_id),
        {
          id: data.attachment_id,
          name: file.name,
          pages: data.pages_parsed || 1,
          chunks: data.chunks_indexed,
          status: data.vector_status,
          isScanned: Boolean(data.is_scanned_pdf),
          warning: data.warning || null
        }
      ]);

      const extractedAbstract = data.abstract || data.full_text_preview || `Attached research document "${file.name}" (${data.pages_parsed || 1} pages).`;

      const newPaper = {
        id: data.attachment_id || `att_${Date.now()}`,
        title: `[Uploaded PDF] ${file.name}`,
        abstract: extractedAbstract,
        full_text: data.full_text_preview || extractedAbstract,
        authors: ["Uploaded Document"],
        journal_quartile: "Uploaded Document",
        source: "user_attachment",
        doi: "",
        url: ""
      };

      setActivePapers(prev => [newPaper, ...prev.filter(p => p.id !== newPaper.id)]);
      setShowRightPane(true);

      const previewSnippet = extractedAbstract.length > 300 ? extractedAbstract.slice(0, 300) + '...' : extractedAbstract;

      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          isSystemNotice: true,
          content: `📄 **Attached Document:** ${file.name}\n\n- **Pages:** ${data.pages_parsed || 1}\n\n**Document Content Overview:**\n${previewSnippet}\n\nYou can now ask questions or request comparative analysis combining this document with external literature.`,
          timestamp: getFormattedTimestamp()
        }
      ]);
    } catch (err) {
      console.error('PDF upload error:', err);
      toast.error(`Document upload failed: ${err.message}`);
    } finally {
      setUploadingPdf(false);
      setUploadMeta(null);
    }
  };

  const handleCreateAlbum = async (e) => {
    if (e) e.preventDefault();
    if (!newAlbumName.trim()) return;
    try {
      const { data, error } = await supabase
        .from('albums')
        .insert({ user_id: user.id, name: newAlbumName.trim() })
        .select()
        .single();
      if (error) throw error;
      setNewAlbumName('');
      setAlbums(prev => [...prev, data].sort((a, b) => a.name.localeCompare(b.name)));
      toast.success(`Album "${data.name}" created!`);
    } catch (err) {
      console.error('Failed to create album:', err);
      toast.error('Failed to create album.');
    }
  };

  useEffect(() => {
    if (isAnalyzing && researchEffort === 'deep') {
      setThinkingTime(0);
      thinkingTimeRef.current = 0;
      setActiveStep('Analyzing Methodology...');
      thinkingIntervalRef.current = setInterval(() => {
        setThinkingTime(prev => {
          const newTime = prev + 0.1;
          thinkingTimeRef.current = newTime;
          
          if (newTime > 30 && researchEffort === 'deep') {
            setActiveStep("Engaging Deep Reasoning Engine (Nemotron-3)...");
          } else {
            const cycle = Math.floor(newTime / 4) % 5;
            const steps = [
              "Analyzing Data Sources...",
              "Synthesizing Methodology...",
              "Cross-referencing Findings...",
              "Structuring Evidence Table...",
              "Finalizing Multi-model Synthesis..."
            ];
            setActiveStep(steps[cycle]);
          }
          
          return newTime;
        });
      }, 100);
    } else {
      if (thinkingIntervalRef.current) clearInterval(thinkingIntervalRef.current);
    }
    return () => {
      if (thinkingIntervalRef.current) clearInterval(thinkingIntervalRef.current);
    };
  }, [isAnalyzing, researchEffort]);

  const executeAudit = async (finalQuery, explicitPapers = null, targetWorkflow = null, skipSearch = false, forceFreshSearch = false) => {
    if (isRequestInFlight.current || activeRequestController.current || isRequesting.current) return;
    isRequestInFlight.current = true;
    isRequesting.current = true;

    sessionStorage.setItem('is_pending_analysis', 'true');
    sessionStorage.setItem('pending_query', finalQuery);
    setIsAnalyzing(true);
    setLiveProgressStep({ step: 1, message: 'Reading full abstracts & relevant passages from your sources...' });
    setChatInitiated(true);
    isUserScrolledUpRef.current = false;
    setShowScrollBottomBtn(false);
    setTimeout(() => scrollToBottom(true), 50);

    const conversation = [...messages];
    let papersToUse = (explicitPapers && Array.isArray(explicitPapers) && explicitPapers.length > 0)
      ? explicitPapers
      : (activePapers.length > 0 ? activePapers : JSON.parse(sessionStorage.getItem('auditor_activePapers') || '[]'));
    const timestamp = getFormattedTimestamp();

    const currentWorkflow = targetWorkflow || activeWorkflow;

    // 1. Auto-fetch papers if forced fresh search, initial fast-track submit, zero papers (and no PDFs attached), or 'search again'
    const shouldSearchAgain = finalQuery.toLowerCase().includes('search again');
    const hasNoPriorUserMessages = !conversation.some(m => m.role === 'user');
    const isResearchInitial = (currentWorkflow === 'research' && hasNoPriorUserMessages);
    const hasZeroPapers = (!papersToUse || papersToUse.length === 0) && attachedFiles.length === 0;

    if (!skipSearch && (forceFreshSearch || isResearchInitial || hasZeroPapers || shouldSearchAgain)) {
      setSearchStatus('searching');
      setLiveProgressStep({ step: 1, message: 'Searching peer-reviewed databases for relevant papers...' });

      conversation.push({ role: 'user', content: finalQuery, timestamp });

      const firstUserMsg = conversation.find(m => m.role === 'user');
      let searchKeyword = finalQuery;
      if (shouldSearchAgain) {
        if (finalQuery.toLowerCase().trim() === 'search again') {
          searchKeyword = firstUserMsg ? firstUserMsg.content : finalQuery;
        } else {
          searchKeyword = finalQuery.replace(/search\s+again\s+(for\s+)?/i, '').trim();
        }
      }

      // Update messages with ONLY the user message; search progress lives cleanly inside the temporary progress card (never persisted as a chat bubble)
      setMessages(conversation);
      setQuery('');

      try {
        const sessionToken = (await supabase.auth.getSession()).data.session?.access_token;
        const deviceId = getOrCreateDeviceId();

        // Query unified fast free search endpoint (0 Zaps, universal across all fields)
        const fetchUrl = `${BASE_URL}/api/search?portal=universal&keyword=${encodeURIComponent(searchKeyword)}&limit=10&fast=true`;
        const fetchHeaders = { 'Content-Type': 'application/json' };
        if (sessionToken) {
          fetchHeaders['Authorization'] = `Bearer ${sessionToken}`;
        }
        if (deviceId) {
          fetchHeaders['X-Device-ID'] = deviceId;
        }

        const searchRes = await fetch(fetchUrl, {
          method: 'GET',
          headers: fetchHeaders
        });

        // Trigger Project Nexus Shadow Agent for cross-context latent connections
        try {
          fetch(`${BASE_URL}/api/intelligence/shadow-links`, {
            method: 'POST',
            headers: fetchHeaders,
            body: JSON.stringify({ query: searchKeyword })
          }).then(r => r.json()).then(data => {
            if (data && data.has_latent_link) {
              setLatentConnection(data);
              toast.info(`🔗 Shadow Agent: Latent connection found!`);
            }
          }).catch(() => {});
        } catch (e) {}

        if (!searchRes.ok && searchRes.status !== 202) {
          throw new Error('Failed to fetch search results from academic databases.');
        }

        let searchData = await searchRes.json();

        // ─── Phase 7.2 Async Job Polling (Cache Miss 202 Accepted) ───
        if (searchRes.status === 202 || (searchData.status === 'queued' && searchData.job_id)) {
          const jobId = searchData.job_id;
          let pollCount = 0;
          let jobCompleted = false;

          console.log(`[AUDITOR FRONTEND] Job '${jobId}' queued. Initiating real-time polling...`);
          setCognitiveStep("Initializing ROS Deep Reasoning...");

          while (!jobCompleted && pollCount < 300) { // Max 5 minutes polling window
            await new Promise(r => setTimeout(r, 1000));
            pollCount++;

            try {
              const jobRes = await fetch(`${BASE_URL}/api/job/${jobId}`, { headers: fetchHeaders });
              if (jobRes.ok) {
                const jobData = await jobRes.json();
                const payloadObj = jobData.payload || jobData.result || jobData;
                console.log("Job Payload Received:", payloadObj);

                if (jobData.step) {
                  setCognitiveStep(`[ROS Pipeline] ${jobData.step}`);
                }
                if (jobData.status === 'completed' && payloadObj) {
                  console.log(`[AUDITOR FRONTEND] Job '${jobId}' completed successfully after ${pollCount}s! Payload:`, payloadObj);
                  searchData = payloadObj;
                  jobCompleted = true;
                  window.dispatchEvent(new Event('zapsUpdated'));
                } else if (jobData.status === 'failed') {
                  throw new Error(jobData.error || 'ROS Pipeline async job failed.');
                }
              }
            } catch (pErr) {
              console.warn(`[AUDITOR FRONTEND] Polling attempt ${pollCount} warning:`, pErr);
            }
          }

          if (!jobCompleted) {
            throw new Error('Search request timed out waiting for background worker.');
          }
        }

        if (searchData.cognitive_metadata) {
          setCognitiveInfo(searchData.cognitive_metadata);
          setCognitiveStep(`Intent: ${searchData.cognitive_metadata.intent || 'Research'} | Entity: ${searchData.cognitive_metadata.main_entity || 'General'}`);
        }
        const fetchedPapers = searchData.articles || [];


        if (fetchedPapers.length === 0) {
          setMessages(prev => [
            ...prev.filter(m => !m.content?.includes('Resuming analysis for:')),
            {
              role: 'assistant',
              isSystemNotice: true,
              content: `No matching peer-reviewed papers were found for **"${searchKeyword}"**. Try broadening your keywords or using shorter core concepts.`
            }
          ]);
          if (currentWorkflow === 'research') setMentorStage('coaching');
          isRequestInFlight.current = false;
          isRequesting.current = false;
          setIsAnalyzing(false);
          setLiveProgressStep(null);
          setSearchStatus('');
          sessionStorage.removeItem('is_pending_analysis');
          sessionStorage.removeItem('pending_query');
          return;
        }

        const uploadedDocs = activePapers.filter(p => p.source === 'user_attachment' || String(p.id || '').startsWith('att_'));
        const freshCombined = [...uploadedDocs, ...fetchedPapers];
        papersToUse = freshCombined;
        setActivePapers(freshCombined);
        try {
          sessionStorage.setItem('auditor_activePapers', JSON.stringify(freshCombined));
        } catch (_) {}
        setShowRightPane(true);
        toast.success(`Fetched ${fetchedPapers.length} fresh papers for context.`);
      } catch (err) {
        console.error('Dynamic search failed:', err);
        const userMsg = err.message?.includes('Failed to fetch') || err.message?.includes('fetch')
          ? 'The Global Research Databases are currently experiencing high latency or network interruption. We apologize for this delay. Please try again in a few moments.'
          : 'Dynamic academic search failed.';
        toast.error(userMsg);

        setMessages(prev => [
          ...prev,
          {
            role: 'assistant',
            isSystemNotice: true,
            content: `⚠️ **Search Connection Interrupted**\n\n${userMsg}\n\nPlease click below to re-initiate your query when ready.`,
            suggestions: [`🔍 Retry search for: "${searchKeyword}"`]
          }
        ]);
        if (currentWorkflow === 'research') setMentorStage('coaching');

        isRequestInFlight.current = false;
        isRequesting.current = false;
        setIsAnalyzing(false);
        setSearchStatus('');
        sessionStorage.removeItem('is_pending_analysis');
        sessionStorage.removeItem('pending_query');
        return;
      }
    } else {
      // 2. Normal Flow (Chat with papers or Systematic Review modes, or follow-up messages)
      if (conversation.length === 0) {
        let greeting = activePapers.length === 0
          ? 'What research topic would you like me to explore for you?'
          : `I've analyzed your ${activePapers.length} selected papers. How can I help you audit them today?`;
        let greetingSuggestions = [];
        if (activeWorkflow === 'systematic') {
          greeting = `I see you've selected ${activePapers.length} papers for a Systematic Review. Shall I generate a summary matrix or identify research gaps first?`;
          greetingSuggestions = [
            '📊 Generate comparative table of paper features', 
            '🔍 Identify research gaps (as an interactive graph)'
          ];
        } else if (activeWorkflow === 'chat') {
          greeting = `I'm ready to chat with your selected papers. What would you like to know about them?`;
          if (activePapers.length > 0) {
            greetingSuggestions = [
              '📄 Perform a Literature Review',
              '🔍 Identify Research Gaps',
              '🔬 Summarize All Papers'
            ];
          }
        } else if (activeWorkflow === 'research') {
          greeting = 'What research topic would you like me to explore for you?';
        }
        conversation.push({
          role: 'assistant',
          isSystemNotice: true,
          content: greeting,
          suggestions: greetingSuggestions
        });
      }
      conversation.push({ role: 'user', content: finalQuery, timestamp });
      setMessages(conversation);
      setQuery('');
    }

    // 3. Transition to Analyzing stage
    setSearchStatus('analyzing');

    // Adaptive Truncation Context Builder (Task 1)
    const getMetadataLength = (art, index) => {
      const pIndex = index + 1;
      const meta = art.full_metadata || {};
      const title = art.title || meta.title || 'No Title';
      const doi = art.doi || meta.doi || 'Not Available';
      const pmid = art.pmid || meta.pmid || 'Not Available';
      const journal = art.journal || meta.journal || 'Unknown Journal';
      const quartile = art.journal_quartile || meta.journal_quartile || art.quartile || meta.quartile || 'N/A';
      const citations = art.citationCount || meta.citationCount || art.citations || meta.citations || 0;
      
      let keywords = art.keywords || meta.keywords || [];
      if (Array.isArray(keywords)) {
        keywords = keywords.filter(Boolean).join(', ');
      }
      
      let sources = art.sources || meta.sources || [art.source || 'unknown'];
      if (Array.isArray(sources)) {
        sources = sources
          .map((s) => (typeof s === 'string' ? s : (s?.name || s?.key || '')))
          .filter(Boolean)
          .join(', ');
      }
      const url = art.url || meta.url || 'Not Available';

      const formattedString = 
        `\n[Paper ${pIndex}]\n` +
        `Title: ${title}\n` +
        `Abstract: \n` +
        `DOI: ${doi}\n` +
        `PMID: ${pmid}\n` +
        `Journal: ${journal} (SJR Quartile: ${quartile})\n` +
        `Citations: ${citations}\n` +
        `Keywords: ${keywords}\n` +
        `Sources Mapped: ${sources}\n` +
        `URL: ${url}\n`;
      return formattedString.length;
    };

    const getQPriority = (q) => {
      if (q === 'Q1' || q === 'Q2') return 1;
      return 2;
    };

    const papersMetadata = papersToUse.map((art, index) => {
      const qRank = getQPriority(art.journal_quartile || art.quartile);
      const absText = art.abstract || art.full_metadata?.abstract || '';
      return {
        index,
        qRank,
        fullAbstract: absText,
        abstractLength: absText.length,
        allocatedLength: 0,
        metadataLength: getMetadataLength(art, index)
      };
    });

    // Task 1: Precision Context Engine (V9.0) Index-Based Query Interception
    const targetIndices = [];
    const paperKeywords = /paper|papers|number|numbers|#|and|or/i;
    const allNumbers = finalQuery.match(/\b\d+\b/g) || [];
    if (paperKeywords.test(finalQuery)) {
      allNumbers.forEach(nStr => {
        const num = parseInt(nStr, 10);
        if (num > 0 && num <= papersToUse.length) {
          targetIndices.push(num - 1); // 0-based index
        }
      });
    }
    const uniqueTargetIndices = Array.from(new Set(targetIndices));

    const totalMetadataLength = papersMetadata.reduce((acc, p) => acc + p.metadataLength, 0);
    let maxBudget = messages.length > 0 ? 30000 : 45000;
    let remainingAbstractBudget = maxBudget - totalMetadataLength;
    if (remainingAbstractBudget < 0) remainingAbstractBudget = 0;

    // First allocate full abstracts to deep-dive targets (uniqueTargetIndices)
    uniqueTargetIndices.forEach(idx => {
      const p = papersMetadata.find(item => item.index === idx);
      if (p && remainingAbstractBudget > 0) {
        const takeAmount = Math.min(p.abstractLength, remainingAbstractBudget);
        p.allocatedLength = takeAmount;
        remainingAbstractBudget -= takeAmount;
      }
    });

    // Allocate to Q1/Q2 first (excluding deep-dive targets)
    if (remainingAbstractBudget > 0) {
      const highPriorityPapers = papersMetadata.filter(p => p.qRank === 1 && !uniqueTargetIndices.includes(p.index));
      for (const p of highPriorityPapers) {
        if (remainingAbstractBudget <= 0) break;
        const takeAmount = Math.min(p.abstractLength, remainingAbstractBudget);
        p.allocatedLength = takeAmount;
        remainingAbstractBudget -= takeAmount;
      }
    }

    // Allocate remaining to other papers (excluding deep-dive targets)
    if (remainingAbstractBudget > 0) {
      const lowPriorityPapers = papersMetadata.filter(p => p.qRank === 2 && !uniqueTargetIndices.includes(p.index));
      for (const p of lowPriorityPapers) {
        if (remainingAbstractBudget <= 0) break;
        const takeAmount = Math.min(p.abstractLength, remainingAbstractBudget);
        p.allocatedLength = takeAmount;
        remainingAbstractBudget -= takeAmount;
      }
    }

    const truncatedPapers = papersToUse.map((art, index) => {
      const pMeta = papersMetadata[index];
      let abs = pMeta.fullAbstract;
      if (abs.length > pMeta.allocatedLength) {
        abs = abs.slice(0, pMeta.allocatedLength);
        if (abs.length > 0) {
          abs += '... [truncated]';
        } else {
          abs = 'No abstract available or truncated due to context limits.';
        }
      }
      return {
        ...art,
        abstract: abs
      };
    });

    // 4. Fetch AI audit response using truncatedPapers context
    try {
      const sessionToken = (await supabase.auth.getSession()).data.session?.access_token;
      const deviceId = getOrCreateDeviceId();

      // Determine audit mode based on workflow and user query
      let auditMode = 'research_synthesis';
      if (currentWorkflow === 'quick') {
        auditMode = 'summary';
      } else if (currentWorkflow === 'report') {
        auditMode = 'report';
      } else if (currentWorkflow === 'systematic') {
        auditMode = 'systematic';
      } else if (currentWorkflow === 'research') {
        auditMode = 'research_synthesis';
      } else if (currentWorkflow === 'chat') {
        const queryLower = finalQuery.toLowerCase();
        if (queryLower.includes('literature review')) {
          auditMode = 'report';
        } else if (queryLower.includes('research gap') || queryLower.includes('research gaps')) {
          auditMode = 'gap';
        } else {
          auditMode = 'research_synthesis';
        }
      }

      if (activeRequestController.current) {
        try {
          activeRequestController.current.abort();
        } catch (e) {}
        activeRequestController.current = null;
      }
      const controller = new AbortController();
      activeRequestController.current = controller;
      const timeoutId = setTimeout(() => controller.abort(), 300000); // 300 seconds (5 mins) for Deep Tier synthesis

      let response;
      try {
        response = await fetch(`${BASE_URL}/ai/audit`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${sessionToken}`,
            'X-Device-ID': deviceId,
            'X-Research-Effort': researchEffort,
            ...(sessionId ? { 'X-Session-ID': sessionId } : {})
          },
          signal: controller.signal,
          body: JSON.stringify({
            query: finalQuery,
            articles: truncatedPapers.map(art => ({
              id: art.id || '',
              pmid: art.pmid || '',
              doi: art.doi || art.full_metadata?.doi || '',
              year: art.year || art.journal_year || art.full_metadata?.year || '',
              journal: art.journal || art.full_metadata?.journal || '',
              journal_quartile: art.journal_quartile || art.quartile || '',
              title: art.title || art.full_metadata?.title || '',
              abstract: art.abstract || art.full_metadata?.abstract || art.summary || art.snippet || art.description || art.details || '',
              citationCount: Number(art.citationCount ?? art.full_metadata?.citationCount ?? 0),
              pdf_url: art.pdf_url || art.full_metadata?.pdf_url || '',
              full_text_url: art.full_text_url || art.full_metadata?.full_text_url || '',
              url: art.url || art.full_metadata?.url || '',
              sources: art.sources || art.full_metadata?.sources || [],
              full_text: art.full_text || '',
              full_metadata: art.full_metadata || art
            })),
            attachment_ids: attachedFiles.map(f => f.id).filter(Boolean),
            session_id: sessionId || undefined,
            first_user_goal: (conversation.find(m => m.role === 'user' && m.content?.trim())?.content || finalQuery).slice(0, 350),
            chat_history: conversation.slice(-8),
            audit_mode: auditMode,
            workflow: activeWorkflow,
            academic_field: profile?.academic_field || '',
            academic_status: profile?.academic_status || 'Undergraduate'
          })
        });
      } finally {
        clearTimeout(timeoutId);
      }

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.detail || 'Failed to analyze selected papers.');
      }

      trackEvent('chat_with_paper', 'research_agent', activeWorkflow || 'audit', truncatedPapers.length || 1);

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      
      let fullText = '';
      let isStreamFinished = false;
      let streamRetractions = null;
      let streamClaimsAudit = null;

      const tempId = Date.now().toString();
      let newAssistantMessage = {
        id: tempId,
        role: 'assistant',
        content: '',
        rawThoughts: '',
        suggestions: null,
        retractions: null,
        claimsAudit: null,
        thinkingTime: researchEffort === 'deep' ? thinkingTimeRef.current : null,
        isStreaming: true
      };

      const buildParsedAssistantMessage = (rawText) => {
        const hasThoughtStart = rawText.includes('<thought>');
        const hasThoughtEnd = rawText.includes('</thought>');

        let updatedThoughts = '';
        let updatedContent = rawText;

        if (hasThoughtStart) {
          if (hasThoughtEnd) {
            const thoughtMatch = rawText.match(/<thought>([\s\S]*?)<\/thought>/);
            if (thoughtMatch) {
              updatedThoughts = thoughtMatch[1].trim();
              updatedContent = rawText.split('</thought>')[1].trimStart();
            }
          } else {
            updatedThoughts = rawText.split('<thought>')[1];
            updatedContent = '';
          }
        }

        let finalContent = updatedContent;
        let suggestions = null;
        if (finalContent.includes('---SUGGESTIONS---')) {
          const parts = finalContent.split('---SUGGESTIONS---');
          let trailingBlock = parts[1] || '';
          let relMapSuffix = '';
          const relIdx = trailingBlock.indexOf('[Relevance Map]');
          if (relIdx !== -1) {
            relMapSuffix = '\n\n' + trailingBlock.slice(relIdx).trim();
            trailingBlock = trailingBlock.slice(0, relIdx);
          }
          finalContent = parts[0].trim() + relMapSuffix;
          const suggestionLines = trailingBlock.trim().split('\n');
          suggestions = suggestionLines
            .map(l => l.replace(/^[-*0-9.\s]+/, '').trim())
            .filter(Boolean)
            .slice(0, 3);
        }

        return {
          ...newAssistantMessage,
          content: finalContent,
          rawThoughts: updatedThoughts,
          retractions: streamRetractions,
          claimsAudit: streamClaimsAudit,
          suggestions: suggestions && suggestions.length === 3 ? suggestions : null
        };
      };

      setMessages(prev => [
        ...prev.filter(m => !m.content?.includes('Resuming analysis for:')),
        newAssistantMessage
      ]);

      let lastStateDispatchTime = 0;
      let streamLineBuffer = '';

      while (!isStreamFinished) {
        const { done, value } = await reader.read();
        if (done) {
          isStreamFinished = true;
          break;
        }

        streamLineBuffer += decoder.decode(value, { stream: true });
        const lines = streamLineBuffer.split('\n');
        streamLineBuffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const dataStr = line.substring(6).trim();
            if (dataStr === '[DONE]') {
              isStreamFinished = true;
              break;
            }
            let data = null;
            try {
              data = JSON.parse(dataStr);
            } catch {
              data = null;
            }
            if (data) {
              if (data.error) {
                throw new Error(data.error);
              }
              if (data.credits_remaining !== undefined) {
                notifyCreditsUpdated(data.credits_remaining);
              }
              if (data.status) {
                setLiveProgressStep({ step: data.step || 1, message: data.status });
              }
              if (data.retractions) {
                streamRetractions = data.retractions;
                setShortlistRetractions(prev => ({ ...prev, ...data.retractions }));
              }
              if (data.claims_audit) {
                streamClaimsAudit = data.claims_audit;
              }
              if (data.content) {
                fullText += data.content;
              }
            }
          }
        }

        newAssistantMessage = buildParsedAssistantMessage(fullText);

        const now = performance.now();
        if (now - lastStateDispatchTime > 60 || isStreamFinished) {
          lastStateDispatchTime = now;
          setMessages(prev => prev.map(msg =>
            msg.id === tempId ? newAssistantMessage : msg
          ));
        }
      }

      if (streamLineBuffer.length > 0 && streamLineBuffer.startsWith('data: ')) {
        const dataStr = streamLineBuffer.substring(6).trim();
        if (dataStr !== '[DONE]') {
          let data = null;
          try {
            data = JSON.parse(dataStr);
          } catch {
            data = null;
          }
          if (data) {
            if (data.error) {
              throw new Error(data.error);
            }
            if (data.credits_remaining !== undefined) {
              notifyCreditsUpdated(data.credits_remaining);
            }
            if (data.status) {
              setLiveProgressStep({ step: data.step || 4, message: data.status });
            }
            if (data.retractions) {
              streamRetractions = data.retractions;
              setShortlistRetractions(prev => ({ ...prev, ...data.retractions }));
            }
            if (data.claims_audit) {
              streamClaimsAudit = data.claims_audit;
            }
            if (data.content) {
              fullText += data.content;
            }
          }
        }
      }

      if (!fullText.trim()) {
        setMessages(prev => prev.filter(msg => msg.id !== tempId));
        throw new Error('AI returned an empty response. Please try again.');
      }

      newAssistantMessage = {
        ...buildParsedAssistantMessage(fullText),
        isStreaming: false
      };
      setMessages(prev => prev.map(msg => 
        msg.id === tempId ? newAssistantMessage : msg
      ));
      notifyCreditsUpdated();

      // Save or update session in Supabase audit_history table
      try {
        const sessionPayload = {
          user_id: user.id,
          title: finalQuery.length > 80 ? finalQuery.slice(0, 80) + '...' : finalQuery,
          papers: papersToUse,
          chat_history: [...conversation, newAssistantMessage],
          workflow: activeWorkflow,
          updated_at: new Date().toISOString()
        };

        if (sessionId) {
          const { error: saveError } = await supabase
            .from('audit_history')
            .update(sessionPayload)
            .eq('id', sessionId);
          if (saveError) {
            console.error('Supabase update audit_history error details:', JSON.stringify(saveError, null, 2));
            throw saveError;
          }
        } else {
          // Pre-check: enforce 100-session workspace quota
          const { count: sessionCount } = await supabase
            .from('audit_history')
            .select('id', { count: 'exact' })
            .eq('user_id', user.id)
            .limit(1);
          if (sessionCount !== null && sessionCount >= 100) {
            setShowWorkspaceLimitModal(true);
            // Still allow the analysis to complete — just skip persisting the new session
          } else {
            const { data: inserted, error: saveError } = await supabase
              .from('audit_history')
              .insert({
                ...sessionPayload,
                created_at: new Date().toISOString()
              })
              .select()
              .single();
            if (saveError) {
              console.error('Supabase insert audit_history error details:', JSON.stringify(saveError, null, 2));
              throw saveError;
            }
            if (inserted?.id) {
              setSessionId(inserted.id);
            }
          }
        }
      } catch (dbErr) {
        console.error('Failed to save session to Supabase:', dbErr);
        toast.error('Could not sync session with cloud.');
      }

    } catch (error) {
      if (error.name === 'AbortError' || error.message?.includes('aborted')) {
        setMessages(prev => prev.map(m => m.isStreaming ? { ...m, isStreaming: false } : m));
        toast.info('Generation stopped.');
        return;
      }
      
      let userMsg = 'An error occurred during AI analysis.';
      if (error.message?.includes('Failed to fetch') || error.message?.includes('fetch')) {
        userMsg = 'The Global Research Databases are currently experiencing high latency. We apologize for this external delay. Please try again in a few moments as we re-establish the connection.';
      } else {
        userMsg = error.message || userMsg;
      }

      toast.error(userMsg);
      setMessages(prev => [
        ...prev,
        { role: 'assistant', content: `Sorry, I encountered an error: ${userMsg}` }
      ]);
    } finally {
      if (activeRequestController.current) {
        activeRequestController.current = null;
      }
      isRequestInFlight.current = false;
      isRequesting.current = false;
      setIsAnalyzing(false);
      setLiveProgressStep(null);
      setSearchStatus('');
      sessionStorage.removeItem('is_pending_analysis');
      sessionStorage.removeItem('pending_query');
    }
  };

  // Auto-trigger audit action when navigating from Research Hub with selected papers & mode
  useEffect(() => {
    const autoTrigger = sessionStorage.getItem('auditor_autoTrigger');
    if (!autoTrigger) return;

    // Parse selected papers directly from sessionStorage to guarantee immediate synchronization
    const savedPapersStr = sessionStorage.getItem('auditor_activePapers');
    let papersList = [...activePapers];
    if (savedPapersStr) {
      try {
        const parsed = JSON.parse(savedPapersStr);
        if (Array.isArray(parsed) && parsed.length > 0) {
          papersList = parsed;
          setActivePapers(parsed);
          setShowRightPane(true);
        }
      } catch (e) {
        console.error("Failed to parse active papers:", e);
      }
    }

    // Reset current session chat messages, request flags, and session ID to start clean workspace
    setMessages([]);
    sessionStorage.removeItem('auditor_messages');
    sessionStorage.removeItem('auditor_sessionId');
    sessionStorage.removeItem('is_pending_analysis');
    sessionStorage.removeItem('pending_query');
    setSessionId(null);
    isRequestInFlight.current = false;
    isRequesting.current = false;

    const timer = setTimeout(() => {
      sessionStorage.removeItem('auditor_autoTrigger');
      
      if (autoTrigger === 'systematic') {
        setActiveWorkflow('systematic');
        setResearchEffort('standard');
        executeAudit(
          'Conduct a Semantic Review by analyzing the abstracts of the provided research papers. Identify their main topics, key concepts, research objectives, methods, findings, and common themes. Compare the meaning and concepts across different papers to identify similarities, differences, research trends, and possible research gaps.',
          papersList,
          'systematic'
        );
      } else if (autoTrigger === 'report') {
        setActiveWorkflow('report');
        setResearchEffort('standard');
        executeAudit(
          'Prepare a Research Report by analyzing the provided research papers and summarizing their key information. Identify their research objectives, methodologies, findings, major themes, similarities, differences, and research gaps. Compare the information from different studies to understand overall research trends and develop a clear understanding of the selected topic.',
          papersList,
          'report'
        );
      } else if (autoTrigger === 'chat') {
        setActiveWorkflow('chat');
        setChatInitiated(true);
        setShowRightPane(true);
        try {
          sessionStorage.setItem('auditor_activeWorkflow', 'chat');
          sessionStorage.setItem('auditor_chatInitiated', 'true');
        } catch {}
        const papersCount = papersList.length;
        setMessages([
          {
            role: 'assistant',
            content: `I've loaded your **${papersCount} selected paper(s)** as primary research sources. What specific question or topic would you like to explore first?`,
            suggestions: [
              '📄 Summarize core methodology across papers',
              '🔍 Identify key research gaps and contradictions',
              '💡 How can I apply these findings to my thesis?'
            ],
            timestamp: getFormattedTimestamp()
          }
        ]);
        toast.success(`Loaded ${papersCount} selected papers as RAG sources.`);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, []);

  const handleExportToExcel = async (primaryContent) => {
    if (!(await checkExportLimit())) return;
    try {
      const XLSX = await import('xlsx');
      const wb = XLSX.utils.book_new();
      let totalTablesExtracted = 0;

      const contentList = [];
      if (primaryContent && typeof primaryContent === 'string') {
        contentList.push(primaryContent);
      }
      messages.forEach(msg => {
        if (msg.content && msg.content !== primaryContent) {
          contentList.push(msg.content);
        }
      });

      contentList.forEach((content) => {
        const tableBlocks = [...content.matchAll(/\|[^\n]+\|\r?\n\|[\s-:]+\|[\s\S]*?(?=\n\n|\n[^|]|$)/g)].map(m => m[0]);
        let tablesToProcess = tableBlocks;

        if (tablesToProcess.length === 0) {
          const altMatches = content.match(/\|[\s\S]*?\|[\s\S]*?\|/g);
          if (altMatches) tablesToProcess = altMatches;
        }

        tablesToProcess.forEach((tableText) => {
          const rows = tableText.split(/\r?\n/).filter(row => row.trim().startsWith('|'));
          const data = [];

          rows.forEach((row, rowIndex) => {
            if (rowIndex === 1 && row.includes('---')) return;
            const cells = row.split('|').slice(1, -1).map(cell => cell.trim().replace(/<[^>]*>/g, ''));
            if (cells.length > 0) {
              data.push(cells);
            }
          });

          if (data.length > 0) {
            totalTablesExtracted++;
            const ws = XLSX.utils.aoa_to_sheet(data);
            const sheetName = `Table_${totalTablesExtracted}`.slice(0, 31);
            XLSX.utils.book_append_sheet(wb, ws, sheetName);
          }
        });

        if (content.includes('[Relevance Map]')) {
          const parts = content.split('[Relevance Map]');
          const rawRel = parts[1] || '';
          const relLines = rawRel.split(/\r?\n/);
          const relData = [['Paper Title', 'Relevance Score', 'Justification']];
          relLines.forEach(line => {
            const trimmed = line.trim();
            if (trimmed.toUpperCase().includes('RELEVANCE|') || trimmed.toUpperCase().includes('RELEVANCE:')) {
              const segs = trimmed.split(/\||:/).map(s => s.trim()).filter(Boolean);
              if (segs[0]?.toUpperCase() === 'RELEVANCE') segs.shift();
              if (segs.length >= 2) {
                relData.push([segs[0], segs[1], segs[2] || '']);
              }
            }
          });

          if (relData.length > 1) {
            totalTablesExtracted++;
            const ws = XLSX.utils.aoa_to_sheet(relData);
            const sheetName = `Relevance_Map_${totalTablesExtracted}`.slice(0, 31);
            XLSX.utils.book_append_sheet(wb, ws, sheetName);
          }
        }
      });

      if (wb.SheetNames.length === 0) {
        toast.error('No table data found to export.');
        return;
      }

      const filename = `ScholarHub_Audit_Tables_${new Date().toISOString().slice(0, 10)}.xlsx`;
      XLSX.writeFile(wb, filename);
      toast.success(`Exported ${wb.SheetNames.length} table worksheet tab(s) to Excel!`);
    } catch (error) {
      console.error('Excel Export Error:', error);
      toast.error('Failed to export tables to Excel.');
    }
  };

  const handleExportSourcesToExcel = async () => {
    if (activePapers.length === 0) {
      toast.error('No sources to export.');
      return;
    }
    if (!(await checkExportLimit())) return;

    try {
      const XLSX = await import('xlsx');
      const data = activePapers.map(p => ({
        Title: p.title || '—',
        Authors: p.authors ? (Array.isArray(p.authors) ? p.authors.join(', ') : p.authors) : '—',
        Journal: p.journal || 'Preprint',
        Year: p.year || '—',
        'SJR Quartile': p.journal_quartile || '—',
        'Citation Count': p.citationCount ?? '—',
        DOI: p.doi || '—',
        'Publisher URL': p.url || '—'
      }));

      const ws = XLSX.utils.json_to_sheet(data);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Sources");

      const safeQuery = query ? query.replace(/[^a-z0-9]/gi, '_').substring(0, 30) : 'Export';
      const filename = `ScholarHub_Sources_${safeQuery}.xlsx`;

      XLSX.writeFile(wb, filename);
      toast.success('Sources exported successfully!');
    } catch (err) {
      console.error('Export Error:', err);
      toast.error('Failed to export sources to Excel.');
    }
  };

  // ─── Research Agent 4-Stage Mentor Handlers ───
  const handleMentorCoach = async (rawTopic) => {
    const cleanTopic = (rawTopic || query || '').trim();
    if (!cleanTopic || isCoaching) return;

    const ts = getFormattedTimestamp();
    const userMsg = { id: `u_${Date.now()}`, role: 'user', content: cleanTopic, timestamp: ts };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setQuery('');
    setChatInitiated(true);
    setMentorStage('coaching');
    setIsCoaching(true);
    setTimeout(() => scrollToBottom(true), 50);

    let autoSearchQuery = '';
    let autoSearchYear = null;

    const controller = new AbortController();
    let didTimeout = false;
    const mentorTimeout = setTimeout(() => {
      didTimeout = true;
      controller.abort();
    }, 45000);

    try {
      const sessionToken = (await supabase.auth.getSession()).data.session?.access_token;
      const deviceId = getOrCreateDeviceId();
      const headers = { 'Content-Type': 'application/json' };
      if (sessionToken) headers['Authorization'] = `Bearer ${sessionToken}`;
      if (deviceId) headers['X-Device-ID'] = deviceId;

      const res = await fetch(`${BASE_URL}/ai/mentor-coach`, {
        method: 'POST',
        signal: controller.signal,
        headers,
        body: JSON.stringify({
          message: cleanTopic,
          history: messages
            .filter(m => m.role === 'user' || m.role === 'assistant')
            .slice(-6)
            .map(m => ({ role: m.role, content: m.content })),
          academic_field: profile?.academic_field || '',
          academic_status: profile?.academic_status || 'Researcher',
          session_id: sessionId || undefined,
          active_papers_count: activePapers.length
        })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || 'Could not reach Research Mentor coach.');
      }

      const data = await res.json();
      trackEvent('chat_with_paper', 'research_agent', 'mentor_coach', activePapers.length || 1);
      setMentorTurns(data.turns_used ?? mentorTurns);
      if (data.suggested_query) {
        setShortlistQuery(data.suggested_query);
      }

      if (data.intent === 'search_command' && (data.suggested_query || '').trim()) {
        autoSearchQuery = data.suggested_query.trim();
        autoSearchYear = data.suggested_year_range || mentorYearRange;
      }

      const coachMsg = {
        id: `coach_${Date.now()}`,
        role: 'assistant',
        isMentorCoach: true,
        content: data.reply,
        mentorMeta: data,
        userQuestion: cleanTopic,
        timestamp: getFormattedTimestamp()
      };
      setMessages(prev => [...prev, coachMsg]);
      setTimeout(() => scrollToBottom(true), 80);
    } catch (err) {
      const friendlyErr =
        err?.name === 'AbortError' && didTimeout
          ? 'The Research Mentor took too long to respond (45s). Please try sending your message again.'
          : err.message || 'Mentor coaching paused — please rephrase your topic below.';
      toast.error(friendlyErr);
      const fallbackMsg = {
        id: `coach_${Date.now()}`,
        role: 'assistant',
        isMentorCoach: true,
        content: didTimeout
          ? 'The Research Mentor timed out after 45s. Please retry or share the core 2–4 keywords of your research topic.'
          : 'Sorry, I hit a quick connection bump. Could you share the core 2–4 keywords of your research topic so we can find real papers for free?',
        mentorMeta: {
          intent: 'conversation',
          suggested_angles: [],
          ready_to_search: false,
          suggested_query: '',
          suggested_year_range: '2021-2026',
          turns_used: mentorTurns,
          max_turns: 3,
          limit_reached: false
        },
        userQuestion: cleanTopic,
        timestamp: getFormattedTimestamp()
      };
      setMessages(prev => [...prev, fallbackMsg]);
    } finally {
      clearTimeout(mentorTimeout);
      setIsCoaching(false);
    }

    if (autoSearchQuery) {
      await handleFetchShortlist(autoSearchQuery, autoSearchYear);
    }
  };

  const handleFetchShortlist = async (rawSearchQuery, customYearRange = null) => {
    const cleanQ = (rawSearchQuery || shortlistQuery || query || '').trim();
    if (!cleanQ || isFetchingShortlist) return;

    const yr = customYearRange || mentorYearRange;
    const startYear = yr === '2021-2026' ? '2021-01-01' : yr === '2018-2026' ? '2018-01-01' : '';

    setShortlistQuery(cleanQ);
    setChatInitiated(true);
    setIsFetchingShortlist(true);
    setTimeout(() => scrollToBottom(true), 50);

    try {
      const sessionToken = (await supabase.auth.getSession()).data.session?.access_token;
      const deviceId = getOrCreateDeviceId();
      const headers = { 'Content-Type': 'application/json' };
      if (sessionToken) headers['Authorization'] = `Bearer ${sessionToken}`;
      if (deviceId) headers['X-Device-ID'] = deviceId;

      const url = `${BASE_URL}/api/search?portal=universal&keyword=${encodeURIComponent(cleanQ)}&limit=12&start_date=${encodeURIComponent(startYear)}&fast=true`;
      const res = await fetch(url, { method: 'GET', headers });
      if (!res.ok && res.status !== 202) {
        throw new Error('Failed to fetch peer-reviewed papers.');
      }

      let data = await res.json();
      if (res.status === 202 && data.job_id) {
        for (let i = 0; i < 60; i++) {
          await new Promise(r => setTimeout(r, 800));
          const jr = await fetch(`${BASE_URL}/api/job/${data.job_id}`, { headers });
          if (jr.ok) {
            const jd = await jr.json();
            if (jd.status === 'completed') {
              data = jd.payload || jd.result || jd;
              break;
            } else if (jd.status === 'failed') {
              throw new Error(jd.error || 'Search job failed.');
            }
          }
        }
      }

      const fetched = (data.articles || []).slice(0, 12);
      if (fetched.length === 0) {
        toast.warning(`No papers found for "${cleanQ}". Try broader keywords.`);
        setIsFetchingShortlist(false);
        return;
      }

      // Preserve ONLY user-uploaded PDFs, replacing all older external papers in both Shortlist and Right Sources pane
      const uploadedDocs = activePapers.filter(p => p.source === 'user_attachment' || String(p.id || '').startsWith('att_'));
      const combinedShortlist = [...uploadedDocs, ...fetched];

      setSelectedDetailPaper(null);
      setShortlistRetractions({});
      setShortlistPapers(combinedShortlist);
      setActivePapers(combinedShortlist);
      try {
        sessionStorage.setItem('auditor_activePapers', JSON.stringify(combinedShortlist));
      } catch (_) {}
      setShowRightPane(true);
      setMentorStage('shortlist');

      // Check DOIs for retractions silently in background (0 credits)
      const dois = fetched.map(p => (p.doi || p.full_metadata?.doi || '').trim()).filter(Boolean);
      if (dois.length > 0) {
        fetch(`${BASE_URL}/ai/check-retractions`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ dois })
        })
          .then(r => (r.ok ? r.json() : null))
          .then(retData => {
            if (retData?.retractions) {
              setShortlistRetractions(prev => ({ ...prev, ...retData.retractions }));
            }
          })
          .catch(() => {});
      }

      toast.success(`Loaded ${fetched.length} fresh peer-reviewed papers for "${cleanQ}" (0 Zaps). Review the shortlist before generating your review.`);
      setTimeout(() => scrollToBottom(true), 80);
    } catch (err) {
      toast.error(err.message || 'Could not search papers right now.');
    } finally {
      setIsFetchingShortlist(false);
    }
  };

  const handleFastTrackAnalyze = async (rawSearchQuery) => {
    const cleanQ = (rawSearchQuery || query || shortlistQuery || '').trim();
    if (!cleanQ) {
      toast.warning('Enter a research question first.');
      return;
    }
    setMentorStage('synthesizing');
    await executeAudit(cleanQ, null, 'research', false, true);
  };

  const handleRemoveShortlistPaper = (paperKey) => {
    setShortlistPapers(prev => prev.filter((p, idx) => (p.pmid || p.id || idx) !== paperKey));
    setActivePapers(prev => prev.filter((p, idx) => (p.pmid || p.id || idx) !== paperKey));
  };

  const handleGenerateFromShortlist = async () => {
    if (shortlistPapers.length === 0 && attachedFiles.length === 0) {
      toast.warning('Keep at least 1 paper or upload a PDF before generating your review.');
      return;
    }
    const finalPrompt = (shortlistQuery || messages.find(m => m.role === 'user')?.content || 'Synthesize the selected peer-reviewed evidence').trim();
    setMentorStage('synthesizing');
    await executeAudit(finalPrompt, shortlistPapers, 'research', true);
  };

  const handleQuerySubmit = async (e, customQuery = '') => {
    if (e) e.preventDefault();
    if (isRequesting.current || isCoaching || isFetchingShortlist) return;
    const finalQuery = customQuery || query;
    if (!finalQuery.trim()) return;

    setShowDynamicSuggestions(false);

    // Strict credit protection in Research Agent mode:
    // Plain typed chat goes to the free Research Mentor (0 credits, 0 automatic paper searches).
    // Credits are only ever spent when the user explicitly clicks Generate Review / Search & Analyze Now / Run Synthesis.
    if (activeWorkflow === 'research') {
      await handleMentorCoach(finalQuery);
      return;
    }

    executeAudit(finalQuery, null, activeWorkflow, false);
  };

  const handleLibraryInject = () => {
    const selectedRaw = libraryPapers.filter(p => selectedLibraryPmids.includes(p.pmid));
    if (selectedRaw.length === 0) {
      toast.warning('No papers selected.');
      return;
    }

    const papersToInject = selectedRaw.map(p => {
      if (p.full_metadata) {
        return {
          ...p.full_metadata,
          pmid: p.pmid,
          title: p.title || p.full_metadata.title,
          journal: p.journal || p.full_metadata.journal,
          source: p.source || p.full_metadata.source,
          url: p.url || p.full_metadata.url
        };
      }
      return p;
    });

    // Combine papers
    const updatedPapers = [...activePapers];
    const existingPmids = updatedPapers.map(ap => ap.pmid);
    const filteredNew = papersToInject.filter(p => !existingPmids.includes(p.pmid));
    const finalPapers = [...updatedPapers, ...filteredNew];

    setActivePapers(finalPapers);
    if (mentorStage === 'shortlist') {
      setShortlistPapers(finalPapers);
    }
    setSelectedLibraryPmids([]);
    setShowLibraryModal(false);
    toast.success(`Successfully added ${papersToInject.length} papers to workspace.`);

    // If in Chat with papers mode, transition immediately to chat view with the updated greeting
    if (activeWorkflow === 'chat' && finalPapers.length > 0 && messages.length === 0) {
      setChatInitiated(true);
      setMessages([
        {
          role: 'assistant',
          content: `I'm ready to chat with your selected papers. What would you like to know about them?`,
          suggestions: [
            '📄 Perform a Literature Review',
            '🔍 Identify Research Gaps',
            '🔬 Summarize All Papers'
          ]
        }
      ]);
    } else if (activeWorkflow === 'systematic' && finalPapers.length > 0 && messages.length === 0) {
      setResearchEffort('standard');
      executeAudit(
        'Conduct a Semantic Review by analyzing the abstracts of the provided research papers. Identify their main topics, key concepts, research objectives, methods, findings, and common themes. Compare the meaning and concepts across different papers to identify similarities, differences, research trends, and possible research gaps.',
        finalPapers,
        'systematic'
      );
    } else if (activeWorkflow === 'report' && finalPapers.length > 0 && messages.length === 0) {
      setResearchEffort('standard');
      executeAudit(
        'Prepare a Research Report by analyzing the provided research papers and summarizing their key information. Identify their research objectives, methodologies, findings, major themes, similarities, differences, and research gaps. Compare the information from different studies to understand overall research trends and develop a clear understanding of the selected topic.',
        finalPapers,
        'report'
      );
    }
  };

  const toggleLibrarySelection = (pmid) => {
    setSelectedLibraryPmids(prev =>
      prev.includes(pmid) ? prev.filter(id => id !== pmid) : [...prev, pmid]
    );
  };

  const handleRemovePaper = (paperKey) => {
    setActivePapers(prev => prev.filter((p, idx) => (p.pmid || p.id || idx) !== paperKey));
    toast.success('Paper removed from active context.');
  };

  const filteredLibrary = libraryPapers.filter(paper => {
    if (selectedAlbumId === 'general') {
      if (paper.album_id !== null) return false;
    } else if (selectedAlbumId !== 'all') {
      if (paper.album_id !== selectedAlbumId) return false;
    }
    if (librarySearchQuery.trim()) {
      const q = librarySearchQuery.toLowerCase();
      return paper.title?.toLowerCase().includes(q) || paper.journal?.toLowerCase().includes(q);
    }
    return true;
  });

  const latestSuggestions = (() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'assistant') {
        const raw = messages[i].suggestions;
        if (raw && raw.length > 0) {
          // Format suggestions to make sure they explicitly encourage visual discovery
          return raw.map(s => {
            const lower = s.toLowerCase();
            if (lower.includes('graph') || lower.includes('flowchart') || lower.includes('table') || lower.includes('matrix') || lower.includes('diagram') || lower.includes('landscape') || lower.includes('timeline')) {
              return s;
            }
            if (lower.includes('compare') || lower.includes('contrast')) {
              return `${s} (in a comparative table)`;
            }
            if (lower.includes('process') || lower.includes('method') || lower.includes('flow')) {
              return `${s} (as a visual flowchart)`;
            }
            if (lower.includes('connection') || lower.includes('relation') || lower.includes('link')) {
              return `${s} (as an interactive graph)`;
            }
            return `${s} (view comparative table)`;
          }).slice(0, 3);
        }
        
        // Context-aware fallbacks that strictly follow the Visual exploration guidelines
        const content = (messages[i].content || "").toLowerCase();
        const fallbacks = [];
        if (content.includes("method") || content.includes("process") || content.includes("flow")) {
          fallbacks.push("Visualize methodology flowchart for these studies");
        }
        if (content.includes("compare") || content.includes("table") || content.includes("vs") || content.includes("finding")) {
          fallbacks.push("Generate comparative table of key metrics");
        }
        if (fallbacks.length < 3) {
          fallbacks.push("Generate comparative table of main outcomes");
        }
        if (fallbacks.length < 3) {
          fallbacks.push("Render interactive graph of study connections");
        }
        if (fallbacks.length < 3) {
          fallbacks.push("Visualize methodology flowchart of research stages");
        }
        return fallbacks.slice(0, 3);
      }
    }
    return [];
  })();

  useEffect(() => {
    const isSupportedWorkflow = ['research', 'chat', 'systematic'].includes(activeWorkflow);
    if (chatInitiated && isSupportedWorkflow && latestSuggestions && latestSuggestions.length > 0 && !isAnalyzing && query.trim() === '') {
      setShowDynamicSuggestions(true);
    } else {
      setShowDynamicSuggestions(false);
    }
  }, [chatInitiated, activeWorkflow, latestSuggestions, isAnalyzing, query]);

  return (
    <WorkspaceLayout user={user} onLogout={onLogout} lockScroll={chatInitiated}>
      <SEOHead
        title="Research Agent | ScholarHub AI"
        description="Guided AI Research Mentor: refine publishable angles for free, shortlist real peer-reviewed papers, analyze full PDFs up to 25 MB, and generate citation-verified evidence tables."
        canonicalPath="/auditor"
      />
      <div className={`bg-slate-50 text-slate-900 ${chatInitiated ? 'h-full w-full overflow-hidden' : 'min-h-full w-full'} flex flex-col relative z-10 font-sans`}>

        {/* Hairline progress bar */}
        {isAnalyzing && (
          <div className="h-[2.5px] bg-slate-100 overflow-hidden z-20 shrink-0 flex items-center relative">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: searchStatus === 'searching' ? '40%' : '95%' }}
              transition={{ duration: searchStatus === 'searching' ? 4 : 15, ease: "easeOut" }}
              className="h-full bg-slate-900"
            />
            <div className="absolute right-3 text-[9px] font-bold text-slate-500 uppercase tracking-widest bg-white/90 px-1.5 py-0.5 rounded shadow-sm">
              {searchStatus === 'searching' ? 'Searching Academic DBs...' : 'Analyzing Lit Context...'}
            </div>
          </div>
        )}

        {/* MAIN CANVAS */}
        <div className={`flex-1 flex flex-col ${chatInitiated ? 'overflow-hidden' : 'overflow-y-auto p-4 md:p-6'}`}>
          <div className={`w-full h-full flex flex-col ${chatInitiated ? 'max-w-full' : 'max-w-[95%] mx-auto'}`}>

            <AnimatePresence mode="wait">

              {/* 1. INITIAL SEARCH VIEW */}
              {!chatInitiated && (
                <motion.div
                  key="initial-view"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex-1 flex flex-col items-center justify-center w-full 2xl:px-12 mx-auto w-full py-6"
                >

                  {(activeWorkflow === 'chat' || activeWorkflow === 'systematic') && activePapers.length === 0 && attachedFiles.length === 0 ? (
                    <div className="w-full max-w-4xl mx-auto">
                      {/* 4 Always-Visible Workflow Mode Tabs */}
                      <div data-tour="agent-mode-tabs" className="w-full grid grid-cols-2 sm:grid-cols-4 gap-2 mb-5">
                        {WORKFLOW_MODES.map((m) => {
                          const isSelected = activeWorkflow === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => setActiveWorkflow(m.id)}
                              className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-1 ${
                                isSelected
                                  ? 'bg-[#315CFF] text-white border-[#315CFF] shadow-md'
                                  : 'bg-white text-slate-700 border-slate-200 hover:border-blue-300 hover:bg-slate-50'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-xs font-extrabold">{m.label}</span>
                                {m.badge && (
                                  <span className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full ${isSelected ? 'bg-white/20 text-white' : 'bg-blue-50 text-[#315CFF]'}`}>
                                    {m.badge}
                                  </span>
                                )}
                              </div>
                              <span className={`text-[10px] leading-snug line-clamp-2 ${isSelected ? 'text-blue-100' : 'text-slate-500'}`}>
                                {m.subtitle}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Empty State Body for Systematic Review / Chat with PDFs */}
                      <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-10 flex flex-col items-center justify-center text-center shadow-sm">
                        <div className="w-12 h-12 bg-slate-100 rounded-full flex items-center justify-center text-slate-700 mb-4">
                          <BookOpen size={24} />
                        </div>
                        <h3 className="text-base font-extrabold text-slate-800 mb-1.5">
                          {activeWorkflow === 'systematic' ? 'Systematic Review' : 'Chat with PDFs & Saved Papers'}
                        </h3>
                        <p className="text-xs font-medium text-slate-500 max-w-md mb-6 leading-relaxed">
                          Upload a PDF (up to 25 MB) or select papers from Saved Papers to {activeWorkflow === 'chat' ? 'ask questions with exact page citations' : 'generate a structured comparison matrix and identify research gaps'}.
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-3">
                          <input
                            id="empty-pdf-upload"
                            type="file"
                            accept=".pdf"
                            onChange={handlePdfFileUpload}
                            className="hidden"
                          />
                          <button
                            type="button"
                            onClick={() => document.getElementById('empty-pdf-upload')?.click()}
                            className="px-5 py-2.5 bg-[#315CFF] hover:bg-[#2547d0] text-white text-xs font-bold uppercase tracking-wider rounded-xl transition-all cursor-pointer shadow-sm flex items-center gap-2"
                          >
                            <FileUp size={14} />
                            Upload PDF (up to 25 MB)
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowLibraryModal(true)}
                            className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold uppercase tracking-wider rounded-xl transition-all cursor-pointer shadow-sm flex items-center gap-2"
                          >
                            <BookOpen size={14} />
                            Add from Saved Papers
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Refinement Interface */}
                      {isRefining ? (
                        <div className="flex-1 flex flex-col items-center justify-center py-10 max-w-2xl mx-auto w-full text-center">
                          <h2 className="text-lg font-black text-slate-800 mb-1 leading-snug">
                            What do you mean by "{refineOriginalQuery}"?
                          </h2>
                          <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider mb-8">
                            Select a research direction to narrow down your search
                          </p>

                          {isRefiningLoading ? (
                            <div className="flex flex-col items-center gap-3">
                              <RefreshCw size={24} className="animate-spin text-slate-800" />
                              <p className="text-xs text-slate-500 font-medium">Generating research directions...</p>
                            </div>
                          ) : (
                            <div className="w-full space-y-3.5 mb-8">
                              {refineDirections.map((dir, idx) => (
                                <button
                                  key={`dir-${idx}-${dir?.slice(0, 15)}`}
                                  onClick={() => {
                                    setIsRefining(false);
                                    executeAudit(`${refineOriginalQuery} + ${dir}`);
                                  }}
                                  className="w-full text-left p-4 bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-400 rounded-xl transition-all shadow-sm hover:shadow group flex justify-between items-center cursor-pointer"
                                >
                                  <span className="text-xs font-bold text-slate-700 group-hover:text-slate-900">{dir}</span>
                                  <ChevronRight size={14} className="text-slate-400 group-hover:text-slate-650 transition-colors" />
                                </button>
                              ))}
                            </div>
                          )}

                          <button
                            onClick={() => {
                              setIsRefining(false);
                              executeAudit(refineOriginalQuery);
                            }}
                            className="text-xs font-bold text-slate-400 hover:text-slate-600 transition-colors underline cursor-pointer"
                          >
                            Skip & Search Directly
                          </button>
                        </div>
                      ) : (
                        <form onSubmit={handleQuerySubmit} className="w-full flex flex-col items-center">
                          {latentConnection && (
                            <div className="w-full max-w-xl mb-4 p-3.5 bg-slate-900 border border-indigo-500/40 text-white rounded-2xl shadow-xl flex items-center justify-between gap-3">
                              <div className="flex items-center gap-3">
                                <Sparkles size={16} className="text-indigo-400 animate-pulse shrink-0" />
                                <div className="text-xs">
                                  <span className="font-black text-indigo-300 uppercase tracking-widest block text-[10px]">Related Research Connection ({latentConnection.confidence_score}% Match)</span>
                                  <span className="font-medium text-slate-200">{latentConnection.synthesis_note}</span>
                                </div>
                              </div>
                              <button type="button" onClick={() => setLatentConnection(null)} className="text-slate-400 hover:text-white text-xs font-bold p-1">✕</button>
                            </div>
                          )}

                          {/* Compact Title */}
                          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 mb-1.5 tracking-tight text-center">
                            Research Agent
                          </h1>
                          <p className="text-slate-500 text-xs sm:text-sm font-medium max-w-xl text-center mb-5 leading-relaxed">
                            {WORKFLOW_MODES.find(m => m.id === activeWorkflow)?.subtitle || 'Refine your topic with a free research mentor, shortlist real peer-reviewed papers, or analyze full PDFs.'}
                          </p>

                          {/* 4 Always-Visible Workflow Mode Tabs */}
                          <div data-tour="agent-mode-tabs" className="w-full max-w-4xl grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
                            {WORKFLOW_MODES.map((m) => {
                              const isSelected = activeWorkflow === m.id;
                              return (
                                <button
                                  key={m.id}
                                  type="button"
                                  onClick={() => setActiveWorkflow(m.id)}
                                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-1 ${
                                    isSelected
                                      ? 'bg-[#315CFF] text-white border-[#315CFF] shadow-md'
                                      : 'bg-white text-slate-700 border-slate-200 hover:border-blue-300 hover:bg-slate-50'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="text-xs font-extrabold">{m.label}</span>
                                    {m.badge && (
                                      <span className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full ${isSelected ? 'bg-white/20 text-white' : 'bg-blue-50 text-[#315CFF]'}`}>
                                        {m.badge}
                                      </span>
                                    )}
                                  </div>
                                  <span className={`text-[10px] leading-snug line-clamp-2 ${isSelected ? 'text-blue-100' : 'text-slate-500'}`}>
                                    {m.subtitle}
                                  </span>
                                </button>
                              );
                            })}
                          </div>

                          {/* Main Workspace Input Card */}
                          <div data-tour="agent-input-card" className="w-full max-w-4xl rounded-xl shadow-md border border-slate-200 bg-white">
                            {/* Card Body — Textarea */}
                            <div className="bg-white p-4 flex flex-col gap-2 rounded-xl min-w-0 max-w-full relative">
                              <div className="flex items-start min-w-0 max-w-full">
                                <textarea
                                  value={query}
                                  onChange={(e) => setQuery(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' && !e.shiftKey) {
                                      e.preventDefault();
                                      handleQuerySubmit(e);
                                    }
                                  }}
                                  placeholder="Describe your research idea, paste a specific question, or upload a PDF (up to 25 MB) to begin..."
                                  className="flex-1 bg-transparent text-slate-800 text-sm placeholder-slate-400 focus:outline-none resize-none min-h-[84px] leading-relaxed w-full min-w-0 break-words whitespace-pre-wrap [overflow-wrap:anywhere] [word-break:break-word]"
                                />
                              </div>

                              <div className="flex flex-wrap justify-between items-center gap-2 pt-2 border-t border-slate-100">
                                <div className="flex items-center gap-2">
                                  {/* Minimalist Attach + Button */}
                                  <div data-tour="agent-attach-btn" className="relative shrink-0" ref={attachmentMenuRef}>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setShowAttachmentMenu(!showAttachmentMenu);
                                      }}
                                      className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 border border-slate-200/60 text-slate-500 hover:text-slate-800 transition-all flex items-center justify-center cursor-pointer shadow-sm"
                                      title="Attach PDF (up to 25 MB) or add from Saved Papers"
                                    >
                                      <Plus size={16} />
                                    </button>
                                    
                                    {/* Popover Menu */}
                                    <AnimatePresence>
                                      {showAttachmentMenu && (
                                        <motion.div
                                          initial={{ opacity: 0 }}
                                          animate={{ opacity: 1 }}
                                          exit={{ opacity: 0 }}
                                          transition={{ type: 'spring', damping: 20, stiffness: 300 }}
                                          className="absolute bottom-full left-0 mb-3 w-52 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-[60] flex flex-col overflow-hidden"
                                        >
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setShowAttachmentMenu(false);
                                              document.getElementById('pdf-file-input')?.click();
                                            }}
                                            className="w-full text-left px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-2 transition-colors cursor-pointer"
                                          >
                                            <Paperclip size={14} className="text-slate-400" />
                                            Upload PDF (up to 25 MB)
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setShowAttachmentMenu(false);
                                              setShowLibraryModal(true);
                                            }}
                                            className="w-full text-left px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-2 transition-colors cursor-pointer border-t border-slate-100"
                                          >
                                            <Folder size={14} className="text-slate-400" />
                                            Add from Saved Papers
                                          </button>
                                        </motion.div>
                                      )}
                                    </AnimatePresence>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-2 ml-auto">
                                  {/* Effort Selector Popover */}
                                  <div className="relative shrink-0" ref={effortMenuRef}>
                                    <button
                                      type="button"
                                      onClick={() => setShowEffortMenu(!showEffortMenu)}
                                      className="px-3 py-1.5 rounded-full text-xs font-bold transition-colors flex items-center gap-1.5 bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100 shadow-sm whitespace-nowrap cursor-pointer"
                                    >
                                      {researchEffort === 'standard' ? 'Standard ⚡ · 50 Zaps' : researchEffort === 'advanced' ? 'Advanced ✨ · 100 Zaps' : 'Deep 🧠 · 200 Zaps'}
                                    </button>
                                    <AnimatePresence>
                                      {showEffortMenu && (
                                        <motion.div
                                          initial={{ opacity: 0 }}
                                          animate={{ opacity: 1 }}
                                          exit={{ opacity: 0 }}
                                          className="absolute bottom-full right-0 mb-3 w-56 bg-white/90 backdrop-blur-xl border border-slate-200 rounded-xl shadow-2xl py-2 z-[60] flex flex-col"
                                        >
                                          <button
                                            type="button"
                                            onClick={() => { setResearchEffort('standard'); setShowEffortMenu(false); }}
                                            className="w-full text-left px-4 py-2 hover:bg-slate-50 transition-colors flex flex-col"
                                          >
                                            <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>Standard ⚡</span>
                                            <span className="text-[10px] text-slate-500 mt-0.5">50 Zaps · Up to 10 papers</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => { setResearchEffort('advanced'); setShowEffortMenu(false); }}
                                            className="w-full text-left px-4 py-2 hover:bg-slate-50 transition-colors flex flex-col border-t border-slate-100"
                                          >
                                            <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-yellow-500"></span>Advanced ✨</span>
                                            <span className="text-[10px] text-slate-500 mt-0.5">100 Zaps · Deeper reasoning (up to 15 papers)</span>
                                          </button>
                                          <button
                                            type="button"
                                            disabled={maxComputeAccess === 'standard' || maxComputeAccess === 'advanced'}
                                            onClick={() => {
                                              if (maxComputeAccess === 'standard' || maxComputeAccess === 'advanced') {
                                                toast.error('Upgrade to Pro tier to unlock Heavy Compute models.');
                                                return;
                                              }
                                              setResearchEffort('deep');
                                              setShowEffortMenu(false);
                                            }}
                                            className={`w-full text-left px-4 py-2 transition-colors flex flex-col border-t border-slate-100 ${(maxComputeAccess === 'standard' || maxComputeAccess === 'advanced') ? 'opacity-50 cursor-not-allowed' : 'hover:bg-slate-50'}`}
                                          >
                                            <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                              {(maxComputeAccess === 'standard' || maxComputeAccess === 'advanced') ? <Lock size={10} className="text-slate-400" /> : <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>}
                                              Deep 🧠
                                            </span>
                                            <span className="text-[10px] text-slate-500 mt-0.5">200 Zaps · Maximum reasoning (up to 20 papers)</span>
                                          </button>
                                        </motion.div>
                                      )}
                                    </AnimatePresence>
                                  </div>

                                  {/* Hidden File Input for PDF Upload */}
                                  <input
                                    id="pdf-file-input"
                                    type="file"
                                    accept=".pdf"
                                    onChange={handlePdfFileUpload}
                                    className="hidden"
                                  />

                                  {/* Voice Recognition (Mic) Button */}
                                  <button
                                    type="button"
                                    onClick={toggleVoiceRecognition}
                                    className={`w-8 h-8 rounded-full flex items-center justify-center transition-all border ${isListening ? 'text-red-500 border-red-200 bg-red-50 animate-pulse shadow-sm shadow-red-500/20' : 'text-slate-500 border-slate-200/60 hover:text-slate-800 hover:bg-slate-100'}`}
                                    title="Voice Dictation"
                                  >
                                    <Mic size={16} />
                                  </button>

                                  {/* Primary Submit & Professor 1-Click Fast-Track */}
                                  <div data-tour="agent-submit-controls" className="flex flex-wrap items-center gap-2">
                                    {activeWorkflow === 'research' ? (
                                      <>
                                        <button
                                          type="submit"
                                          disabled={!query.trim() || isCoaching}
                                          className="px-3.5 py-2 bg-[#315CFF] hover:bg-[#2547d0] disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-all cursor-pointer shadow-xs flex items-center gap-1.5"
                                          title="Brainstorm and narrow your research angle for 0 Zaps"
                                        >
                                          <Sparkles size={13} />
                                          <span>Ask Mentor (Free)</span>
                                        </button>
                                        <button
                                          type="button"
                                          disabled={!query.trim() || isAnalyzing}
                                          onClick={() => handleFastTrackAnalyze(query)}
                                          className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-all cursor-pointer shadow-xs flex items-center gap-1.5"
                                          title="Skip coaching — search papers & generate Evidence Review immediately"
                                        >
                                          <Zap size={13} />
                                          <span>Search &amp; Analyze Now · {researchEffort === 'standard' ? '50' : researchEffort === 'advanced' ? '100' : '200'} Zaps</span>
                                        </button>
                                      </>
                                    ) : (
                                      <button
                                        type="submit"
                                        className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition-all cursor-pointer shadow flex items-center gap-1.5"
                                      >
                                        <Search size={14} />
                                        <span>Analyze ({researchEffort === 'standard' ? '50' : researchEffort === 'advanced' ? '100' : '200'} Zaps)</span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* PDF Upload Progress Overlay Bar */}
                          {uploadingPdf && (
                            <div className="w-full mt-3 p-3 bg-cyan-950/90 text-cyan-200 border border-cyan-800/80 rounded-xl shadow-lg flex flex-col gap-1.5">
                              <div className="flex items-center justify-between text-xs font-bold">
                                <span className="flex items-center gap-2">
                                  <Loader2 size={14} className="animate-spin text-cyan-400" />
                                  Parsing & Vectorizing PDF Chunks...
                                </span>
                                <span>{uploadProgress}%</span>
                              </div>
                              <div className="w-full h-1.5 bg-cyan-900/50 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-cyan-400 transition-all duration-300 rounded-full"
                                  style={{ width: `${uploadProgress}%` }}
                                />
                              </div>
                            </div>
                          )}

                          {/* Attached PDFs Context Bar */}

                          {attachedFiles.length > 0 && (
                            <div className="w-full mt-3 py-2 px-3.5 bg-white text-[#171717] border border-[#E5E5DF] rounded-[12px] flex flex-wrap items-center justify-between gap-2 shadow-sm">
                              <div className="flex items-center gap-2">
                                <FileText size={14} className="text-cyan-400 shrink-0" />
                                <span className="text-xs font-bold text-[#171717]">
                                  {attachedFiles.length} PDF{attachedFiles.length > 1 ? 's' : ''} Vectorized in RAG Memory
                                </span>
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {attachedFiles.map((att, idx) => (
                                  <div key={att.id || att.name || `att-${idx}`} className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#F3F3EF] border border-[#E5E5DF] rounded-[8px] text-[10px] text-indigo-600 font-medium">
                                    <span className="font-bold truncate max-w-[130px]">{att.name}</span>
                                    <span className="text-[9px] text-slate-400">({att.pages || 1}p)</span>
                                    {att.isScanned && (
                                      <span
                                        className="px-1.5 py-0.5 bg-amber-100 text-amber-800 border border-amber-300 rounded text-[9px] font-bold"
                                        title={att.warning || 'Scanned image PDF — no embedded text layer.'}
                                      >
                                        Scanned (No Text)
                                      </span>
                                    )}
                                    {att.id && (
                                      <button
                                        type="button"
                                        onClick={() => openResearchGallery(att.id, att.name)}
                                        className="px-1.5 py-0.5 bg-cyan-950 hover:bg-cyan-900 text-cyan-300 border border-cyan-800 rounded text-[9px] font-bold transition-all flex items-center gap-1 cursor-pointer"
                                        title="Open Visual Research Gallery"
                                      >
                                        <ImageIcon size={10} /> Gallery
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => setAttachedFiles(prev => prev.filter(f => f.name !== att.name))}
                                      className="text-slate-400 hover:text-red-400 p-0.5 rounded cursor-pointer"
                                    >
                                      <X size={10} />
                                    </button>
                                  </div>
                                ))}
                              </div>

                            </div>
                          )}

                          {/* Phase 12 Research Gallery Lightbox Modal */}
                          <AnimatePresence>
                            {galleryOpen && (
                              <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4"
                              >
                                <motion.div
                                  initial={{ opacity: 0 }}
                                  animate={{ opacity: 1 }}
                                  exit={{ opacity: 0 }}
                                  className="bg-white border border-[#E5E5DF] rounded-[12px] w-full 2xl:px-12 w-full p-6 space-y-6 shadow-md text-[#171717] max-h-[85vh] flex flex-col"
                                >
                                  <div className="flex items-center justify-between border-b border-[#E5E5DF] pb-4">
                                    <div className="flex items-center gap-2">
                                      <ImageIcon className="text-cyan-400" size={20} />
                                      <h3 className="text-sm font-black uppercase tracking-wider text-[#171717]">Research Gallery — {activeGalleryTitle}</h3>
                                    </div>
                                    <button
                                      onClick={() => setGalleryOpen(false)}
                                      className="p-1.5 text-slate-700 hover:text-[#171717] rounded-lg hover:bg-[#F3F3EF] transition-all"
                                    >
                                      <X size={18} />
                                    </button>
                                  </div>

                                  <div className="flex-1 overflow-y-auto space-y-6 pr-2 custom-scrollbar">
                                    {galleryFigures.length === 0 ? (
                                      <p className="text-xs text-slate-400 italic">No visual figures extracted for this document.</p>
                                    ) : (
                                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {galleryFigures.map((fig, i) => (
                                          <div key={fig.id || fig.title || `fig-${i}`} className="bg-[#F3F3EF]/60 border border-[#E5E5DF] rounded-[12px] p-4 space-y-3 overflow-hidden">
                                            {fig.image_url ? (
                                              <img
                                                src={fig.image_url}
                                                alt={fig.title}
                                                className="w-full h-44 object-cover rounded-[8px] border border-[#E5E5DF] bg-[#F3F3EF]"
                                              />
                                            ) : (
                                              <div className="w-full h-44 rounded-[8px] border border-dashed border-[#E5E5DF] bg-[#F3F3EF] flex flex-col items-center justify-center text-center p-4">
                                                <ImageIcon size={28} className="text-slate-400 mb-2" />
                                                <span className="text-xs font-bold text-slate-500">Visual data for this figure could not be extracted</span>
                                              </div>
                                            )}
                                            <div>
                                              <span className="text-xs font-bold text-cyan-400 block">{fig.title}</span>
                                              <span className="text-[10px] text-slate-400 block mt-1 leading-relaxed">{fig.caption}</span>
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                </motion.div>
                              </motion.div>
                            )}
                          </AnimatePresence>


                          {/* Context Bar below Search input */}
                          {activeWorkflow !== 'research' && activePapers.length > 0 && (
                            <div className="w-full mt-3 py-2.5 px-4 bg-white border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-3 shadow-sm">
                              <div className="flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                                <span className="text-xs font-bold text-slate-700">
                                  Using {activePapers.length} papers as context
                                </span>
                              </div>

                              {/* Active paper titles tag list */}
                              <div className="flex flex-wrap gap-1.5">
                                {activePapers.map((p, idx) => (
                                  <div key={p.pmid || p.id || p.doi || `active-p-${idx}`} className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-100 rounded text-[10px] text-slate-600 max-w-[120px]">
                                    <span className="truncate">{p.title}</span>
                                    <button
                                      type="button"
                                      onClick={() => handleRemovePaper(p.pmid || p.id || idx)}
                                      className="text-slate-400 hover:text-red-500 p-0.5 rounded cursor-pointer transition-colors"
                                    >
                                      <X size={10} />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                        </form>
                      )}
                    </>
                  )}

                  {/* ─── Universal Academic Helpers Strip (Pre-chat, zero medical bias) ─── */}
                  {!isRefining && (
                    <div data-tour="agent-helpers" className="w-full max-w-4xl flex flex-wrap items-center justify-center gap-2 mt-4">
                      <button
                        type="button"
                        onClick={() => setIsStatsModalOpen(true)}
                        className="px-3.5 py-2 bg-indigo-50/80 hover:bg-indigo-100 border border-indigo-200/80 text-indigo-700 rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer flex items-center gap-1.5"
                      >
                        <Calculator size={14} className="text-indigo-600" />
                        <span>Methodology Advisor</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setActiveWorkflow('research');
                          setQuery('Help me identify open research gaps and publishable thesis angles in: ');
                          toast.info('Research Gap prompt loaded — add your topic and click Ask Mentor (Free).');
                        }}
                        className="px-3.5 py-2 bg-blue-50/80 hover:bg-blue-100 border border-blue-200/80 text-[#315CFF] rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer flex items-center gap-1.5"
                      >
                        <Sparkles size={14} className="text-[#315CFF]" />
                        <span>Research Gap Finder</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setActiveWorkflow('research');
                          setQuery('Help me build a structured literature review and thesis outline for: ');
                          toast.info('Thesis Outline prompt loaded — add your topic and click Ask Mentor (Free).');
                        }}
                        className="px-3.5 py-2 bg-amber-50/80 hover:bg-amber-100 border border-amber-200/80 text-amber-800 rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer flex items-center gap-1.5"
                      >
                        <BookOpen size={14} className="text-amber-700" />
                        <span>Thesis Outline Helper</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsDisclosureModalOpen(true)}
                        className="px-3.5 py-2 bg-emerald-50/80 hover:bg-emerald-100 border border-emerald-200/80 text-emerald-700 rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer flex items-center gap-1.5"
                      >
                        <ShieldCheck size={14} className="text-emerald-600" />
                        <span>AI Ethics Disclosure</span>
                      </button>
                    </div>
                  )}

                  {/* ─── Field-Aware Pre-Fill Cards (visible only pre-chat, 0 credits spent on click) ─── */}
                  {!isRefining && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ delay: 0.15 }}
                      className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-3 gap-3 mt-4"
                    >
                      {/* Card 1: Resume */}
                      {latestHistorySession ? (
                        <button
                          onClick={() => {
                            setSessionId(latestHistorySession.id);
                            setAttachedFiles([]);
                            setActiveAttachment(null);
                            loadAttachmentsForSession(latestHistorySession.id);
                            setActivePapers(latestHistorySession.papers || []);
                            setMessages(latestHistorySession.chat_history || []);
                            setChatInitiated(true);
                            setActiveWorkflow(latestHistorySession.workflow || 'research');
                            setShowRightPane(true);
                          }}
                          className="group bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-4 text-left shadow-sm hover:shadow transition-all cursor-pointer flex flex-col gap-2"
                        >
                          <span className="text-[10px] font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full w-fit">🕒 Resume Session</span>
                          <span className="text-xs font-bold text-slate-800 group-hover:text-slate-900 line-clamp-2 leading-snug">
                            {latestHistorySession.title || 'Untitled Session'}
                          </span>
                          <span className="text-[10px] text-slate-400 font-medium">
                            {latestHistorySession.updated_at
                              ? new Date(latestHistorySession.updated_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
                              : 'Recent session'}
                          </span>
                        </button>
                      ) : (
                        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col gap-2 shadow-sm opacity-75">
                          <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full w-fit">🕒 Resume Session</span>
                          <span className="text-xs font-medium text-slate-500 leading-snug">No recent sessions yet</span>
                          <span className="text-[10px] text-slate-400 font-medium">Start with Ask Mentor (Free) or upload a PDF</span>
                        </div>
                      )}

                      {/* Card 2 & 3: Discipline-Aware Pre-fill Starters (No silent credit spend) */}
                      {getFieldAwareStarters(profile?.academic_field).map((starter, sIdx) => (
                        <button
                          key={`starter-${sIdx}`}
                          type="button"
                          onClick={() => {
                            setActiveWorkflow('research');
                            setQuery(starter.prompt);
                            toast.info('Starter idea loaded — click Ask Mentor (Free) or Search & Analyze Now.');
                          }}
                          className="group bg-white border border-slate-200 hover:border-blue-300 rounded-xl p-4 text-left shadow-sm hover:shadow transition-all cursor-pointer flex flex-col gap-2"
                        >
                          <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full w-fit">💡 Starter Example · Free to edit</span>
                          <span className="text-xs font-bold text-slate-800 group-hover:text-slate-900 line-clamp-2 leading-snug">
                            {starter.prompt}
                          </span>
                          <span className="text-[10px] text-slate-400 font-medium">{starter.tag}</span>
                        </button>
                      ))}
                    </motion.div>
                  )}

                </motion.div>
              )}

              {/* 2. SPLIT-VIEW RESULT VIEW */}
              {chatInitiated && (
                <motion.div
                  key="split-view"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex-1 flex flex-col lg:flex-row gap-4 lg:gap-0 overflow-y-auto lg:overflow-hidden h-full w-full px-4 lg:px-0 pb-4 lg:pb-0"
                >

                  {/* Left Pane: Conversation */}
                  <div className={`flex flex-col relative overflow-hidden h-[80dvh] lg:h-full bg-slate-50/50 transition-all duration-300 rounded-2xl lg:rounded-none shrink-0 lg:shrink ${showRightPane && !isMobile ? 'lg:w-[60%] lg:flex-none' : 'w-full lg:flex-1'}`}>
                    {/* Conversation Header (Sleek Single Horizontal Row on Mobile) */}
                    <div data-tour="agent-chat-header" className="px-3 sm:px-6 py-2.5 bg-white border-b border-slate-200/80 flex items-center justify-between gap-2 shrink-0 relative z-50">
                      {/* Left: Active Workflow Badge */}
                      <div className="bg-slate-50 border border-slate-200/80 text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-slate-700 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl select-none flex items-center gap-1.5 shadow-2xs">
                        {activeWorkflow === 'research' && <><span>✨</span> <span className="hidden xs:inline">Research Agent</span><span className="xs:hidden">Agent</span></>}
                        {activeWorkflow === 'quick' && <><span>⚡</span> <span className="hidden xs:inline">Quick Lit Review</span><span className="xs:hidden">Quick</span></>}
                        {activeWorkflow === 'report' && <><span>📄</span> <span className="hidden xs:inline">Research Report</span><span className="xs:hidden">Report</span></>}
                        {activeWorkflow === 'systematic' && <><span>📋</span> <span className="hidden xs:inline">Systematic Review</span><span className="xs:hidden">Systematic</span></>}
                        {activeWorkflow === 'chat' && <><span>💬</span> <span className="hidden xs:inline">Chat with PDFs</span><span className="xs:hidden">PDFs</span></>}
                      </div>

                      {/* Right: Actions Row */}
                      <div className="flex items-center gap-1.5 sm:gap-2 relative z-50">
                        {/* Methodology Advisor Launcher */}
                        <button
                          onClick={() => setIsStatsModalOpen(true)}
                          title="Research Design & Statistical Methodology Advisor"
                          className="p-2 sm:px-3 sm:py-2 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all shadow-2xs cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap min-h-[38px]"
                        >
                          <Calculator size={15} className="text-indigo-600" />
                          <span className="hidden xl:inline">Methodology</span>
                        </button>

                        {/* AI Disclosure Launcher */}
                        <button
                          onClick={() => setIsDisclosureModalOpen(true)}
                          title="Generate Publication-Ready AI Ethics & Disclosure Statement (Nature, Elsevier, ICMJE)"
                          className="p-2 sm:px-3 sm:py-2 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all shadow-2xs cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap min-h-[38px]"
                        >
                          <ShieldCheck size={15} className="text-emerald-600" />
                          <span className="hidden xl:inline">AI Disclosure</span>
                        </button>

                        {/* Share Button */}
                        {messages.length > 0 && (
                          <button
                            onClick={async () => {
                              const cleanShareTitle = deriveCleanShareTitle({
                                messages,
                                activePapers,
                                query,
                              });
                              if (!user) {
                                toast.error('Please sign in to create a shareable link.');
                                return;
                              }
                              try {
                                const nowIso = new Date().toISOString();
                                if (!sessionId) {
                                  const sessionPayload = {
                                    user_id: user.id,
                                    title: cleanShareTitle,
                                    papers: activePapers,
                                    chat_history: messages,
                                    workflow: activeWorkflow,
                                    created_at: nowIso,
                                    updated_at: nowIso,
                                  };
                                  const { data: inserted, error: insErr } = await supabase
                                    .from('audit_history')
                                    .insert(sessionPayload)
                                    .select()
                                    .single();
                                  if (insErr || !inserted?.id) {
                                    throw new Error(insErr?.message || 'Could not save session before sharing.');
                                  }
                                  setSessionId(inserted.id);
                                } else {
                                  await supabase
                                    .from('audit_history')
                                    .update({
                                      title: cleanShareTitle,
                                      papers: activePapers,
                                      chat_history: messages,
                                      workflow: activeWorkflow,
                                      updated_at: nowIso,
                                    })
                                    .eq('id', sessionId)
                                    .eq('user_id', user.id);
                                }
                                setShowShareModal(true);
                              } catch (e) {
                                console.error('Pre-share save error:', e);
                                toast.error('Could not save this session before sharing. Please try again.');
                              }
                            }}
                            title="Share Research & Collaborate"
                            className="p-2 sm:px-3.5 sm:py-2 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all shadow-2xs cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap min-h-[38px] min-w-[38px]"
                          >
                            <Share2 size={16} className="text-indigo-600" />
                            <span className="hidden md:inline">Share</span>
                          </button>
                        )}

                        {/* Export Report Dropdown */}
                        {messages.length > 0 && (
                          <div data-tour="agent-export-btn" className="relative z-50">
                            <button
                              onClick={() => setShowExportMenu(!showExportMenu)}
                              disabled={isExporting}
                              title="Export Report (PDF / Word)"
                              className="p-2 sm:px-3.5 sm:py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all shadow-2xs cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-50 min-h-[38px] min-w-[38px]"
                            >
                              {isExporting ? (
                                <>
                                  <Loader2 size={16} className="animate-spin text-slate-500" />
                                  <span className="hidden md:inline">Generating...</span>
                                </>
                              ) : (
                                <>
                                  <Download size={16} className="text-slate-600" />
                                  <span className="hidden md:inline">Export Report</span>
                                </>
                              )}
                            </button>

                            {showExportMenu && (
                              <>
                                {/* Click Outside Backdrop */}
                                <div 
                                  className="fixed inset-0 z-40" 
                                  onClick={() => setShowExportMenu(false)} 
                                />
                                <div className="absolute right-0 top-full mt-2 w-72 bg-white border border-slate-200/90 rounded-2xl shadow-2xl p-2 z-50 animate-fadeIn space-y-1">
                                  <div className="px-3 py-1.5 border-b border-slate-100 mb-1">
                                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Academic & Data Exports</span>
                                  </div>

                                  <button
                                    onClick={() => {
                                      setShowExportMenu(false);
                                      const csvData = generateExcelCSV(activePapers);
                                      downloadFile(csvData, `ScholarHub_Papers_${Date.now()}.csv`, 'text/csv;charset=utf-8;');
                                      toast.success('Excel CSV downloaded with full paper metadata!');
                                    }}
                                    className="w-full text-left px-3 py-2 text-xs font-bold text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 rounded-lg flex items-center justify-between transition-colors cursor-pointer"
                                    title="Export all papers and tables into Excel CSV"
                                  >
                                    <span className="flex items-center gap-2">📊 <span>Excel Spreadsheet (.csv)</span></span>
                                    <span className="text-[10px] font-extrabold bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">Excel</span>
                                  </button>

                                  <button
                                    onClick={() => {
                                      setShowExportMenu(false);
                                      const bibData = generateBibTeX(activePapers);
                                      downloadFile(bibData, `ScholarHub_Bibliography_${Date.now()}.bib`, 'application/x-bibtex;charset=utf-8;');
                                      toast.success('BibTeX Bibliography downloaded!');
                                    }}
                                    className="w-full text-left px-3 py-2 text-xs font-bold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 rounded-lg flex items-center justify-between transition-colors cursor-pointer"
                                    title="Export BibTeX for LaTeX, Zotero, & EndNote"
                                  >
                                    <span className="flex items-center gap-2">📚 <span>BibTeX Bibliography (.bib)</span></span>
                                    <span className="text-[10px] font-extrabold bg-indigo-100 text-indigo-800 px-1.5 py-0.5 rounded">BibTeX</span>
                                  </button>

                                  <button
                                    onClick={() => {
                                      setShowExportMenu(false);
                                      const risData = generateRIS(activePapers);
                                      downloadFile(risData, `ScholarHub_Citations_${Date.now()}.ris`, 'application/x-research-info-systems;charset=utf-8;');
                                      toast.success('RIS Citations downloaded!');
                                    }}
                                    className="w-full text-left px-3 py-2 text-xs font-bold text-slate-700 hover:bg-purple-50 hover:text-purple-700 rounded-lg flex items-center justify-between transition-colors cursor-pointer"
                                    title="Export RIS for Reference Managers"
                                  >
                                    <span className="flex items-center gap-2">🔖 <span>RIS Citation File (.ris)</span></span>
                                    <span className="text-[10px] font-extrabold bg-purple-100 text-purple-800 px-1.5 py-0.5 rounded">RIS</span>
                                  </button>

                                  <button
                                    onClick={() => {
                                      setShowExportMenu(false);
                                      const apaData = generateAPABibliographyText(activePapers);
                                      downloadFile(apaData, `ScholarHub_APA_Bibliography_${Date.now()}.txt`, 'text/plain;charset=utf-8;');
                                      toast.success('APA 7th Bibliography downloaded!');
                                    }}
                                    className="w-full text-left px-3 py-2 text-xs font-bold text-slate-700 hover:bg-cyan-50 hover:text-cyan-700 rounded-lg flex items-center justify-between transition-colors cursor-pointer"
                                    title="Export formatted APA 7th Bibliography"
                                  >
                                    <span className="flex items-center gap-2">📖 <span>APA Bibliography (.txt)</span></span>
                                    <span className="text-[10px] font-extrabold bg-cyan-100 text-cyan-800 px-1.5 py-0.5 rounded">APA</span>
                                  </button>

                                  <button
                                    onClick={() => {
                                      setShowExportMenu(false);
                                      const jsonData = generateStructuredJSON(activePapers, messages[messages.length - 1]?.content || '');
                                      downloadFile(jsonData, `ScholarHub_Payload_${Date.now()}.json`, 'application/json;charset=utf-8;');
                                      toast.success('Structured JSON downloaded!');
                                    }}
                                    className="w-full text-left px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 hover:text-slate-900 rounded-lg flex items-center justify-between transition-colors cursor-pointer"
                                    title="Export raw structured JSON data payload"
                                  >
                                    <span className="flex items-center gap-2">💾 <span>Structured JSON (.json)</span></span>
                                    <span className="text-[10px] font-extrabold bg-slate-200 text-slate-800 px-1.5 py-0.5 rounded">JSON</span>
                                  </button>

                                  <div className="px-3 py-1.5 border-t border-b border-slate-100 my-1">
                                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Document Formats</span>
                                  </div>

                                  <button
                                    onClick={() => {
                                      setShowExportMenu(false);
                                      generateManuscript('pdf');
                                    }}
                                    className="w-full text-left px-3 py-2 text-xs font-bold text-slate-700 hover:bg-red-50 hover:text-red-700 rounded-lg flex items-center justify-between transition-colors cursor-pointer"
                                    title="Download as PDF document"
                                  >
                                    <span className="flex items-center gap-2">📄 <span>PDF Manuscript (.pdf)</span></span>
                                    <span className="text-[10px] font-extrabold bg-red-100 text-red-800 px-1.5 py-0.5 rounded">PDF</span>
                                  </button>
                                  <button
                                    onClick={() => {
                                      setShowExportMenu(false);
                                      generateManuscript('word');
                                    }}
                                    className="w-full text-left px-3 py-2 text-xs font-bold text-slate-700 hover:bg-blue-50 hover:text-blue-700 rounded-lg flex items-center justify-between transition-colors cursor-pointer"
                                    title="Download as Word (.docx) document"
                                  >
                                    <span className="flex items-center gap-2">📝 <span>Word Document (.docx)</span></span>
                                    <span className="text-[10px] font-extrabold bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded">Word</span>
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        )}

                        {/* New Chat Button */}
                        <button
                          onClick={() => {
                            setSessionId(null);
                            setMessages([]);
                            setChatInitiated(false);
                            setActivePapers([]);
                            setAttachedFiles([]);
                            setActiveAttachment(null);
                            setMentorStage('idle');
                            setMentorTurns(0);
                            setShortlistPapers([]);
                            setShortlistQuery('');
                            setShortlistRetractions({});
                            setLiveProgressStep(null);
                            sessionStorage.removeItem('auditor_sessionId');
                            sessionStorage.removeItem('auditor_messages');
                            sessionStorage.removeItem('auditor_activePapers');
                            sessionStorage.removeItem('auditor_chatInitiated');
                            toast.success('Started a new Research Agent session.');
                          }}
                          title="Start New Research Session"
                          className="p-2 sm:px-3.5 sm:py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all shadow-xs cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap min-h-[38px] min-w-[38px]"
                        >
                          <Plus size={16} />
                          <span className="hidden md:inline">New Chat</span>
                        </button>
                      </div>
                    </div>

                    <div 
                      id="auditor-chat-lane" 
                      onScroll={handleChatLaneScroll}
                      onWheel={handleChatLaneWheel}
                      onTouchMove={handleChatLaneTouchMove}
                      className="flex-1 overflow-y-auto overflow-x-hidden p-4 md:p-6 flex flex-col gap-6 custom-scrollbar relative min-w-0 max-w-full"
                    >
                      {messages.map((msg, index) => {
                        const originalIndex = index;
                        const msgKey = msg.id || `msg-${msg.timestamp || ''}-${originalIndex}-${msg.role}`;

                        // Render Stage 1 & 2 Free Research Mentor Coaching / Conversational Bubble (0 Zaps)
                        if (msg.isMentorCoach) {
                          const meta = msg.mentorMeta || {};
                          const angles = meta.suggested_angles || [];
                          const isConversationIntent = meta.intent === 'conversation';
                          const isSearchCommandIntent = meta.intent === 'search_command';
                          const activeSearchQ = shortlistQuery || meta.suggested_query || '';
                          const isLatestCoach = index === messages.length - 1;
                          return (
                            <div key={msgKey} className="w-full 2xl:px-12 mx-auto flex flex-col gap-2">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-extrabold text-[#315CFF] uppercase tracking-widest flex items-center gap-1.5">
                                  <Sparkles size={13} /> Research Mentor
                                </span>
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  {isSearchCommandIntent
                                    ? 'Free Paper Search · 0 Zaps'
                                    : isConversationIntent
                                      ? 'Free Mentor Chat · 0 Zaps'
                                      : `Free Coaching · Turn ${meta.turns_used ?? mentorTurns}/3 · 0 Zaps`}
                                </span>
                              </div>
                              <div className="p-4 sm:p-5 bg-white border border-blue-200/80 rounded-2xl rounded-tl-none shadow-xs space-y-4">
                                <p className="text-sm text-slate-800 leading-relaxed font-medium">{msg.content}</p>

                                {!isConversationIntent && !isSearchCommandIntent && angles.length > 0 && (
                                  <div className="space-y-2">
                                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                                      Focused Publishable Angles — Click any angle to inspect real papers (0 Zaps)
                                    </span>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                      {angles.map((ang, aIdx) => {
                                        const selectedAngle = activeSearchQ === ang.search_query;
                                        return (
                                          <button
                                            key={`angle-${aIdx}`}
                                            type="button"
                                            disabled={isFetchingShortlist}
                                            onClick={() => handleFetchShortlist(ang.search_query, mentorYearRange)}
                                            className={`p-3 rounded-xl border text-left transition-all cursor-pointer space-y-1 disabled:opacity-60 ${
                                              selectedAngle
                                                ? 'bg-blue-50 border-[#315CFF] ring-1 ring-[#315CFF]'
                                                : 'bg-slate-50/70 border-slate-200 hover:border-blue-300 hover:bg-blue-50/40'
                                            }`}
                                          >
                                            <span className="text-xs font-extrabold text-slate-900 block leading-snug">{ang.title}</span>
                                            {ang.gap_note && (
                                              <span className="text-[11px] text-slate-500 block leading-snug">{ang.gap_note}</span>
                                            )}
                                            <span className="text-[10px] font-bold text-[#315CFF] block pt-0.5">
                                              Search &amp; Shortlist Papers (Free) →
                                            </span>
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}

                                {/* Explicit Synthesis CTA only during conversational follow-up over existing sources (never when pivoting topics or commanding a new search) */}
                                {isLatestCoach && isConversationIntent && activePapers.length > 0 && mentorStage !== 'shortlist' && !isAnalyzing && !isFetchingShortlist && (
                                  <div className="flex flex-wrap items-center gap-2 pt-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setMentorStage('synthesizing');
                                        executeAudit(msg.userQuestion || shortlistQuery || 'Synthesize loaded papers', activePapers, 'research', true);
                                      }}
                                      className="px-3.5 py-2 bg-[#315CFF] hover:bg-[#2547d0] text-white rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5"
                                    >
                                      <Sparkles size={13} />
                                      <span>Analyze Loaded Papers ({activePapers.length}) · {researchEffort === 'standard' ? '50' : researchEffort === 'advanced' ? '100' : '200'} Zaps</span>
                                    </button>
                                  </div>
                                )}

                                {/* Stage 2 Permission Checkpoint (ONLY shown for research_topic refinement, never on complaints or search_command) */}
                                {isLatestCoach && !isConversationIntent && !isSearchCommandIntent && (meta.ready_to_search || activeSearchQ) && mentorStage === 'coaching' && !isAnalyzing && (
                                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="text-[11px] font-extrabold text-slate-700 uppercase tracking-wider">
                                        Permission Checkpoint — Ready to Search Peer-Reviewed Papers?
                                      </span>
                                      <div className="flex items-center gap-1">
                                        {['2021-2026', '2018-2026', 'all'].map((yr) => (
                                          <button
                                            key={yr}
                                            type="button"
                                            onClick={() => setMentorYearRange(yr)}
                                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-colors cursor-pointer ${
                                              mentorYearRange === yr
                                                ? 'bg-slate-900 text-white'
                                                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                                            }`}
                                          >
                                            {yr === 'all' ? 'All Years' : yr}
                                          </button>
                                        ))}
                                      </div>
                                    </div>

                                    <input
                                      type="text"
                                      value={activeSearchQ}
                                      onChange={(e) => setShortlistQuery(e.target.value)}
                                      placeholder="Refine search keywords before pulling papers..."
                                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-[#315CFF]"
                                    />

                                    <div className="flex flex-wrap items-center gap-2">
                                      <button
                                        type="button"
                                        disabled={isFetchingShortlist || !activeSearchQ.trim()}
                                        onClick={() => handleFetchShortlist(activeSearchQ, mentorYearRange)}
                                        className="px-4 py-2 bg-[#315CFF] hover:bg-[#2547d0] disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5"
                                      >
                                        {isFetchingShortlist ? <Loader2 size={13} className="animate-spin" /> : <Search size={13} />}
                                        <span>Yes, Search Papers (Free)</span>
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isAnalyzing || !activeSearchQ.trim()}
                                        onClick={() => handleFastTrackAnalyze(activeSearchQ)}
                                        className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5"
                                      >
                                        <Zap size={13} />
                                        <span>Search &amp; Analyze Now · {researchEffort === 'standard' ? '50' : researchEffort === 'advanced' ? '100' : '200'} Zaps</span>
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        }

                        return (
                          <AuditorChatMessage
                            key={msgKey}
                            msg={msg}
                            originalIndex={originalIndex}
                            isAnalyzing={isAnalyzing}
                            isEditing={editingMsgIndex === index}
                            onStartEdit={() => setEditingMsgIndex(index)}
                            onCancelEdit={() => setEditingMsgIndex(null)}
                            onSaveEdit={(newQuery) => {
                              setEditingMsgIndex(null);
                              isUserScrolledUpRef.current = false;
                              setShowScrollBottomBtn(false);
                              setMessages(prev => prev.slice(0, index));
                              handleQuerySubmit(null, newQuery);
                            }}
                            activePapers={activePapers}
                            onCitationClick={(citationNum) => {
                              const idx = parseInt(citationNum) - 1;
                              const paper = activePapers[idx];
                              if (paper) {
                                setSelectedDetailPaper(paper);
                                setShowRightPane(true);
                                setHighlightedSourceRow(idx);
                                setTimeout(() => {
                                  const element = document.getElementById(`source-row-${idx}`);
                                  if (element) {
                                    element.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                  }
                                }, 150);
                                setTimeout(() => {
                                  setHighlightedSourceRow(null);
                                }, 4000);
                              }
                            }}
                            onRelevanceClick={(entry) => {
                              if (entry.paper) {
                                setSelectedDetailPaper(entry.paper);
                                setShowRightPane(true);
                                if (entry.paperIdx >= 0) {
                                  setHighlightedSourceRow(entry.paperIdx);
                                  setTimeout(() => {
                                    const el = document.getElementById(`source-row-${entry.paperIdx}`);
                                    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                  }, 150);
                                  setTimeout(() => setHighlightedSourceRow(null), 4000);
                                }
                              }
                            }}
                            onRatingFeedback={(rating) => handleRatingFeedback(rating)}
                            onDownloadMarkdown={(content, filename) => {
                              downloadMarkdown(content, filename);
                              toast.success('Response downloaded as markdown.');
                            }}
                            onExportExcel={(content) => handleExportToExcel(content)}
                            showRightPane={showRightPane}
                            onToggleRightPane={() => setShowRightPane(prev => !prev)}
                            onOpenWritingStudio={(content) =>
                              navigate('/writing-studio', {
                                state: {
                                  draftText: content,
                                  activeSources: activePapers,
                                  autoRunCheck: true,
                                },
                              })
                            }
                            onShareToLab={(content) => {
                              const cleaned = String(content || '')
                                .split(/\r?\n/)
                                .filter((line) => !line.trim().toUpperCase().startsWith('RELEVANCE:::'))
                                .join('\n');
                              setLabSharePayload({
                                title: query || (messages.find((m) => m.role === 'user')?.content || 'Research Agent Report').slice(0, 100),
                                content: cleaned,
                              });
                            }}
                          />
                        );
                      })}

                      {/* Free Coaching or Shortlist Fetching Subtle Loader */}
                      {(isCoaching || isFetchingShortlist) && (
                        <div className="w-full 2xl:px-12 mx-auto">
                          <div className="p-4 bg-white border border-blue-200/80 rounded-2xl shadow-xs flex items-center gap-3 text-xs font-bold text-slate-700">
                            <Loader2 size={16} className="animate-spin text-[#315CFF] shrink-0" />
                            <span>
                              {isCoaching
                                ? 'Research Mentor is refining focused publishable angles (0 Zaps)...'
                                : 'Searching peer-reviewed databases & checking DOI integrity (0 Zaps)...'}
                            </span>
                          </div>
                        </div>
                      )}

                      {/* Stage 3: Collaborative Paper Shortlist Review Card */}
                      {mentorStage === 'shortlist' && !isAnalyzing && !isFetchingShortlist && (
                        <div className="w-full 2xl:px-12 mx-auto">
                          <div className="p-5 bg-white border border-indigo-200 rounded-2xl shadow-sm space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                              <div>
                                <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 block">
                                  Stage 3 · Collaborative Paper Shortlist (0 Zaps Spent)
                                </span>
                                <h3 className="text-sm font-extrabold text-slate-900">
                                  Review Selected Papers ({shortlistPapers.length})
                                </h3>
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => document.getElementById('shortlist-pdf-input')?.click()}
                                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-bold transition-colors cursor-pointer flex items-center gap-1"
                                >
                                  <Paperclip size={12} /> + Attach PDF
                                </button>
                                <input
                                  id="shortlist-pdf-input"
                                  type="file"
                                  accept=".pdf"
                                  onChange={handlePdfFileUpload}
                                  className="hidden"
                                />
                                <button
                                  type="button"
                                  onClick={() => setShowLibraryModal(true)}
                                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-bold transition-colors cursor-pointer flex items-center gap-1"
                                >
                                  <Folder size={12} /> + Saved Papers
                                </button>
                              </div>
                            </div>

                            <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                              {shortlistPapers.map((p, idx) => {
                                const pKey = p.pmid || p.id || idx;
                                const doiVal = (p.doi || p.full_metadata?.doi || '').trim();
                                const ret = doiVal ? shortlistRetractions[doiVal] : null;
                                return (
                                  <div
                                    key={pKey}
                                    className="p-3 rounded-xl bg-slate-50/80 border border-slate-200/80 flex items-start justify-between gap-3"
                                  >
                                    <div className="min-w-0 flex-1 space-y-1">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="text-[10px] font-black text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded">
                                          [{idx + 1}]
                                        </span>
                                        {p.year && (
                                          <span className="text-[10px] font-bold text-slate-500">{p.year}</span>
                                        )}
                                        {p.journal_quartile && (
                                          <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-100">
                                            {p.journal_quartile}
                                          </span>
                                        )}
                                        {ret?.is_retracted && (
                                          <span className="inline-flex items-center gap-1 text-[10px] font-black text-red-700 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded">
                                            <AlertTriangle size={10} /> Retracted / Concern
                                          </span>
                                        )}
                                      </div>
                                      <p className="text-xs font-bold text-slate-800 leading-snug line-clamp-2">{p.title}</p>
                                      <p className="text-[10px] text-slate-500 truncate">{p.journal || 'Peer-Reviewed / Uploaded Source'}</p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveShortlistPaper(pKey)}
                                      title="Remove irrelevant paper"
                                      className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer shrink-0"
                                    >
                                      <X size={14} />
                                    </button>
                                  </div>
                                );
                              })}
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                              <span className="text-[11px] text-slate-500 font-medium">
                                Remove off-topic papers or add PDFs before generating synthesis.
                              </span>
                              <button
                                type="button"
                                onClick={handleGenerateFromShortlist}
                                className="px-5 py-2.5 bg-[#315CFF] hover:bg-[#2547d0] text-white rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all cursor-pointer shadow-sm flex items-center gap-2"
                              >
                                <Sparkles size={14} />
                                <span>
                                  Generate Evidence Review · {researchEffort === 'standard' ? '50' : researchEffort === 'advanced' ? '100' : '200'} Zaps
                                </span>
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {isAnalyzing && (
                        <div className="w-full 2xl:px-12 mx-auto flex flex-col gap-2">
                          <div className="flex flex-col gap-1.5 items-start w-full">
                            <span className="text-xs font-bold text-slate-500 uppercase tracking-widest flex items-center gap-2">
                              Research Agent
                              {researchEffort === 'deep' && (
                                <span className="bg-slate-900/10 text-slate-700 px-1.5 py-0.5 rounded text-[10px] tracking-widest font-black flex items-center gap-1">
                                  Deep Tier · {(typeof thinkingTime === 'number' ? thinkingTime : 0).toFixed(0)}s
                                </span>
                              )}
                            </span>

                            {/* Reassuring 4-Step Real-Time Evidence Progress */}
                            <div className="p-4 sm:p-5 bg-white border border-slate-200 rounded-2xl rounded-tl-none max-w-[92%] w-full shadow-xs space-y-2.5">
                              {[
                                { id: 1, label: 'Reading full abstracts & passages from uploaded PDFs' },
                                { id: 2, label: 'Checking cited papers for retractions & metadata integrity' },
                                { id: 3, label: 'Building your Structured Evidence Comparison Table & Research Gaps' },
                                { id: 4, label: 'Verifying claims against source passages' },
                              ].map((st) => {
                                const currentStepNum = liveProgressStep?.step || 1;
                                const isDone = currentStepNum > st.id;
                                const isCurrent = currentStepNum === st.id;
                                return (
                                  <div key={st.id} className="flex items-center gap-3">
                                    {isDone ? (
                                      <CheckCircle size={15} className="text-emerald-600 shrink-0" />
                                    ) : isCurrent ? (
                                      <Loader2 size={15} className="animate-spin text-[#315CFF] shrink-0" />
                                    ) : (
                                      <span className="w-3.5 h-3.5 rounded-full border border-slate-300 bg-slate-50 shrink-0" />
                                    )}
                                    <span className={`text-xs sm:text-sm font-semibold ${isCurrent ? 'text-slate-900' : isDone ? 'text-emerald-700' : 'text-slate-400'}`}>
                                      {isCurrent && liveProgressStep?.message ? liveProgressStep.message : st.label}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      )}

                      {showDynamicSuggestions && (
                        <FollowUpSection 
                          suggestions={latestSuggestions} 
                          onSelect={(s) => handleQuerySubmit(null, s)} 
                        />
                      )}

                      <div ref={messagesEndRef} />

                      {/* Floating Jump to Latest Button when User is Scrolled Up */}
                      {showScrollBottomBtn && (
                        <button
                          type="button"
                          onClick={() => {
                            isUserScrolledUpRef.current = false;
                            setShowScrollBottomBtn(false);
                            scrollToBottom(true);
                          }}
                          className="sticky bottom-4 ml-auto mr-4 z-40 px-3.5 py-2 bg-white/95 hover:bg-white text-slate-700 hover:text-indigo-600 border border-slate-200/90 rounded-full shadow-lg hover:shadow-xl transition-all duration-200 cursor-pointer flex items-center gap-1.5 text-xs font-bold animate-fadeIn hover:scale-105 backdrop-blur-md"
                          title="Jump to latest message"
                        >
                          <ChevronDown size={14} className="text-indigo-600 animate-bounce" />
                          <span className="text-[11px] font-bold">Jump to latest</span>
                        </button>
                      )}
                    </div>

                    {/* Bottom Input Bar */}
                    <ChatInput 
                      onSubmit={(submittedQuery) => handleQuerySubmit(null, submittedQuery)}
                      activeWorkflow={activeWorkflow}
                      researchEffort={researchEffort}
                      setResearchEffort={setResearchEffort}
                      maxComputeAccess={maxComputeAccess}
                      onOpenLibraryModal={() => setShowLibraryModal(true)}
                      onPdfUpload={handlePdfUpload}
                      uploadingPdf={uploadingPdf}
                      uploadMeta={uploadMeta}
                      attachedFile={activeAttachment}
                      onRemoveAttachment={handleRemoveAttachment}
                      toggleVoiceRecognition={toggleVoiceRecognition}
                      isListening={isListening}
                      isAnalyzing={isAnalyzing}
                      onStopGeneration={handleStopGeneration}
                    />
                  </div>

                  {isMobile && showRightPane && (
                    <motion.div
                      key="backdrop"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      onClick={() => setShowRightPane(false)}
                      className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm z-[80]"
                    />
                  )}

                  {/* Right Pane: Sources list */}
                  <AnimatePresence>
                    {showRightPane && (
                      <motion.div
                        key="right-pane"
                        initial={isMobile ? { y: '100%' } : { opacity: 0 }}
                        animate={isMobile ? { y: 0 } : { opacity: 1 }}
                        exit={isMobile ? { y: '100%' } : { opacity: 0 }}
                        transition={{ type: 'spring', damping: 25, stiffness: 250 }}
                        className={isMobile
                          ? "fixed inset-x-0 bottom-0 z-[90] h-[85vh] bg-white rounded-t-3xl border-t border-slate-200 flex flex-col shadow-2xl overflow-hidden"
                          : "lg:w-[40%] lg:min-w-[400px] lg:flex-none bg-white border-l border-slate-200/80 flex flex-col h-full relative transition-all duration-350"
                        }
                      >
                        {selectedDetailPaper ? (
                          <div className="absolute inset-0 bg-white z-30 flex flex-col h-full animate-slideIn">
                            {/* Fixed Close Button for Detail Overlay */}
                            <button
                              onClick={() => setSelectedDetailPaper(null)}
                              className="absolute top-4 right-4 z-40 p-2.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-full transition-all cursor-pointer border border-slate-200/60 bg-white shadow-sm flex items-center justify-center"
                              title="Back to sources list"
                            >
                              <X size={18} />
                            </button>

                            <div className="p-4 pr-16 border-b border-slate-200 flex items-center justify-between shrink-0 bg-slate-50/50">
                              <span className="text-base font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-2">
                                Paper Details
                                {(selectedDetailPaper.verified_metadata || selectedDetailPaper.full_metadata?.verified_metadata || selectedDetailPaper.sources?.length > 1 || selectedDetailPaper.full_metadata?.sources?.length > 1) && (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-750 text-[9px] font-black uppercase tracking-wider shadow-sm normal-case animate-fadeIn">
                                    <CheckCircle size={10} className="text-indigo-500" />
                                    Verified
                                  </span>
                                )}
                              </span>
                            </div>

                            <div className="flex-1 overflow-y-auto p-5 space-y-5">
                              <div>
                                <h2 className="text-base font-bold text-slate-900 leading-snug">
                                  {selectedDetailPaper.title}
                                </h2>
                                {selectedDetailPaper.url && (
                                  <a
                                    href={selectedDetailPaper.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="text-xs font-bold text-slate-800 hover:underline mt-2 inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    Open Publisher Page <ExternalLink size={12} />
                                  </a>
                                )}
                              </div>

                              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200/50 text-xs font-semibold text-slate-600">
                                <div>
                                  <span className="text-slate-400 uppercase block text-[9px] tracking-wider mb-0.5 font-bold">Journal</span>
                                  <span className="text-slate-800 line-clamp-1 font-medium">{selectedDetailPaper.journal || 'Preprint'}</span>
                                </div>
                                <div>
                                  <span className="text-slate-400 uppercase block text-[9px] tracking-wider mb-0.5 font-bold">Citations</span>
                                  <span className="text-slate-805 font-medium">{selectedDetailPaper.citationCount ?? '—'}</span>
                                </div>
                                <div>
                                  <span className="text-slate-400 uppercase block text-[9px] tracking-wider mb-0.5 font-bold">Quartile</span>
                                  <span className="text-slate-800 font-medium">{selectedDetailPaper.journal_quartile || '—'}</span>
                                </div>
                                <div>
                                  <span className="text-slate-400 uppercase block text-[9px] tracking-wider mb-0.5 font-bold">Identifiers</span>
                                  <span className="text-slate-800 font-medium truncate block">
                                    {formatPaperIdentifier(selectedDetailPaper)}
                                  </span>
                                </div>
                              </div>

                              <div>
                                <span className="text-xs font-bold text-slate-450 uppercase tracking-widest block mb-2">Abstract</span>
                                <div className="text-sm text-slate-650 leading-relaxed font-normal whitespace-pre-line bg-slate-50/50 p-4 rounded-xl border border-slate-200/40">
                                  {selectedDetailPaper.abstract || 'No abstract available.'}
                                </div>
                              </div>

                              {/* Copy Citation */}
                              <button
                                onClick={() => copyCitation(selectedDetailPaper)}
                                className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 hover:text-slate-800 rounded-xl text-sm font-bold uppercase tracking-wider transition-all cursor-pointer"
                              >
                                <Copy size={16} />
                                Copy Citation
                              </button>

                              {/* Save to Library */}
                              <button
                                onClick={() => {
                                  if (!user) {
                                    toast.error("Please sign in to save papers to your library.");
                                    return;
                                  }
                                  setSelectedSaveAlbumId(null);
                                  setShowLibrarySaveModal(true);
                                }}
                                className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-sm font-bold uppercase tracking-wider transition-all cursor-pointer shadow-md mt-2"
                              >
                                <FolderPlus size={16} />
                                Save to Library
                              </button>
                            </div>
                          </div>
                        ) : null}

                        <div className="p-4 pr-16 border-b border-slate-200 bg-slate-50/50 flex items-center justify-between shrink-0 gap-2">
                          <span className="text-base font-extrabold uppercase tracking-wider text-slate-700 truncate">
                            Sources ({activePapers.length})
                          </span>
                          <div className="flex items-center gap-2 shrink-0 relative">
                            <button
                              onClick={() => setShowLibraryModal(true)}
                              className="px-2.5 py-2.5 md:px-4 md:py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-extrabold uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer shadow-sm hover:shadow"
                              title="Add Sources from Library"
                            >
                              <Plus size={16} /> <span className="hidden sm:inline">Add Source</span>
                            </button>

                            <button
                              onClick={() => setShowSourcesExportMenu(!showSourcesExportMenu)}
                              className="px-2.5 py-2.5 md:px-4 md:py-3 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-sm font-extrabold uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer shadow-sm hover:shadow"
                              title="Export Sources"
                            >
                              <FileSpreadsheet size={16} /> <span className="hidden sm:inline">Export</span> <ChevronDown size={14} />
                            </button>

                            {showSourcesExportMenu && (
                              <>
                                <div className="fixed inset-0 z-40" onClick={() => setShowSourcesExportMenu(false)} />
                                <div className="absolute right-0 top-full mt-2 w-64 bg-white border border-slate-200 rounded-2xl shadow-2xl p-2 z-50 animate-fadeIn space-y-1">
                                  <button
                                    onClick={() => {
                                      setShowSourcesExportMenu(false);
                                      handleExportSourcesToExcel();
                                    }}
                                    className="w-full text-left px-3 py-2 text-xs font-bold text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 rounded-lg flex items-center justify-between cursor-pointer"
                                  >
                                    <span className="flex items-center gap-2">📊 <span>Excel Spreadsheet (.csv)</span></span>
                                  </button>
                                  <button
                                    onClick={() => {
                                      setShowSourcesExportMenu(false);
                                      const bibData = generateBibTeX(activePapers);
                                      downloadFile(bibData, `ScholarHub_Sources_${Date.now()}.bib`, 'application/x-bibtex;charset=utf-8;');
                                      toast.success('BibTeX Bibliography downloaded!');
                                    }}
                                    className="w-full text-left px-3 py-2 text-xs font-bold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 rounded-lg flex items-center justify-between cursor-pointer"
                                  >
                                    <span className="flex items-center gap-2">📚 <span>BibTeX Bibliography (.bib)</span></span>
                                  </button>
                                  <button
                                    onClick={() => {
                                      setShowSourcesExportMenu(false);
                                      const risData = generateRIS(activePapers);
                                      downloadFile(risData, `ScholarHub_Sources_${Date.now()}.ris`, 'application/x-research-info-systems;charset=utf-8;');
                                      toast.success('RIS Citations downloaded!');
                                    }}
                                    className="w-full text-left px-3 py-2 text-xs font-bold text-slate-700 hover:bg-purple-50 hover:text-purple-700 rounded-lg flex items-center justify-between cursor-pointer"
                                  >
                                    <span className="flex items-center gap-2">🔖 <span>RIS Citation File (.ris)</span></span>
                                  </button>
                                  <button
                                    onClick={() => {
                                      setShowSourcesExportMenu(false);
                                      const apaData = generateAPABibliographyText(activePapers);
                                      downloadFile(apaData, `ScholarHub_Sources_APA_${Date.now()}.txt`, 'text/plain;charset=utf-8;');
                                      toast.success('APA Bibliography downloaded!');
                                    }}
                                    className="w-full text-left px-3 py-2 text-xs font-bold text-slate-700 hover:bg-cyan-50 hover:text-cyan-700 rounded-lg flex items-center justify-between cursor-pointer"
                                  >
                                    <span className="flex items-center gap-2">📖 <span>APA Bibliography (.txt)</span></span>
                                  </button>
                                  <button
                                    onClick={() => {
                                      setShowSourcesExportMenu(false);
                                      const jsonData = generateStructuredJSON(activePapers);
                                      downloadFile(jsonData, `ScholarHub_Sources_${Date.now()}.json`, 'application/json;charset=utf-8;');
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

                        {/* Prominent panel close button (on both mobile and desktop) */}
                        {!selectedDetailPaper && (
                          <button
                            onClick={() => setShowRightPane(false)}
                            className="absolute top-4 right-4 z-50 p-2.5 text-slate-550 hover:text-slate-800 hover:bg-slate-100 rounded-full transition-all cursor-pointer border border-slate-200/60 bg-white shadow-sm flex items-center justify-center"
                            title="Close sources panel"
                          >
                            <X size={18} />
                          </button>
                        )}

                        <div className="flex-1 overflow-y-auto pr-1 custom-scrollbar">
                          <table className="w-full text-left text-sm border-collapse">
                            <thead>
                              <tr className="border-b border-slate-200 bg-slate-50/20">
                                <th className="px-3 py-2.5 text-slate-450 font-bold uppercase tracking-wider w-8">#</th>
                                <th className="px-3 py-2.5 text-slate-450 font-bold uppercase tracking-wider">Title</th>
                              </tr>
                            </thead>
                            <tbody>
                              {activePapers.map((paper, idx) => (
                                <tr
                                  key={paper.pmid || paper.id || paper.doi || `source-paper-${idx}`}
                                  id={`source-row-${idx}`}
                                  onClick={() => setSelectedDetailPaper(paper)}
                                  className={`border-b border-slate-100 cursor-pointer last:border-b-0 transition-colors ${
                                    highlightedSourceRow === idx
                                      ? 'bg-amber-55 border-amber-300 ring-2 ring-amber-400/50'
                                      : 'hover:bg-slate-50/70'
                                  }`}
                                >
                                  <td className="px-3 py-3 text-slate-400 font-semibold text-center align-top">{idx + 1}</td>
                                  <td className="px-3 py-3">
                                    <div className="flex items-start gap-1.5 group/title">
                                      <span className="text-slate-900 group-hover/title:text-slate-700 font-bold line-clamp-2 leading-snug">
                                        {paper.title}
                                      </span>
                                      {paper.url && (
                                        <a
                                          href={paper.url}
                                          target="_blank"
                                          rel="noreferrer"
                                          onClick={(e) => e.stopPropagation()}
                                          className="text-slate-455 hover:text-slate-700 transition-colors inline-flex shrink-0 mt-0.5"
                                          title="Open publisher page"
                                        >
                                          <ExternalLink size={14} />
                                        </a>
                                      )}
                                    </div>

                                    <div className="text-sm text-slate-450 mt-1.5 flex flex-wrap gap-x-2 gap-y-1 items-center font-semibold">
                                      {paper.doi && shortlistRetractions[paper.doi]?.is_retracted && (
                                        <span className="inline-flex items-center gap-1 h-5 px-2 rounded text-[10px] font-black bg-red-50 text-red-700 border border-red-200 font-sans">
                                          <AlertTriangle size={10} /> Retracted
                                        </span>
                                      )}
                                      {paper.journal_quartile && (
                                        <span className="inline-flex items-center justify-center h-5 px-1.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-600 border border-emerald-100 font-sans">
                                          {paper.journal_quartile}
                                        </span>
                                      )}
                                      {(paper.source === 'user_attachment' || paper.journal_quartile === 'PDF Vector RAG' || paper.title?.includes('[Uploaded PDF]')) && (
                                        <span className="inline-flex items-center gap-1 h-5 px-2 rounded text-[9px] font-black uppercase tracking-wider bg-amber-50 text-amber-700 border border-amber-200/80 shadow-2xs" title="Automated session eviction active (30-day vector TTL)">
                                          <Clock size={10} className="text-amber-500 shrink-0" />
                                          Indexed for 30 days of active research
                                        </span>
                                      )}
                                      <span className="truncate max-w-[200px]">{paper.journal || 'Preprint'}</span>
                                      <span>•</span>
                                      <span>Cites: {paper.citationCount ?? '—'}</span>
                                    </div>

                                    <div className="text-sm text-slate-505 mt-2 leading-relaxed font-medium bg-slate-55 p-3 rounded-lg border border-slate-200/40">
                                      {getPaperSummary(paper)}
                                    </div>
                                    <button
                                      onClick={(e) => { e.stopPropagation(); copyCitation(paper); }}
                                      className="mt-2.5 inline-flex items-center gap-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 px-3 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer border border-slate-200/50 bg-white shadow-sm"
                                      title="Copy citation to clipboard"
                                    >
                                      <Copy size={14} />
                                      Cite
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                </motion.div>
              )}

            </AnimatePresence>

          </div>
        </div>

        {/* Modal: Inject saved bookmarks */}
        <AnimatePresence>
          {showLibraryModal && (
            <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-fadeIn">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl flex flex-col max-h-[80vh] shadow-2xl overflow-hidden text-slate-900"
              >
                <div className="p-5 border-b border-slate-200 flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-2">
                    <BookOpen size={18} className="text-slate-700" />
                    <span className="text-sm font-bold uppercase tracking-wider text-slate-800">
                      Inject Papers from Library
                    </span>
                  </div>
                  <button
                    onClick={() => setShowLibraryModal(false)}
                    className="p-2.5 text-slate-400 hover:text-slate-650 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="px-5 pt-4 pb-2 border-b border-slate-100 flex flex-col gap-2 shrink-0 bg-slate-50/20">
                  {/* Search Bar */}
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Search saved papers by title, journal..."
                      value={librarySearchQuery}
                      onChange={(e) => setLibrarySearchQuery(e.target.value)}
                      className="w-full bg-slate-100 border border-slate-200 focus:border-slate-350 text-sm px-3.5 py-2.5 pl-9 rounded-xl focus:outline-none placeholder-slate-400 font-medium"
                    />
                    <Search size={13} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    {librarySearchQuery && (
                      <button
                        onClick={() => setLibrarySearchQuery('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-650 cursor-pointer"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>

                  {/* Album Tabs */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                    <button
                      onClick={() => setSelectedAlbumId('all')}
                      className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all whitespace-nowrap cursor-pointer ${selectedAlbumId === 'all'
                        ? 'bg-slate-900 text-white'
                        : 'bg-white hover:bg-slate-100 border border-slate-250 text-slate-600'
                        }`}
                    >
                      All
                    </button>
                    <button
                      onClick={() => setSelectedAlbumId('general')}
                      className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all whitespace-nowrap cursor-pointer ${selectedAlbumId === 'general'
                        ? 'bg-slate-900 text-white'
                        : 'bg-white hover:bg-slate-100 border border-slate-250 text-slate-600'
                        }`}
                    >
                      General
                    </button>
                    {albums.map(album => (
                      <button
                        key={album.id}
                        onClick={() => setSelectedAlbumId(album.id)}
                        className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all whitespace-nowrap cursor-pointer ${selectedAlbumId === album.id
                          ? 'bg-slate-900 text-white'
                          : 'bg-white hover:bg-slate-100 border border-slate-250 text-slate-600'
                          }`}
                      >
                        {album.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-5 space-y-2.5 max-h-[45vh]" style={{ scrollbarWidth: 'thin' }}>
                  {filteredLibrary.length === 0 ? (
                    <div className="text-center py-8">
                      <p className="text-slate-400 text-sm font-semibold uppercase tracking-wider">
                        No matching papers found.
                      </p>
                    </div>
                  ) : (
                    filteredLibrary.map((paper, idx) => {
                      const isSelected = selectedLibraryPmids.includes(paper.pmid);
                      return (
                        <div
                          key={paper.pmid || paper.id || paper.doi || `lib-paper-${idx}`}
                          onClick={() => toggleLibrarySelection(paper.pmid)}
                          className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-start gap-4 ${isSelected
                            ? 'bg-slate-50 border-slate-900 text-slate-900'
                            : 'bg-white border-slate-200 text-slate-650 hover:border-slate-300'
                            }`}
                        >
                          <div className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 mt-0.5 transition-colors ${isSelected ? 'bg-slate-900 border-slate-900 text-white' : 'border-slate-205 bg-slate-50'
                            }`}>
                            {isSelected && <Check size={10} />}
                          </div>

                          <div className="flex-1 min-w-0">
                            <h4 className="text-sm font-bold leading-snug line-clamp-2 text-slate-900">{paper.title}</h4>
                            <p className="text-xs text-slate-400 mt-1 truncate font-medium">{paper.journal || 'Unknown Journal'}</p>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="p-5 border-t border-slate-200 bg-slate-50/50 flex justify-end gap-3 shrink-0">
                  <button
                    onClick={() => setShowLibraryModal(false)}
                    className="px-5 py-2.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-500 hover:text-slate-750 text-sm font-bold uppercase tracking-wider rounded-lg transition-all cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleLibraryInject}
                    disabled={selectedLibraryPmids.length === 0}
                    className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 disabled:pointer-events-none text-white text-sm font-bold uppercase tracking-wider rounded-lg transition-all cursor-pointer animate-none"
                  >
                    Inject Selected ({selectedLibraryPmids.length})
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Modal: Save to Library */}
        <AnimatePresence>
          {showLibrarySaveModal && (
            <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-fadeIn">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="w-full max-w-md bg-slate-50 border border-slate-200 rounded-2xl flex flex-col max-h-[85vh] shadow-2xl overflow-hidden text-slate-900"
              >
                <div className="p-5 border-b border-slate-200 bg-white flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-2">
                    <FolderPlus size={18} className="text-slate-700" />
                    <span className="text-sm font-bold uppercase tracking-wider text-slate-800">
                      Save to Library
                    </span>
                  </div>
                  <button
                    onClick={() => setShowLibrarySaveModal(false)}
                    className="p-2 text-slate-400 hover:text-slate-600 rounded-lg transition-colors cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="p-5 flex-1 overflow-y-auto space-y-4">
                  <div>
                    <p className="text-xs font-semibold text-slate-500 mb-2">SELECT ALBUM</p>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                      <button
                        onClick={() => setSelectedSaveAlbumId(null)}
                        className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-between ${selectedSaveAlbumId === null
                            ? 'bg-slate-900 text-white shadow-md'
                            : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200/60'
                          }`}
                      >
                        <span className="flex items-center gap-2">
                          <BookOpen size={14} className={selectedSaveAlbumId === null ? 'text-blue-400' : 'text-slate-400'} />
                          General (Default)
                        </span>
                        {selectedSaveAlbumId === null && <Check size={14} className="text-blue-400" />}
                      </button>

                      {/* Albums */}
                      {albums.map(album => (
                        <button
                          key={album.id}
                          onClick={() => setSelectedSaveAlbumId(album.id)}
                          className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-between ${selectedSaveAlbumId === album.id
                              ? 'bg-slate-900 text-white shadow-md'
                              : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200/60'
                            }`}
                        >
                          <span className="flex items-center gap-2">
                            <FolderPlus size={14} className={selectedSaveAlbumId === album.id ? 'text-blue-400' : 'text-slate-400'} />
                            {album.name}
                          </span>
                          {selectedSaveAlbumId === album.id && <Check size={14} className="text-blue-400" />}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200/60">
                    <p className="text-xs font-semibold text-slate-500 mb-2">CREATE NEW ALBUM</p>
                    <form onSubmit={handleCreateAlbum} className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Album name..."
                        value={newAlbumName}
                        onChange={(e) => setNewAlbumName(e.target.value)}
                        className="flex-1 bg-white border border-slate-200 rounded-xl text-xs font-semibold px-3 py-2.5 outline-none focus:border-slate-400 text-slate-700"
                      />
                      <button
                        type="submit"
                        disabled={!newAlbumName.trim()}
                        className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center justify-center shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <Plus size={14} className="mr-1" /> Create
                      </button>
                    </form>
                  </div>
                </div>

                <div className="p-4 border-t border-slate-200 bg-white flex items-center justify-end gap-2.5 shrink-0">
                  <button
                    onClick={() => setShowLibrarySaveModal(false)}
                    className="px-4 py-2.5 border border-slate-200 hover:bg-slate-50 rounded-xl text-xs font-bold text-slate-600 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleConfirmSaveToLibrary}
                    disabled={isSavingToLibrary}
                    className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-extrabold uppercase tracking-wider transition-colors cursor-pointer flex items-center justify-center shadow-md disabled:opacity-50"
                  >
                    {isSavingToLibrary ? 'Saving...' : 'Confirm Save'}
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Share Modal */}
        <ShareModal
          isOpen={showShareModal}
          onClose={() => setShowShareModal(false)}
          sessionId={sessionId}
          sessionTitle={deriveCleanShareTitle({ messages, activePapers, query })}
          discipline={profile?.academic_field || user?.user_metadata?.academic_field || ''}
          paperCount={activePapers.length}
          papers={activePapers}
          chatHistory={messages}
          workflow={activeWorkflow}
          user={user}
        />

        {/* Workspace Limit Modal */}
        <AnimatePresence>
          {showWorkspaceLimitModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[9999] overflow-y-auto bg-slate-950/70 backdrop-blur-sm p-4 flex min-h-full items-center justify-center"
              onClick={() => setShowWorkspaceLimitModal(false)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 10 }}
                transition={{ type: 'spring', damping: 25, stiffness: 300 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto relative"
              >
                {/* Header */}
                <div className="px-6 pt-6 pb-4">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center">
                      <span className="text-lg">🗂️</span>
                    </div>
                    <div>
                      <h3 className="text-base font-extrabold text-slate-900 tracking-tight">Workspace Limit Reached</h3>
                      <p className="text-xs font-semibold text-slate-500 mt-0.5">Storage capacity at maximum</p>
                    </div>
                  </div>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    You have <span className="font-bold text-slate-900">100 of 100</span> audit sessions stored.
                    Please archive or delete older audits from your History to continue saving new research.
                  </p>
                </div>

                {/* Capacity Bar */}
                <div className="px-6 pb-4">
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full w-full bg-amber-400 rounded-full" />
                  </div>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1.5 text-right">100 / 100 Sessions Used</p>
                </div>

                {/* Actions */}
                <div className="px-6 pb-6 flex items-center gap-3">
                  <button
                    onClick={() => {
                      setShowWorkspaceLimitModal(false);
                      navigate('/history');
                    }}
                    className="flex-1 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all shadow-md cursor-pointer"
                  >
                    Open History
                  </button>
                  <button
                    onClick={() => setShowWorkspaceLimitModal(false)}
                    className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ─── Academic Mastery Suite Modals (10 Pillars of Research) ─── */}
        <StatsAdvisorModal
          isOpen={isStatsModalOpen}
          onClose={() => setIsStatsModalOpen(false)}
        />

        <AIDisclosureModal
          isOpen={isDisclosureModalOpen}
          onClose={() => setIsDisclosureModalOpen(false)}
          userName={user?.user_metadata?.full_name || user?.email?.split('@')[0] || ''}
          academicField={profile?.academic_field || 'General Research'}
        />

        <ScientificPitchModal
          isOpen={isPitchModalOpen}
          onClose={() => setIsPitchModalOpen(false)}
          defaultTopic={query || (activePapers[0]?.title || '')}
          articles={activePapers}
          academicField={profile?.academic_field || 'General Research'}
        />
        <ShareToLabModal
          isOpen={Boolean(labSharePayload)}
          onClose={() => setLabSharePayload(null)}
          itemType="report"
          defaultTitle={labSharePayload?.title || ''}
          content={labSharePayload?.content || ''}
        />
      </div>
    </WorkspaceLayout>
  );
};

class AuditorErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("Auditor rendering crash caught by boundary:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
          <div className="max-w-md bg-white border border-slate-200 rounded-2xl p-8 shadow-xl flex flex-col items-center gap-4">
            <div className="w-14 h-14 bg-amber-50 rounded-2xl flex items-center justify-center text-amber-500 text-2xl font-black">
              ⚠️
            </div>
            <h2 className="text-lg font-black text-slate-800">Session View Recovered</h2>
            <p className="text-xs text-slate-500 leading-relaxed font-medium">
              An unexpected display glitch occurred while formatting research references or markdown tags.
            </p>
            <button
              onClick={() => {
                sessionStorage.removeItem('is_pending_analysis');
                sessionStorage.removeItem('pending_query');
                window.location.reload();
              }}
              className="px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all shadow-md cursor-pointer"
            >
              Reload & Reset Session
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const AuditorWithBoundary = (props) => (
  <AuditorErrorBoundary>
    <Auditor {...props} />
  </AuditorErrorBoundary>
);

export default AuditorWithBoundary;
