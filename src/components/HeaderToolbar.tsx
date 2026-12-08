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
  ImagePlus,
  SlidersHorizontal,
  Palette,
  Loader2,
  HelpCircle,
} from 'lucide-react';
import { useI18n } from '@/i18n/useI18n';
import { useProjectStore } from '@/store/useProjectStore';
import { SegmentedControl } from './ui/SegmentedControl';

interface HeaderToolbarProps {
  onOpenExportModal: () => void;
  onRequestClearAll: () => void;
  onOpenHelp: () => void;
  pulseHelp?: boolean;
}

const BG_PRESET_HEXES = ['#0c0c0c', '#121212', '#7f7f7f', '#efeae2', '#ffffff'] as const;

export const HeaderToolbar: React.FC<HeaderToolbarProps> = ({
  onOpenExportModal,
  onRequestClearAll,
  onOpenHelp,
  pulseHelp = false,
}) => {
  const { locale, t, toggleLocale } = useI18n();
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
  const importViaNativePicker = useProjectStore((s) => s.importViaNativePicker);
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

  const handleImportClick = async () => {
    const handled = await importViaNativePicker();
    if (!handled) {
      fileInputRef.current?.click();
    }
  };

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
            <span className="text-[9px] text-[#969696] font-mono">{t.brandSubtitle}</span>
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
          onClick={() => void handleImportClick()}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[28px] rounded-lg bg-[#222] hover:bg-[#2c2c2c] border border-white/[0.1] text-[11px] font-medium text-[#f0f0f0] whitespace-nowrap shrink-0 disabled:opacity-50 transition-colors"
        >
          {loadingFiles ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          ) : (
            <Plus className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{loadingFiles ? t.header.importing : t.header.importImages}</span>
        </button>

        {/* Undo / Redo always accessible */}
        <div className="flex items-center gap-0.5 pl-1 border-l border-white/[0.08] shrink-0">
          <button
            type="button"
            disabled={!canUndo}
            onClick={undo}
            aria-label={t.header.undo}
            title={t.header.undoTitle}
            className="p-1.5 min-w-[28px] min-h-[28px] flex items-center justify-center rounded-md text-[#a6a6a6] hover:text-white hover:bg-white/[0.07] disabled:opacity-25 disabled:pointer-events-none transition-colors"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={redo}
            aria-label={t.header.redo}
            title={t.header.redoTitle}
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
              aria-label={t.header.clearAllAria}
              title={t.header.clearAllTitle}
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
          ariaLabel={t.header.refSourceAria}
          disabled={!hasImages}
          value={referenceMode}
          onChange={setReferenceMode}
          options={[
            {
              value: 'single-image',
              label: t.header.refSingle,
              icon: <Star className="w-3 h-3" />,
            },
            {
              value: 'external',
              label: t.header.refExternal,
              icon: <ImagePlus className="w-3 h-3" />,
              title: t.header.refExternalTitle,
            },
            {
              value: 'consensus',
              label: t.header.refConsensus,
              icon: <Users className="w-3 h-3" />,
            },
          ]}
        />

        <SegmentedControl
          layoutId="match-mode-pill"
          ariaLabel={t.header.matchModeAria}
          disabled={!hasImages}
          value={matchMode}
          onChange={setMatchMode}
          options={[
            {
              value: 'tonal',
              label: t.header.modeTonal,
              icon: <SlidersHorizontal className="w-3 h-3" />,
              badge: '1',
              title: t.header.modeTonalTitle,
            },
            {
              value: 'palette',
              label: t.header.modePalette,
              icon: <Palette className="w-3 h-3" />,
              badge: '2',
              title:
                referenceMode === 'consensus'
                  ? t.header.modePaletteFromConsensusTitle
                  : t.header.modePaletteTitle,
            },
          ]}
        />
      </div>

      {/* Right: Hold Compare, Poster BG Picker (all widths), Exports, Language, Help, Inspector Toggle */}
      <div className="flex items-center gap-2 shrink-0">
        <div data-tour="compare-controls" className="flex items-center gap-2">
          <button
            type="button"
            disabled={!hasImages}
            aria-label={t.header.holdCompareAria}
            aria-pressed={canvasSettings.showOriginalHold}
            onPointerDown={() => setShowOriginalHold(true)}
            onPointerUp={() => setShowOriginalHold(false)}
            onPointerLeave={() => setShowOriginalHold(false)}
            title={t.header.holdCompareTitle}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[28px] rounded-lg border text-[11px] font-medium whitespace-nowrap transition-colors disabled:opacity-35 ${
              canvasSettings.showOriginalHold
                ? 'bg-[#e5a93c] text-[#111] border-[#e5a93c]'
                : 'bg-[#1c1c1c] text-[#c8c8c8] border-white/[0.09] hover:text-white hover:bg-[#262626]'
            }`}
          >
            <Eye className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden lg:inline">
              {canvasSettings.showOriginalHold
                ? t.header.holdCompareActive
                : t.header.holdCompareIdle}
            </span>
          </button>

          {/* Inline Poster Background Picker on >= 2xl (24px+ touch targets) */}
          <div
            className="hidden 2xl:flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[#1a1a1a] border border-white/[0.08]"
            title={t.header.bgTitle}
          >
            <span className="text-[10px] text-[#a0a0a0]">{t.header.bgLabel}</span>
            {BG_PRESET_HEXES.map((hex) => {
              const label = t.header.bgPresets[hex] ?? hex;
              const active = canvasSettings.bgColor.toLowerCase() === hex.toLowerCase();
              return (
                <button
                  key={hex}
                  type="button"
                  aria-label={label}
                  aria-pressed={active}
                  title={label}
                  onClick={() => updateCanvasSettings({ bgColor: hex })}
                  className={`w-6 h-6 rounded-full border transition-transform hover:scale-110 ${
                    active ? 'border-white ring-1 ring-white/60 scale-105' : 'border-white/25'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              );
            })}
            <label
              className="w-6 h-6 rounded-full border border-white/30 cursor-pointer overflow-hidden relative"
              title={t.header.bgCustom}
              style={{
                background:
                  'conic-gradient(from 0deg, #ff5e5e, #ffd85e, #5eff8f, #5ec8ff, #b35eff, #ff5e5e)',
              }}
            >
              <input
                type="color"
                aria-label={t.header.bgCustom}
                value={canvasSettings.bgColor}
                onChange={(e) => updateCanvasSettings({ bgColor: e.target.value })}
                className="sr-only"
              />
            </label>
          </div>

          {/* Compact Poster Background Popover on < 2xl so it NEVER disappears or overflows */}
          <div ref={bgPopoverRef} className="relative 2xl:hidden">
            <button
              type="button"
              aria-label={t.header.bgToggleAria}
              aria-expanded={bgPopoverOpen}
              onClick={() => setBgPopoverOpen((v) => !v)}
              title={t.header.bgToggleAria}
              className="inline-flex items-center gap-1.5 px-2 py-1.5 min-h-[28px] rounded-lg bg-[#1c1c1c] hover:bg-[#262626] border border-white/[0.09] text-[11px] text-[#c8c8c8]"
            >
              <span
                className="w-3.5 h-3.5 rounded-full border border-white/35"
                style={{ backgroundColor: canvasSettings.bgColor }}
              />
              <span className="hidden md:inline">{t.header.bgLabel}</span>
            </button>

            {bgPopoverOpen && (
              <div className="absolute right-0 top-10 z-50 p-2.5 rounded-xl bg-[#181818] border border-white/[0.12] shadow-2xl flex items-center gap-2">
                {BG_PRESET_HEXES.map((hex) => {
                  const label = t.header.bgPresets[hex] ?? hex;
                  const active = canvasSettings.bgColor.toLowerCase() === hex.toLowerCase();
                  return (
                    <button
                      key={hex}
                      type="button"
                      aria-label={label}
                      aria-pressed={active}
                      title={label}
                      onClick={() => {
                        updateCanvasSettings({ bgColor: hex });
                        setBgPopoverOpen(false);
                      }}
                      className={`w-6 h-6 rounded-full border transition-transform hover:scale-110 ${
                        active ? 'border-white ring-1 ring-white/60' : 'border-white/25'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  );
                })}
                <label
                  className="w-6 h-6 rounded-full border border-white/30 cursor-pointer overflow-hidden relative"
                  title={t.header.bgCustom}
                  style={{
                    background:
                      'conic-gradient(from 0deg, #ff5e5e, #ffd85e, #5eff8f, #5ec8ff, #b35eff, #ff5e5e)',
                  }}
                >
                  <input
                    type="color"
                    aria-label={t.header.bgCustom}
                    value={canvasSettings.bgColor}
                    onChange={(e) => updateCanvasSettings({ bgColor: e.target.value })}
                    className="sr-only"
                  />
                </label>
              </div>
            )}
          </div>
        </div>

        {/* Export .cube & Export Images */}
        <div
          data-tour="export-controls"
          className="flex items-center gap-1.5 pl-1 border-l border-white/[0.08]"
        >
          <button
            type="button"
            disabled={!hasImages || exportActive}
            aria-label={t.header.exportCubeAria}
            onClick={() => void exportSelectedCubeLut()}
            title={t.header.exportCubeTitle}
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
                ? t.header.exportImagesDisabledTitle
                : t.header.exportImagesTitle
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[28px] rounded-lg bg-[#efefef] hover:bg-white text-[#111] text-[11px] font-semibold whitespace-nowrap shrink-0 disabled:opacity-35 transition-colors shadow-sm"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>{t.header.exportImages}</span>
          </button>
        </div>

        {/* Language Toggle (EN / 中) */}
        <button
          type="button"
          onClick={toggleLocale}
          aria-label={t.header.langToggleTitle}
          title={t.header.langToggleTitle}
          className="px-2 py-1 min-w-[36px] min-h-[28px] flex items-center justify-center rounded-lg bg-[#1c1c1c] hover:bg-[#262626] border border-white/[0.09] font-mono text-[10px] font-semibold text-[#d4d4d4] hover:text-white transition-colors shrink-0"
        >
          {locale === 'zh-CN' ? 'EN' : '中'}
        </button>

        {/* Help & Onboarding Trigger */}
        <button
          type="button"
          aria-label={t.header.helpAria}
          onClick={onOpenHelp}
          title={t.header.helpTitle}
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
          aria-label={inspectorOpen ? t.header.toggleInspectorClose : t.header.toggleInspectorOpen}
          aria-expanded={inspectorOpen}
          onClick={() => setInspectorOpen(!inspectorOpen)}
          title={inspectorOpen ? t.header.toggleInspectorClose : t.header.toggleInspectorOpen}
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
