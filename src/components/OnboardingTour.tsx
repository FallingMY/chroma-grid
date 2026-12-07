import React, { useEffect, useLayoutEffect, useState } from 'react';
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
import { useProjectStore } from '@/store/useProjectStore';

export const ONBOARDING_STORAGE_KEY = 'chromagrid_onboarding_v1';

interface TourStep {
  id: string;
  targetSelector: string;
  title: string;
  subtitle: string;
  body: string;
  tip: string;
  icon: React.ReactNode;
  preferredSide: 'bottom' | 'left' | 'right' | 'top';
  onEnter?: () => void;
}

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

const TOUR_STEPS: Array<Omit<TourStep, 'icon' | 'onEnter'>> = [
  {
    id: 'stage',
    targetSelector: '[data-tour="poster-stage"]',
    title: '海报语境画布与参考基准',
    subtitle: 'Step 1 / 5',
    body: '带金色 REF 徽标的图片是整组海报的色彩基准。点击任意卡片悬停或选中后，可星标切换参考图、拖拽卡片换位检查相邻色差，并在左下角切换排版与透明棋盘格。',
    tip: '双击任意图片卡片，可随时进入大图卷帘对照视图。',
    preferredSide: 'right',
  },
  {
    id: 'modes',
    targetSelector: '[data-tour="mode-controls"]',
    title: '双核心模式 + 共性均值',
    subtitle: 'Step 2 / 5',
    body: '「影调三区」最适合异源照片自然融合、不毁肤色；「色板重构」可定向改写主色系并逐块锁定肤色或品牌色；没有参考图时切「共性均值」让全图向中性一致收敛。',
    tip: '键盘按 1 / 2 可瞬时在两种核心引擎间切换。',
    preferredSide: 'bottom',
  },
  {
    id: 'inspector',
    targetSelector: '[data-tour="inspector-panel"]',
    title: '三段式调色与实时微诊断',
    subtitle: 'Step 3 / 5',
    body: '严格按「① 单图预处理 → ② 色彩统一 → ③ 全局定调」推进。顶部微诊断条实时对比当前图与参考图的影调波形与 5 色主色板，一眼定位色差来源。',
    tip: '双击任意滑块可瞬时归零，Shift 拖动精细微调，Ctrl/Cmd + Z 随时撤销。',
    preferredSide: 'left',
  },
  {
    id: 'compare',
    targetSelector: '[data-tour="compare-controls"]',
    title: '0ms 原图对比与海报底色',
    subtitle: 'Step 4 / 5',
    body: '按住「看原图」按钮或键盘 Space / \\ 键，以零延迟硬切比对调色前后差异（严禁淡入淡出干扰色准）。右侧可随时切换黑/灰/米白/自定义海报底色。',
    tip: '透明底 PNG 抠图会自动隔离透明像素，贴合任意海报底色零白边。',
    preferredSide: 'bottom',
  },
  {
    id: 'export',
    targetSelector: '[data-tour="export-controls"]',
    title: '原分辨率无损直出 & .cube LUT',
    subtitle: 'Step 5 / 5',
    body: '点击「导出原图」即可在独立后台线程逐张解码原始分辨率，支持直接写入本地文件夹或打包 ZIP；也可导出标准 33 点 .cube 3D LUT 直接拖入 Photoshop / DaVinci。',
    tip: '随时可点击右上角 ? 图标重新查看快捷键或重开本引导。',
    preferredSide: 'bottom',
  },
];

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

  const steps = TOUR_STEPS;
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
                  aria-label="暂不引导，自行探索"
                  onClick={onDeclineTour}
                  className="p-1.5 rounded-lg text-[#9a9a9a] hover:text-white hover:bg-white/[0.07] transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <h2
                id="onboarding-welcome-title"
                className="mt-4 text-[17px] font-semibold tracking-tight text-[#f4f4f4]"
              >
                欢迎来到 ChromaGrid
              </h2>
              <p className="mt-2 text-[12px] text-[#a8a8a8] leading-relaxed">
                这是专为多图海报拼贴设计的纯数学无损色彩统一工作台。需要花 <span className="text-[#ececec] font-medium">60 秒</span>，让我用一组真实素材带你走一遍核心工作流吗？
              </p>

              {/* Micro preview of what's inside */}
              <div className="mt-4 grid grid-cols-3 gap-2 text-[10px] text-[#b0b0b0]">
                <div className="p-2 rounded-lg bg-[#1b1b1b] border border-white/[0.06]">
                  <div className="font-semibold text-[#ececec]">双模式对齐</div>
                  <div className="text-[#8e8e8e] mt-0.5">影调三区 &amp; 色板</div>
                </div>
                <div className="p-2 rounded-lg bg-[#1b1b1b] border border-white/[0.06]">
                  <div className="font-semibold text-[#ececec]">零延迟对比</div>
                  <div className="text-[#8e8e8e] mt-0.5">Space &amp; 卷帘视图</div>
                </div>
                <div className="p-2 rounded-lg bg-[#1b1b1b] border border-white/[0.06]">
                  <div className="font-semibold text-[#ececec]">原图无损出</div>
                  <div className="text-[#8e8e8e] mt-0.5">直写目录 / .cube</div>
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
                      ? '正在准备演示素材…'
                      : imagesCount === 0
                        ? '开始交互式引导（自动载入 6 张演示图）'
                        : '开始 5 步交互式引导'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={onDeclineTour}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-xl bg-[#1d1d1d] hover:bg-[#262626] border border-white/[0.08] text-[#c8c8c8] hover:text-white text-[12px] font-medium transition-colors"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>不用了，我自己探索</span>
                </button>
              </div>

              <div className="mt-4 pt-3 border-t border-white/[0.06] flex items-center gap-1.5 text-[11px] text-[#969696]">
                <HelpCircle className="w-3.5 h-3.5 shrink-0 text-[#a8a8a8]" />
                <span>
                  随时可点击顶部右上角 <strong className="text-[#dcdcdc]">?</strong> 图标（或按{' '}
                  <kbd className="px-1 py-0.5 rounded bg-white/[0.08] font-mono text-[10px] text-[#e0e0e0]">
                    Shift + ?
                  </kbd>
                  ）重新查看引导与快捷键。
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
          aria-label={`功能引导：${currentStep.title}`}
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
                  aria-label="退出引导"
                  onClick={onFinishTour}
                  className="p-1.5 rounded-lg text-[#9a9a9a] hover:text-white hover:bg-white/[0.07]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <p className="text-[12px] text-[#c2c2c2] leading-relaxed">{currentStep.body}</p>

              <div className="px-2.5 py-1.5 rounded-lg bg-[#1d1d1d] border border-white/[0.06] text-[11px] text-[#a8a8a8]">
                <span className="text-[#e5a93c] font-medium mr-1">技巧:</span>
                {currentStep.tip}
              </div>
            </div>

            {/* Footer Controls & Step Dots */}
            <div className="px-4 py-3 border-t border-white/[0.07] bg-[#121212] flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {steps.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={`跳到第 ${idx + 1} 步：${s.title}`}
                    onClick={() => setStepIndex(idx)}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === stepIndex
                        ? 'w-5 bg-[#f0f0f0]'
                        : idx < stepIndex
                          ? 'w-1.5 bg-white/45'
                          : 'w-1.5 bg-white/18 hover:bg-white/35'
                    }`}
                  />
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                {stepIndex > 0 ? (
                  <button
                    type="button"
                    onClick={() => setStepIndex((i) => i - 1)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] text-[#bdbdbd] hover:text-white hover:bg-white/[0.07] transition-colors"
                  >
                    <ArrowLeft className="w-3 h-3" />
                    上一步
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onFinishTour}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] text-[#9a9a9a] hover:text-white transition-colors"
                  >
                    跳过
                  </button>
                )}

                {stepIndex < steps.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setStepIndex((i) => i + 1)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#f0f0f0] hover:bg-white text-[#111] text-[11px] font-semibold transition-colors"
                  >
                    下一步
                    <ArrowRight className="w-3 h-3" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onFinishTour}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#f0f0f0] hover:bg-white text-[#111] text-[11px] font-semibold transition-colors"
                  >
                    <Check className="w-3.5 h-3.5" />
                    开始创作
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
