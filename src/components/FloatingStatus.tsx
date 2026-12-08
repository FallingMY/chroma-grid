import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, AlertCircle, Info, Loader2 } from 'lucide-react';
import { useI18n } from '@/i18n/useI18n';
import type { ToastItem } from '@/store/useProjectStore';
import type { ExportProgress, ImportProgress } from '@/types/project';

interface FloatingStatusProps {
  progress: ExportProgress;
  importProgress?: ImportProgress;
  toast: ToastItem | null;
  onDismissToast?: () => void;
}

export const FloatingStatus: React.FC<FloatingStatusProps> = ({
  progress,
  importProgress,
  toast,
  onDismissToast,
}) => {
  const { t } = useI18n();
  const activeBar = progress.active
    ? {
        key: 'export-progress',
        label: t.status.exportingProgress(progress.current, progress.total),
        current: progress.current,
        total: progress.total,
        currentName: progress.currentName,
      }
    : importProgress?.active
      ? {
          key: 'import-progress',
          label: t.status.importingProgress(importProgress.current, importProgress.total),
          current: importProgress.current,
          total: importProgress.total,
          currentName: importProgress.currentName,
        }
      : null;

  const pct =
    activeBar && activeBar.total > 0
      ? Math.min(100, Math.round((activeBar.current / activeBar.total) * 100))
      : 0;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-14 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-2 pointer-events-none"
    >
      <AnimatePresence>
        {activeBar && (
          <motion.div
            key={activeBar.key}
            initial={{ opacity: 0, y: -10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 460, damping: 32 }}
            className="pointer-events-auto min-w-[300px] px-4 py-2.5 rounded-xl bg-[#181818]/96 backdrop-blur-md border border-white/[0.14] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 text-[12px]">
              <div className="flex items-center gap-2 text-[#f0f0f0] min-w-0">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#e5e5e5] shrink-0" />
                <span className="truncate font-medium">{activeBar.label}</span>
              </div>
              <span className="font-mono text-[11px] text-[#b0b0b0] tabular-nums">{pct}%</span>
            </div>
            <div className="mt-1.5 h-1 rounded-full bg-[#2a2a2a] overflow-hidden">
              <motion.div
                className="h-full bg-[#f0f0f0] rounded-full"
                animate={{ width: `${pct}%` }}
                transition={{ duration: 0.15 }}
              />
            </div>
            {activeBar.currentName && (
              <p className="mt-1 text-[10px] font-mono text-[#9a9a9a] truncate">
                {activeBar.currentName}
              </p>
            )}
          </motion.div>
        )}

        {toast && !activeBar && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: -10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 480, damping: 34 }}
            className="pointer-events-auto flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#1a1a1a]/96 backdrop-blur-md border border-white/[0.14] shadow-xl text-[12px] text-[#f0f0f0]"
          >
            {toast.tone === 'error' ? (
              <AlertCircle className="w-3.5 h-3.5 text-red-400 shrink-0" />
            ) : toast.tone === 'info' ? (
              <Info className="w-3.5 h-3.5 text-[#c8c8c8] shrink-0" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            )}
            <span>{toast.message}</span>
            {toast.action && (
              <button
                type="button"
                onClick={() => {
                  const fn = toast.action?.onClick;
                  onDismissToast?.();
                  fn?.();
                }}
                className="ml-1 px-2.5 py-0.5 min-h-[24px] rounded-full bg-[#efefef] hover:bg-white text-[#111] text-[11px] font-semibold transition-colors shrink-0"
              >
                {toast.action.label}
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
