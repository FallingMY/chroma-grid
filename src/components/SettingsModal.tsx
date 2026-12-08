import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X, Settings, Languages, Grid2x2Check, Download } from 'lucide-react';
import { useI18n } from '@/i18n/useI18n';
import { useProjectStore } from '@/store/useProjectStore';
import type { ExportFormat } from '@/types/project';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
}

const BG_PRESETS = ['#0c0c0c', '#121212', '#7f7f7f', '#efeae2', '#ffffff'] as const;

export const SettingsModal: React.FC<SettingsModalProps> = ({ open, onClose }) => {
  const { locale, setLocale, t } = useI18n();
  const canvasSettings = useProjectStore((s) => s.canvasSettings);
  const lastExportOptions = useProjectStore((s) => s.lastExportOptions);
  const updateCanvasSettings = useProjectStore((s) => s.updateCanvasSettings);
  const updateDefaultExportOptions = useProjectStore((s) => s.updateDefaultExportOptions);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const formats: Array<{ id: ExportFormat; label: string }> = [
    { id: 'auto', label: t.exportModal.formatAuto },
    { id: 'png', label: t.exportModal.formatPng },
    { id: 'jpeg', label: t.exportModal.formatJpeg },
    { id: 'webp', label: t.exportModal.formatWebp },
  ];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="settings-modal-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ type: 'spring', stiffness: 460, damping: 34 }}
            className="w-full max-w-[480px] rounded-2xl bg-[#151515] border border-white/[0.11] shadow-2xl overflow-hidden select-none"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.07]">
              <div className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-[#d4d4d4]" />
                <h2 id="settings-modal-title" className="text-[14px] font-semibold text-[#f2f2f2]">
                  {t.settingsModal.title}
                </h2>
              </div>
              <button
                type="button"
                aria-label={t.common.close}
                onClick={onClose}
                className="p-1.5 min-w-[28px] min-h-[28px] flex items-center justify-center rounded-lg text-[#9a9a9a] hover:text-white hover:bg-white/[0.07]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto">
              {/* Language */}
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-1.5 text-[12px] font-medium text-[#ececec]">
                    <Languages className="w-3.5 h-3.5 text-[#a0a0a0]" />
                    {t.settingsModal.languageTitle}
                  </div>
                  <p className="text-[11px] text-[#969696] mt-0.5">{t.settingsModal.languageDesc}</p>
                </div>
                <div className="inline-flex items-center p-0.5 rounded-lg bg-[#101010] border border-white/[0.08] shrink-0">
                  <button
                    type="button"
                    onClick={() => setLocale('zh-CN')}
                    className={`px-3 py-1 min-h-[28px] rounded-md text-[11px] font-medium transition-colors ${
                      locale === 'zh-CN'
                        ? 'bg-[#efefef] text-[#111] font-semibold'
                        : 'text-[#a0a0a0] hover:text-white'
                    }`}
                  >
                    简体中文
                  </button>
                  <button
                    type="button"
                    onClick={() => setLocale('en')}
                    className={`px-3 py-1 min-h-[28px] rounded-md text-[11px] font-medium transition-colors ${
                      locale === 'en'
                        ? 'bg-[#efefef] text-[#111] font-semibold'
                        : 'text-[#a0a0a0] hover:text-white'
                    }`}
                  >
                    English
                  </button>
                </div>
              </div>

              <div className="border-t border-white/[0.07]" />

              {/* Canvas Defaults */}
              <div className="space-y-3">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#d4d4d4]">
                  <Grid2x2Check className="w-3.5 h-3.5 text-[#a0a0a0]" />
                  {t.settingsModal.canvasSection}
                </div>

                <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#191919] border border-white/[0.06]">
                  <div>
                    <div className="text-[11px] font-medium text-[#e8e8e8]">
                      {t.settingsModal.alphaCheckerTitle}
                    </div>
                    <p className="text-[10px] text-[#969696] mt-0.5">
                      {t.settingsModal.alphaCheckerDesc}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={canvasSettings.showAlphaChecker}
                    onClick={() =>
                      updateCanvasSettings({ showAlphaChecker: !canvasSettings.showAlphaChecker })
                    }
                    className={`relative w-9 h-5 rounded-full shrink-0 transition-colors ${
                      canvasSettings.showAlphaChecker ? 'bg-[#efefef]' : 'bg-[#333333]'
                    }`}
                  >
                    <span
                      className={`absolute top-[2px] w-4 h-4 rounded-full shadow transition-all ${
                        canvasSettings.showAlphaChecker
                          ? 'left-[18px] bg-[#111]'
                          : 'left-[2px] bg-[#a0a0a0]'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#191919] border border-white/[0.06]">
                  <span className="text-[11px] font-medium text-[#e8e8e8]">
                    {t.settingsModal.bgColorTitle}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {BG_PRESETS.map((hex) => {
                      const active = canvasSettings.bgColor.toLowerCase() === hex.toLowerCase();
                      return (
                        <button
                          key={hex}
                          type="button"
                          aria-label={t.header.bgPresets[hex] ?? hex}
                          onClick={() => updateCanvasSettings({ bgColor: hex })}
                          className={`w-6 h-6 rounded-full border transition-transform hover:scale-110 ${
                            active ? 'border-white ring-1 ring-white/70 scale-105' : 'border-white/25'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="border-t border-white/[0.07]" />

              {/* Export Defaults */}
              <div className="space-y-3">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#d4d4d4]">
                  <Download className="w-3.5 h-3.5 text-[#a0a0a0]" />
                  {t.settingsModal.exportSection}
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] text-[#bdbdbd]">{t.settingsModal.defaultFormat}</div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {formats.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => updateDefaultExportOptions({ format: f.id })}
                        className={`py-1.5 px-2 min-h-[28px] rounded-lg border text-[11px] font-medium transition-colors ${
                          lastExportOptions.format === f.id
                            ? 'bg-[#efefef] text-[#111] border-[#efefef]'
                            : 'bg-[#191919] text-[#bdbdbd] border-white/[0.07] hover:text-white'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="settings-export-suffix" className="text-[11px] text-[#bdbdbd]">
                    {t.settingsModal.defaultSuffix}
                  </label>
                  <input
                    id="settings-export-suffix"
                    type="text"
                    value={lastExportOptions.suffix}
                    onChange={(e) => updateDefaultExportOptions({ suffix: e.target.value })}
                    className="w-40 px-2.5 py-1.5 rounded-lg bg-[#101010] border border-white/[0.1] text-[11px] font-mono text-[#f0f0f0] focus:outline-none focus:border-white/30"
                  />
                </div>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-white/[0.07] bg-[#121212] flex items-center justify-between">
              <span className="text-[10px] text-[#8e8e8e]">{t.settingsModal.autoSavedNote}</span>
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 min-h-[28px] rounded-lg bg-[#efefef] hover:bg-white text-[#111] text-[11px] font-semibold transition-colors"
              >
                {t.common.done}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
