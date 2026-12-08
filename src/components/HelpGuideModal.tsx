import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X, Play, Keyboard, Layers, ShieldCheck } from 'lucide-react';
import { useI18n } from '@/i18n/useI18n';

interface HelpGuideModalProps {
  open: boolean;
  onClose: () => void;
  onRestartTour: () => void;
}

export const HelpGuideModal: React.FC<HelpGuideModalProps> = ({
  open,
  onClose,
  onRestartTour,
}) => {
  const { t } = useI18n();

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

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="help-modal-title"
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
            className="w-full max-w-[540px] rounded-2xl bg-[#151515] border border-white/[0.11] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.07]">
              <div>
                <h2 id="help-modal-title" className="text-[14px] font-semibold text-[#f2f2f2]">
                  {t.helpModal.title}
                </h2>
                <p className="text-[11px] text-[#9e9e9e] mt-0.5">
                  {t.helpModal.subtitle}
                </p>
              </div>
              <button
                type="button"
                aria-label={t.helpModal.closeAria}
                onClick={onClose}
                className="p-1.5 min-w-[28px] min-h-[28px] flex items-center justify-center rounded-lg text-[#9a9a9a] hover:text-white hover:bg-white/[0.07]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              {/* Quick Restart Tour Banner */}
              <div className="p-3.5 rounded-xl bg-[#1b1b1b] border border-white/[0.08] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[12px] font-semibold text-[#f0f0f0]">
                    {t.helpModal.tourBannerTitle}
                  </div>
                  <p className="text-[11px] text-[#a0a0a0] mt-0.5">
                    {t.helpModal.tourBannerDesc}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRestartTour();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[32px] rounded-lg bg-[#f0f0f0] hover:bg-white text-[#111] text-[11px] font-semibold shrink-0 transition-colors"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  {t.helpModal.restartTour}
                </button>
              </div>

              {/* 4-Stage Workflow Summary */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#d4d4d4]">
                  <Layers className="w-3.5 h-3.5 text-[#a0a0a0]" />
                  {t.helpModal.workflowTitle}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  {t.helpModal.workflows.map((wf) => (
                    <div
                      key={wf.title}
                      className="p-2.5 rounded-lg bg-[#191919] border border-white/[0.06]"
                    >
                      <div className="font-semibold text-[#ececec]">{wf.title}</div>
                      <p className="text-[#9e9e9e] mt-1 leading-relaxed">{wf.desc}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Shortcuts Grid */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#d4d4d4]">
                  <Keyboard className="w-3.5 h-3.5 text-[#a0a0a0]" />
                  {t.helpModal.shortcutsTitle}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {t.helpModal.shortcuts.map((s) => (
                    <div
                      key={s.keys}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#181818] border border-white/[0.05] text-[11px]"
                    >
                      <span className="text-[#b8b8b8]">{s.desc}</span>
                      <kbd className="px-1.5 py-0.5 rounded bg-[#252525] border border-white/[0.08] font-mono text-[10px] text-[#ededed] whitespace-nowrap shrink-0">
                        {s.keys}
                      </kbd>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#121212] border border-white/[0.06] text-[11px] text-[#9c9c9c]">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-[#b0b0b0]" />
                <span>{t.helpModal.privacyNote}</span>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
