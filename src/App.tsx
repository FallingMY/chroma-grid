import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useProjectStore } from '@/store/useProjectStore';
import { HeaderToolbar } from './components/HeaderToolbar';
import { PosterStage } from './components/PosterStage';
import { InspectorPanel } from './components/InspectorPanel';
import { FocusSplitModal } from './components/FocusSplitModal';
import { ExportModal } from './components/ExportModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { FloatingStatus } from './components/FloatingStatus';
import {
  OnboardingTour,
  ONBOARDING_STORAGE_KEY,
} from './components/OnboardingTour';
import { HelpGuideModal } from './components/HelpGuideModal';

function isInteractiveControl(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
    return true;
  }
  const role = target.getAttribute('role');
  if (role === 'slider' || role === 'radio' || role === 'switch') {
    return true;
  }
  return false;
}

export const App: React.FC = () => {
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [pulseHelp, setPulseHelp] = useState(false);
  const [onboardingMode, setOnboardingMode] = useState<'closed' | 'prompt' | 'tour'>(() => {
    if (typeof window === 'undefined') return 'closed';
    try {
      return window.localStorage.getItem(ONBOARDING_STORAGE_KEY) ? 'closed' : 'prompt';
    } catch {
      return 'prompt';
    }
  });

  const images = useProjectStore((s) => s.images);
  const inspectorOpen = useProjectStore((s) => s.inspectorOpen);
  const exportProgress = useProjectStore((s) => s.exportProgress);
  const lastExportOptions = useProjectStore((s) => s.lastExportOptions);
  const toast = useProjectStore((s) => s.toast);
  const runBatchExport = useProjectStore((s) => s.runBatchExport);
  const clearAllImages = useProjectStore((s) => s.clearAllImages);
  const loadDemoPack = useProjectStore((s) => s.loadDemoPack);
  const showToast = useProjectStore((s) => s.showToast);

  const persistOnboarding = (value: 'completed' | 'declined') => {
    try {
      window.localStorage.setItem(ONBOARDING_STORAGE_KEY, value);
    } catch {
      // ignore storage quota / private mode
    }
  };

  const handleDeclineTour = () => {
    persistOnboarding('declined');
    setOnboardingMode('closed');
    setPulseHelp(true);
    showToast('随时点击右上角「?」图标（或按 Shift + ?）查看教程与重开引导', 'info');
    setTimeout(() => setPulseHelp(false), 5000);
  };

  const handleFinishTour = () => {
    persistOnboarding('completed');
    setOnboardingMode('closed');
    showToast('引导完成！随时可通过右上角「?」查看快捷键或重播引导', 'success');
  };

  const handleRestartTourFromHelp = async () => {
    if (useProjectStore.getState().images.length === 0) {
      await loadDemoPack();
    }
    setOnboardingMode('tour');
  };

  // Protect against accidental tab close / reload when images are loaded
  useEffect(() => {
    if (images.length === 0) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [images.length]);

  // Global keyboard shortcuts (paused cleanly while any modal or onboarding is open)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (exportModalOpen || clearConfirmOpen || helpOpen || onboardingMode !== 'closed') return;
      if (isInteractiveControl(e.target)) return;
      const state = useProjectStore.getState();

      // Open Help & Shortcuts with Shift + ?
      if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setHelpOpen(true);
        return;
      }

      // Hold Space or \ for 0ms original comparison
      if (e.code === 'Space' || e.key === '\\') {
        if (state.images.length > 0 && !state.focusedImageId) {
          e.preventDefault();
          state.setShowOriginalHold(true);
        }
        return;
      }

      // Undo / Redo
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          state.redo();
        } else {
          state.undo();
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        state.redo();
        return;
      }

      // Quick match mode switching
      if (!e.ctrlKey && !e.metaKey && !e.altKey && state.images.length > 0) {
        if (e.key === '1') {
          state.setMatchMode('tonal');
          return;
        }
        if (e.key === '2') {
          state.setMatchMode('palette');
          return;
        }
      }

      // Arrow key selection navigation when not in Focus modal
      if (
        !state.focusedImageId &&
        state.images.length > 1 &&
        (e.key === 'ArrowRight' || e.key === 'ArrowLeft')
      ) {
        const idx = state.images.findIndex((i) => i.id === state.selectedImageId);
        const current = idx >= 0 ? idx : 0;
        const next =
          e.key === 'ArrowRight'
            ? (current + 1) % state.images.length
            : (current - 1 + state.images.length) % state.images.length;
        state.selectImage(state.images[next].id);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === '\\') {
        useProjectStore.getState().setShowOriginalHold(false);
      }
    };

    const handleBlur = () => {
      useProjectStore.getState().setShowOriginalHold(false);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [exportModalOpen, clearConfirmOpen, helpOpen, onboardingMode]);

  const includedImages = images.filter((i) => i.includedInMatch);
  const alphaCount = includedImages.filter((i) => i.hasAlpha).length;

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#0e0e0e] text-[#e8e8e8]">
      <HeaderToolbar
        onOpenExportModal={() => setExportModalOpen(true)}
        onRequestClearAll={() => setClearConfirmOpen(true)}
        onOpenHelp={() => {
          setPulseHelp(false);
          setHelpOpen(true);
        }}
        pulseHelp={pulseHelp}
      />

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <PosterStage />

        <AnimatePresence initial={false}>
          {inspectorOpen && (
            <motion.div
              key="inspector-wrapper"
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 340, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 440, damping: 38 }}
              className="h-full overflow-hidden shrink-0"
            >
              <InspectorPanel />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <FocusSplitModal />

      <ExportModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        imageCount={includedImages.length}
        alphaCount={alphaCount}
        exporting={exportProgress.active}
        initialOptions={lastExportOptions}
        onConfirm={(opts) => void runBatchExport(opts)}
      />

      <ConfirmDialog
        open={clearConfirmOpen}
        title={`清空全部 ${images.length} 张图片？`}
        description="将移除画布中的所有素材及当前调色历史记录，此操作不可撤销。如需保留调色风格，可先在右侧面板底部保存预设。"
        confirmLabel="确认清空画布"
        destructive
        onCancel={() => setClearConfirmOpen(false)}
        onConfirm={() => {
          setClearConfirmOpen(false);
          clearAllImages();
        }}
      />

      <OnboardingTour
        mode={onboardingMode}
        onStartTour={() => setOnboardingMode('tour')}
        onDeclineTour={handleDeclineTour}
        onFinishTour={handleFinishTour}
      />

      <HelpGuideModal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        onRestartTour={() => void handleRestartTourFromHelp()}
      />

      <FloatingStatus progress={exportProgress} toast={toast} />
    </div>
  );
};

export default App;
