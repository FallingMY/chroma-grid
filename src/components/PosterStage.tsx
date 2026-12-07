import React, { useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Upload,
  Sparkles,
  Star,
  Eye,
  Maximize2,
  Trash2,
  Download,
  Check,
  LayoutGrid,
  Columns3,
  AlignJustify,
  Grid2x2Check,
  GripVertical,
} from 'lucide-react';
import { useProjectStore } from '@/store/useProjectStore';
import type { ImageItem } from '@/types/project';
import { GradedCanvas } from './GradedCanvas';

interface ImageCardProps {
  item: ImageItem;
  isSelected: boolean;
  isReference: boolean;
  showChecker: boolean;
  layoutMode: 'masonry' | 'uniform' | 'justified';
  onDragStartCard: (id: string) => void;
  onDropOnCard: (targetId: string) => void;
}

const ImageCard: React.FC<ImageCardProps> = ({
  item,
  isSelected,
  isReference,
  showChecker,
  layoutMode,
  onDragStartCard,
  onDropOnCard,
}) => {
  const [holdOriginal, setHoldOriginal] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const selectImage = useProjectStore((s) => s.selectImage);
  const setFocusedImage = useProjectStore((s) => s.setFocusedImage);
  const setReferenceImage = useProjectStore((s) => s.setReferenceImage);
  const toggleImageIncluded = useProjectStore((s) => s.toggleImageIncluded);
  const removeImage = useProjectStore((s) => s.removeImage);
  const exportSingleImageById = useProjectStore((s) => s.exportSingleImageById);

  const aspect = item.naturalWidth / Math.max(1, item.naturalHeight);

  return (
    <motion.div
      layout="position"
      transition={{ type: 'spring', stiffness: 420, damping: 36 }}
      tabIndex={0}
      role="group"
      aria-label={`${item.name}${isReference ? '（参考图）' : ''}${isSelected ? '（已选中）' : ''}`}
      draggable
      onDragStart={(e) => {
        const ev = e as unknown as React.DragEvent;
        if (ev.dataTransfer) {
          ev.dataTransfer.effectAllowed = 'move';
          ev.dataTransfer.setData('text/plain', item.id);
        }
        onDragStartCard(item.id);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        onDropOnCard(item.id);
      }}
      onClick={() => selectImage(item.id)}
      onDoubleClick={() => setFocusedImage(item.id)}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter') {
          e.preventDefault();
          setFocusedImage(item.id);
        }
      }}
      className={`group relative rounded-lg overflow-hidden cursor-pointer transition-shadow ${
        layoutMode === 'masonry' ? 'break-inside-avoid' : ''
      } ${!item.includedInMatch ? 'opacity-50' : ''} ${
        dragOver
          ? 'ring-2 ring-white shadow-2xl'
          : isReference
            ? 'ring-2 ring-[#e5a93c] shadow-[0_0_0_1px_rgba(229,169,60,0.4)]'
            : isSelected
              ? 'ring-2 ring-white/85 shadow-xl'
              : 'ring-1 ring-white/[0.08] hover:ring-white/25'
      }`}
      style={
        layoutMode === 'justified'
          ? {
              flexGrow: aspect * 100,
              flexBasis: `${Math.max(180, Math.round(aspect * 240))}px`,
              height: '260px',
            }
          : layoutMode === 'uniform'
            ? { aspectRatio: '4 / 3' }
            : { aspectRatio: `${item.naturalWidth} / ${item.naturalHeight}` }
      }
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
            REF
          </span>
        )}
        {item.hasAlpha && (
          <span className="px-1.5 py-0.5 rounded bg-black/70 backdrop-blur-sm border border-white/15 text-[9px] font-mono text-[#e5e5e5]">
            透明底
          </span>
        )}
        {holdOriginal && (
          <span className="px-1.5 py-0.5 rounded bg-[#e5a93c] text-[#111] text-[10px] font-semibold">
            原图
          </span>
        )}
        {!item.includedInMatch && (
          <span className="px-1.5 py-0.5 rounded bg-black/80 text-[#cccccc] text-[10px]">
            已排除
          </span>
        )}
      </div>

      {/* Accessible Action Bar — visible on hover, keyboard focus-within, OR selected; placed cleanly above bottom bar to never collide with top-left REF badge */}
      <div
        className={`absolute bottom-8 left-2 right-2 flex items-center justify-end gap-1 flex-wrap transition-opacity duration-150 ${
          isSelected
            ? 'opacity-100'
            : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
        }`}
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          aria-label={`将 ${item.name} 设为参考图`}
          aria-pressed={isReference}
          onClick={() => setReferenceImage(item.id)}
          title="设为全局参考图"
          className={`p-1.5 min-w-[26px] min-h-[26px] flex items-center justify-center rounded-md backdrop-blur-md border transition-colors ${
            isReference
              ? 'bg-[#e5a93c] text-[#111] border-[#e5a93c]'
              : 'bg-black/72 text-[#e5e5e5] border-white/15 hover:bg-black/90 hover:text-white'
          }`}
        >
          <Star className={`w-3.5 h-3.5 ${isReference ? 'fill-current' : ''}`} />
        </button>

        <button
          type="button"
          aria-label={`按住查看 ${item.name} 原图`}
          onPointerDown={() => setHoldOriginal(true)}
          onPointerUp={() => setHoldOriginal(false)}
          onPointerLeave={() => setHoldOriginal(false)}
          title="按住查看此图原图"
          className="p-1.5 min-w-[26px] min-h-[26px] flex items-center justify-center rounded-md bg-black/72 backdrop-blur-md border border-white/15 text-[#e5e5e5] hover:bg-black/90 hover:text-white transition-colors"
        >
          <Eye className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          aria-label={`聚焦卷帘对比 ${item.name}`}
          onClick={() => setFocusedImage(item.id)}
          title="聚焦卷帘对比（或双击）"
          className="p-1.5 min-w-[26px] min-h-[26px] flex items-center justify-center rounded-md bg-black/72 backdrop-blur-md border border-white/15 text-[#e5e5e5] hover:bg-black/90 hover:text-white transition-colors"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          aria-label={`单张导出 ${item.name} 原图`}
          onClick={() => void exportSingleImageById(item.id)}
          title="导出此图原分辨率"
          className="p-1.5 min-w-[26px] min-h-[26px] flex items-center justify-center rounded-md bg-black/72 backdrop-blur-md border border-white/15 text-[#e5e5e5] hover:bg-black/90 hover:text-white transition-colors"
        >
          <Download className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          aria-label={item.includedInMatch ? `排除 ${item.name} 不参与匹配与导出` : `重新纳入 ${item.name}`}
          aria-pressed={item.includedInMatch}
          onClick={() => toggleImageIncluded(item.id)}
          title={item.includedInMatch ? '点击排除匹配与批量导出' : '重新纳入匹配与导出'}
          className={`p-1.5 min-w-[26px] min-h-[26px] flex items-center justify-center rounded-md backdrop-blur-md border transition-colors ${
            item.includedInMatch
              ? 'bg-black/72 text-[#e5e5e5] border-white/15 hover:bg-black/90'
              : 'bg-white/25 text-white border-white/35'
          }`}
        >
          <Check className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          aria-label={`移除 ${item.name}`}
          onClick={() => removeImage(item.id)}
          title="移除图片"
          className="p-1.5 min-w-[26px] min-h-[26px] flex items-center justify-center rounded-md bg-black/72 backdrop-blur-md border border-white/15 text-[#e5e5e5] hover:bg-red-500/85 hover:border-red-400 hover:text-white transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5" />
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
    </motion.div>
  );
};

