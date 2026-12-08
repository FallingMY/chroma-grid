import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  type MotionValue,
} from 'motion/react';
import {
  Upload,
  Sparkles,
  Star,
  Eye,
  Maximize2,
  Trash2,
  Download,
  FileCode2,
  RotateCcw,
  MoreHorizontal,
  Ban,
  Undo2,
  ChevronUp,
  LayoutGrid,
  Columns3,
  AlignJustify,
  Grid2x2Check,
  GripVertical,
} from 'lucide-react';
import { isMyGo } from 'mygo-runtime';
import { useI18n } from '@/i18n/useI18n';
import { getHostBridge } from '@/bridge/hostBridge';
import { useProjectStore } from '@/store/useProjectStore';
import type { ImageItem } from '@/types/project';
import { GradedCanvas } from './GradedCanvas';
import { BitmapThumb } from './ui/BitmapThumb';
import {
  computeStageLayout,
  findInsertionTarget,
  findUniformHoverTarget,
  reorderIdList,
  type CardFrame,
  type InsertionTarget,
} from './stage/stageLayout';
import {
  FlightGhostLayer,
  captureGradedCardSnapshot,
  type FlightGhost,
} from './stage/FlightGhostLayer';

const LAYOUT_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 38,
  mass: 0.9,
};

const INSTANT_TRANSITION = { duration: 0 };

const EXIT_DELETE_TRANSITION = {
  duration: 0.16,
  ease: [0.23, 1, 0.32, 1] as const,
};

const MAX_SPRING_CARDS = 36;
const DRAG_ACTIVATION_PX = 6;
const MAX_CONCURRENT_FLIGHTS = 8;

/**
 * In-place two-step delete button:
 * 1st click arms a 2.8s crimson confirmation pill (auto-resets on timeout/blur);
 * 2nd click triggers undoable soft-delete.
 */
const InlineConfirmDeleteButton: React.FC<{
  itemName: string;
  compact?: boolean;
  onConfirm: () => void;
}> = ({ itemName, compact = false, onConfirm }) => {
  const { t } = useI18n();
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmed(false), 2800);
    return () => clearTimeout(timer);
  }, [armed]);

  return (
    <motion.button
      layout
      type="button"
      data-no-drag="true"
      aria-label={
        armed ? `${t.stage.confirmRemove}: ${itemName}` : `${t.stage.removeImage}: ${itemName}`
      }
      title={armed ? t.stage.confirmRemove : t.stage.removeImage}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        if (armed) {
          setArmed(false);
          onConfirm();
        } else {
          setArmed(true);
        }
      }}
      onBlur={() => setArmed(false)}
      transition={{ type: 'spring', stiffness: 520, damping: 36 }}
      className={`inline-flex items-center justify-center gap-1 rounded-md backdrop-blur-md border transition-colors ${
        compact ? 'min-h-[24px] px-1.5 py-0.5 text-[10px]' : 'min-h-[26px] px-1.5 py-1 text-[10px]'
      } ${
        armed
          ? 'bg-red-500 text-white border-red-400 font-semibold shadow-lg px-2'
          : compact
            ? 'bg-white/[0.06] text-[#b8b8b8] border-transparent hover:bg-red-500/25 hover:text-red-300'
            : 'bg-black/72 text-[#e0e0e0] border-white/15 hover:bg-red-500/85 hover:border-red-400 hover:text-white'
      }`}
    >
      <Trash2 className="w-3 h-3 shrink-0" />
      {armed && <span className="whitespace-nowrap">{t.stage.confirmRemove}</span>}
    </motion.button>
  );
};

interface CardMenuState {
  imageId: string;
  x: number;
  y: number;
}

interface ActiveDragState {
  id: string;
  phase: 'dragging' | 'settling';
  originX: number;
  originY: number;
  originalFrame: CardFrame;
  capturedByShelf: boolean;
}

interface StageCardProps {
  item: ImageItem;
  frame: CardFrame;
  isSelected: boolean;
  isReference: boolean;
  isElevated: boolean;
  isDragging: boolean;
  isCapturedByShelf: boolean;
  isAnyDragActive: boolean;
  isNudgedTarget: boolean;
  isRecentlyRestored: boolean;
  justShelved: boolean;
  instantLayout: boolean;
  showChecker: boolean;
  dragOrigin: { x: number; y: number } | null;
  dragX: MotionValue<number>;
  dragY: MotionValue<number>;
  dragScale: MotionValue<number>;
  dragRotate: MotionValue<number>;
  onCardPointerDown: (e: React.PointerEvent<HTMLDivElement>, item: ImageItem, frame: CardFrame) => void;
  onCardClick: (id: string) => void;
  onCardDoubleClick: (id: string) => void;
  onOpenCardMenu: (imageId: string, x: number, y: number) => void;
  onShelveCard: (item: ImageItem, cardEl: HTMLElement | null) => void;
  onSetReference: (id: string) => void;
  onRemoveCard: (id: string) => void;
}

