import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { FolderOutput, Archive, X, ShieldCheck, Sparkles } from 'lucide-react';
import type { ExportFormat, ExportOptions } from '@/types/project';
import { getHostBridge } from '@/bridge/hostBridge';
import { useI18n } from '@/i18n/useI18n';
import { PrecisionSlider } from './ui/PrecisionSlider';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  imageCount: number;
  alphaCount: number;
  exporting: boolean;
  initialOptions: ExportOptions;
  onConfirm: (options: ExportOptions) => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  onClose,
  imageCount,
  alphaCount,
  exporting,
  initialOptions,
  onConfirm,
}) => {
  const { t } = useI18n();
  const bridge = getHostBridge();
  const canWriteDir = bridge.capabilities.canWriteDirectoryDirectly;
  const isMyGoRuntime = bridge.capabilities.runtime === 'mygo';
  const [destination, setDestination] = useState<'directory' | 'zip'>(
    canWriteDir ? initialOptions.destination : 'zip'
  );
  const [format, setFormat] = useState<ExportFormat>(initialOptions.format);
  const [quality, setQuality] = useState(initialOptions.quality);
  const [suffix, setSuffix] = useState(initialOptions.suffix);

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

  const canSubmit = imageCount > 0 && !exporting;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="export-modal-title"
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
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ type: 'spring', stiffness: 460, damping: 34 }}
            className="w-full max-w-[440px] rounded-xl bg-[#161616] border border-white/[0.1] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.07]">
              <div>
                <h2 id="export-modal-title" className="text-[14px] font-semibold text-[#f2f2f2]">
                  {t.exportModal.title}
                </h2>
                <p className="text-[11px] text-[#a0a0a0] mt-0.5">
                  {t.exportModal.subtitle(imageCount, alphaCount)}
                </p>
              </div>
              <button
                type="button"
                aria-label={t.exportModal.closeAria}
                onClick={onClose}
                className="p-1.5 min-w-[28px] min-h-[28px] flex items-center justify-center rounded-lg text-[#9a9a9a] hover:text-white hover:bg-white/[0.07] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {imageCount === 0 && (
                <div className="px-3 py-2 rounded-lg bg-red-500/12 border border-red-500/30 text-[11px] text-red-300">
                  {t.exportModal.zeroImagesWarn}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-[#b5b5b5]">
                  {t.exportModal.destinationLabel}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!canWriteDir}
                    onClick={() => setDestination('directory')}
                    className={`p-3 rounded-lg border text-left transition-all ${
                      destination === 'directory'
                        ? 'bg-[#222] border-white/35 text-white'
                        : 'bg-[#1a1a1a] border-white/[0.07] text-[#b0b0b0] hover:border-white/18'
                    } ${!canWriteDir ? 'opacity-40 cursor-not-allowed' : ''}`}
                  >
                    <div className="flex items-center gap-2 text-[12px] font-medium">
                      <FolderOutput className="w-4 h-4 shrink-0" />
                      <span>{t.exportModal.destDirectory}</span>
                    </div>
                    <p className="text-[10px] text-[#9a9a9a] mt-1 leading-relaxed">
                      {canWriteDir
                        ? t.exportModal.destDirectoryDesc
                        : t.exportModal.destDirectoryUnsupported}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDestination('zip')}
                    className={`p-3 rounded-lg border text-left transition-all ${
                      destination === 'zip'
                        ? 'bg-[#222] border-white/35 text-white'
                        : 'bg-[#1a1a1a] border-white/[0.07] text-[#b0b0b0] hover:border-white/18'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-[12px] font-medium">
                      <Archive className="w-4 h-4 shrink-0" />
                      <span>{t.exportModal.destZip}</span>
                    </div>
                    <p className="text-[10px] text-[#9a9a9a] mt-1 leading-relaxed">
                      {t.exportModal.destZipDesc}
                    </p>
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-[#b5b5b5]">
                  {t.exportModal.formatLabel}
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { id: 'auto', label: t.exportModal.formatAuto },
                      { id: 'png', label: t.exportModal.formatPng },
                      { id: 'jpeg', label: t.exportModal.formatJpeg },
                      { id: 'webp', label: t.exportModal.formatWebp },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setFormat(item.id)}
                      className={`py-1.5 min-h-[28px] rounded-md text-[11px] font-medium border transition-colors ${
                        format === item.id
                          ? 'bg-[#efefef] text-[#111] border-transparent'
                          : 'bg-[#1b1b1b] text-[#b0b0b0] border-white/[0.08] hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                {format === 'jpeg' && alphaCount > 0 && (
                  <p className="text-[11px] text-[#e5a93c]">
                    {t.exportModal.jpegAlphaWarn}
                  </p>
                )}
              </div>

              {(format === 'jpeg' || format === 'webp' || format === 'auto') && (
                <PrecisionSlider
                  label={t.exportModal.qualityLabel}
                  value={quality}
                  min={0.7}
                  max={1.0}
                  step={0.01}
                  defaultValue={0.95}
                  formatValue={(v) => `${Math.round(v * 100)}%`}
                  onChange={setQuality}
                />
              )}

              <div className="space-y-1.5">
                <label htmlFor="export-suffix-input" className="text-[11px] font-medium text-[#b5b5b5]">
                  {t.exportModal.suffixLabel}
                </label>
                <input
                  id="export-suffix-input"
                  type="text"
                  value={suffix}
                  onChange={(e) => setSuffix(e.target.value)}
                  placeholder="_synced"
                  className="w-full px-3 py-1.5 rounded-md bg-[#111] border border-white/[0.1] text-[12px] font-mono text-[#f0f0f0] focus:border-white/40"
                />
              </div>

              <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-[#121212] border border-white/[0.06] text-[11px] text-[#a0a0a0] leading-relaxed">
                <ShieldCheck className="w-3.5 h-3.5 text-[#bdbdbd] shrink-0 mt-0.5" />
                <span>
                  {isMyGoRuntime ? t.exportModal.guaranteeMyGo : t.exportModal.guaranteeWeb}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-white/[0.07] bg-[#131313]">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 min-h-[28px] rounded-lg text-[12px] text-[#b5b5b5] hover:text-white hover:bg-white/[0.06] transition-colors"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                disabled={!canSubmit}
                onClick={() => {
                  if (!canSubmit) return;
                  onClose();
                  onConfirm({ format, quality, suffix: suffix.trim(), destination });
                }}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 min-h-[28px] rounded-lg bg-[#f0f0f0] hover:bg-white text-[#111] text-[12px] font-semibold disabled:opacity-35 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {exporting ? t.exportModal.exporting : t.exportModal.startExport}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
