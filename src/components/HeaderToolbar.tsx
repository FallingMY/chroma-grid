import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  Trash2,
  Eye,
  Download,
  FileCode2,
  PanelRightClose,
  PanelRightOpen,
  Undo2,
  Redo2,
  Sparkles,
  Users,
  Star,
  SlidersHorizontal,
  Palette,
  Loader2,
  HelpCircle,
} from 'lucide-react';
import { useProjectStore } from '@/store/useProjectStore';
import { SegmentedControl } from './ui/SegmentedControl';

interface HeaderToolbarProps {
  onOpenExportModal: () => void;
  onRequestClearAll: () => void;
  onOpenHelp: () => void;
  pulseHelp?: boolean;
}

const BG_PRESETS = [
  { hex: '#0c0c0c', label: '纯黑海报底' },
  { hex: '#121212', label: '暗灰海报底' },
  { hex: '#7f7f7f', label: '18% 中灰' },
  { hex: '#efeae2', label: '纸白米色' },
  { hex: '#ffffff', label: '纯白海报底' },
];

export const HeaderToolbar: React.FC<HeaderToolbarProps> = ({
  onOpenExportModal,
  onRequestClearAll,
  onOpenHelp,
  pulseHelp = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bgPopoverRef = useRef<HTMLDivElement>(null);
  const [bgPopoverOpen, setBgPopoverOpen] = useState(false);

  const images = useProjectStore((s) => s.images);
  const referenceMode = useProjectStore((s) => s.referenceMode);
  const matchMode = useProjectStore((s) => s.matchMode);
  const canvasSettings = useProjectStore((s) => s.canvasSettings);
  const inspectorOpen = useProjectStore((s) => s.inspectorOpen);
  const loadingFiles = useProjectStore((s) => s.loadingFiles);
  const exportActive = useProjectStore((s) => s.exportProgress.active);
  const canUndo = useProjectStore((s) => s.past.length > 0);
  const canRedo = useProjectStore((s) => s.future.length > 0);

  const importFiles = useProjectStore((s) => s.importFiles);
  const setReferenceMode = useProjectStore((s) => s.setReferenceMode);
  const setMatchMode = useProjectStore((s) => s.setMatchMode);
  const setShowOriginalHold = useProjectStore((s) => s.setShowOriginalHold);
  const updateCanvasSettings = useProjectStore((s) => s.updateCanvasSettings);
  const setInspectorOpen = useProjectStore((s) => s.setInspectorOpen);
  const exportSelectedCubeLut = useProjectStore((s) => s.exportSelectedCubeLut);
  const undo = useProjectStore((s) => s.undo);
  const redo = useProjectStore((s) => s.redo);

  const hasImages = images.length > 0;
  const includedCount = images.filter((i) => i.includedInMatch).length;

  useEffect(() => {
    if (!bgPopoverOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!bgPopoverRef.current?.contains(e.target as Node)) {
        setBgPopoverOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBgPopoverOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [bgPopoverOpen]);

  return (
    <header className="h-12 shrink-0 px-3 flex items-center justify-between gap-2 bg-[#141414] border-b border-white/[0.08] select-none z-30">
      {/* Left: Brand, Import, Undo/Redo, Separated Clear */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="flex items-center gap-2 pr-2 border-r border-white/[0.08] shrink-0">
          <div className="w-6 h-6 rounded-md bg-[#efefef] text-[#111] flex items-center justify-center shadow-sm">
            <Sparkles className="w-3.5 h-3.5" />
          </div>
          <div className="hidden sm:flex flex-col leading-none">
            <span className="text-[12px] font-semibold tracking-tight text-[#f2f2f2]">
              ChromaGrid
            </span>
            <span className="text-[9px] text-[#969696] font-mono">无损色彩工作台</span>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              void importFiles(e.target.files);
            }
            e.target.value = '';
          }}
        />

        <button
          type="button"
          disabled={loadingFiles}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[28px] rounded-lg bg-[#222] hover:bg-[#2c2c2c] border border-white/[0.1] text-[11px] font-medium text-[#f0f0f0] whitespace-nowrap shrink-0 disabled:opacity-50 transition-colors"
        >
          {loadingFiles ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          ) : (
            <Plus className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{loadingFiles ? '导入中…' : '导入图片'}</span>
        </button>

        {/* Undo / Redo always accessible */}
        <div className="flex items-center gap-0.5 pl-1 border-l border-white/[0.08] shrink-0">
          <button
            type="button"
            disabled={!canUndo}
            onClick={undo}
            aria-label="撤销上一步操作"
            title="撤销 (Ctrl/Cmd + Z)"
            className="p-1.5 min-w-[28px] min-h-[28px] flex items-center justify-center rounded-md text-[#a6a6a6] hover:text-white hover:bg-white/[0.07] disabled:opacity-25 disabled:pointer-events-none transition-colors"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={redo}
            aria-label="重做操作"
            title="重做 (Ctrl/Cmd + Shift + Z)"
            className="p-1.5 min-w-[28px] min-h-[28px] flex items-center justify-center rounded-md text-[#a6a6a6] hover:text-white hover:bg-white/[0.07] disabled:opacity-25 disabled:pointer-events-none transition-colors"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Destructive Clear All separated safely with confirmation dialog */}
        {hasImages && (
          <div className="pl-1 border-l border-white/[0.08] shrink-0">
            <button
              type="button"
              onClick={onRequestClearAll}
              aria-label="清空全部图片"
              title="清空画布（需二次确认）"
              className="p-1.5 min-w-[28px] min-h-[28px] flex items-center justify-center rounded-lg text-[#9a9a9a] hover:text-red-400 hover:bg-red-500/10 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Center: Reference Source & Core Match Mode */}
      <div data-tour="mode-controls" className="flex items-center gap-2 shrink-0">
        <SegmentedControl
          layoutId="ref-mode-pill"
          ariaLabel="参考基准源"
          disabled={!hasImages}
          value={referenceMode}
          onChange={setReferenceMode}
          options={[
            { value: 'single-image', label: '指定参考图', icon: <Star className="w-3 h-3" /> },
            { value: 'consensus', label: '共性均值', icon: <Users className="w-3 h-3" /> },
          ]}
        />

        <SegmentedControl
          layoutId="match-mode-pill"
          ariaLabel="色彩对齐模式"
          disabled={!hasImages}
          value={matchMode}
          onChange={setMatchMode}
          options={[
            {
              value: 'tonal',
              label: '影调三区',
              icon: <SlidersHorizontal className="w-3 h-3" />,
              badge: '1',
              title: '自然对齐明度与暗/中/亮三区色偏（快捷键 1）',
            },
            {
              value: 'palette',
              label: '色板重构',
              icon: <Palette className="w-3 h-3" />,
              badge: '2',
              title:
                referenceMode === 'consensus'
                  ? '点击切换至色板重构（将自动使用指定参考图）'
                  : '提取主色板定向重构色系并保护指定原色（快捷键 2）',
            },
          ]}
        />
      </div>

      {/* Right: Hold Compare, Poster BG Picker (all widths), Exports, Help, Inspector Toggle */}
      <div className="flex items-center gap-2 shrink-0">
        <div data-tour="compare-controls" className="flex items-center gap-2">
        <button
          type="button"
          disabled={!hasImages}
          aria-label="按住查看原图"
          aria-pressed={canvasSettings.showOriginalHold}
          onPointerDown={() => setShowOriginalHold(true)}
          onPointerUp={() => setShowOriginalHold(false)}
          onPointerLeave={() => setShowOriginalHold(false)}
          title="按住查看原图（快捷键 Space 或 \）"
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[28px] rounded-lg border text-[11px] font-medium whitespace-nowrap transition-colors disabled:opacity-35 ${
            canvasSettings.showOriginalHold
              ? 'bg-[#e5a93c] text-[#111] border-[#e5a93c]'
              : 'bg-[#1c1c1c] text-[#c8c8c8] border-white/[0.09] hover:text-white hover:bg-[#262626]'
          }`}
        >
          <Eye className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden lg:inline">
            {canvasSettings.showOriginalHold ? '原图对比中' : '按住看原图'}
          </span>
        </button>

        {/* Inline Poster Background Picker on >= xl */}
        <div
          className="hidden xl:flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[#1a1a1a] border border-white/[0.08]"
          title="海报底色预览"
        >
          <span className="text-[10px] text-[#a0a0a0]">底色</span>
          {BG_PRESETS.map((p) => {
            const active = canvasSettings.bgColor.toLowerCase() === p.hex.toLowerCase();
            return (
              <button
                key={p.hex}
                type="button"
                aria-label={p.label}
                aria-pressed={active}
                title={p.label}
                onClick={() => updateCanvasSettings({ bgColor: p.hex })}
                className={`w-5 h-5 rounded-full border transition-transform hover:scale-110 ${
                  active ? 'border-white ring-1 ring-white/60 scale-105' : 'border-white/25'
                }`}
                style={{ backgroundColor: p.hex }}
              />
            );
          })}
          <label
            className="w-5 h-5 rounded-full border border-white/30 cursor-pointer overflow-hidden relative"
            title="自定义海报底色"
            style={{
              background:
                'conic-gradient(from 0deg, #ff5e5e, #ffd85e, #5eff8f, #5ec8ff, #b35eff, #ff5e5e)',
            }}
          >
            <input
              type="color"
              aria-label="自定义海报底色"
              value={canvasSettings.bgColor}
              onChange={(e) => updateCanvasSettings({ bgColor: e.target.value })}
              className="sr-only"
            />
          </label>
        </div>

        {/* Compact Poster Background Popover on < xl so it NEVER disappears */}
        <div ref={bgPopoverRef} className="relative xl:hidden">
          <button
            type="button"
            aria-label="切换海报底色"
            aria-expanded={bgPopoverOpen}
            onClick={() => setBgPopoverOpen((v) => !v)}
            title="切换海报底色"
            className="inline-flex items-center gap-1.5 px-2 py-1.5 min-h-[28px] rounded-lg bg-[#1c1c1c] hover:bg-[#262626] border border-white/[0.09] text-[11px] text-[#c8c8c8]"
          >
            <span
              className="w-3.5 h-3.5 rounded-full border border-white/35"
              style={{ backgroundColor: canvasSettings.bgColor }}
            />
            <span className="hidden md:inline">底色</span>
          </button>

          {bgPopoverOpen && (
            <div className="absolute right-0 top-10 z-50 p-2.5 rounded-xl bg-[#181818] border border-white/[0.12] shadow-2xl flex items-center gap-2">
              {BG_PRESETS.map((p) => {
                const active = canvasSettings.bgColor.toLowerCase() === p.hex.toLowerCase();
                return (
                  <button
                    key={p.hex}
                    type="button"
                    aria-label={p.label}
                    title={p.label}
                    onClick={() => {
                      updateCanvasSettings({ bgColor: p.hex });
                      setBgPopoverOpen(false);
                    }}
                    className={`w-6 h-6 rounded-full border transition-transform hover:scale-110 ${
                      active ? 'border-white ring-1 ring-white/60' : 'border-white/25'
                    }`}
                    style={{ backgroundColor: p.hex }}
                  />
                );
              })}
              <label
                className="w-6 h-6 rounded-full border border-white/30 cursor-pointer overflow-hidden relative"
                title="自定义海报底色"
                style={{
                  background:
                    'conic-gradient(from 0deg, #ff5e5e, #ffd85e, #5eff8f, #5ec8ff, #b35eff, #ff5e5e)',
                }}
              >
                <input
                  type="color"
                  aria-label="自定义海报底色"
                  value={canvasSettings.bgColor}
                  onChange={(e) => updateCanvasSettings({ bgColor: e.target.value })}
                  className="sr-only"
                />
              </label>
            </div>
          )}
        </div>

        {/* Export .cube & Export Images */}
        </div>
        <div data-tour="export-controls" className="flex items-center gap-1.5 pl-1 border-l border-white/[0.08]">
          <button
            type="button"
            disabled={!hasImages || exportActive}
            aria-label="导出当前选中图的 3D LUT (.cube)"
            onClick={() => void exportSelectedCubeLut()}
            title="导出当前选中图的标准 33 点 .cube 3D LUT"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[28px] rounded-lg bg-[#1d1d1d] hover:bg-[#272727] border border-white/[0.09] text-[11px] font-medium text-[#d4d4d4] hover:text-white disabled:opacity-35 whitespace-nowrap transition-colors"
          >
            <FileCode2 className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden md:inline">.cube</span>
          </button>

          <button
            type="button"
            disabled={includedCount === 0 || exportActive}
            onClick={onOpenExportModal}
            title={
              includedCount === 0 && hasImages
                ? '请至少保留 1 张参与导出的图片'
                : '批量导出原分辨率图片'
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[28px] rounded-lg bg-[#efefef] hover:bg-white text-[#111] text-[11px] font-semibold whitespace-nowrap shrink-0 disabled:opacity-35 transition-colors shadow-sm"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>导出原图</span>
          </button>
        </div>

        {/* Help & Onboarding Trigger */}
        <button
          type="button"
          aria-label="使用教程与快捷键"
          onClick={onOpenHelp}
          title="使用教程、快捷键与重新引导 (Shift + ?)"
          className={`relative p-1.5 min-w-[28px] min-h-[28px] flex items-center justify-center rounded-lg transition-all ${
            pulseHelp
              ? 'bg-[#e5a93c]/20 text-[#e5a93c] ring-2 ring-[#e5a93c] shadow-[0_0_16px_rgba(229,169,60,0.45)] animate-pulse'
              : 'text-[#a6a6a6] hover:text-white hover:bg-white/[0.07]'
          }`}
        >
          <HelpCircle className="w-4 h-4" />
        </button>

        {/* Toggle Inspector */}
        <button
          type="button"
          aria-label={inspectorOpen ? '收起调色面板' : '展开调色面板'}
          aria-expanded={inspectorOpen}
          onClick={() => setInspectorOpen(!inspectorOpen)}
          title={inspectorOpen ? '收起调色面板' : '展开调色面板'}
          className="p-1.5 min-w-[28px] min-h-[28px] flex items-center justify-center rounded-lg text-[#a6a6a6] hover:text-white hover:bg-white/[0.07] transition-colors"
        >
          {inspectorOpen ? (
            <PanelRightClose className="w-4 h-4" />
          ) : (
            <PanelRightOpen className="w-4 h-4" />
          )}
        </button>
      </div>
    </header>
  );
};
