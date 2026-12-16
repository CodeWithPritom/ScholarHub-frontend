import { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, HelpCircle, PlayCircle, X } from 'lucide-react';
import { PAGE_GUIDES } from '../utils/pageGuideConfig';
import { fetchWelcomeTutorialConfig, openFounderWelcomeModal } from '../utils/welcomeTutorial';

const isElementActuallyVisible = (el) => {
  if (!el || typeof el.getBoundingClientRect !== 'function') return false;
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  // Exclude elements inside off-screen mobile drawers (e.g. -translate-x-full sidebar)
  if (rect.right <= 0 || rect.left >= window.innerWidth) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return false;
  }
  return true;
};

const resolveVisibleTarget = (step, isMobile) => {
  if (!step || typeof document === 'undefined') return null;
  const candidates = [];
  if (isMobile && step.mobileSelector) candidates.push(step.mobileSelector);
  if (step.selector) candidates.push(step.selector);
  if (step.fallbackSelector) candidates.push(step.fallbackSelector);

  for (const sel of candidates) {
    try {
      const matches = document.querySelectorAll(sel);
      for (const el of matches) {
        if (isElementActuallyVisible(el)) return el;
      }
    } catch {
      // Ignore malformed selector
    }
  }
  return null;
};

const PageGuideOverlay = ({ portalKey, isOpen, onClose }) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState(null);
  const [founderVideoEnabled, setFounderVideoEnabled] = useState(false);
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));

  const guide = portalKey ? PAGE_GUIDES[portalKey] : null;
  const steps = guide?.steps || [];
  const currentStep = steps[stepIndex] || null;
  const totalSteps = steps.length;
  const isSmallMobile = viewport.width < 640;
  const isMobileDrawerBreakpoint = viewport.width < 1024;

  // Reset to Step 1 whenever a guide opens or switches portals
  useEffect(() => {
    let active = true;
    let resetTimer = null;
    if (isOpen) {
      resetTimer = setTimeout(() => {
        if (active) setStepIndex(0);
      }, 0);
      fetchWelcomeTutorialConfig().then((cfg) => {
        if (active) setFounderVideoEnabled(Boolean(cfg?.is_enabled));
      });
    }
    return () => {
      active = false;
      if (resetTimer) clearTimeout(resetTimer);
    };
  }, [isOpen, portalKey]);

  const measureTarget = useCallback(
    (shouldScroll = false) => {
      const step = portalKey ? PAGE_GUIDES[portalKey]?.steps?.[stepIndex] : null;
      if (!isOpen || !step) {
        setTargetRect(null);
        return;
      }
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      setViewport({ width: vw, height: vh });

      const el = resolveVisibleTarget(step, vw < 1024);
      if (!el) {
        setTargetRect(null);
        return;
      }

      if (shouldScroll) {
        try {
          el.scrollIntoView({
            behavior: 'smooth',
            block: vw < 640 ? 'start' : 'center',
            inline: 'nearest',
          });
        } catch {
          // Ignore scroll errors
        }
      }

      const r = el.getBoundingClientRect();
      // Clamp spotlight inside visible viewport bounds nicely
      const pad = 6;
      const top = Math.max(8, r.top - pad);
      const left = Math.max(8, r.left - pad);
      const right = Math.min(vw - 8, r.right + pad);
      const bottom = Math.min(vh - 8, r.bottom + pad);
      const width = Math.max(24, right - left);
      const height = Math.max(24, bottom - top);

      setTargetRect({ top, left, width, height, right, bottom });
    },
    [isOpen, portalKey, stepIndex]
  );

  useEffect(() => {
    if (!isOpen || !currentStep) return;

    const initialMeasureTimer = setTimeout(() => measureTarget(true), 0);
    const postScrollTimer = setTimeout(() => measureTarget(false), 320);

    const handleReposition = () => measureTarget(false);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      clearTimeout(initialMeasureTimer);
      clearTimeout(postScrollTimer);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isOpen, currentStep, stepIndex, measureTarget]);

  const handleClose = useCallback(() => {
    if (onClose) onClose();
  }, [onClose]);

  const handleNext = useCallback(() => {
    if (stepIndex + 1 >= totalSteps) {
      handleClose();
    } else {
      setStepIndex((prev) => prev + 1);
    }
  }, [stepIndex, totalSteps, handleClose]);

  const handlePrev = useCallback(() => {
    setStepIndex((prev) => Math.max(0, prev - 1));
  }, []);

  // Keyboard support
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') handleClose();
      if (e.key === 'ArrowRight') handleNext();
      if (e.key === 'ArrowLeft') handlePrev();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, handleClose, handleNext, handlePrev]);

  if (!isOpen || !guide || !currentStep || typeof document === 'undefined') {
    return null;
  }

  // Compute safe desktop card coordinates clamped strictly inside viewport margins
  const getDesktopCardStyle = () => {
    const cardWidth = Math.min(352, viewport.width - 32);
    const estCardHeight = 220;
    const margin = 16;
    const gap = 14;

    if (!targetRect) {
      return {
        top: Math.max(margin, (viewport.height - estCardHeight) / 2),
        left: Math.max(margin, (viewport.width - cardWidth) / 2),
        width: cardWidth,
      };
    }

    const pref = currentStep.placement || 'bottom';
    let top;
    let left;

    const fitsBelow = targetRect.bottom + gap + estCardHeight <= viewport.height - margin;
    const fitsAbove = targetRect.top - gap - estCardHeight >= margin;
    const fitsRight = targetRect.right + gap + cardWidth <= viewport.width - margin;
    const fitsLeft = targetRect.left - gap - cardWidth >= margin;

    if (pref === 'right' && fitsRight && !isMobileDrawerBreakpoint) {
      top = targetRect.top;
      left = targetRect.right + gap;
    } else if (pref === 'left' && fitsLeft) {
      top = targetRect.top;
      left = targetRect.left - cardWidth - gap;
    } else if (pref === 'top' && fitsAbove) {
      top = targetRect.top - estCardHeight - gap;
      left = targetRect.left + (targetRect.width - cardWidth) / 2;
    } else if (fitsBelow) {
      top = targetRect.bottom + gap;
      left = targetRect.left + (targetRect.width - cardWidth) / 2;
    } else if (fitsAbove) {
      top = targetRect.top - estCardHeight - gap;
      left = targetRect.left + (targetRect.width - cardWidth) / 2;
    } else if (fitsRight) {
      top = targetRect.top;
      left = targetRect.right + gap;
    } else {
      top = viewport.height - estCardHeight - margin;
      left = (viewport.width - cardWidth) / 2;
    }

    // Clamp horizontally & vertically so nothing is ever clipped off-screen
    left = Math.max(margin, Math.min(left, viewport.width - cardWidth - margin));
    top = Math.max(margin, Math.min(top, viewport.height - estCardHeight - margin));

    return { top, left, width: cardWidth };
  };

  const desktopStyle = isSmallMobile ? undefined : getDesktopCardStyle();

  return createPortal(
    <div
      className="fixed inset-0 z-[10000]"
      role="dialog"
      aria-modal="true"
      aria-label={`${guide.portalLabel}: ${currentStep.title}`}
    >
      {/* Click-absorbing backdrop (skip/close on click outside card) */}
      <div
        className={`fixed inset-0 z-[10000] transition-colors duration-200 ${
          targetRect ? 'bg-transparent' : 'bg-slate-900/55 backdrop-blur-[1px]'
        }`}
        onClick={handleClose}
      />

      {/* Soft spotlight cutout over target region */}
      {targetRect && (
        <div
          aria-hidden="true"
          className="fixed z-[10001] pointer-events-none transition-all duration-200 ease-out"
          style={{
            top: `${targetRect.top}px`,
            left: `${targetRect.left}px`,
            width: `${targetRect.width}px`,
            height: `${targetRect.height}px`,
            borderRadius: '14px',
            border: '2px solid #315CFF',
            boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.56), 0 0 0 4px rgba(49, 92, 255, 0.18)',
          }}
        />
      )}

      {/* Responsive Guide Card: bottom sheet on mobile phones, positioned popover on desktop/tablet */}
      <div
        onClick={(e) => e.stopPropagation()}
        style={desktopStyle}
        className={`fixed z-[10002] bg-white border border-slate-200 rounded-2xl shadow-2xl p-4 sm:p-5 text-slate-900 transition-all duration-200 ${
          isSmallMobile
            ? 'left-3 right-3 bottom-3 max-h-[46dvh] overflow-y-auto'
            : ''
        }`}
      >
        {/* Top Row: Portal label + Step counter + Close */}
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 border border-blue-100 text-[10px] font-extrabold uppercase tracking-wider text-[#315CFF] shrink-0">
              <HelpCircle size={11} />
              Step {stepIndex + 1} of {totalSteps}
            </span>
            <span className="text-[11px] font-bold text-slate-400 truncate">
              {guide.portalLabel}
            </span>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close guide"
            className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <X size={15} />
          </button>
        </div>

        {/* Title & Crisp Copy */}
        <h3 className="text-sm sm:text-[15px] font-extrabold text-[#171717] leading-snug mb-1.5">
          {currentStep.title}
        </h3>
        <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed font-medium mb-4">
          {currentStep.description}
        </p>

        {/* Bottom Controls */}
        <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClose}
              className="text-xs font-bold text-slate-500 hover:text-slate-800 px-2 py-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Skip
            </button>
            <div className="hidden sm:flex items-center gap-1 ml-1" aria-hidden="true">
              {steps.map((_, idx) => (
                <span
                  key={idx}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === stepIndex ? 'w-4 bg-[#315CFF]' : 'w-1.5 bg-slate-200'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {stepIndex > 0 && (
              <button
                type="button"
                onClick={handlePrev}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1"
              >
                <ChevronLeft size={13} />
                <span>Previous</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleNext}
              className="px-3.5 py-1.5 rounded-xl bg-[#315CFF] hover:bg-[#2547d0] text-white text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1 shadow-xs"
            >
              <span>{stepIndex + 1 >= totalSteps ? 'Done' : 'Next'}</span>
              {stepIndex + 1 < totalSteps && <ChevronRight size={13} />}
            </button>
          </div>
        </div>

        {founderVideoEnabled && (
          <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                handleClose();
                openFounderWelcomeModal();
              }}
              className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#315CFF] hover:text-[#2547d0] transition-colors cursor-pointer"
            >
              <PlayCircle size={13} />
              <span>Watch Founder Walkthrough</span>
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

export default PageGuideOverlay;