export const PosterStage: React.FC = () => {
  const [isFileDragging, setIsFileDragging] = useState(false);
  const draggingCardIdRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const images = useProjectStore((s) => s.images);
  const selectedImageId = useProjectStore((s) => s.selectedImageId);
  const referenceMode = useProjectStore((s) => s.referenceMode);
  const referenceImageId = useProjectStore((s) => s.referenceImageId);
  const canvasSettings = useProjectStore((s) => s.canvasSettings);
  const loadingFiles = useProjectStore((s) => s.loadingFiles);

  const importFiles = useProjectStore((s) => s.importFiles);
  const loadDemoPack = useProjectStore((s) => s.loadDemoPack);
  const reorderImages = useProjectStore((s) => s.reorderImages);
  const updateCanvasSettings = useProjectStore((s) => s.updateCanvasSettings);
  const setLayoutMode = useProjectStore((s) => s.setLayoutMode);

  const handleDropFiles = (e: React.DragEvent) => {
    e.preventDefault();
    setIsFileDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void importFiles(e.dataTransfer.files);
    }
  };

  return (
    <main
      data-tour="poster-stage"
      className="relative flex-1 h-full overflow-hidden flex flex-col transition-colors duration-150"
      style={{ backgroundColor: canvasSettings.bgColor }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setIsFileDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsFileDragging(false);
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

      {/* Full-stage Dropzone Overlay */}
      <AnimatePresence>
        {isFileDragging && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-3 z-40 rounded-2xl border-2 border-dashed border-white/60 bg-black/75 backdrop-blur-md flex flex-col items-center justify-center gap-3 pointer-events-none"
          >
            <Upload className="w-10 h-10 text-white" />
            <p className="text-[15px] font-semibold text-white">松开即可无损导入多张海报素材</p>
            <p className="text-[12px] text-[#bdbdbd]">
              纯本地解码 · 保持原始分辨率与透明 PNG 透明通道
            </p>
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
              多图海报无损色彩统一工作台
            </h1>
            <p className="text-[12px] text-[#a8a8a8] mt-2 leading-relaxed max-w-[430px] mx-auto">
              通过纯数学 3D 色彩映射对齐多张不同光源照片的明暗反差、环境色偏与主色系。不做 AI 重绘，100% 保留高频文字清晰度与透明 PNG 抠图边缘。
            </p>

            {/* Pipeline micro-diagram in designer language */}
            <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px] text-[#a3a3a3]">
              {[
                '01 曝光与白平衡',
                '02 影调 / 色板对齐',
                '03 全局风格定调',
                '04 无损原图导出',
              ].map((step) => (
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
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#f0f0f0] hover:bg-white text-[#111] text-[12px] font-semibold transition-colors"
              >
                <Upload className="w-4 h-4" />
                选择或拖入多张图片
              </button>

              <button
                type="button"
                disabled={loadingFiles}
                onClick={() => void loadDemoPack()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#202020] hover:bg-[#2a2a2a] border border-white/[0.1] text-[#e8e8e8] text-[12px] font-medium transition-colors"
              >
                <Sparkles className="w-4 h-4 text-[#e5a93c]" />
                {loadingFiles ? '正在生成测试素材…' : '载入 6 张多场景测试集'}
              </button>
            </div>

            <p className="mt-4 text-[11px] text-[#969696]">
              纯本地离线处理 · 支持 PNG / JPG / WebP · 快捷键：Space 对比原图 · 1/2 切模式 · 双击聚焦卷帘
            </p>
          </motion.div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-6 pb-24">
          {canvasSettings.layoutMode === 'masonry' ? (
            <div
              style={{
                columnCount: canvasSettings.gridColumns,
                columnGap: `${canvasSettings.gapPx}px`,
              }}
            >
              {images.map((item) => (
                <div key={item.id} style={{ marginBottom: `${canvasSettings.gapPx}px` }}>
                  <ImageCard
                    item={item}
                    isSelected={selectedImageId === item.id}
                    isReference={
                      referenceMode === 'single-image' && referenceImageId === item.id
                    }
                    showChecker={canvasSettings.showAlphaChecker}
                    layoutMode="masonry"
                    onDragStartCard={(id) => {
                      draggingCardIdRef.current = id;
                    }}
                    onDropOnCard={(targetId) => {
                      if (draggingCardIdRef.current) {
                        reorderImages(draggingCardIdRef.current, targetId);
                        draggingCardIdRef.current = null;
                      }
                    }}
                  />
                </div>
              ))}
            </div>
          ) : canvasSettings.layoutMode === 'uniform' ? (
            <div
              className="grid"
              style={{
                gridTemplateColumns: `repeat(${canvasSettings.gridColumns}, minmax(0, 1fr))`,
                gap: `${canvasSettings.gapPx}px`,
              }}
            >
              {images.map((item) => (
                <ImageCard
                  key={item.id}
                  item={item}
                  isSelected={selectedImageId === item.id}
                  isReference={
                    referenceMode === 'single-image' && referenceImageId === item.id
                  }
                  showChecker={canvasSettings.showAlphaChecker}
                  layoutMode="uniform"
                  onDragStartCard={(id) => {
                    draggingCardIdRef.current = id;
                  }}
                  onDropOnCard={(targetId) => {
                    if (draggingCardIdRef.current) {
                      reorderImages(draggingCardIdRef.current, targetId);
                      draggingCardIdRef.current = null;
                    }
                  }}
                />
              ))}
            </div>
          ) : (
            <div className="flex flex-wrap" style={{ gap: `${canvasSettings.gapPx}px` }}>
              {images.map((item) => (
                <ImageCard
                  key={item.id}
                  item={item}
                  isSelected={selectedImageId === item.id}
                  isReference={
                    referenceMode === 'single-image' && referenceImageId === item.id
                  }
                  showChecker={canvasSettings.showAlphaChecker}
                  layoutMode="justified"
                  onDragStartCard={(id) => {
                    draggingCardIdRef.current = id;
                  }}
                  onDropOnCard={(targetId) => {
                    if (draggingCardIdRef.current) {
                      reorderImages(draggingCardIdRef.current, targetId);
                      draggingCardIdRef.current = null;
                    }
                  }}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Floating Bottom Canvas Control Dock — wraps cleanly on narrow screens, accessible 24px+ targets */}
      {images.length > 0 && (
        <div className="absolute bottom-4 left-4 right-4 z-20 pointer-events-none flex justify-start">
          <div className="pointer-events-auto max-w-full flex flex-wrap items-center gap-x-2.5 gap-y-1.5 px-3 py-1.5 rounded-xl bg-[#141414]/96 backdrop-blur-md border border-white/[0.14] shadow-2xl select-none text-[11px] text-[#c4c4c4]">
            <div className="flex items-center gap-0.5 pr-2 border-r border-white/[0.1] shrink-0">
              {(
                [
                  { id: 'masonry', icon: Columns3, title: '原比例瀑布流' },
                  { id: 'uniform', icon: LayoutGrid, title: '等宽对齐网格' },
                  { id: 'justified', icon: AlignJustify, title: '等高自适应行' },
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
                  列数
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
                间距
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
                canvasSettings.showAlphaChecker
                  ? '透明底显示棋盘格（点击切换为直接透出海报底色）'
                  : '透明底直接透出海报底色（点击开启棋盘格检查）'
              }
              className={`inline-flex items-center gap-1 px-2 py-1 min-h-[26px] rounded-md text-[10px] whitespace-nowrap transition-colors ${
                canvasSettings.showAlphaChecker
                  ? 'bg-white/[0.14] text-white'
                  : 'text-[#b0b0b0] hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              <Grid2x2Check className="w-3 h-3" />
              <span>{canvasSettings.showAlphaChecker ? '棋盘格' : '透海报底'}</span>
            </button>

            <span className="hidden sm:inline text-[10px] font-mono text-[#a3a3a3] pl-1 whitespace-nowrap">
              {images.length} 张 · 拖拽可换位
            </span>
          </div>
        </div>
      )}
    </main>
  );
};