const StageCard: React.FC<StageCardProps> = React.memo(
  ({
    item,
    frame,
    isSelected,
    isReference,
    isElevated,
    isDragging,
    isCapturedByShelf,
    isAnyDragActive,
    isNudgedTarget,
    isRecentlyRestored,
    justShelved,
    instantLayout,
    showChecker,
    dragOrigin,
    dragX,
    dragY,
    dragScale,
    dragRotate,
    onCardPointerDown,
    onCardClick,
    onCardDoubleClick,
    onOpenCardMenu,
    onShelveCard,
    onSetReference,
    onRemoveCard,
  }) => {
    const { t } = useI18n();
    const cardRef = useRef<HTMLDivElement>(null);
    const [holdOriginal, setHoldOriginal] = useState(false);

    // Permanent per-card MotionValues from mount to unmount:
    // eliminates Framer Motion mid-lifecycle style/animate conflicts so X, Y, scale (1.032)
    // and pendulum rotate track 1:1 in all 2D directions with 0 React re-renders.
    const cardX = useMotionValue(frame.x);
    const cardY = useMotionValue(frame.y + 12);
    const cardScale = useMotionValue(0.92);
    const cardRotate = useMotionValue(0);
    const hasMountedRef = useRef(false);

    // Subtle 280ms amber ring pulse whenever a card newly becomes REF (no pixel fade)
    const prevRefState = useRef(isReference);
    const [refPulse, setRefPulse] = useState(false);
    useEffect(() => {
      if (isReference && !prevRefState.current) {
        setRefPulse(true);
        const timer = setTimeout(() => setRefPulse(false), 320);
        prevRefState.current = isReference;
        return () => clearTimeout(timer);
      }
      prevRefState.current = isReference;
    }, [isReference]);

    // Drive resting layout coordinates & nudge scale whenever NOT elevated
    useEffect(() => {
      if (isElevated) return;
      const targetScale = isNudgedTarget ? 0.985 : 1;

      if (!hasMountedRef.current) {
        hasMountedRef.current = true;
        if (instantLayout) {
          cardX.set(frame.x);
          cardY.set(frame.y);
          cardScale.set(targetScale);
          cardRotate.set(0);
        } else {
          cardX.set(frame.x);
          animate(cardY, frame.y, LAYOUT_SPRING);
          animate(cardScale, targetScale, LAYOUT_SPRING);
          cardRotate.set(0);
        }
        return;
      }

      if (instantLayout) {
        cardX.set(frame.x);
        cardY.set(frame.y);
        cardScale.set(targetScale);
        cardRotate.set(0);
      } else {
        animate(cardX, frame.x, LAYOUT_SPRING);
        animate(cardY, frame.y, LAYOUT_SPRING);
        animate(cardScale, targetScale, { type: 'spring', stiffness: 460, damping: 35 });
        if (Math.abs(cardRotate.get()) > 0.001) {
          animate(cardRotate, 0, { type: 'spring', stiffness: 460, damping: 35 });
        }
      }
    }, [
      isElevated,
      frame.x,
      frame.y,
      isNudgedTarget,
      instantLayout,
      cardX,
      cardY,
      cardScale,
      cardRotate,
    ]);

    // Pipe shared drag MotionValues directly into this card while elevated (0 React re-renders!)
    useEffect(() => {
      if (!isElevated) return;
      cardX.set(dragX.get());
      cardY.set(dragY.get());
      cardScale.set(dragScale.get());
      cardRotate.set(dragRotate.get());

      const unsubX = dragX.on('change', (v) => cardX.set(v));
      const unsubY = dragY.on('change', (v) => cardY.set(v));
      const unsubS = dragScale.on('change', (v) => cardScale.set(v));
      const unsubR = dragRotate.on('change', (v) => cardRotate.set(v));

      return () => {
        unsubX();
        unsubY();
        unsubS();
        unsubR();
      };
    }, [isElevated, dragX, dragY, dragScale, dragRotate, cardX, cardY, cardScale, cardRotate]);

    const positionTransition = instantLayout ? INSTANT_TRANSITION : LAYOUT_SPRING;
    const showControls = !isAnyDragActive && !isElevated;

    return (
      <motion.div
        ref={cardRef}
        data-stage-card-id={item.id}
        tabIndex={0}
        role="group"
        aria-label={`${item.name}${isReference ? t.stage.cardRefAria : ''}${isSelected ? t.stage.cardSelectedAria : ''}`}
        initial={{
          width: frame.width,
          height: frame.height,
          opacity: 0,
        }}
        animate={{
          width: frame.width,
          height: frame.height,
          opacity: 1,
        }}
        exit={
          justShelved
            ? { opacity: 0, transition: { duration: 0.04 } }
            : { opacity: 0, scale: 0.9, transition: EXIT_DELETE_TRANSITION }
        }
        transition={positionTransition}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          borderRadius: 8,
          x: cardX,
          y: cardY,
          scale: cardScale,
          rotate: cardRotate,
          zIndex: isElevated ? 50 : isSelected ? 4 : 1,
          pointerEvents: isElevated ? 'none' : 'auto',
          transformOrigin:
            isElevated && dragOrigin
              ? `${dragOrigin.x * 100}% ${dragOrigin.y * 100}%`
              : '50% 50%',
          willChange: isElevated ? 'transform' : undefined,
        }}
        onPointerDown={(e) => onCardPointerDown(e, item, frame)}
        onClick={() => onCardClick(item.id)}
        onDoubleClick={() => onCardDoubleClick(item.id)}
        onContextMenu={(e) => {
          e.preventDefault();
          onCardClick(item.id);
          onOpenCardMenu(item.id, e.clientX, e.clientY);
        }}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === 'Enter') {
            e.preventDefault();
            onCardDoubleClick(item.id);
          }
        }}
        className={`group overflow-hidden select-none transition-shadow duration-150 ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        } ${
          isElevated
            ? isCapturedByShelf
              ? 'shadow-[0_18px_40px_rgba(0,0,0,0.75)] ring-2 ring-white/55'
              : 'shadow-[0_24px_52px_-10px_rgba(0,0,0,0.78),0_0_0_1px_rgba(255,255,255,0.22)]'
            : isReference
              ? refPulse
                ? 'ring-2 ring-[#e5a93c] shadow-[0_0_0_5px_rgba(229,169,60,0.38)]'
                : 'ring-2 ring-[#e5a93c] shadow-[0_0_0_1px_rgba(229,169,60,0.4)]'
              : isRecentlyRestored
                ? 'ring-2 ring-white/90 shadow-[0_0_0_6px_rgba(255,255,255,0.22)]'
                : isSelected
                  ? 'ring-2 ring-white/85 shadow-xl'
                  : 'ring-1 ring-white/[0.08] hover:ring-white/25'
        }`}
      >
        <div
          className={`w-full h-full ${
            item.hasAlpha && showChecker ? 'alpha-checkerboard' : ''
          }`}
        >
          <GradedCanvas
            imageId={item.id}
            naturalWidth={item.naturalWidth}
            naturalHeight={item.naturalHeight}
            bypass={holdOriginal}
            maxDimension={960}
          />
        </div>

        {/* Top-Left Badges */}
        <div
          className={`absolute top-2 left-2 flex items-center gap-1.5 pointer-events-none transition-opacity duration-120 ${
            isCapturedByShelf ? 'opacity-0' : 'opacity-100'
          }`}
        >
          {isReference && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#e5a93c] text-[#111] text-[10px] font-bold tracking-wider shadow">
              <Star className="w-2.5 h-2.5 fill-current" />
              {t.common.refBadge}
            </span>
          )}
          {item.hasAlpha && (
            <span className="px-1.5 py-0.5 rounded bg-black/75 border border-white/15 text-[9px] font-mono text-[#e5e5e5]">
              {t.common.alphaTag}
            </span>
          )}
          {holdOriginal && (
            <span className="px-1.5 py-0.5 rounded bg-[#e5a93c] text-[#111] text-[10px] font-semibold">
              {t.common.original}
            </span>
          )}
        </div>

        {/* Shelve Capture Overlay Badge while hovering over Docked Shelf */}
        {isCapturedByShelf && (
          <div className="absolute inset-0 bg-black/45 flex items-center justify-center pointer-events-none">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#141414]/95 border border-white/35 text-white text-[12px] font-semibold shadow-2xl">
              <Ban className="w-3.5 h-3.5" />
              {t.stage.dropToShelveActive}
            </span>
          </div>
        )}

        {/* Top-Right Isolated In-Place Two-Step Delete */}
        {showControls && (
          <div
            data-no-drag="true"
            className={`absolute top-2 right-2 z-10 transition-opacity duration-150 ${
              isSelected
                ? 'opacity-100'
                : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
            }`}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
          >
            <InlineConfirmDeleteButton
              itemName={item.name}
              onConfirm={() => onRemoveCard(item.id)}
            />
          </div>
        )}

        {/* Compact Bottom Action Capsule — 4 core actions + overflow menu */}
        {showControls && (
          <div
            data-no-drag="true"
            className={`absolute bottom-8 right-2 flex items-center gap-1 p-1 rounded-lg bg-black/78 border border-white/12 shadow-lg transition-opacity duration-150 ${
              isSelected
                ? 'opacity-100 backdrop-blur-md'
                : 'opacity-0 group-hover:opacity-100 group-hover:backdrop-blur-md group-focus-within:opacity-100'
            }`}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              data-no-drag="true"
              aria-label={`${t.stage.setAsRef}: ${item.name}`}
              aria-pressed={isReference}
              onClick={() => onSetReference(item.id)}
              title={t.stage.setAsRef}
              className={`p-1 min-w-[26px] min-h-[26px] flex items-center justify-center rounded-md transition-colors ${
                isReference
                  ? 'bg-[#e5a93c] text-[#111]'
                  : 'text-[#e5e5e5] hover:bg-white/15 hover:text-white'
              }`}
            >
              <Star className={`w-3.5 h-3.5 ${isReference ? 'fill-current' : ''}`} />
            </button>

            <button
              type="button"
              data-no-drag="true"
              aria-label={`${t.stage.holdCardOriginal}: ${item.name}`}
              onPointerDown={(e) => {
                e.stopPropagation();
                setHoldOriginal(true);
              }}
              onPointerUp={() => setHoldOriginal(false)}
              onPointerLeave={() => setHoldOriginal(false)}
              onPointerCancel={() => setHoldOriginal(false)}
              title={t.stage.holdCardOriginal}
              className="p-1 min-w-[26px] min-h-[26px] flex items-center justify-center rounded-md text-[#e5e5e5] hover:bg-white/15 hover:text-white transition-colors"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              data-no-drag="true"
              aria-label={`${t.stage.focusCompare}: ${item.name}`}
              onClick={() => onCardDoubleClick(item.id)}
              title={t.stage.focusCompare}
              className="p-1 min-w-[26px] min-h-[26px] flex items-center justify-center rounded-md text-[#e5e5e5] hover:bg-white/15 hover:text-white transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              data-no-drag="true"
              aria-label={`${t.stage.excludeMatch}: ${item.name}`}
              onClick={() => onShelveCard(item, cardRef.current)}
              title={t.stage.excludeMatch}
              className="p-1 min-w-[26px] min-h-[26px] flex items-center justify-center rounded-md text-[#e5e5e5] hover:bg-white/15 hover:text-white transition-colors"
            >
              <Ban className="w-3.5 h-3.5" />
            </button>

            <div className="w-px h-4 bg-white/15 mx-0.5" />

            <button
              type="button"
              data-no-drag="true"
              aria-label={`${t.stage.moreActions}: ${item.name}`}
              title={t.stage.moreActions}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                onCardClick(item.id);
                onOpenCardMenu(item.id, rect.right, rect.top);
              }}
              className="p-1 min-w-[26px] min-h-[26px] flex items-center justify-center rounded-md text-[#d4d4d4] hover:bg-white/15 hover:text-white transition-colors"
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Bottom metadata bar */}
        <div
          className={`absolute inset-x-0 bottom-0 px-2.5 py-1.5 bg-gradient-to-t from-black/85 via-black/45 to-transparent flex items-center justify-between gap-2 pointer-events-none transition-opacity duration-150 ${
            isCapturedByShelf
              ? 'opacity-0'
              : isSelected && !isAnyDragActive
                ? 'opacity-100'
                : !isAnyDragActive
                  ? 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
                  : 'opacity-0'
          }`}
        >
          <div className="flex items-center gap-1 min-w-0">
            <GripVertical className="w-3 h-3 text-white/60 shrink-0" />
            <span className="text-[11px] font-medium text-white/95 truncate">{item.name}</span>
          </div>
          <span className="font-mono text-[10px] text-white/75 shrink-0 tabular-nums">
            {item.naturalWidth}×{item.naturalHeight}
          </span>
        </div>
      </motion.div>
    );
  }
);

StageCard.displayName = 'StageCard';

