import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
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
import type { ImageItem, LayoutMode } from '@/types/project';
import { GradedCanvas } from './GradedCanvas';
import { BitmapThumb } from './ui/BitmapThumb';

const CARD_DRAG_MIME = 'application/x-chromagrid-card';

function getClampedAspect(item: ImageItem): number {
  const raw = item.naturalWidth / Math.max(1, item.naturalHeight);
  return Math.max(0.25, Math.min(4, raw));
}

/**
 * Shortest-Column Multi-Track Flex Masonry distributor.
 * Deterministically places each image in the column with the smallest accumulated
 * relative height sum(1 / clampedAspect) so every column stays balanced with zero gaps.
 */
function buildMasonryColumns(images: ImageItem[], columnCount: number): ImageItem[][] {
  const cols = Math.max(1, Math.floor(columnCount));
  const buckets: ImageItem[][] = Array.from({ length: cols }, () => []);
  const heights: number[] = Array.from({ length: cols }, () => 0);

  for (const item of images) {
    let shortestIdx = 0;
    let shortestHeight = heights[0];
    for (let c = 1; c < cols; c++) {
      if (heights[c] < shortestHeight - 1e-6) {
        shortestHeight = heights[c];
        shortestIdx = c;
      }
    }
    buckets[shortestIdx].push(item);
    heights[shortestIdx] += 1 / getClampedAspect(item);
  }

  return buckets;
}

interface JustifiedRowEntry {
  item: ImageItem;
  width: number;
  height: number;
}

/**
 * Exact Justified Row Solver using measured containerWidth.
 * Computes exact pixel width/height per card matching each image's natural aspect ratio
 * with 0px internal letterboxing or horizontal gaps on complete rows, while keeping
 * the final incomplete row at natural targetRowHeight without distorting/stretching.
 */
function buildJustifiedRows(
  images: ImageItem[],
  containerWidth: number,
  gapPx: number
): JustifiedRowEntry[][] {
  if (images.length === 0) return [];
  const safeWidth = Math.max(240, Math.floor(containerWidth));
  const targetRowHeight = safeWidth < 640 ? 190 : safeWidth < 960 ? 220 : 250;
  const minRowH = 140;
  const maxRowH = 420;

  const rows: JustifiedRowEntry[][] = [];
  let pending: Array<{ item: ImageItem; aspect: number }> = [];
  let sumAspect = 0;

  const finalizeCompleteRow = (rowItems: Array<{ item: ImageItem; aspect: number }>, aspectSum: number) => {
    const k = rowItems.length;
    if (k === 0) return;
    const totalGap = (k - 1) * gapPx;
    const availableW = Math.max(80, safeWidth - totalGap);
    const rawH = availableW / Math.max(0.01, aspectSum);

    if (k === 1) {
      const w = safeWidth;
      const h = Math.max(60, Math.min(maxRowH, Math.round(w / rowItems[0].aspect)));
      rows.push([{ item: rowItems[0].item, width: w, height: h }]);
      return;
    }

    const clampedH = Math.max(minRowH, Math.min(maxRowH, rawH));
    const exactFit = Math.abs(clampedH - rawH) < 0.05;
    const rowH = Math.round(clampedH);
    const entries: JustifiedRowEntry[] = [];
    let usedW = 0;

    for (let i = 0; i < k; i++) {
      const entry = rowItems[i];
      if (i === k - 1 && exactFit) {
        const remaining = Math.max(40, safeWidth - totalGap - usedW);
        entries.push({ item: entry.item, width: remaining, height: rowH });
      } else {
        const w = Math.max(40, Math.floor(clampedH * entry.aspect));
        usedW += w;
        entries.push({ item: entry.item, width: w, height: rowH });
      }
    }
    rows.push(entries);
  };

  for (const item of images) {
    const aspect = getClampedAspect(item);
    pending.push({ item, aspect });
    sumAspect += aspect;

    const totalGap = (pending.length - 1) * gapPx;
    const projectedWidth = sumAspect * targetRowHeight + totalGap;

    if (projectedWidth >= safeWidth) {
      const rawH = (safeWidth - totalGap) / sumAspect;
      // If adding this item crushes the row below minRowH, finalize previous items first
      if (rawH < minRowH && pending.length > 1) {
        const overflow = pending.pop()!;
        const prevSum = sumAspect - overflow.aspect;
        finalizeCompleteRow(pending, prevSum);
        pending = [overflow];
        sumAspect = overflow.aspect;
        // If the single overflow item itself spans the full width, emit it immediately
        if (overflow.aspect * targetRowHeight >= safeWidth) {
          finalizeCompleteRow(pending, sumAspect);
          pending = [];
          sumAspect = 0;
        }
      } else {
        finalizeCompleteRow(pending, sumAspect);
        pending = [];
        sumAspect = 0;
      }
    }
  }

  // Final incomplete row: preserve exact aspect ratios at targetRowHeight (never stretch!)
  if (pending.length > 0) {
    const totalGap = (pending.length - 1) * gapPx;
    const naturalTotalW = sumAspect * targetRowHeight + totalGap;
    if (naturalTotalW > safeWidth) {
      finalizeCompleteRow(pending, sumAspect);
    } else {
      const rowH = Math.round(targetRowHeight);
      rows.push(
        pending.map((entry) => ({
          item: entry.item,
          width: Math.max(40, Math.round(targetRowHeight * entry.aspect)),
          height: rowH,
        }))
      );
    }
  }

  return rows;
}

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
      aria-label={armed ? `${t.stage.confirmRemove}: ${itemName}` : `${t.stage.removeImage}: ${itemName}`}
      title={armed ? t.stage.confirmRemove : t.stage.removeImage}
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

