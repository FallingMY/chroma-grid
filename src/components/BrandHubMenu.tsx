import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Sparkles,
  ChevronDown,
  Plus,
  Image as ImageIcon,
  FolderOpen,
  Save,
  Settings,
  HelpCircle,
  Play,
  Info,
  Languages,
} from 'lucide-react';
import { isMyGo } from 'mygo-runtime';
import { useI18n } from '@/i18n/useI18n';
import { useProjectStore } from '@/store/useProjectStore';

export const APP_VERSION = '1.1.0';

interface BrandHubMenuProps {
  pulseHighlight?: boolean;
  onImportImages: () => void;
  onOpenSettings: () => void;
  onOpenHelp: () => void;
  onRestartTour: () => void;
  onOpenAbout: () => void;
}

export const BrandHubMenu: React.FC<BrandHubMenuProps> = ({
  pulseHighlight = false,
  onImportImages,
  onOpenSettings,
  onOpenHelp,
  onRestartTour,
  onOpenAbout,
}) => {
  const { locale, setLocale, t } = useI18n();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const presetInputRef = useRef<HTMLInputElement>(null);

  const hasImages = useProjectStore((s) => s.images.length > 0);
  const loadingFiles = useProjectStore((s) => s.loadingFiles);
  const loadDemoPack = useProjectStore((s) => s.loadDemoPack);
  const exportPresetJson = useProjectStore((s) => s.exportPresetJson);
  const importPresetJson = useProjectStore((s) => s.importPresetJson);

  const isDesktop = typeof window !== 'undefined' && isMyGo();
  const isMac =
    typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent);
  const modKey = isMac ? '⌘' : 'Ctrl+';

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} data-tour="brand-hub" className="relative pr-2 border-r border-white/[0.08] shrink-0">
      <input
        ref={presetInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void importPresetJson(f);
          e.target.value = '';
        }}
      />

      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t.brandHub.triggerAria}
        onClick={() => setOpen((v) => !v)}
        className={`flex items-center gap-2 px-1.5 py-1 rounded-lg transition-all text-left ${
          open
            ? 'bg-white/[0.1] ring-1 ring-white/20'
            : pulseHighlight
              ? 'bg-[#e5a93c]/18 ring-2 ring-[#e5a93c] shadow-[0_0_16px_rgba(229,169,60,0.45)] animate-pulse'
              : 'hover:bg-white/[0.06]'
        }`}
      >
        <div className="w-6 h-6 rounded-md bg-[#efefef] text-[#111] flex items-center justify-center shadow-sm shrink-0">
          <Sparkles className="w-3.5 h-3.5" />
        </div>
        <div className="hidden sm:flex flex-col leading-none">
          <div className="flex items-center gap-1">
            <span className="text-[12px] font-semibold tracking-tight text-[#f2f2f2]">
              ChromaGrid
            </span>
            <ChevronDown
              className={`w-3 h-3 text-[#9a9a9a] transition-transform duration-150 ${
                open ? 'rotate-180 text-white' : ''
              }`}
            />
          </div>
          <span className="text-[9px] text-[#969696] mt-0.5">{t.brandSubtitle}</span>
        </div>
        <ChevronDown
          className={`sm:hidden w-3 h-3 text-[#9a9a9a] transition-transform duration-150 ${
            open ? 'rotate-180 text-white' : ''
          }`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            aria-label={t.brandHub.menuAria}
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 480, damping: 34 }}
            className="absolute left-0 top-11 z-50 w-[276px] rounded-xl bg-[#161616]/98 backdrop-blur-xl border border-white/[0.13] shadow-[0_22px_64px_rgba(0,0,0,0.78)] overflow-hidden select-none"
          >
            {/* Brand Identity Header */}
            <div className="px-3.5 py-3 bg-[#1b1b1b]/80 border-b border-white/[0.07] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-[#efefef] text-[#111] flex items-center justify-center shadow-sm shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[12px] font-semibold text-[#f3f3f3]">ChromaGrid</span>
                    <span className="px-1.5 py-0.5 rounded bg-white/[0.08] font-mono text-[9px] text-[#c8c8c8]">
                      v{APP_VERSION}
                    </span>
                  </div>
                  <div className="text-[10px] text-[#949494] truncate">
                    {isDesktop ? t.brandHub.runtimeDesktop : t.brandHub.runtimeWeb}
                  </div>
                </div>
              </div>
            </div>

            {/* Inline 1-Click Language Row */}
            <div className="px-3 py-2 border-b border-white/[0.07] flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] text-[#b4b4b4]">
                <Languages className="w-3.5 h-3.5 text-[#9a9a9a]" />
                {t.brandHub.languageLabel}
              </span>
              <div className="inline-flex items-center p-0.5 rounded-lg bg-[#101010] border border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setLocale('zh-CN')}
                  className={`px-2 py-0.5 min-h-[22px] rounded-md text-[10px] font-medium transition-colors ${
                    locale === 'zh-CN'
                      ? 'bg-[#efefef] text-[#111] font-semibold'
                      : 'text-[#a0a0a0] hover:text-white'
                  }`}
                >
                  中文
                </button>
                <button
                  type="button"
                  onClick={() => setLocale('en')}
                  className={`px-2 py-0.5 min-h-[22px] rounded-md text-[10px] font-medium transition-colors ${
                    locale === 'en'
                      ? 'bg-[#efefef] text-[#111] font-semibold'
                      : 'text-[#a0a0a0] hover:text-white'
                  }`}
                >
                  EN
                </button>
              </div>
            </div>

            {/* Workspace Actions */}
            <div className="p-1.5 space-y-0.5 border-b border-white/[0.07] text-[11px] text-[#e4e4e4]">
              <button
                type="button"
                role="menuitem"
                disabled={loadingFiles}
                onClick={() => {
                  setOpen(false);
                  onImportImages();
                }}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg hover:bg-white/[0.08] disabled:opacity-45 transition-colors text-left"
              >
                <span className="flex items-center gap-2">
                  <Plus className="w-3.5 h-3.5 text-[#bdbdbd]" />
                  {t.brandHub.importImages}
                </span>
                <kbd className="font-mono text-[10px] text-[#8e8e8e]">{modKey}O</kbd>
              </button>

              <button
                type="button"
                role="menuitem"
                disabled={loadingFiles}
                onClick={() => {
                  setOpen(false);
                  void loadDemoPack();
                }}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg hover:bg-white/[0.08] disabled:opacity-45 transition-colors text-left"
              >
                <span className="flex items-center gap-2">
                  <ImageIcon className="w-3.5 h-3.5 text-[#e5a93c]" />
                  {t.brandHub.loadSample}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-1 pt-0.5">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    presetInputRef.current?.click();
                  }}
                  className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] text-[10px] text-[#d4d4d4] transition-colors"
                >
                  <FolderOpen className="w-3 h-3" />
                  {t.inspector.loadPreset}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={!hasImages}
                  onClick={() => {
                    setOpen(false);
                    void exportPresetJson();
                  }}
                  className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] disabled:opacity-35 text-[10px] text-[#d4d4d4] transition-colors"
                >
                  <Save className="w-3 h-3" />
                  {t.inspector.savePreset}
                </button>
              </div>
            </div>

            {/* Settings, Help & About */}
            <div className="p-1.5 space-y-0.5 text-[11px] text-[#e4e4e4]">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onOpenSettings();
                }}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg hover:bg-white/[0.08] transition-colors text-left"
              >
                <span className="flex items-center gap-2">
                  <Settings className="w-3.5 h-3.5 text-[#bdbdbd]" />
                  {t.brandHub.preferences}
                </span>
                <kbd className="font-mono text-[10px] text-[#8e8e8e]">{modKey},</kbd>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onOpenHelp();
                }}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg hover:bg-white/[0.08] transition-colors text-left"
              >
                <span className="flex items-center gap-2">
                  <HelpCircle className="w-3.5 h-3.5 text-[#bdbdbd]" />
                  {t.brandHub.guideAndShortcuts}
                </span>
                <kbd className="font-mono text-[10px] text-[#8e8e8e]">?</kbd>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onRestartTour();
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-white/[0.08] transition-colors text-left"
              >
                <Play className="w-3.5 h-3.5 text-[#bdbdbd]" />
                <span>{t.brandHub.restartTour}</span>
              </button>

              <div className="my-1 border-t border-white/[0.07]" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onOpenAbout();
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-white/[0.08] transition-colors text-left"
              >
                <Info className="w-3.5 h-3.5 text-[#bdbdbd]" />
                <span>{t.brandHub.aboutApp}</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