export const PosterStage: React.FC = () => {
  const { t } = useI18n();
  const prefersReducedMotion = useReducedMotion();

  const [isFileDragging, setIsFileDragging] = useState(false);
  const [gridContainerWidth, setGridContainerWidth] = useState(960);
  const [shelfOpen, setShelfOpen] = useState(false);
  const [cardMenu, setCardMenu] = useState<CardMenuState | null>(null);
  const [activeDrag, setActiveDrag] = useState<ActiveDragState | null>(null);
  const [previewOrderIds, setPreviewOrderIds] = useState<string[] | null>(null);
  const [insertionTarget, setInsertionTarget] = useState<InsertionTarget | null>(null);
  const [flights, setFlights] = useState<FlightGhost[]>([]);
  const [recentlyRestoredId, setRecentlyRestoredId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const gridInnerRef = useRef<HTMLDivElement>(null);
  const shelfRef = useRef<HTMLDivElement>(null);
  const shelfDropTargetRef = useRef<HTMLDivElement>(null);
  const cardMenuRef = useRef<HTMLDivElement>(null);

  // MotionValues driving the elevated dragged/settling card & zero-remount Shelf catch-pulse
  const dragX = useMotionValue(0);
  const dragY = useMotionValue(0);
  const dragScale = useMotionValue(1);
  const dragRotateTarget = useMotionValue(0);
  const dragRotate = useSpring(dragRotateTarget, { stiffness: 280, damping: 24, mass: 0.75 });
  const shelfPillScale = useMotionValue(1);
  const shelfStackScale = useMotionValue(1);

  // Imperative drag session refs (never trigger extra React renders)
  const pendingDragRef = useRef<{
    id: string;
    item: ImageItem;
    frame: CardFrame;
    startClientX: number;
    startClientY: number;
    grabOffsetX: number;
    grabOffsetY: number;
    originX: number;
    originY: number;
  } | null>(null);

  const activeDragRef = useRef<{
    id: string;
    item: ImageItem;
    originalFrame: CardFrame;
    grabOffsetX: number;
    grabOffsetY: number;
    originX: number;
    originY: number;
    lastClientX: number;
    lastClientY: number;
    lastMoveTs: number;
    vxSmooth: number;
    vySmooth: number;
    capturedByShelf: boolean;
    lastUniformSwap: { pairKey: string; x: number; y: number; ts: number } | null;
    rafId: number | null;
  } | null>(null);

  const suppressNextClickRef = useRef(false);
  const shelvedIdsRef = useRef<Set<string>>(new Set());
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restoreHaloTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Track continuous direct-manipulation changes (window resize / gap slider) for instant 0ms update
  const prevWidthRef = useRef(gridContainerWidth);
  const prevGapRef = useRef<number | null>(null);

  const images = useProjectStore((s) => s.images);
  const selectedImageId = useProjectStore((s) => s.selectedImageId);
  const referenceMode = useProjectStore((s) => s.referenceMode);
  const referenceImageId = useProjectStore((s) => s.referenceImageId);
  const canvasSettings = useProjectStore((s) => s.canvasSettings);
  const loadingFiles = useProjectStore((s) => s.loadingFiles);

  const importFiles = useProjectStore((s) => s.importFiles);
  const importViaNativePicker = useProjectStore((s) => s.importViaNativePicker);
  const loadDemoPack = useProjectStore((s) => s.loadDemoPack);
  const reorderImages = useProjectStore((s) => s.reorderImages);
  const commitActiveOrder = useProjectStore((s) => s.commitActiveOrder);
  const updateCanvasSettings = useProjectStore((s) => s.updateCanvasSettings);
  const setLayoutMode = useProjectStore((s) => s.setLayoutMode);
  const toggleImageIncluded = useProjectStore((s) => s.toggleImageIncluded);
  const restoreAllExcluded = useProjectStore((s) => s.restoreAllExcluded);
  const setReferenceImage = useProjectStore((s) => s.setReferenceImage);
  const setFocusedImage = useProjectStore((s) => s.setFocusedImage);
  const selectImage = useProjectStore((s) => s.selectImage);
  const removeImage = useProjectStore((s) => s.removeImage);
  const exportSingleImageById = useProjectStore((s) => s.exportSingleImageById);
  const exportCubeLutById = useProjectStore((s) => s.exportCubeLutById);
  const resetImageAdjustments = useProjectStore((s) => s.resetImageAdjustments);

  const activeImages = useMemo(() => images.filter((i) => i.includedInMatch), [images]);
  const excludedImages = useMemo(() => images.filter((i) => !i.includedInMatch), [images]);
  const parkedRef = useMemo(
    () =>
      referenceMode === 'single-image'
        ? (excludedImages.find((i) => i.id === referenceImageId) ?? null)
        : null,
    [referenceMode, excludedImages, referenceImageId]
  );

  // Ordered active images respecting local live previewOrderIds during Uniform drag
  const orderedActiveImages = useMemo(() => {
    if (!previewOrderIds) return activeImages;
    const byId = new Map(activeImages.map((i) => [i.id, i]));
    const ordered: ImageItem[] = [];
    const seen = new Set<string>();
    for (const id of previewOrderIds) {
      const it = byId.get(id);
      if (it) {
        ordered.push(it);
        seen.add(id);
      }
    }
    for (const it of activeImages) {
      if (!seen.has(it.id)) ordered.push(it);
    }
    return ordered;
  }, [activeImages, previewOrderIds]);

  const stageLayout = useMemo(
    () =>
      computeStageLayout(
        orderedActiveImages,
        canvasSettings.layoutMode,
        gridContainerWidth,
        canvasSettings.gridColumns,
        canvasSettings.gapPx
      ),
    [
      orderedActiveImages,
      canvasSettings.layoutMode,
      gridContainerWidth,
      canvasSettings.gridColumns,
      canvasSettings.gapPx,
    ]
  );

  // Keep latest values in refs for zero-stale pointer event handlers
  const stageLayoutRef = useRef(stageLayout);
  stageLayoutRef.current = stageLayout;
  const layoutModeRef = useRef(canvasSettings.layoutMode);
  layoutModeRef.current = canvasSettings.layoutMode;
  const gapPxRef = useRef(canvasSettings.gapPx);
  gapPxRef.current = canvasSettings.gapPx;
  const gridColsRef = useRef(canvasSettings.gridColumns);
  gridColsRef.current = canvasSettings.gridColumns;
  const gridWidthRef = useRef(gridContainerWidth);
  gridWidthRef.current = gridContainerWidth;
  const activeImagesRef = useRef(activeImages);
  activeImagesRef.current = activeImages;
  const previewOrderIdsRef = useRef(previewOrderIds);
  previewOrderIdsRef.current = previewOrderIds;
  const insertionTargetRef = useRef(insertionTarget);
  insertionTargetRef.current = insertionTarget;
  const reducedMotionRef = useRef(Boolean(prefersReducedMotion));
  reducedMotionRef.current = Boolean(prefersReducedMotion);

  // Instant 1:1 update on continuous resize / gap scrub; critically damped spring on discrete actions
  const isContinuousTransform =
    prevWidthRef.current !== gridContainerWidth ||
    (prevGapRef.current !== null && prevGapRef.current !== canvasSettings.gapPx);

  useEffect(() => {
    prevWidthRef.current = gridContainerWidth;
    prevGapRef.current = canvasSettings.gapPx;
  }, [gridContainerWidth, canvasSettings.gapPx]);

  const instantLayout =
    Boolean(prefersReducedMotion) ||
    isContinuousTransform ||
    orderedActiveImages.length > MAX_SPRING_CARDS;

  // Close shelf popover automatically when empty or on outside click / Escape
  useEffect(() => {
    if (excludedImages.length === 0 && shelfOpen) {
      setShelfOpen(false);
    }
  }, [excludedImages.length, shelfOpen]);

  useEffect(() => {
    if (!shelfOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!shelfRef.current?.contains(e.target as Node)) {
        setShelfOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShelfOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [shelfOpen]);

  // Track exact inner grid width via ResizeObserver
  useEffect(() => {
    const el = gridInnerRef.current;
    if (!el) return;

    const updateWidth = (w: number) => {
      const rounded = Math.floor(w);
      if (rounded > 0) {
        setGridContainerWidth((prev) => (prev === rounded ? prev : rounded));
      }
    };

    updateWidth(el.clientWidth);

    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        updateWidth(entry.contentRect.width);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [activeImages.length > 0]);

  const openCardMenu = useCallback((imageId: string, clientX: number, clientY: number) => {
    const MENU_W = 212;
    const MENU_H = 264;
    const x = Math.min(window.innerWidth - MENU_W - 12, Math.max(12, clientX));
    const y = Math.min(window.innerHeight - MENU_H - 12, Math.max(54, clientY));
    setCardMenu({ imageId, x, y });
  }, []);

  useEffect(() => {
    if (!cardMenu) return;
    const close = (e: MouseEvent) => {
      if (!cardMenuRef.current?.contains(e.target as Node)) {
        setCardMenu(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCardMenu(null);
    };
    const onScroll = () => setCardMenu(null);
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [cardMenu]);

  // Spawn a concurrent graded-canvas flight ghost into the bottom Shelf
  const launchShelfFlight = useCallback(
    (
      item: ImageItem,
      fromRect: { left: number; top: number; width: number; height: number },
      fastTuck = false
    ) => {
      if (reducedMotionRef.current) return;
      const anchorEl = shelfDropTargetRef.current;
      if (!anchorEl) return;
      const targetRect = anchorEl.getBoundingClientRect();
      const toPoint = {
        x: targetRect.left + Math.min(24, targetRect.width / 2),
        y: targetRect.top + targetRect.height / 2,
      };
      const dist = Math.hypot(
        toPoint.x - (fromRect.left + fromRect.width / 2),
        toPoint.y - (fromRect.top + fromRect.height / 2)
      );
      const durationSec = fastTuck
        ? 0.16
        : Math.max(0.23, Math.min(0.32, (200 + dist * 0.08) / 1000));
      const snapshot = captureGradedCardSnapshot(item.id, item.proxyBitmap, 240);
      const isRef =
        useProjectStore.getState().referenceMode === 'single-image' &&
        useProjectStore.getState().referenceImageId === item.id;

      const flightId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `fl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      setFlights((prev) => [
        ...prev.slice(-(MAX_CONCURRENT_FLIGHTS - 1)),
        { flightId, snapshot, fromRect, toPoint, durationSec, isRef },
      ]);
    },
    []
  );

  const triggerShelfCatchPulse = useCallback(() => {
    if (reducedMotionRef.current) return;
    animate(shelfPillScale, [1, 1.032, 1], {
      duration: 0.28,
      ease: [0.22, 1, 0.36, 1],
    });
    animate(shelfStackScale, [1, 1.14, 1], {
      duration: 0.3,
      ease: [0.22, 1, 0.36, 1],
    });
  }, [shelfPillScale, shelfStackScale]);

  const handleFlightArrive = useCallback(
    (flightId: string) => {
      setFlights((prev) => prev.filter((f) => f.flightId !== flightId));
      triggerShelfCatchPulse();
    },
    [triggerShelfCatchPulse]
  );

  const handleShelveCard = useCallback(
    (item: ImageItem, cardEl: HTMLElement | null) => {
      const rect = cardEl?.getBoundingClientRect();
      shelvedIdsRef.current.add(item.id);
      if (rect && rect.width > 0 && rect.height > 0) {
        launchShelfFlight(item, {
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
        });
      } else {
        triggerShelfCatchPulse();
      }
      toggleImageIncluded(item.id);
      setTimeout(() => shelvedIdsRef.current.delete(item.id), 250);
    },
    [launchShelfFlight, toggleImageIncluded, triggerShelfCatchPulse]
  );

  const handleRestoreFromShelf = useCallback(
    (id: string) => {
      toggleImageIncluded(id);
      setRecentlyRestoredId(id);
      if (restoreHaloTimerRef.current) clearTimeout(restoreHaloTimerRef.current);
      restoreHaloTimerRef.current = setTimeout(() => {
        setRecentlyRestoredId((prev) => (prev === id ? null : prev));
      }, 650);
    },
    [toggleImageIncluded]
  );

  // Helper: evaluate shelf capture hysteresis + grid hit-test for current pointer
  const evaluateDragHitTest = useCallback(
    (clientX: number, clientY: number) => {
      const session = activeDragRef.current;
      const innerEl = gridInnerRef.current;
      if (!session || !innerEl) return;

      // 1. Magnetic Shelf Capture (pointer coordinate with 24px enter / 44px exit hysteresis)
      const shelfEl = shelfDropTargetRef.current;
      let nextCaptured = session.capturedByShelf;
      if (shelfEl) {
        const sr = shelfEl.getBoundingClientRect();
        const dx = clientX < sr.left ? sr.left - clientX : clientX > sr.right ? clientX - sr.right : 0;
        const dy = clientY < sr.top ? sr.top - clientY : clientY > sr.bottom ? clientY - sr.bottom : 0;
        const dist = Math.hypot(dx, dy);
        if (!session.capturedByShelf && dist <= 24) {
          nextCaptured = true;
        } else if (session.capturedByShelf && dist > 44) {
          nextCaptured = false;
        }
      } else {
        nextCaptured = false;
      }

      if (nextCaptured !== session.capturedByShelf) {
        session.capturedByShelf = nextCaptured;
        setActiveDrag((prev) => (prev ? { ...prev, capturedByShelf: nextCaptured } : prev));
        if (nextCaptured) {
          animate(dragScale, 0.34, { type: 'spring', stiffness: 380, damping: 32 });
          dragRotateTarget.set(0);
          setInsertionTarget(null);
        } else {
          animate(dragScale, 1.032, { type: 'spring', stiffness: 460, damping: 34 });
        }
      }

      if (nextCaptured) return;

      // 2. Grid Reorder Hit-Testing in gridInnerRef local coordinates
      const innerRect = innerEl.getBoundingClientRect();
      const pointerStageX = clientX - innerRect.left;
      const pointerStageY = clientY - innerRect.top;
      const mode = layoutModeRef.current;

      if (mode === 'uniform') {
        const hoverFrame = findUniformHoverTarget(
          pointerStageX,
          pointerStageY,
          stageLayoutRef.current.orderedFrames,
          session.id
        );
        if (!hoverFrame) return;

        const currentIds =
          previewOrderIdsRef.current ?? activeImagesRef.current.map((i) => i.id);
        const fromIdx = currentIds.indexOf(session.id);
        const toIdx = currentIds.indexOf(hoverFrame.id);
        if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return;

        const pairKey = `${Math.min(fromIdx, toIdx)}:${Math.max(fromIdx, toIdx)}`;
        const now = performance.now();
        if (
          session.lastUniformSwap &&
          session.lastUniformSwap.pairKey === pairKey &&
          now - session.lastUniformSwap.ts < 280 &&
          Math.hypot(
            clientX - session.lastUniformSwap.x,
            clientY - session.lastUniformSwap.y
          ) < 24
        ) {
          return;
        }

        const side: 'before' | 'after' = fromIdx < toIdx ? 'after' : 'before';
        const nextIds = reorderIdList(currentIds, session.id, hoverFrame.id, side);
        if (nextIds !== currentIds) {
          session.lastUniformSwap = { pairKey, x: clientX, y: clientY, ts: now };
          previewOrderIdsRef.current = nextIds;
          setPreviewOrderIds(nextIds);
        }
      } else {
        // Masonry / Justified: Freeze background wall and show surgical 2px luminous hairline
        const target = findInsertionTarget(
          pointerStageX,
          pointerStageY,
          stageLayoutRef.current.orderedFrames,
          session.id,
          mode,
          gapPxRef.current
        );
        const prev = insertionTargetRef.current;
        if (
          prev?.targetId !== target?.targetId ||
          prev?.side !== target?.side
        ) {
          setInsertionTarget(target);
        }
      }
    },
    [dragScale, dragRotateTarget]
  );

  // End or cancel an active drag with velocity-handoff spring landing
  const finishDragSession = useCallback(
    (cancelled: boolean) => {
      const session = activeDragRef.current;
      pendingDragRef.current = null;
      if (!session) return;

      if (session.rafId !== null) {
        cancelAnimationFrame(session.rafId);
        session.rafId = null;
      }
      document.body.style.userSelect = '';

      const dragId = session.id;
      const releaseVx = session.vxSmooth;
      const releaseVy = session.vySmooth;
      const wasCapturedByShelf = !cancelled && session.capturedByShelf;
      const pendingInsertion = !cancelled ? insertionTargetRef.current : null;
      const pendingUniformOrder = !cancelled ? previewOrderIdsRef.current : null;

      activeDragRef.current = null;
      setInsertionTarget(null);

      // Case A: Dropped directly onto the Docked Excluded Shelf
      if (wasCapturedByShelf) {
        const innerRect = gridInnerRef.current?.getBoundingClientRect();
        const curScale = dragScale.get();
        const scaledW = session.originalFrame.width * curScale;
        const scaledH = session.originalFrame.height * curScale;
        const anchorX =
          (innerRect?.left ?? 0) +
          dragX.get() +
          session.originalFrame.width * session.originX;
        const anchorY =
          (innerRect?.top ?? 0) +
          dragY.get() +
          session.originalFrame.height * session.originY;

        shelvedIdsRef.current.add(dragId);
        launchShelfFlight(
          session.item,
          {
            left: anchorX - scaledW * session.originX,
            top: anchorY - scaledH * session.originY,
            width: scaledW,
            height: scaledH,
          },
          true
        );
        setPreviewOrderIds(null);
        setActiveDrag(null);
        dragRotateTarget.set(0);
        toggleImageIncluded(dragId);
        setTimeout(() => shelvedIdsRef.current.delete(dragId), 250);
        return;
      }

      // Case B: Determine post-drop target frame synchronously for zero-teleport landing
      let destFrame: CardFrame = session.originalFrame;

      if (!cancelled) {
        if (layoutModeRef.current === 'uniform' && pendingUniformOrder) {
          const orderedItems = pendingUniformOrder
            .map((id) => activeImagesRef.current.find((it) => it.id === id))
            .filter((it): it is ImageItem => Boolean(it));
          const postLayout = computeStageLayout(
            orderedItems,
            'uniform',
            gridWidthRef.current,
            gridColsRef.current,
            gapPxRef.current
          );
          destFrame = postLayout.frames.get(dragId) ?? session.originalFrame;
          commitActiveOrder(pendingUniformOrder);
        } else if (pendingInsertion) {
          const baseIds = activeImagesRef.current.map((i) => i.id);
          const nextIds = reorderIdList(
            baseIds,
            dragId,
            pendingInsertion.targetId,
            pendingInsertion.side
          );
          const orderedItems = nextIds
            .map((id) => activeImagesRef.current.find((it) => it.id === id))
            .filter((it): it is ImageItem => Boolean(it));
          const postLayout = computeStageLayout(
            orderedItems,
            layoutModeRef.current,
            gridWidthRef.current,
            gridColsRef.current,
            gapPxRef.current
          );
          destFrame = postLayout.frames.get(dragId) ?? session.originalFrame;
          reorderImages(dragId, pendingInsertion.targetId, pendingInsertion.side);
        }
      }

      setPreviewOrderIds(null);

      // Velocity-handoff spring settle into exact destination slot
      if (reducedMotionRef.current) {
        dragX.set(destFrame.x);
        dragY.set(destFrame.y);
        dragScale.set(1);
        dragRotateTarget.set(0);
        setActiveDrag(null);
        return;
      }

      setActiveDrag({
        id: dragId,
        phase: 'settling',
        originX: session.originX,
        originY: session.originY,
        originalFrame: destFrame,
        capturedByShelf: false,
      });

      dragRotateTarget.set(0);

      const springCfgX = {
        type: 'spring' as const,
        stiffness: 440,
        damping: 36,
        mass: 0.85,
        velocity: Math.max(-1800, Math.min(1800, releaseVx)),
      };
      const springCfgY = {
        type: 'spring' as const,
        stiffness: 440,
        damping: 36,
        mass: 0.85,
        velocity: Math.max(-1800, Math.min(1800, releaseVy)),
      };

      const animX = animate(dragX, destFrame.x, springCfgX);
      const animY = animate(dragY, destFrame.y, springCfgY);
      const animS = animate(dragScale, 1, { type: 'spring', stiffness: 480, damping: 36 });

      let settled = false;
      const completeSettle = () => {
        if (settled) return;
        settled = true;
        if (settleTimerRef.current) {
          clearTimeout(settleTimerRef.current);
          settleTimerRef.current = null;
        }
        setActiveDrag((prev) => (prev?.id === dragId && prev.phase === 'settling' ? null : prev));
      };

      void Promise.all([animX.finished, animY.finished, animS.finished]).then(completeSettle);
      settleTimerRef.current = setTimeout(completeSettle, 420);
    },
    [
      dragX,
      dragY,
      dragScale,
      dragRotateTarget,
      launchShelfFlight,
      toggleImageIncluded,
      commitActiveOrder,
      reorderImages,
    ]
  );

  // Global pointer listeners for pending & active drag sessions
  useEffect(() => {
    const startRafLoop = () => {
      let lastFrameTs = performance.now();

      const tick = (now: number) => {
        const session = activeDragRef.current;
        if (!session) return;

        const dtSec = Math.min(0.05, Math.max(0.004, (now - lastFrameTs) / 1000));
        lastFrameTs = now;

        // 1. Pendulum idle velocity decay so tilt NEVER freezes mid-air
        if (now - session.lastMoveTs > 22 && Math.abs(session.vxSmooth) > 1) {
          session.vxSmooth *= 0.82;
          if (Math.abs(session.vxSmooth) < 6) session.vxSmooth = 0;
          if (!session.capturedByShelf && !reducedMotionRef.current) {
            const leverage = 0.65 + (1 - session.originY) * 0.45;
            dragRotateTarget.set(Math.tanh((session.vxSmooth * leverage) / 1350) * 2.1);
          }
        }

        // 2. Asymmetric edge auto-scroll (top 72px, bottom 96px above floating dock)
        const scrollEl = scrollContainerRef.current;
        const innerEl = gridInnerRef.current;
        if (scrollEl && innerEl && !session.capturedByShelf) {
          const sr = scrollEl.getBoundingClientRect();
          const topZone = 72;
          const bottomZone = 96;
          let scrollDelta = 0;

          if (session.lastClientY < sr.top + topZone) {
            const tNorm = Math.min(1, Math.max(0, (sr.top + topZone - session.lastClientY) / topZone));
            scrollDelta = -(tNorm * tNorm) * 920 * dtSec;
          } else if (session.lastClientY > sr.bottom - bottomZone) {
            const tNorm = Math.min(
              1,
              Math.max(0, (session.lastClientY - (sr.bottom - bottomZone)) / bottomZone)
            );
            scrollDelta = tNorm * tNorm * 920 * dtSec;
          }

          if (Math.abs(scrollDelta) > 0.25) {
            const prevTop = scrollEl.scrollTop;
            scrollEl.scrollTop = prevTop + scrollDelta;
            if (scrollEl.scrollTop !== prevTop) {
              const innerRect = innerEl.getBoundingClientRect();
              dragY.set(session.lastClientY - innerRect.top - session.grabOffsetY);
              evaluateDragHitTest(session.lastClientX, session.lastClientY);
            }
          }
        }

        session.rafId = requestAnimationFrame(tick);
      };

      const session = activeDragRef.current;
      if (session) {
        session.rafId = requestAnimationFrame(tick);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const pending = pendingDragRef.current;
      if (pending && !activeDragRef.current) {
        const dist = Math.hypot(
          e.clientX - pending.startClientX,
          e.clientY - pending.startClientY
        );
        if (dist < DRAG_ACTIVATION_PX) return;

        // Crossed 6px hysteresis -> promote to active physical drag!
        const innerEl = gridInnerRef.current;
        if (!innerEl) {
          pendingDragRef.current = null;
          return;
        }
        const innerRect = innerEl.getBoundingClientRect();
        const startStageX = e.clientX - innerRect.left - pending.grabOffsetX;
        const startStageY = e.clientY - innerRect.top - pending.grabOffsetY;

        suppressNextClickRef.current = true;
        setCardMenu(null);
        setShelfOpen(false);
        document.body.style.userSelect = 'none';

        dragX.set(startStageX);
        dragY.set(startStageY);
        dragScale.set(1);
        dragRotateTarget.set(0);

        if (!reducedMotionRef.current) {
          animate(dragScale, 1.032, { type: 'spring', stiffness: 500, damping: 34 });
        }

        activeDragRef.current = {
          id: pending.id,
          item: pending.item,
          originalFrame: pending.frame,
          grabOffsetX: pending.grabOffsetX,
          grabOffsetY: pending.grabOffsetY,
          originX: pending.originX,
          originY: pending.originY,
          lastClientX: e.clientX,
          lastClientY: e.clientY,
          lastMoveTs: performance.now(),
          vxSmooth: 0,
          vySmooth: 0,
          capturedByShelf: false,
          lastUniformSwap: null,
          rafId: null,
        };
        pendingDragRef.current = null;

        setActiveDrag({
          id: activeDragRef.current.id,
          phase: 'dragging',
          originX: activeDragRef.current.originX,
          originY: activeDragRef.current.originY,
          originalFrame: activeDragRef.current.originalFrame,
          capturedByShelf: false,
        });

        startRafLoop();
        evaluateDragHitTest(e.clientX, e.clientY);
        return;
      }

      const session = activeDragRef.current;
      const innerEl = gridInnerRef.current;
      if (!session || !innerEl) return;

      const now = performance.now();
      const dtSec = Math.max(0.004, (now - session.lastMoveTs) / 1000);
      const rawVx = (e.clientX - session.lastClientX) / dtSec;
      const rawVy = (e.clientY - session.lastClientY) / dtSec;

      session.vxSmooth = session.vxSmooth * 0.75 + rawVx * 0.25;
      session.vySmooth = session.vySmooth * 0.75 + rawVy * 0.25;
      session.lastClientX = e.clientX;
      session.lastClientY = e.clientY;
      session.lastMoveTs = now;

      const innerRect = innerEl.getBoundingClientRect();
      dragX.set(e.clientX - innerRect.left - session.grabOffsetX);
      dragY.set(e.clientY - innerRect.top - session.grabOffsetY);

      if (!session.capturedByShelf && !reducedMotionRef.current) {
        const leverage = 0.65 + (1 - session.originY) * 0.45;
        dragRotateTarget.set(Math.tanh((session.vxSmooth * leverage) / 1350) * 2.1);
      }

      evaluateDragHitTest(e.clientX, e.clientY);
    };

    const onPointerUp = () => {
      if (pendingDragRef.current) {
        pendingDragRef.current = null;
      }
      if (activeDragRef.current) {
        finishDragSession(false);
      }
    };

    const onCancel = () => {
      pendingDragRef.current = null;
      if (activeDragRef.current) {
        finishDragSession(true);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && activeDragRef.current) {
        e.preventDefault();
        e.stopPropagation();
        finishDragSession(true);
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('blur', onCancel);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('blur', onCancel);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [dragX, dragY, dragScale, dragRotateTarget, evaluateDragHitTest, finishDragSession]);

  // Cleanup any timers on unmount
  useEffect(() => {
    return () => {
      if (activeDragRef.current?.rafId) {
        cancelAnimationFrame(activeDragRef.current.rafId);
      }
      if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
      if (restoreHaloTimerRef.current) clearTimeout(restoreHaloTimerRef.current);
      document.body.style.userSelect = '';
    };
  }, []);

  const handleCardPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>, item: ImageItem, frame: CardFrame) => {
      if (e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, a, input, select, textarea, [data-no-drag="true"]')) {
        return;
      }
      const cardRect = e.currentTarget.getBoundingClientRect();
      if (cardRect.width <= 0 || cardRect.height <= 0) return;

      const grabOffsetX = e.clientX - cardRect.left;
      const grabOffsetY = e.clientY - cardRect.top;
      const originX = Math.max(0.05, Math.min(0.95, grabOffsetX / cardRect.width));
      const originY = Math.max(0.05, Math.min(0.95, grabOffsetY / cardRect.height));

      pendingDragRef.current = {
        id: item.id,
        item,
        frame,
        startClientX: e.clientX,
        startClientY: e.clientY,
        grabOffsetX,
        grabOffsetY,
        originX,
        originY,
      };
    },
    []
  );

  const handleCardClick = useCallback(
    (id: string) => {
      if (suppressNextClickRef.current) {
        suppressNextClickRef.current = false;
        return;
      }
      selectImage(id);
    },
    [selectImage]
  );

  const handleCardDoubleClick = useCallback(
    (id: string) => {
      if (suppressNextClickRef.current) return;
      setFocusedImage(id);
    },
    [setFocusedImage]
  );

  const isExternalFileDrag = (e: React.DragEvent) => {
    if (activeDragRef.current || pendingDragRef.current) return false;
    return e.dataTransfer.types.includes('Files');
  };

  const handleDropFiles = (e: React.DragEvent) => {
    setIsFileDragging(false);
    if (!isExternalFileDrag(e)) return;
    e.preventDefault();
    if (isMyGo()) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void importFiles(e.dataTransfer.files, undefined, { source: 'drop' });
    }
  };

  const handleEmptyImportClick = () => {
    if (getHostBridge().capabilities.supportsNativeFilePicker) {
      void importViaNativePicker();
    } else {
      fileInputRef.current?.click();
    }
  };

  const cardMenuTarget = cardMenu ? (images.find((i) => i.id === cardMenu.imageId) ?? null) : null;
  const isDraggingCard = activeDrag?.phase === 'dragging';
  const showDragDropWell = Boolean(isDraggingCard && excludedImages.length === 0);

  return (
    <main
      data-tour="poster-stage"
      className="relative flex-1 h-full overflow-hidden flex flex-col transition-colors duration-150"
      style={{ backgroundColor: canvasSettings.bgColor }}
      onDragOver={(e) => {
        if (isExternalFileDrag(e)) {
          e.preventDefault();
          if (!isFileDragging) setIsFileDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsFileDragging(false);
        }
      }}
      onDrop={handleDropFiles}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) void importFiles(e.target.files, undefined, { source: 'picker' });
          e.target.value = '';
        }}
      />

      {/* Full-stage Dropzone Overlay (external OS files only) */}
      <AnimatePresence>
        {isFileDragging && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-3 z-40 rounded-2xl border-2 border-dashed border-white/60 bg-black/75 backdrop-blur-md flex flex-col items-center justify-center gap-3 pointer-events-none"
          >
            <Upload className="w-10 h-10 text-white" />
            <p className="text-[15px] font-semibold text-white">{t.stage.dropTitle}</p>
            <p className="text-[12px] text-[#bdbdbd]">{t.stage.dropSub}</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Scrollable Stage */}
      {images.length === 0 ? (
        <div className="flex-1 flex items-center justify-center p-8">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            className="w-full max-w-[540px] rounded-2xl bg-[#141414]/95 border border-white/[0.09] p-8 text-center shadow-2xl"
          >
            <div className="w-12 h-12 mx-auto rounded-xl bg-[#1f1f1f] border border-white/[0.1] flex items-center justify-center mb-4">
              <Sparkles className="w-5 h-5 text-[#f0f0f0]" />
            </div>

            <h1 className="text-[19px] font-semibold tracking-tight text-[#f4f4f4]">
              {t.stage.emptyTitle}
            </h1>
            <p className="text-[12px] text-[#a8a8a8] mt-2 leading-relaxed max-w-[430px] mx-auto">
              {t.stage.emptyDesc}
            </p>

            <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px] text-[#a3a3a3]">
              {t.stage.pipelineSteps.map((step) => (
                <div
                  key={step}
                  className="py-1.5 px-2 rounded-md bg-[#1a1a1a] border border-white/[0.06]"
                >
                  {step}
                </div>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                disabled={loadingFiles}
                onClick={handleEmptyImportClick}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#f0f0f0] hover:bg-white text-[#111] text-[12px] font-semibold transition-colors"
              >
                <Upload className="w-4 h-4" />
                {t.stage.pickOrDrop}
              </button>

              <button
                type="button"
                disabled={loadingFiles}
                onClick={() => void loadDemoPack()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#202020] hover:bg-[#2a2a2a] border border-white/[0.1] text-[#e8e8e8] text-[12px] font-medium transition-colors"
              >
                <Sparkles className="w-4 h-4 text-[#e5a93c]" />
                {loadingFiles ? t.stage.loadingDemo : t.stage.loadDemo}
              </button>
            </div>

            <p className="mt-4 text-[11px] text-[#969696]">{t.stage.emptyFooter}</p>
          </motion.div>
        </div>
      ) : activeImages.length === 0 ? (
        <div className="flex-1 flex items-center justify-center p-8 pb-24">
          <div className="w-full max-w-[420px] rounded-2xl bg-[#141414]/95 border border-white/[0.09] p-6 text-center shadow-2xl">
            <div className="w-10 h-10 mx-auto rounded-xl bg-[#1f1f1f] border border-white/[0.1] flex items-center justify-center mb-3">
              <Ban className="w-4 h-4 text-[#bdbdbd]" />
            </div>
            <h2 className="text-[15px] font-semibold text-[#f2f2f2]">
              {t.stage.shelfEmptyAllTitle}
            </h2>
            <p className="text-[12px] text-[#9e9e9e] mt-1.5 leading-relaxed">
              {t.stage.shelfEmptyAllDesc}
            </p>
            <button
              type="button"
              onClick={restoreAllExcluded}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#efefef] hover:bg-white text-[#111] text-[12px] font-semibold transition-colors"
            >
              <Undo2 className="w-3.5 h-3.5" />
              {t.stage.restoreAll}
            </button>
          </div>
        </div>
      ) : (
        <div ref={scrollContainerRef} className="flex-1 overflow-y-auto p-6 pb-28">
          {/* Unified Flat 2D Positioned Stage — ZERO React/canvas remounts across all 3 layout modes */}
          <div
            ref={gridInnerRef}
            className="relative w-full"
            style={{ height: Math.max(120, stageLayout.totalHeight) }}
          >
            {/* Recessed Ghost Target Slot underneath the elevated dragged card */}
            {isDraggingCard && activeDrag && (() => {
              const ghostFrame =
                stageLayout.frames.get(activeDrag.id) ?? activeDrag.originalFrame;
              return (
                <motion.div
                  aria-hidden="true"
                  animate={{
                    x: ghostFrame.x,
                    y: ghostFrame.y,
                    width: ghostFrame.width,
                    height: ghostFrame.height,
                    opacity: activeDrag.capturedByShelf ? 0.1 : 1,
                  }}
                  transition={instantLayout ? INSTANT_TRANSITION : LAYOUT_SPRING}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    borderRadius: 8,
                    zIndex: 0,
                  }}
                  className="pointer-events-none border border-dashed border-white/25 bg-white/[0.04]"
                />
              );
            })()}

            {/* Surgical 2px Luminous Insertion Hairline (Masonry & Justified frozen-wall drag) */}
            <AnimatePresence>
              {isDraggingCard && insertionTarget && (
                <motion.div
                  key="insertion-hairline"
                  aria-hidden="true"
                  initial={{ opacity: 0, scale: 0.92 }}
                  animate={{
                    opacity: 1,
                    scale: 1,
                    x: insertionTarget.hairline.x,
                    y: insertionTarget.hairline.y,
                    width: insertionTarget.hairline.width,
                    height: insertionTarget.hairline.height,
                  }}
                  exit={{ opacity: 0, transition: { duration: 0.1 } }}
                  transition={{ type: 'spring', stiffness: 580, damping: 38 }}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    zIndex: 45,
                  }}
                  className="pointer-events-none rounded-full bg-[#f5f5f5] shadow-[0_0_12px_rgba(255,255,255,0.55)]"
                >
                  {/* Crisp precision end-caps */}
                  <span
                    className={`absolute w-2 h-2 rounded-full bg-[#f5f5f5] shadow ${
                      insertionTarget.hairline.orientation === 'horizontal'
                        ? '-left-1 top-1/2 -translate-y-1/2'
                        : '-top-1 left-1/2 -translate-x-1/2'
                    }`}
                  />
                  <span
                    className={`absolute w-2 h-2 rounded-full bg-[#f5f5f5] shadow ${
                      insertionTarget.hairline.orientation === 'horizontal'
                        ? '-right-1 top-1/2 -translate-y-1/2'
                        : '-bottom-1 left-1/2 -translate-x-1/2'
                    }`}
                  />
                </motion.div>
              )}
            </AnimatePresence>

            {/* Single Flat List of Active Poster Cards */}
            <AnimatePresence initial={false}>
              {orderedActiveImages.map((item) => {
                const frame = stageLayout.frames.get(item.id);
                if (!frame) return null;
                const isElevated = activeDrag?.id === item.id;
                const isDraggingThis = isElevated && activeDrag?.phase === 'dragging';
                const isCaptured = isDraggingThis && Boolean(activeDrag?.capturedByShelf);
                const isNudged = Boolean(
                  isDraggingCard &&
                    insertionTarget?.targetId === item.id &&
                    !activeDrag?.capturedByShelf
                );

                return (
                  <StageCard
                    key={item.id}
                    item={item}
                    frame={frame}
                    isSelected={selectedImageId === item.id}
                    isReference={
                      referenceMode === 'single-image' && referenceImageId === item.id
                    }
                    isElevated={isElevated}
                    isDragging={isDraggingThis}
                    isCapturedByShelf={isCaptured}
                    isAnyDragActive={Boolean(isDraggingCard)}
                    isNudgedTarget={isNudged}
                    isRecentlyRestored={recentlyRestoredId === item.id}
                    justShelved={shelvedIdsRef.current.has(item.id)}
                    instantLayout={instantLayout}
                    showChecker={canvasSettings.showAlphaChecker}
                    dragOrigin={
                      isElevated && activeDrag
                        ? { x: activeDrag.originX, y: activeDrag.originY }
                        : null
                    }
                    dragX={dragX}
                    dragY={dragY}
                    dragScale={dragScale}
                    dragRotate={dragRotate}
                    onCardPointerDown={handleCardPointerDown}
                    onCardClick={handleCardClick}
                    onCardDoubleClick={handleCardDoubleClick}
                    onOpenCardMenu={openCardMenu}
                    onShelveCard={handleShelveCard}
                    onSetReference={setReferenceImage}
                    onRemoveCard={removeImage}
                  />
                );
              })}
            </AnimatePresence>
          </div>
        </div>
      )}

      {/* Floating Bottom Canvas Control Dock + Always-Anchored Excluded Shelf */}
      {images.length > 0 && (
        <div className="absolute bottom-4 left-4 right-4 z-20 pointer-events-none flex items-center justify-start flex-wrap gap-2">
          <div className="pointer-events-auto max-w-full flex flex-wrap items-center gap-x-2.5 gap-y-1.5 px-3 py-1.5 rounded-xl bg-[#141414]/96 backdrop-blur-md border border-white/[0.14] shadow-2xl select-none text-[11px] text-[#c4c4c4]">
            <div className="flex items-center gap-0.5 pr-2 border-r border-white/[0.1] shrink-0">
              {(
                [
                  { id: 'masonry', icon: Columns3, title: t.stage.layoutMasonry },
                  { id: 'uniform', icon: LayoutGrid, title: t.stage.layoutUniform },
                  { id: 'justified', icon: AlignJustify, title: t.stage.layoutJustified },
                ] as const
              ).map(({ id, icon: Icon, title }) => (
                <button
                  key={id}
                  type="button"
                  aria-label={title}
                  aria-pressed={canvasSettings.layoutMode === id}
                  title={title}
                  onClick={() => setLayoutMode(id)}
                  className={`p-1.5 min-w-[28px] min-h-[28px] flex items-center justify-center rounded-md transition-colors ${
                    canvasSettings.layoutMode === id
                      ? 'bg-[#efefef] text-[#111]'
                      : 'text-[#a6a6a6] hover:text-white hover:bg-white/[0.07]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              ))}
            </div>

            {canvasSettings.layoutMode !== 'justified' && (
              <div className="flex items-center gap-1.5 pr-2 border-r border-white/[0.1] shrink-0">
                <label htmlFor="dock-grid-cols" className="text-[10px] text-[#b0b0b0]">
                  {t.stage.columns}
                </label>
                <input
                  id="dock-grid-cols"
                  type="range"
                  min={2}
                  max={6}
                  step={1}
                  value={canvasSettings.gridColumns}
                  onChange={(e) =>
                    updateCanvasSettings({ gridColumns: Number(e.target.value) })
                  }
                  className="w-14 h-6 accent-[#efefef] cursor-pointer"
                />
                <span className="font-mono text-[10px] text-[#e5e5e5] w-3">
                  {canvasSettings.gridColumns}
                </span>
              </div>
            )}

            <div className="flex items-center gap-1.5 pr-2 border-r border-white/[0.1] shrink-0">
              <label htmlFor="dock-grid-gap" className="text-[10px] text-[#b0b0b0]">
                {t.stage.gap}
              </label>
              <input
                id="dock-grid-gap"
                type="range"
                min={0}
                max={48}
                step={2}
                value={canvasSettings.gapPx}
                onChange={(e) =>
                  updateCanvasSettings({ gapPx: Number(e.target.value) })
                }
                className="w-16 h-6 accent-[#efefef] cursor-pointer"
              />
              <span className="font-mono text-[10px] text-[#e5e5e5] w-7 tabular-nums">
                {canvasSettings.gapPx}px
              </span>
            </div>

            <button
              type="button"
              aria-pressed={canvasSettings.showAlphaChecker}
              onClick={() =>
                updateCanvasSettings({ showAlphaChecker: !canvasSettings.showAlphaChecker })
              }
              title={
                canvasSettings.showAlphaChecker ? t.stage.checkerOnTitle : t.stage.checkerOffTitle
              }
              className={`inline-flex items-center gap-1 px-2 py-1 min-h-[26px] rounded-md text-[10px] whitespace-nowrap transition-colors ${
                canvasSettings.showAlphaChecker
                  ? 'bg-white/[0.14] text-white'
                  : 'text-[#b0b0b0] hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              <Grid2x2Check className="w-3 h-3" />
              <span>
                {canvasSettings.showAlphaChecker ? t.stage.checkerOn : t.stage.checkerOff}
              </span>
            </button>

            <span className="hidden sm:inline text-[10px] font-mono text-[#a3a3a3] pl-1 whitespace-nowrap">
              {t.stage.cardCountHint(activeImages.length)}
            </span>
          </div>

          {/* Always-Mounted Anchor Well for 0->1 Flight Targets & Drag-to-Shelf Capture */}
          <div
            ref={shelfDropTargetRef}
            className="relative pointer-events-auto flex items-center gap-2 shrink-0 min-h-[38px]"
          >
            {/* Dynamic Drop-to-Shelve Magnetic Pill when 0 images are excluded and dragging */}
            <AnimatePresence>
              {showDragDropWell && (
                <motion.div
                  key="empty-shelf-drop-well"
                  initial={{ opacity: 0, scale: 0.9, x: -8 }}
                  animate={{
                    opacity: 1,
                    scale: activeDrag?.capturedByShelf ? 1.04 : 1,
                    x: 0,
                  }}
                  exit={{ opacity: 0, scale: 0.92, x: -6 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                  className={`inline-flex items-center gap-2 px-3.5 py-1.5 min-h-[38px] rounded-xl backdrop-blur-md border border-dashed shadow-2xl select-none text-[11px] font-medium transition-colors ${
                    activeDrag?.capturedByShelf
                      ? 'bg-[#242424]/98 border-white/60 text-white'
                      : 'bg-[#141414]/94 border-white/25 text-[#c8c8c8]'
                  }`}
                >
                  <Ban className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {activeDrag?.capturedByShelf
                      ? t.stage.dropToShelveActive
                      : t.stage.dropToShelve}
                  </span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Docked Excluded Shelf (Fanned Micro-Thumbnail Stack) & Persistent Parked REF Anchor */}
            {excludedImages.length > 0 && (
              <div ref={shelfRef} className="relative flex items-center gap-2 shrink-0">
                {/* Popover Filmstrip Shelf */}
                <AnimatePresence>
                  {shelfOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 10, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 8, scale: 0.97 }}
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      className="absolute bottom-12 left-0 z-40 w-[min(640px,86vw)] rounded-xl bg-[#151515]/98 backdrop-blur-xl border border-white/[0.14] shadow-[0_20px_60px_rgba(0,0,0,0.75)] p-3 select-none"
                    >
                      <div className="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-white/[0.08]">
                        <div className="min-w-0">
                          <div className="text-[12px] font-semibold text-[#f0f0f0]">
                            {t.stage.shelfTitle} ({excludedImages.length})
                          </div>
                          <div className="text-[10px] text-[#9a9a9a] truncate">
                            {t.stage.shelfSubtitle}
                          </div>
                        </div>
                        {excludedImages.length > 1 && (
                          <button
                            type="button"
                            onClick={restoreAllExcluded}
                            className="inline-flex items-center gap-1 px-2.5 py-1 min-h-[26px] rounded-md bg-white/[0.08] hover:bg-white/[0.15] text-[11px] font-medium text-[#ececec] shrink-0 transition-colors"
                          >
                            <Undo2 className="w-3 h-3" />
                            {t.stage.restoreAll}
                          </button>
                        )}
                      </div>

                      <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1">
                        {excludedImages.map((item) => {
                          const isItemRef =
                            referenceMode === 'single-image' && referenceImageId === item.id;
                          return (
                            <div
                              key={item.id}
                              onClick={() => selectImage(item.id)}
                              className={`w-[144px] shrink-0 rounded-lg p-1.5 bg-[#1b1b1b] border transition-colors cursor-pointer ${
                                isItemRef
                                  ? 'border-[#e5a93c]/65 bg-[#1e1a12]'
                                  : selectedImageId === item.id
                                    ? 'border-white/45'
                                    : 'border-white/[0.08] hover:border-white/25'
                              }`}
                            >
                              <div className="relative w-full h-[78px] rounded overflow-hidden bg-[#0e0e0e] flex items-center justify-center">
                                <BitmapThumb
                                  bitmap={item.proxyBitmap}
                                  maxSide={180}
                                  className="w-full h-full object-cover"
                                />
                                {isItemRef && (
                                  <span className="absolute top-1 left-1 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#e5a93c] text-[#111] text-[9px] font-bold shadow">
                                    <Star className="w-2.5 h-2.5 fill-current" />
                                    {t.common.refOnly}
                                  </span>
                                )}
                              </div>
                              <div className="mt-1.5 text-[10px] font-medium text-[#e6e6e6] truncate">
                                {item.name}
                              </div>
                              <div
                                className="mt-1.5 flex items-center gap-1"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={() => setReferenceImage(item.id)}
                                  title={t.stage.setAsRef}
                                  aria-label={`${t.stage.setAsRef}: ${item.name}`}
                                  className={`flex-1 inline-flex items-center justify-center py-1 min-h-[24px] rounded text-[10px] transition-colors ${
                                    isItemRef
                                      ? 'bg-[#e5a93c] text-[#111] font-semibold'
                                      : 'bg-white/[0.07] hover:bg-white/[0.14] text-[#dcdcdc]'
                                  }`}
                                >
                                  <Star
                                    className={`w-3 h-3 ${isItemRef ? 'fill-current' : ''}`}
                                  />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setFocusedImage(item.id)}
                                  title={t.stage.focusCompare}
                                  aria-label={`${t.stage.focusCompare}: ${item.name}`}
                                  className="flex-1 inline-flex items-center justify-center py-1 min-h-[24px] rounded bg-white/[0.07] hover:bg-white/[0.14] text-[#dcdcdc] transition-colors"
                                >
                                  <Maximize2 className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRestoreFromShelf(item.id)}
                                  title={t.stage.restoreToStage}
                                  aria-label={`${t.stage.restoreToStage}: ${item.name}`}
                                  className="flex-1 inline-flex items-center justify-center py-1 min-h-[24px] rounded bg-[#efefef] hover:bg-white text-[#111] transition-colors"
                                >
                                  <Undo2 className="w-3 h-3" />
                                </button>
                                <InlineConfirmDeleteButton
                                  itemName={item.name}
                                  compact
                                  onConfirm={() => removeImage(item.id)}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Docked Shelf Stack Pill with Zero-Remount Catch-Pulse */}
                <motion.button
                  type="button"
                  aria-expanded={shelfOpen}
                  initial={{ opacity: 0, scale: 0.92 }}
                  animate={{
                    opacity: 1,
                    scale: activeDrag?.capturedByShelf ? 1.035 : 1,
                  }}
                  transition={{ type: 'spring', stiffness: 520, damping: 28 }}
                  style={{ scale: activeDrag?.capturedByShelf ? undefined : shelfPillScale }}
                  onClick={() => setShelfOpen((v) => !v)}
                  title={t.stage.shelfTitle}
                  className={`inline-flex items-center gap-2 pl-2 pr-2.5 py-1.5 min-h-[38px] rounded-xl backdrop-blur-md border shadow-2xl select-none text-[11px] transition-colors ${
                    activeDrag?.capturedByShelf
                      ? 'bg-[#242424] border-white/55 text-white'
                      : shelfOpen
                        ? 'bg-[#222222] border-white/30 text-white'
                        : 'bg-[#141414]/96 border-white/[0.14] text-[#d4d4d4] hover:border-white/25 hover:text-white'
                  }`}
                >
                  <motion.div
                    style={{ scale: shelfStackScale }}
                    className="relative flex items-center h-6 w-8 shrink-0"
                  >
                    {excludedImages.slice(0, 3).map((item, idx) => (
                      <div
                        key={item.id}
                        style={{
                          transform: `translateX(${idx * 5}px) rotate(${(idx - 1) * 5}deg)`,
                          zIndex: 3 - idx,
                        }}
                        className="absolute left-0 w-5 h-5 rounded-[4px] overflow-hidden border border-white/25 shadow-md bg-[#0e0e0e]"
                      >
                        <BitmapThumb
                          bitmap={item.proxyBitmap}
                          maxSide={48}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ))}
                  </motion.div>
                  <span className="inline-flex items-center gap-1 font-medium whitespace-nowrap">
                    <Ban className="w-3 h-3 text-[#a8a8a8]" />
                    {activeDrag?.capturedByShelf
                      ? t.stage.dropToShelveActive
                      : t.stage.shelfLabel(excludedImages.length)}
                  </span>
                  <ChevronUp
                    className={`w-3.5 h-3.5 text-[#9e9e9e] transition-transform ${
                      shelfOpen ? 'rotate-180' : ''
                    }`}
                  />
                </motion.button>

                {/* Persistent Active Parked REF Anchor Pill */}
                {parkedRef && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.92, x: -6 }}
                    animate={{ opacity: 1, scale: 1, x: 0 }}
                    exit={{ opacity: 0, scale: 0.92 }}
                    transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                    className="inline-flex items-center gap-2 pl-1.5 pr-2 py-1 min-h-[38px] rounded-xl bg-[#1b1710]/96 backdrop-blur-md border border-[#e5a93c]/45 shadow-2xl select-none max-w-[260px]"
                  >
                    <button
                      type="button"
                      onClick={() => setFocusedImage(parkedRef.id)}
                      title={t.stage.parkedRefPillTitle(parkedRef.name)}
                      className="flex items-center gap-2 min-w-0 text-left group"
                    >
                      <BitmapThumb
                        bitmap={parkedRef.proxyBitmap}
                        maxSide={64}
                        className="w-6 h-6 rounded object-cover border border-[#e5a93c]/55 shrink-0"
                      />
                      <div className="min-w-0 leading-tight">
                        <div className="flex items-center gap-1">
                          <Star className="w-2.5 h-2.5 text-[#e5a93c] fill-current shrink-0" />
                          <span className="text-[10px] font-bold text-[#f1cb7d] shrink-0">
                            {t.common.refOnly}
                          </span>
                        </div>
                        <div className="text-[10px] text-[#e5e5e5] truncate group-hover:text-white">
                          {parkedRef.name}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRestoreFromShelf(parkedRef.id)}
                      title={t.stage.restoreToStage}
                      aria-label={`${t.stage.restoreToStage}: ${parkedRef.name}`}
                      className="p-1 min-w-[24px] min-h-[24px] flex items-center justify-center rounded-md bg-[#e5a93c]/18 hover:bg-[#e5a93c]/32 text-[#f1cb7d] shrink-0 transition-colors"
                    >
                      <Undo2 className="w-3 h-3" />
                    </button>
                  </motion.div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Concurrent Graded-Canvas Flight Ghost Layer (click ⊘ / drag-to-shelf tuck) */}
      <FlightGhostLayer flights={flights} onArrive={handleFlightArrive} />

      {/* Floating Card Context Menu (Right-click or ⋯ button) */}
      <AnimatePresence>
        {cardMenu && cardMenuTarget && (
          <motion.div
            ref={cardMenuRef}
            role="menu"
            initial={{ opacity: 0, scale: 0.96, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -4 }}
            transition={{ duration: 0.12 }}
            style={{ left: cardMenu.x, top: cardMenu.y }}
            className="fixed z-50 w-[212px] p-1.5 rounded-xl bg-[#171717]/98 backdrop-blur-xl border border-white/[0.13] shadow-[0_18px_50px_rgba(0,0,0,0.75)] select-none text-[11px] text-[#e5e5e5]"
          >
            <div className="px-2 py-1 mb-1 text-[10px] font-medium text-[#8e8e8e] truncate border-b border-white/[0.07]">
              {cardMenuTarget.name}
            </div>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setReferenceImage(cardMenuTarget.id);
                setCardMenu(null);
              }}
              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white/[0.08] text-left transition-colors"
            >
              <Star className="w-3.5 h-3.5 text-[#e5a93c]" />
              <span>{t.stage.setAsRef}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setFocusedImage(cardMenuTarget.id);
                setCardMenu(null);
              }}
              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white/[0.08] text-left transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5 text-[#bdbdbd]" />
              <span>{t.stage.focusCompare}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setCardMenu(null);
                if (cardMenuTarget.includedInMatch) {
                  const el = document.querySelector<HTMLElement>(
                    `[data-stage-card-id="${CSS.escape(cardMenuTarget.id)}"]`
                  );
                  handleShelveCard(cardMenuTarget, el);
                } else {
                  handleRestoreFromShelf(cardMenuTarget.id);
                }
              }}
              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white/[0.08] text-left transition-colors"
            >
              <Ban className="w-3.5 h-3.5 text-[#bdbdbd]" />
              <span>
                {cardMenuTarget.includedInMatch ? t.stage.excludeMatch : t.stage.restoreToStage}
              </span>
            </button>

            <div className="my-1 border-t border-white/[0.07]" />

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setCardMenu(null);
                void exportSingleImageById(cardMenuTarget.id);
              }}
              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white/[0.08] text-left transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-[#bdbdbd]" />
              <span>{t.stage.exportSingle}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setCardMenu(null);
                void exportCubeLutById(cardMenuTarget.id);
              }}
              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white/[0.08] text-left transition-colors"
            >
              <FileCode2 className="w-3.5 h-3.5 text-[#bdbdbd]" />
              <span>{t.stage.exportCardCube}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                resetImageAdjustments(cardMenuTarget.id);
                setCardMenu(null);
              }}
              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white/[0.08] text-left transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#bdbdbd]" />
              <span>{t.stage.resetCardGrading}</span>
            </button>

            <div className="my-1 border-t border-white/[0.07]" />

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                removeImage(cardMenuTarget.id);
                setCardMenu(null);
              }}
              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-red-400 hover:bg-red-500/15 hover:text-red-300 text-left transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t.stage.removeImage}</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
};
