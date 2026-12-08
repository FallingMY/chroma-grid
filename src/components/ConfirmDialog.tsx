import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, X } from 'lucide-react';
import { useI18n } from '@/i18n/useI18n';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel,
  destructive = false,
  onCancel,
  onConfirm,
}) => {
  const { t } = useI18n();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onCancel]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
          aria-describedby="confirm-dialog-desc"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onCancel();
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ type: 'spring', stiffness: 460, damping: 34 }}
            className="w-full max-w-[380px] rounded-xl bg-[#161616] border border-white/[0.1] shadow-2xl overflow-hidden"
          >
            <div className="p-5 flex items-start gap-3">
              <div className="p-2 rounded-lg bg-red-500/15 text-red-400 shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <h2 id="confirm-dialog-title" className="text-[14px] font-semibold text-[#f2f2f2]">
                  {title}
                </h2>
                <p id="confirm-dialog-desc" className="text-[12px] text-[#a3a3a3] mt-1.5 leading-relaxed">
                  {description}
                </p>
              </div>
              <button
                type="button"
                aria-label={t.common.close}
                onClick={onCancel}
                className="p-1.5 min-w-[28px] min-h-[28px] flex items-center justify-center rounded-lg text-[#9a9a9a] hover:text-white hover:bg-white/[0.06]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-white/[0.07] bg-[#121212]">
              <button
                type="button"
                onClick={onCancel}
                className="px-3.5 py-1.5 min-h-[28px] rounded-lg text-[12px] text-[#bcbcbc] hover:text-white hover:bg-white/[0.06] transition-colors"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={onConfirm}
                className={`px-4 py-1.5 min-h-[28px] rounded-lg text-[12px] font-semibold transition-colors ${
                  destructive
                    ? 'bg-red-500 hover:bg-red-400 text-white'
                    : 'bg-[#f0f0f0] hover:bg-white text-[#111]'
                }`}
              >
                {confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
