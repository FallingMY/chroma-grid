import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Sparkles,
  ArrowRight,
  ArrowLeft,
  X,
  Compass,
  Check,
  SlidersHorizontal,
  Eye,
  Download,
  Star,
  HelpCircle,
} from 'lucide-react';
import { useI18n } from '@/i18n/useI18n';
import { useProjectStore } from '@/store/useProjectStore';

export const ONBOARDING_STORAGE_KEY = 'chromagrid_onboarding_v1';

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface OnboardingTourProps {
  mode: 'closed' | 'prompt' | 'tour';
  onStartTour: () => void;
  onDeclineTour: () => void;
  onFinishTour: () => void;
}

const STEP_META: Record<
  'stage' | 'modes' | 'inspector' | 'compare' | 'export',
  { targetSelector: string; preferredSide: 'bottom' | 'left' | 'right' | 'top' }
> = {
  stage: { targetSelector: '[data-tour="poster-stage"]', preferredSide: 'right' },
  modes: { targetSelector: '[data-tour="mode-controls"]', preferredSide: 'bottom' },
  inspector: { targetSelector: '[data-tour="inspector-panel"]', preferredSide: 'left' },
  compare: { targetSelector: '[data-tour="compare-controls"]', preferredSide: 'bottom' },
  export: { targetSelector: '[data-tour="export-controls"]', preferredSide: 'bottom' },
};

function getStepIcon(id: string): React.ReactNode {
  switch (id) {
    case 'stage':
      return <Star className="w-4 h-4 text-[#e5a93c]" />;
    case 'modes':
      return <SlidersHorizontal className="w-4 h-4 text-[#f0f0f0]" />;
    case 'inspector':
      return <Sparkles className="w-4 h-4 text-[#f0f0f0]" />;
    case 'compare':
      return <Eye className="w-4 h-4 text-[#f0f0f0]" />;
    default:
      return <Download className="w-4 h-4 text-[#f0f0f0]" />;
  }
}

