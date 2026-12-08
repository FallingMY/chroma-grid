import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Columns2,
  SplitSquareHorizontal,
  Download,
  FileCode2,
  Star,
} from 'lucide-react';
import { useI18n } from '@/i18n/useI18n';
import { useProjectStore } from '@/store/useProjectStore';
import { GradedCanvas } from './GradedCanvas';

const ExternalRefCanvas: React.FC<{ bitmap: ImageBitmap }> = ({ bitmap }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    ctx.clearRect(0, 0, bitmap.width, bitmap.height);
    ctx.drawImage(bitmap, 0, 0);
  }, [bitmap]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        display: 'block',
        width: '100%',
        height: '100%',
        objectFit: 'contain',
      }}
    />
  );
};

export const FocusSplitModal: React.FC = () => {
  const { t } = useI18n();
  const [splitPct, setSplitPct] = useState(50);
  const [viewMode, setViewMode] = useState<'split' | 'side-by-side'>('split');
  const draggingSplitRef = useRef(false);
  const stageRef = useRef<HTMLDivElement>(null);

  const images = useProjectStore((s) => s.images);
  const focusedImageId = useProjectStore((s) => s.focusedImageId);
  const referenceMode = useProjectStore((s) => s.referenceMode);
  const referenceImageId = useProjectStore((s) => s.referenceImageId);
  const externalReference = useProjectStore((s) => s.externalReference);
  const canvasSettings = useProjectStore((s) => s.canvasSettings);

  const setFocusedImage = useProjectStore((s) => s.setFocusedImage);
  const exportSingleImageById = useProjectStore((s) => s.exportSingleImageById);
  const exportSelectedCubeLut = useProjectStore((s) => s.exportSelectedCubeLut);

  const currentIndex = images.findIndex((i) => i.id === focusedImageId);
  const current = currentIndex >= 0 ? images[currentIndex] : null;
  const isExternalRefMode = referenceMode === 'external';
  const refItem =
    referenceMode === 'single-image'
      ? (images.find((i) => i.id === referenceImageId) ?? null)
      : null;
  const activeExternalRef = isExternalRefMode ? externalReference : null;
  const isCurrentRef =
    referenceMode === 'single-image' && current !== null && current.id === referenceImageId;
  const canSideBySide = isExternalRefMode
    ? Boolean(activeExternalRef && current)
    : Boolean(refItem && current && refItem.id !== current.id);

  // Prevent contradictory "REF compared against REF" when arrow-navigating onto reference image
  useEffect(() => {
    if (viewMode === 'side-by-side' && !canSideBySide) {
      setViewMode('split');
    }
  }, [viewMode, canSideBySide]);

  useEffect(() => {
    if (!focusedImageId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFocusedImage(null);
      } else if (
        e.target instanceof HTMLElement &&
        e.target.getAttribute('role') === 'slider'
      ) {
        return;
      } else if (e.key === 'ArrowRight' && images.length > 1) {
        const nextIdx = (currentIndex + 1) % images.length;
        setFocusedImage(images[nextIdx].id);
      } else if (e.key === 'ArrowLeft' && images.length > 1) {
        const prevIdx = (currentIndex - 1 + images.length) % images.length;
        setFocusedImage(images[prevIdx].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusedImageId, currentIndex, images, setFocusedImage]);

  const updateSplitFromPointer = (clientX: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplitPct(Math.min(99, Math.max(1, pct)));
  };

  return (
    <AnimatePresence>
      {current && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={t.focusModal.dialogAria(current.name)}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-0 z-50 flex flex-col bg-[#0b0b0b]/96 backdrop-blur-md select-none"
        >
          {/* Top Bar */}
          <div className="h-12 px-4 flex items-center justify-between border-b border-white/[0.08] bg-[#131313]">
            <div className="flex items-center gap-3 min-w-0">
              <span className="text-[13px] font-semibold text-[#f2f2f2] truncate max-w-[260px]">
                {current.name}
              </span>
              <span className="font-mono text-[11px] text-[#9e9e9e] tabular-nums">
                {current.naturalWidth}×{current.naturalHeight}
              </span>
              {isCurrentRef && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#e5a93c] text-[#111] text-[10px] font-bold">
                  <Star className="w-2.5 h-2.5 fill-current" />
                  {t.common.refBadge}
                </span>
              )}
            </div>

            <div
              role="radiogroup"
              aria-label={t.focusModal.viewModeAria}
              className="flex items-center gap-1 bg-[#1c1c1c] p-0.5 rounded-lg border border-white/[0.08]"
            >
              <button
                type="button"
                role="radio"
                aria-checked={viewMode === 'split'}
                onClick={() => setViewMode('split')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[26px] rounded-md text-[11px] font-medium transition-colors ${
                  viewMode === 'split'
                    ? 'bg-[#efefef] text-[#111]'
                    : 'text-[#a6a6a6] hover:text-white'
                }`}
              >
                <SplitSquareHorizontal className="w-3.5 h-3.5" />
                {t.focusModal.splitTab}
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={viewMode === 'side-by-side'}
                disabled={!canSideBySide}
                title={
                  !canSideBySide ? t.focusModal.sideBySideDisabledTip : t.focusModal.sideBySideTip
                }
                onClick={() => setViewMode('side-by-side')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[26px] rounded-md text-[11px] font-medium transition-colors disabled:opacity-35 ${
                  viewMode === 'side-by-side'
                    ? 'bg-[#efefef] text-[#111]'
                    : 'text-[#a6a6a6] hover:text-white'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" />
                {t.focusModal.sideBySideTab}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void exportSelectedCubeLut()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[28px] rounded-lg bg-[#1e1e1e] hover:bg-[#292929] border border-white/[0.09] text-[11px] text-[#dcdcdc]"
              >
                <FileCode2 className="w-3.5 h-3.5" />
                {t.focusModal.exportCube}
              </button>
              <button
                type="button"
                onClick={() => void exportSingleImageById(current.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[28px] rounded-lg bg-[#efefef] hover:bg-white text-[#111] text-[11px] font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                {t.focusModal.exportOriginal}
              </button>
              <button
                type="button"
                aria-label={t.focusModal.closeAria}
                onClick={() => setFocusedImage(null)}
                title={`${t.focusModal.closeAria} (Esc)`}
                className="p-1.5 min-w-[28px] min-h-[28px] flex items-center justify-center rounded-lg text-[#a6a6a6] hover:text-white hover:bg-white/[0.08]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Stage */}
          <div
            className="relative flex-1 flex items-center justify-center px-16 py-8 overflow-hidden"
            style={{ backgroundColor: canvasSettings.bgColor }}
          >
            {images.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label={t.focusModal.prevAria}
                  onClick={() => {
                    const prevIdx = (currentIndex - 1 + images.length) % images.length;
                    setFocusedImage(images[prevIdx].id);
                  }}
                  className="absolute left-4 z-20 p-2.5 rounded-full bg-black/65 hover:bg-black/90 border border-white/18 text-white transition-colors"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  aria-label={t.focusModal.nextAria}
                  onClick={() => {
                    const nextIdx = (currentIndex + 1) % images.length;
                    setFocusedImage(images[nextIdx].id);
                  }}
                  className="absolute right-4 z-20 p-2.5 rounded-full bg-black/65 hover:bg-black/90 border border-white/18 text-white transition-colors"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}

            {viewMode === 'split' ? (
              <motion.div
                key={`split-${current.id}`}
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                ref={stageRef}
                onPointerDown={(e) => {
                  draggingSplitRef.current = true;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  updateSplitFromPointer(e.clientX);
                }}
                onPointerMove={(e) => {
                  if (draggingSplitRef.current) updateSplitFromPointer(e.clientX);
                }}
                onPointerUp={(e) => {
                  draggingSplitRef.current = false;
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                }}
                className={`relative max-w-full max-h-full rounded-lg overflow-hidden shadow-2xl border border-white/12 cursor-ew-resize ${
                  current.hasAlpha && canvasSettings.showAlphaChecker ? 'alpha-checkerboard' : ''
                }`}
                style={{
                  aspectRatio: `${current.naturalWidth} / ${current.naturalHeight}`,
                  height: 'min(78vh, 860px)',
                }}
              >
                <div className="absolute inset-0">
                  <GradedCanvas
                    imageId={current.id}
                    naturalWidth={current.naturalWidth}
                    naturalHeight={current.naturalHeight}
                    bypass={false}
                    maxDimension={1024}
                  />
                </div>

                <div
                  className="absolute inset-0"
                  style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
                >
                  <GradedCanvas
                    imageId={current.id}
                    naturalWidth={current.naturalWidth}
                    naturalHeight={current.naturalHeight}
                    bypass={true}
                    maxDimension={1024}
                  />
                </div>

                {/* Keyboard-accessible Split Curtain Handle */}
                <div
                  role="slider"
                  tabIndex={0}
                  aria-label={t.focusModal.curtainAria}
                  aria-valuemin={1}
                  aria-valuemax={99}
                  aria-valuenow={Math.round(splitPct)}
                  onKeyDown={(e) => {
                    const step = e.shiftKey ? 10 : 2;
                    if (e.key === 'ArrowLeft') {
                      e.preventDefault();
                      e.stopPropagation();
                      setSplitPct((p) => Math.max(1, p - step));
                    } else if (e.key === 'ArrowRight') {
                      e.preventDefault();
                      e.stopPropagation();
                      setSplitPct((p) => Math.min(99, p + step));
                    }
                  }}
                  className="absolute top-0 bottom-0 w-[2px] bg-white/90 shadow-[0_0_8px_rgba(0,0,0,0.8)]"
                  style={{ left: `${splitPct}%` }}
                >
                  <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-7 h-7 rounded-full bg-[#141414]/92 border border-white/85 flex items-center justify-center shadow-lg">
                    <SplitSquareHorizontal className="w-3.5 h-3.5 text-white" />
                  </div>
                </div>

                <span className="absolute top-3 left-3 px-2 py-0.5 rounded bg-black/75 backdrop-blur-sm text-[11px] font-medium text-white pointer-events-none">
                  {t.focusModal.beforeBadge}
                </span>
                <span className="absolute top-3 right-3 px-2 py-0.5 rounded bg-[#efefef] text-[#111] text-[11px] font-semibold pointer-events-none">
                  {t.focusModal.afterBadge}
                </span>
              </motion.div>
            ) : (
              <div className="w-full h-full max-w-[1360px] grid grid-cols-2 gap-6 items-center">
                {activeExternalRef ? (
                  <div className="flex flex-col items-center gap-2 h-full justify-center">
                    <div
                      className={`relative max-h-[75vh] max-w-full rounded-lg overflow-hidden ring-2 ring-[#e5a93c]/75 shadow-2xl ${
                        activeExternalRef.hasAlpha && canvasSettings.showAlphaChecker
                          ? 'alpha-checkerboard'
                          : ''
                      }`}
                      style={{
                        aspectRatio: `${activeExternalRef.naturalWidth} / ${activeExternalRef.naturalHeight}`,
                      }}
                    >
                      <ExternalRefCanvas bitmap={activeExternalRef.proxyBitmap} />
                      <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-[#e5a93c] text-[#111] text-[10px] font-bold">
                        {t.focusModal.refLabel(activeExternalRef.name)}
                      </span>
                    </div>
                  </div>
                ) : refItem ? (
                  <div className="flex flex-col items-center gap-2 h-full justify-center">
                    <div
                      className={`relative max-h-[75vh] max-w-full rounded-lg overflow-hidden ring-2 ring-[#e5a93c]/75 shadow-2xl ${
                        refItem.hasAlpha && canvasSettings.showAlphaChecker
                          ? 'alpha-checkerboard'
                          : ''
                      }`}
                      style={{
                        aspectRatio: `${refItem.naturalWidth} / ${refItem.naturalHeight}`,
                      }}
                    >
                      <GradedCanvas
                        imageId={refItem.id}
                        naturalWidth={refItem.naturalWidth}
                        naturalHeight={refItem.naturalHeight}
                        maxDimension={1024}
                      />
                      <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-[#e5a93c] text-[#111] text-[10px] font-bold">
                        {t.focusModal.refLabel(refItem.name)}
                      </span>
                    </div>
                  </div>
                ) : null}

                <div className="flex flex-col items-center gap-2 h-full justify-center">
                  <div
                    className={`relative max-h-[75vh] max-w-full rounded-lg overflow-hidden ring-1 ring-white/25 shadow-2xl ${
                      current.hasAlpha && canvasSettings.showAlphaChecker
                        ? 'alpha-checkerboard'
                        : ''
                    }`}
                    style={{
                      aspectRatio: `${current.naturalWidth} / ${current.naturalHeight}`,
                    }}
                  >
                    <GradedCanvas
                      imageId={current.id}
                      naturalWidth={current.naturalWidth}
                      naturalHeight={current.naturalHeight}
                      maxDimension={1024}
                    />
                    <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-[#efefef] text-[#111] text-[10px] font-semibold">
                      {t.focusModal.afterLabel(current.name)}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