interface ImageCardProps {
  item: ImageItem;
  isSelected: boolean;
  isReference: boolean;
  isDraggingSelf: boolean;
  isInternalDragActive: () => boolean;
  showChecker: boolean;
  layoutMode: LayoutMode;
  justifiedSize?: { width: number; height: number };
  onDragStartCard: (id: string) => void;
  onDragEndCard: () => void;
  onDropOnCard: (targetId: string, sourceId: string | null) => void;
  onOpenCardMenu: (imageId: string, x: number, y: number) => void;
}

const ImageCard: React.FC<ImageCardProps> = ({
  item,
  isSelected,
  isReference,
  isDraggingSelf,
  isInternalDragActive,
  showChecker,
  layoutMode,
  justifiedSize,
  onDragStartCard,
  onDragEndCard,
  onDropOnCard,
  onOpenCardMenu,
}) => {
  const { t } = useI18n();
  const [holdOriginal, setHoldOriginal] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const selectImage = useProjectStore((s) => s.selectImage);
  const setFocusedImage = useProjectStore((s) => s.setFocusedImage);
  const setReferenceImage = useProjectStore((s) => s.setReferenceImage);
  const toggleImageIncluded = useProjectStore((s) => s.toggleImageIncluded);
  const removeImage = useProjectStore((s) => s.removeImage);

  const isCardDragEvent = (e: React.DragEvent) =>
    isInternalDragActive() || e.dataTransfer.types.includes(CARD_DRAG_MIME);

  const cardStyle: React.CSSProperties =
    layoutMode === 'justified' && justifiedSize
      ? {
          width: `${justifiedSize.width}px`,
          height: `${justifiedSize.height}px`,
        }
      : {
          aspectRatio: `${item.naturalWidth} / ${item.naturalHeight}`,
        };

  return (
    <div
      tabIndex={0}
      role="group"
      aria-label={`${item.name}${isReference ? t.stage.cardRefAria : ''}${isSelected ? t.stage.cardSelectedAria : ''}`}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData(CARD_DRAG_MIME, item.id);
        onDragStartCard(item.id);
      }}
      onDragEnd={() => {
        setDragOver(false);
        onDragEndCard();
      }}
      onDragOver={(e) => {
        if (!isCardDragEvent(e)) return;
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = 'move';
        if (!dragOver) setDragOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setDragOver(false);
        }
      }}
      onDrop={(e) => {
        if (!isCardDragEvent(e)) return;
        e.preventDefault();
        e.stopPropagation();
        setDragOver(false);
        const sourceId = e.dataTransfer.getData(CARD_DRAG_MIME) || null;
        onDropOnCard(item.id, sourceId);
      }}
      onClick={() => selectImage(item.id)}
      onDoubleClick={() => setFocusedImage(item.id)}
      onContextMenu={(e) => {
        e.preventDefault();
        selectImage(item.id);
        onOpenCardMenu(item.id, e.clientX, e.clientY);
      }}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter') {
          e.preventDefault();
          setFocusedImage(item.id);
        }
      }}
      className={`group relative rounded-lg overflow-hidden cursor-grab active:cursor-grabbing transition-[box-shadow,opacity] duration-150 ${
        layoutMode === 'justified' ? 'shrink-0' : 'w-full'
      } ${isDraggingSelf ? 'opacity-40 scale-[0.99]' : !item.includedInMatch ? 'opacity-50' : ''} ${
        dragOver
          ? 'ring-2 ring-white shadow-[0_0_0_4px_rgba(255,255,255,0.22)]'
          : isReference
            ? 'ring-2 ring-[#e5a93c] shadow-[0_0_0_1px_rgba(229,169,60,0.4)]'
            : isSelected
              ? 'ring-2 ring-white/85 shadow-xl'
              : 'ring-1 ring-white/[0.08] hover:ring-white/25'
      }`}
      style={cardStyle}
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
          maxDimension={layoutMode === 'masonry' ? 960 : 880}
        />
      </div>

      {/* Top-Left Badges */}
      <div className="absolute top-2 left-2 flex items-center gap-1.5 pointer-events-none">
        {isReference && (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#e5a93c] text-[#111] text-[10px] font-bold tracking-wider shadow">
            <Star className="w-2.5 h-2.5 fill-current" />
            {t.common.refBadge}
          </span>
        )}
        {item.hasAlpha && (
          <span className="px-1.5 py-0.5 rounded bg-black/70 backdrop-blur-sm border border-white/15 text-[9px] font-mono text-[#e5e5e5]">
            {t.common.alphaTag}
          </span>
        )}
        {holdOriginal && (
          <span className="px-1.5 py-0.5 rounded bg-[#e5a93c] text-[#111] text-[10px] font-semibold">
            {t.common.original}
          </span>
        )}
        {!item.includedInMatch && (
          <span className="px-1.5 py-0.5 rounded bg-black/80 text-[#cccccc] text-[10px]">
            {t.common.excluded}
          </span>
        )}
      </div>

      {/* Top-Right Isolated In-Place Two-Step Delete (Physically separated from bottom creative controls) */}
      <div
        className={`absolute top-2 right-2 z-10 transition-opacity duration-150 ${
          isSelected
            ? 'opacity-100'
            : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
        }`}
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        <InlineConfirmDeleteButton
          itemName={item.name}
          onConfirm={() => removeImage(item.id)}
        />
      </div>

      {/* Compact Bottom Action Capsule — 4 core creative actions + overflow menu (never wraps awkwardly) */}
      <div
        className={`absolute bottom-8 right-2 flex items-center gap-1 p-1 rounded-lg bg-black/72 backdrop-blur-md border border-white/12 shadow-lg transition-opacity duration-150 ${
          isSelected
            ? 'opacity-100'
            : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
        }`}
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          aria-label={`${t.stage.setAsRef}: ${item.name}`}
          aria-pressed={isReference}
          onClick={() => setReferenceImage(item.id)}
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
          aria-label={`${t.stage.holdCardOriginal}: ${item.name}`}
          onPointerDown={() => setHoldOriginal(true)}
          onPointerUp={() => setHoldOriginal(false)}
          onPointerLeave={() => setHoldOriginal(false)}
          title={t.stage.holdCardOriginal}
          className="p-1 min-w-[26px] min-h-[26px] flex items-center justify-center rounded-md text-[#e5e5e5] hover:bg-white/15 hover:text-white transition-colors"
        >
          <Eye className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          aria-label={`${t.stage.focusCompare}: ${item.name}`}
          onClick={() => setFocusedImage(item.id)}
          title={t.stage.focusCompare}
          className="p-1 min-w-[26px] min-h-[26px] flex items-center justify-center rounded-md text-[#e5e5e5] hover:bg-white/15 hover:text-white transition-colors"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          aria-label={`${t.stage.excludeMatch}: ${item.name}`}
          onClick={() => toggleImageIncluded(item.id)}
          title={t.stage.excludeMatch}
          className="p-1 min-w-[26px] min-h-[26px] flex items-center justify-center rounded-md text-[#e5e5e5] hover:bg-white/15 hover:text-white transition-colors"
        >
          <Ban className="w-3.5 h-3.5" />
        </button>

        <div className="w-px h-4 bg-white/15 mx-0.5" />

        <button
          type="button"
          aria-label={`${t.stage.moreActions}: ${item.name}`}
          title={t.stage.moreActions}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            selectImage(item.id);
            onOpenCardMenu(item.id, rect.right, rect.top);
          }}
          className="p-1 min-w-[26px] min-h-[26px] flex items-center justify-center rounded-md text-[#d4d4d4] hover:bg-white/15 hover:text-white transition-colors"
        >
          <MoreHorizontal className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Bottom metadata bar */}
      <div
        className={`absolute inset-x-0 bottom-0 px-2.5 py-1.5 bg-gradient-to-t from-black/85 via-black/45 to-transparent flex items-center justify-between gap-2 transition-opacity duration-150 ${
          isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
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
    </div>
  );
};

export const PosterStage: React.FC = () => {
  const { t } = useI18n();
  const [isFileDragging, setIsFileDragging] = useState(false);
  const [draggingCardId, setDraggingCardId] = useState<string | null>(null);
  const [gridContainerWidth, setGridContainerWidth] = useState(960);
  const [shelfOpen, setShelfOpen] = useState(false);
  const [cardMenu, setCardMenu] = useState<CardMenuState | null>(null);

  const draggingCardIdRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const gridInnerRef = useRef<HTMLDivElement>(null);
  const shelfRef = useRef<HTMLDivElement>(null);
  const cardMenuRef = useRef<HTMLDivElement>(null);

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

  const openCardMenu = (imageId: string, clientX: number, clientY: number) => {
    const MENU_W = 212;
    const MENU_H = 264;
    const x = Math.min(window.innerWidth - MENU_W - 12, Math.max(12, clientX));
    const y = Math.min(window.innerHeight - MENU_H - 12, Math.max(54, clientY));
    setCardMenu({ imageId, x, y });
  };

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

  const cardMenuTarget = cardMenu ? (images.find((i) => i.id === cardMenu.imageId) ?? null) : null;

  const activeImages = useMemo(() => images.filter((i) => i.includedInMatch), [images]);
  const excludedImages = useMemo(() => images.filter((i) => !i.includedInMatch), [images]);
  const parkedRef = useMemo(
    () =>
      referenceMode === 'single-image'
        ? (excludedImages.find((i) => i.id === referenceImageId) ?? null)
        : null,
    [referenceMode, excludedImages, referenceImageId]
  );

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

  // Track exact inner grid width via ResizeObserver for the Justified Row Solver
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

  const masonryColumns = useMemo(
    () =>
      canvasSettings.layoutMode === 'masonry'
        ? buildMasonryColumns(activeImages, canvasSettings.gridColumns)
        : [],
    [activeImages, canvasSettings.layoutMode, canvasSettings.gridColumns]
  );

  const justifiedRows = useMemo(
    () =>
      canvasSettings.layoutMode === 'justified'
        ? buildJustifiedRows(activeImages, gridContainerWidth, canvasSettings.gapPx)
        : [],
    [activeImages, canvasSettings.layoutMode, gridContainerWidth, canvasSettings.gapPx]
  );

  const isExternalFileDrag = (e: React.DragEvent) => {
    if (draggingCardIdRef.current !== null) return false;
    if (e.dataTransfer.types.includes(CARD_DRAG_MIME)) return false;
    return e.dataTransfer.types.includes('Files');
  };

  const handleDropFiles = (e: React.DragEvent) => {
    setIsFileDragging(false);
    if (!isExternalFileDrag(e)) return;
    e.preventDefault();
    // Inside MyGo desktop runtime, native onFileDrop handles drops (with real paths & folder scan)
    if (isMyGo()) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void importFiles(e.dataTransfer.files, undefined, { source: 'drop' });
    }
  };

  // Synchronous check preserves browser user activation on Web
  const handleEmptyImportClick = () => {
    if (getHostBridge().capabilities.supportsNativeFilePicker) {
      void importViaNativePicker();
    } else {
      fileInputRef.current?.click();
    }
  };

  const handleDragStartCard = (id: string) => {
    draggingCardIdRef.current = id;
    setDraggingCardId(id);
    setIsFileDragging(false);
  };

  const handleDragEndCard = () => {
    draggingCardIdRef.current = null;
    setDraggingCardId(null);
  };

  const handleDropOnCard = (targetId: string, sourceId: string | null) => {
    const fromId = sourceId || draggingCardIdRef.current;
    if (fromId && fromId !== targetId) {
      reorderImages(fromId, targetId);
    }
    draggingCardIdRef.current = null;
    setDraggingCardId(null);
  };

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
          if (e.target.files?.length) void importFiles(e.target.files);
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

            {/* Pipeline micro-diagram in designer language */}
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
        <div className="flex-1 overflow-y-auto p-6 pb-24">
          <div ref={gridInnerRef} className="w-full">
            {canvasSettings.layoutMode === 'masonry' ? (
              <div
                className="grid items-start"
                style={{
                  gridTemplateColumns: `repeat(${canvasSettings.gridColumns}, minmax(0, 1fr))`,
                  gap: `${canvasSettings.gapPx}px`,
                }}
              >
                {masonryColumns.map((colItems, colIdx) => (
                  <div
                    key={colIdx}
                    className="flex flex-col min-w-0"
                    style={{ gap: `${canvasSettings.gapPx}px` }}
                  >
                    {colItems.map((item) => (
                      <ImageCard
                        key={item.id}
                        item={item}
                        isSelected={selectedImageId === item.id}
                        isReference={
                          referenceMode === 'single-image' && referenceImageId === item.id
                        }
                        isDraggingSelf={draggingCardId === item.id}
                        isInternalDragActive={() => draggingCardIdRef.current !== null}
                        showChecker={canvasSettings.showAlphaChecker}
                        layoutMode="masonry"
                        onDragStartCard={handleDragStartCard}
                        onDragEndCard={handleDragEndCard}
                        onDropOnCard={handleDropOnCard}
                        onOpenCardMenu={openCardMenu}
                      />
                    ))}
                  </div>
                ))}
              </div>
            ) : canvasSettings.layoutMode === 'uniform' ? (
              <div
                className="grid items-start"
                style={{
                  gridTemplateColumns: `repeat(${canvasSettings.gridColumns}, minmax(0, 1fr))`,
                  gap: `${canvasSettings.gapPx}px`,
                }}
              >
                {activeImages.map((item) => (
                  <ImageCard
                    key={item.id}
                    item={item}
                    isSelected={selectedImageId === item.id}
                    isReference={
                      referenceMode === 'single-image' && referenceImageId === item.id
                    }
                    isDraggingSelf={draggingCardId === item.id}
                    isInternalDragActive={() => draggingCardIdRef.current !== null}
                    showChecker={canvasSettings.showAlphaChecker}
                    layoutMode="uniform"
                    onDragStartCard={handleDragStartCard}
                    onDragEndCard={handleDragEndCard}
                    onDropOnCard={handleDropOnCard}
                    onOpenCardMenu={openCardMenu}
                  />
                ))}
              </div>
            ) : (
              <div className="flex flex-col" style={{ gap: `${canvasSettings.gapPx}px` }}>
                {justifiedRows.map((row, rowIdx) => (
                  <div
                    key={rowIdx}
                    className="flex items-start"
                    style={{ gap: `${canvasSettings.gapPx}px` }}
                  >
                    {row.map(({ item, width, height }) => (
                      <ImageCard
                        key={item.id}
                        item={item}
                        isSelected={selectedImageId === item.id}
                        isReference={
                          referenceMode === 'single-image' && referenceImageId === item.id
                        }
                        isDraggingSelf={draggingCardId === item.id}
                        isInternalDragActive={() => draggingCardIdRef.current !== null}
                        showChecker={canvasSettings.showAlphaChecker}
                        layoutMode="justified"
                        justifiedSize={{ width, height }}
                        onDragStartCard={handleDragStartCard}
                        onDragEndCard={handleDragEndCard}
                        onDropOnCard={handleDropOnCard}
                        onOpenCardMenu={openCardMenu}
                      />
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Floating Bottom Canvas Control Dock — wraps cleanly on narrow screens, accessible 24px+ targets */}
      {images.length > 0 && (
        <div className="absolute bottom-4 left-4 right-4 z-20 pointer-events-none flex justify-start">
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

          {/* Docked Excluded Shelf (Fanned Micro-Thumbnail Stack) & Always-Visible Parked REF Anchor */}
          {excludedImages.length > 0 && (
            <div
              ref={shelfRef}
              className="relative pointer-events-auto flex items-center gap-2 ml-2 shrink-0"
            >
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
                            className={`w-[136px] shrink-0 rounded-lg p-1.5 bg-[#1b1b1b] border transition-colors cursor-pointer ${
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
                                onClick={() => toggleImageIncluded(item.id)}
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

              {/* Docked Shelf Stack Pill (Fanned Live Micro-Thumbnails) */}
              <button
                type="button"
                aria-expanded={shelfOpen}
                onClick={() => setShelfOpen((v) => !v)}
                title={t.stage.shelfTitle}
                className={`inline-flex items-center gap-2 pl-2 pr-2.5 py-1.5 min-h-[38px] rounded-xl backdrop-blur-md border shadow-2xl select-none text-[11px] transition-colors ${
                  shelfOpen
                    ? 'bg-[#222222] border-white/30 text-white'
                    : 'bg-[#141414]/96 border-white/[0.14] text-[#d4d4d4] hover:border-white/25 hover:text-white'
                }`}
              >
                <div className="relative flex items-center h-6 w-8 shrink-0">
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
                </div>
                <span className="inline-flex items-center gap-1 font-medium whitespace-nowrap">
                  <Ban className="w-3 h-3 text-[#a8a8a8]" />
                  {t.stage.shelfLabel(excludedImages.length)}
                </span>
                <ChevronUp
                  className={`w-3.5 h-3.5 text-[#9e9e9e] transition-transform ${
                    shelfOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {/* Persistent Active Parked REF Anchor Pill (Guarantees REF is NEVER forgotten!) */}
              {parkedRef && (
                <div className="inline-flex items-center gap-2 pl-1.5 pr-2 py-1 min-h-[38px] rounded-xl bg-[#1b1710]/96 backdrop-blur-md border border-[#e5a93c]/45 shadow-2xl select-none max-w-[260px]">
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
                    onClick={() => toggleImageIncluded(parkedRef.id)}
                    title={t.stage.restoreToStage}
                    aria-label={`${t.stage.restoreToStage}: ${parkedRef.name}`}
                    className="p-1 min-w-[24px] min-h-[24px] flex items-center justify-center rounded-md bg-[#e5a93c]/18 hover:bg-[#e5a93c]/32 text-[#f1cb7d] shrink-0 transition-colors"
                  >
                    <Undo2 className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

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
                toggleImageIncluded(cardMenuTarget.id);
                setCardMenu(null);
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