export const OnboardingTour: React.FC<OnboardingTourProps> = ({
  mode,
  onStartTour,
  onDeclineTour,
  onFinishTour,
}) => {
  const { t } = useI18n();
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<Rect | null>(null);
  const [viewport, setViewport] = useState({
    w: typeof window !== 'undefined' ? window.innerWidth : 1440,
    h: typeof window !== 'undefined' ? window.innerHeight : 900,
  });

  const imagesCount = useProjectStore((s) => s.images.length);
  const loadingFiles = useProjectStore((s) => s.loadingFiles);
  const loadDemoPack = useProjectStore((s) => s.loadDemoPack);
  const setInspectorOpen = useProjectStore((s) => s.setInspectorOpen);
  const setInspectorTab = useProjectStore((s) => s.setInspectorTab);

  const steps = useMemo(
    () =>
      t.onboarding.steps.map((s) => ({
        ...s,
        ...STEP_META[s.id],
      })),
    [t]
  );
  const currentStep = steps[stepIndex];
  const currentStepId = currentStep?.id ?? '';
  const currentSelector = currentStep?.targetSelector ?? '';

  // Reset step index whenever tour starts
  useEffect(() => {
    if (mode === 'tour') {
      setStepIndex(0);
    }
  }, [mode]);

  // Trigger step entry side effects cleanly
  useEffect(() => {
    if (mode !== 'tour') return;
    if (currentStepId === 'inspector') {
      setInspectorOpen(true);
      setInspectorTab('stage2');
    }
  }, [mode, currentStepId, setInspectorOpen, setInspectorTab]);

  // Track spotlight target rect safely without infinite re-render loops
  useLayoutEffect(() => {
    if (mode !== 'tour' || !currentSelector) {
      setTargetRect((prev) => (prev === null ? prev : null));
      return;
    }

    const measure = () => {
      const nextW = window.innerWidth;
      const nextH = window.innerHeight;
      setViewport((prev) =>
        prev.w === nextW && prev.h === nextH ? prev : { w: nextW, h: nextH }
      );
      const el = document.querySelector(currentSelector);
      if (!el) {
        setTargetRect((prev) => (prev === null ? prev : null));
        return;
      }
      const r = el.getBoundingClientRect();
      const inset = currentStepId === 'stage' ? 16 : -6;
      const top = Math.round(Math.max(8, r.top + inset));
      const left = Math.round(Math.max(8, r.left + inset));
      const width = Math.round(Math.max(48, Math.min(nextW - left - 8, r.width - inset * 2)));
      const height = Math.round(Math.max(32, Math.min(nextH - top - 8, r.height - inset * 2)));
      setTargetRect((prev) =>
        prev &&
        prev.top === top &&
        prev.left === left &&
        prev.width === width &&
        prev.height === height
          ? prev
          : { top, left, width, height }
      );
    };

    measure();
    const raf = requestAnimationFrame(measure);
    const timer = setTimeout(measure, 260);
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      window.removeEventListener('resize', measure);
    };
  }, [mode, currentSelector, currentStepId, imagesCount]);

  // Keyboard navigation for prompt & tour
  useEffect(() => {
    if (mode === 'closed') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (mode === 'prompt') onDeclineTour();
        else onFinishTour();
        return;
      }
      if (mode === 'tour') {
        if (e.key === 'ArrowRight' || e.key === 'Enter') {
          e.preventDefault();
          if (stepIndex < steps.length - 1) setStepIndex((i) => i + 1);
          else onFinishTour();
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          if (stepIndex > 0) setStepIndex((i) => i - 1);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, stepIndex, steps.length, onDeclineTour, onFinishTour]);

  const handleAcceptTour = async () => {
    if (imagesCount === 0) {
      await loadDemoPack();
    }
    onStartTour();
  };

  // Compute smart coachmark card coordinates avoiding viewport clipping
  const CARD_W = 340;
  const CARD_H = 236;
  const GAP = 16;

  let cardLeft = Math.max(16, (viewport.w - CARD_W) / 2);
  let cardTop = Math.max(64, (viewport.h - CARD_H) / 2);

  if (targetRect && currentStep) {
    if (currentStep.preferredSide === 'bottom') {
      cardLeft = targetRect.left + targetRect.width / 2 - CARD_W / 2;
      cardTop = targetRect.top + targetRect.height + GAP;
    } else if (currentStep.preferredSide === 'left') {
      cardLeft = targetRect.left - CARD_W - GAP;
      cardTop = Math.max(72, targetRect.top + 48);
    } else if (currentStep.preferredSide === 'right') {
      // Place neatly inside right side of stage or floating cleanly near top-left
      cardLeft = Math.min(targetRect.left + 28, viewport.w - CARD_W - 370);
      cardTop = targetRect.top + 28;
    } else {
      cardLeft = targetRect.left + targetRect.width / 2 - CARD_W / 2;
      cardTop = targetRect.top - CARD_H - GAP;
    }

    // Clamp cleanly inside viewport
    cardLeft = Math.min(viewport.w - CARD_W - 16, Math.max(16, cardLeft));
    cardTop = Math.min(viewport.h - CARD_H - 16, Math.max(58, cardTop));
  }

  return (
    <AnimatePresence>
      {/* Phase 0: First-Visit Choice Prompt */}
      {mode === 'prompt' && (
        <motion.div
          key="onboarding-prompt"
          role="dialog"
          aria-modal="true"
          aria-labelledby="onboarding-welcome-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/62 backdrop-blur-[3px] p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="w-full max-w-[440px] rounded-2xl bg-[#151515] border border-white/[0.12] shadow-[0_24px_80px_rgba(0,0,0,0.75)] overflow-hidden"
          >
            {/* Subtle top accent hairline */}
            <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-white/35 to-transparent" />

            <div className="p-6">
              <div className="flex items-start justify-between gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#efefef] text-[#111] flex items-center justify-center shadow">
                  <Sparkles className="w-5 h-5" />
                </div>
                <button
                  type="button"
                  aria-label={t.onboarding.decline}
                  onClick={onDeclineTour}
                  className="p-1.5 min-w-[28px] min-h-[28px] flex items-center justify-center rounded-lg text-[#9a9a9a] hover:text-white hover:bg-white/[0.07] transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <h2
                id="onboarding-welcome-title"
                className="mt-4 text-[17px] font-semibold tracking-tight text-[#f4f4f4]"
              >
                {t.onboarding.welcomeTitle}
              </h2>
              <p className="mt-2 text-[12px] text-[#a8a8a8] leading-relaxed">
                {t.onboarding.welcomeDescPre}
                <span className="text-[#ececec] font-medium">{t.onboarding.welcomeDuration}</span>
                {t.onboarding.welcomeDescPost}
              </p>

              {/* Micro preview of what's inside */}
              <div className="mt-4 grid grid-cols-3 gap-2 text-[10px] text-[#b0b0b0]">
                <div className="p-2 rounded-lg bg-[#1b1b1b] border border-white/[0.06]">
                  <div className="font-semibold text-[#ececec]">{t.onboarding.card1Title}</div>
                  <div className="text-[#8e8e8e] mt-0.5">{t.onboarding.card1Sub}</div>
                </div>
                <div className="p-2 rounded-lg bg-[#1b1b1b] border border-white/[0.06]">
                  <div className="font-semibold text-[#ececec]">{t.onboarding.card2Title}</div>
                  <div className="text-[#8e8e8e] mt-0.5">{t.onboarding.card2Sub}</div>
                </div>
                <div className="p-2 rounded-lg bg-[#1b1b1b] border border-white/[0.06]">
                  <div className="font-semibold text-[#ececec]">{t.onboarding.card3Title}</div>
                  <div className="text-[#8e8e8e] mt-0.5">{t.onboarding.card3Sub}</div>
                </div>
              </div>

              <div className="mt-6 flex flex-col gap-2">
                <button
                  type="button"
                  disabled={loadingFiles}
                  onClick={() => void handleAcceptTour()}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#f2f2f2] hover:bg-white text-[#111] text-[12px] font-semibold transition-colors shadow-sm disabled:opacity-60"
                >
                  <span>
                    {loadingFiles
                      ? t.onboarding.preparingDemo
                      : imagesCount === 0
                        ? t.onboarding.startWithDemo
                        : t.onboarding.startTour}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={onDeclineTour}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-xl bg-[#1d1d1d] hover:bg-[#262626] border border-white/[0.08] text-[#c8c8c8] hover:text-white text-[12px] font-medium transition-colors"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>{t.onboarding.decline}</span>
                </button>
              </div>

              <div className="mt-4 pt-3 border-t border-white/[0.06] flex items-center gap-1.5 text-[11px] text-[#969696]">
                <HelpCircle className="w-3.5 h-3.5 shrink-0 text-[#a8a8a8]" />
                <span>
                  {t.onboarding.helpHintPre}
                  <strong className="text-[#dcdcdc]">ChromaGrid ▾</strong>
                  {t.onboarding.helpHintMid}
                  <kbd className="px-1 py-0.5 rounded bg-white/[0.08] font-mono text-[10px] text-[#e0e0e0]">
                    Shift + ?
                  </kbd>
                  {t.onboarding.helpHintPost}
                </span>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}

      {/* Phase 1: Interactive Spotlight Coachmarks */}
      {mode === 'tour' && currentStep && (
        <motion.div
          key="onboarding-tour"
          role="dialog"
          aria-modal="true"
          aria-label={`${currentStep.subtitle} - ${currentStep.title}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 pointer-events-auto"
        >
          {/* SVG Cutout Spotlight Backdrop */}
          <svg className="fixed inset-0 w-full h-full pointer-events-none">
            <defs>
              <mask id="chromagrid-spotlight-mask">
                <rect x="0" y="0" width="100%" height="100%" fill="white" />
                {targetRect && (
                  <rect
                    x={targetRect.left}
                    y={targetRect.top}
                    width={targetRect.width}
                    height={targetRect.height}
                    rx="10"
                    ry="10"
                    fill="black"
                  />
                )}
              </mask>
            </defs>
            <rect
              x="0"
              y="0"
              width="100%"
              height="100%"
              fill="rgba(0, 0, 0, 0.68)"
              mask="url(#chromagrid-spotlight-mask)"
            />
          </svg>

          {/* Animated Spotlight Ring */}
          {targetRect && (
            <motion.div
              animate={{
                top: targetRect.top,
                left: targetRect.left,
                width: targetRect.width,
                height: targetRect.height,
              }}
              transition={{ type: 'spring', stiffness: 380, damping: 34 }}
              className="fixed rounded-[10px] border border-white/55 shadow-[0_0_0_1px_rgba(255,255,255,0.18),0_0_28px_rgba(255,255,255,0.14)] pointer-events-none"
            />
          )}

          {/* Spring-positioned Floating Coachmark Card */}
          <motion.div
            animate={{ left: cardLeft, top: cardTop }}
            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            style={{ width: CARD_W }}
            className="fixed z-10 rounded-xl bg-[#161616]/98 backdrop-blur-md border border-white/[0.14] shadow-[0_20px_60px_rgba(0,0,0,0.85)] overflow-hidden"
          >
            <div className="p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-[#222] border border-white/[0.08] flex items-center justify-center">
                    {getStepIcon(currentStep.id)}
                  </div>
                  <div>
                    <div className="font-mono text-[10px] text-[#9e9e9e]">
                      {currentStep.subtitle}
                    </div>
                    <h3 className="text-[13px] font-semibold text-[#f4f4f4] leading-tight">
                      {currentStep.title}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={t.onboarding.exitAria}
                  onClick={onFinishTour}
                  className="p-1.5 min-w-[28px] min-h-[28px] flex items-center justify-center rounded-lg text-[#9a9a9a] hover:text-white hover:bg-white/[0.07]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <p className="text-[12px] text-[#c2c2c2] leading-relaxed">{currentStep.body}</p>

              <div className="px-2.5 py-1.5 rounded-lg bg-[#1d1d1d] border border-white/[0.06] text-[11px] text-[#a8a8a8]">
                <span className="text-[#e5a93c] font-medium mr-1">{t.onboarding.tipPrefix}</span>
                {currentStep.tip}
              </div>
            </div>

            {/* Footer Controls & Step Dots */}
            <div className="px-4 py-2.5 border-t border-white/[0.07] bg-[#121212] flex items-center justify-between gap-2">
              <div className="flex items-center gap-0.5">
                {steps.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={`${s.subtitle}: ${s.title}`}
                    onClick={() => setStepIndex(idx)}
                    className="min-h-[24px] px-1 flex items-center justify-center rounded"
                  >
                    <span
                      className={`block h-1.5 rounded-full transition-all ${
                        idx === stepIndex
                          ? 'w-5 bg-[#f0f0f0]'
                          : idx < stepIndex
                            ? 'w-1.5 bg-white/45'
                            : 'w-1.5 bg-white/18 hover:bg-white/35'
                      }`}
                    />
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                {stepIndex > 0 ? (
                  <button
                    type="button"
                    onClick={() => setStepIndex((i) => i - 1)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[28px] rounded-lg text-[11px] text-[#bdbdbd] hover:text-white hover:bg-white/[0.07] transition-colors"
                  >
                    <ArrowLeft className="w-3 h-3" />
                    {t.common.prev}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onFinishTour}
                    className="px-2.5 py-1.5 min-h-[28px] rounded-lg text-[11px] text-[#9a9a9a] hover:text-white transition-colors"
                  >
                    {t.common.skip}
                  </button>
                )}

                {stepIndex < steps.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setStepIndex((i) => i + 1)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[28px] rounded-lg bg-[#f0f0f0] hover:bg-white text-[#111] text-[11px] font-semibold transition-colors"
                  >
                    {t.common.next}
                    <ArrowRight className="w-3 h-3" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onFinishTour}
                    className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[28px] rounded-lg bg-[#f0f0f0] hover:bg-white text-[#111] text-[11px] font-semibold transition-colors"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {t.onboarding.finishBtn}
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
