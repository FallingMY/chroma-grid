import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { isMyGo, onFileDrop } from 'mygo-runtime';
import { getHostBridge } from '@/bridge/hostBridge';
import { events as mygoEvents, NativeFileBridge } from '@/mygo';
import { useProjectStore } from '@/store/useProjectStore';
import { useI18n } from '@/i18n/useI18n';
import type { LayoutMode } from '@/types/project';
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
import { SettingsModal } from './components/SettingsModal';
import { AboutModal } from './components/AboutModal';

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
  const { locale, setLocale, t } = useI18n();
  const globalFileInputRef = useRef<HTMLInputElement>(null);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [pulseBrandHub, setPulseBrandHub] = useState(false);
  const [onboardingMode, setOnboardingMode] = useState<'closed' | 'prompt' | 'tour'>(() => {
    if (typeof window === 'undefined') return 'closed';
    try {
      return window.localStorage.getItem(ONBOARDING_STORAGE_KEY) ? 'closed' : 'prompt';
    } catch {
      return 'prompt';
    }
  });

  const images = useProjectStore((s) => s.images);
  const referenceMode = useProjectStore((s) => s.referenceMode);
  const matchMode = useProjectStore((s) => s.matchMode);
  const layoutMode = useProjectStore((s) => s.canvasSettings.layoutMode);
  const inspectorOpen = useProjectStore((s) => s.inspectorOpen);
  const canUndo = useProjectStore((s) => s.past.length > 0);
  const canRedo = useProjectStore((s) => s.future.length > 0);
  const exportProgress = useProjectStore((s) => s.exportProgress);
  const importProgress = useProjectStore((s) => s.importProgress);
  const lastExportOptions = useProjectStore((s) => s.lastExportOptions);
  const toast = useProjectStore((s) => s.toast);
  const dismissToast = useProjectStore((s) => s.dismissToast);
  const runBatchExport = useProjectStore((s) => s.runBatchExport);
  const clearAllImages = useProjectStore((s) => s.clearAllImages);
  const disposeAllResources = useProjectStore((s) => s.disposeAllResources);
  const loadDemoPack = useProjectStore((s) => s.loadDemoPack);
  const importFiles = useProjectStore((s) => s.importFiles);
  const importViaNativePicker = useProjectStore((s) => s.importViaNativePicker);
  const importLocalPaths = useProjectStore((s) => s.importLocalPaths);
  const showToast = useProjectStore((s) => s.showToast);

  // Synchronous Web click preserves transient user gesture across all browsers
  const triggerImportImages = useCallback(() => {
    if (getHostBridge().capabilities.supportsNativeFilePicker) {
      void importViaNativePicker();
    } else {
      globalFileInputRef.current?.click();
    }
  }, [importViaNativePicker]);

  // Listen for native OS file drops inside MyGo desktop runtime so dropped images retain real sourcePath
  useEffect(() => {
    if (!isMyGo()) return;
    try {
      const unsub = onFileDrop((payload: unknown) => {
        const paths = Array.isArray(payload)
          ? payload.filter((p): p is string => typeof p === 'string')
          : typeof payload === 'object' &&
              payload !== null &&
              'paths' in payload &&
              Array.isArray((payload as { paths?: unknown }).paths)
            ? ((payload as { paths: unknown[] }).paths.filter(
                (p): p is string => typeof p === 'string'
              ))
            : [];
        if (paths.length > 0) {
          void importLocalPaths(paths);
        }
      });
      return () => {
        if (typeof unsub === 'function') unsub();
      };
    } catch {
      return;
    }
  }, [importLocalPaths]);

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
    setPulseBrandHub(true);
    showToast(t.toasts.declineHint, 'info');
    setTimeout(() => setPulseBrandHub(false), 5000);
  };

  const handleFinishTour = () => {
    persistOnboarding('completed');
    setOnboardingMode('closed');
    showToast(t.toasts.tourCompleted, 'success');
  };

  const handleRestartTourFromHelp = useCallback(async () => {
    if (useProjectStore.getState().images.length === 0) {
      await loadDemoPack();
    }
    setOnboardingMode('tour');
  }, [loadDemoPack]);

  // Listen for native macOS application menu bar commands (no-op outside MyGo desktop)
  useEffect(() => {
    if (!isMyGo()) return;
    try {
      const unsub = mygoEvents.chromagridMenuAction.on(({ action, value }) => {
        const state = useProjectStore.getState();
        switch (action) {
          case 'open-about':
            setAboutOpen(true);
            break;
          case 'open-settings':
            setSettingsOpen(true);
            break;
          case 'open-help':
            setHelpOpen(true);
            break;
          case 'restart-tour':
            void handleRestartTourFromHelp();
            break;
          case 'import-images':
            triggerImportImages();
            break;
          case 'load-demo':
            void state.loadDemoPack();
            break;
          case 'open-export':
            if (state.images.some((i) => i.includedInMatch)) setExportModalOpen(true);
            break;
          case 'export-cube':
            void state.exportSelectedCubeLut();
            break;
          case 'save-preset':
            void state.exportPresetJson();
            break;
          case 'undo':
            state.undo();
            break;
          case 'redo':
            state.redo();
            break;
          case 'request-clear':
            if (state.images.length > 0) setClearConfirmOpen(true);
            break;
          case 'set-ref-mode':
            if (value === 'single-image' || value === 'consensus') {
              state.setReferenceMode(value);
            }
            break;
          case 'set-match-mode':
            if (value === 'tonal' || value === 'palette') {
              state.setMatchMode(value);
            }
            break;
          case 'toggle-inspector':
            state.setInspectorOpen(!state.inspectorOpen);
            break;
          case 'set-layout':
            if (value === 'masonry' || value === 'uniform' || value === 'justified') {
              state.setLayoutMode(value as LayoutMode);
            }
            break;
          case 'set-locale':
            if (value === 'zh-CN' || value === 'en') {
              setLocale(value);
            }
            break;
        }
      });
      return () => {
        if (typeof unsub === 'function') unsub();
      };
    } catch {
      return;
    }
  }, [handleRestartTourFromHelp, triggerImportImages, setLocale]);

  // Mirror live frontend locale & workspace state into macOS native menu bar
  const hasIncludedImages = images.some((i) => i.includedInMatch);
  useEffect(() => {
    if (!isMyGo()) return;
    void NativeFileBridge.syncMenuState({
      locale,
      hasImages: images.length > 0,
      hasIncluded: hasIncludedImages,
      canUndo,
      canRedo,
      referenceMode,
      matchMode,
      layoutMode,
      inspectorOpen,
    }).catch(() => {
      // ignore if window is tearing down
    });
  }, [
    locale,
    images.length,
    hasIncludedImages,
    canUndo,
    canRedo,
    referenceMode,
    matchMode,
    layoutMode,
    inspectorOpen,
  ]);

  // Global Ctrl/Cmd+V clipboard image paste + deterministic bitmap cleanup on pagehide
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (
        exportModalOpen ||
        clearConfirmOpen ||
        settingsOpen ||
        aboutOpen ||
        helpOpen ||
        onboardingMode !== 'closed'
      ) {
        return;
      }
      if (isInteractiveControl(e.target)) return;
      const dt = e.clipboardData;
      if (!dt) return;

      const pastedFiles: File[] = [];
      const now = new Date();
      const stamp = `${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;

      if (dt.items && dt.items.length > 0) {
        let idx = 1;
        for (const item of Array.from(dt.items)) {
          if (item.kind === 'file' && item.type.startsWith('image/')) {
            const rawFile = item.getAsFile();
            if (!rawFile) continue;
            const ext = rawFile.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
            const cleanName =
              rawFile.name && rawFile.name !== 'image.png'
                ? rawFile.name
                : `clipboard_${stamp}_${idx}.${ext}`;
            idx += 1;
            pastedFiles.push(
              new File([rawFile], cleanName, {
                type: rawFile.type || 'image/png',
                lastModified: Date.now(),
              })
            );
          }
        }
      } else if (dt.files && dt.files.length > 0) {
        for (const f of Array.from(dt.files)) {
          if (f.type.startsWith('image/')) pastedFiles.push(f);
        }
      }

      if (pastedFiles.length > 0) {
        e.preventDefault();
        void importFiles(pastedFiles, undefined, { source: 'paste' });
      }
    };

    const onPageHide = () => {
      disposeAllResources();
    };

    window.addEventListener('paste', onPaste);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [
    exportModalOpen,
    clearConfirmOpen,
    settingsOpen,
    aboutOpen,
    helpOpen,
    onboardingMode,
    importFiles,
    disposeAllResources,
  ]);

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
      if (
        exportModalOpen ||
        clearConfirmOpen ||
        settingsOpen ||
        aboutOpen ||
        helpOpen ||
        onboardingMode !== 'closed'
      ) {
        return;
      }
      if (isInteractiveControl(e.target)) return;
      const state = useProjectStore.getState();

      // Open Preferences with Ctrl/Cmd + ,
      if ((e.ctrlKey || e.metaKey) && e.key === ',') {
        e.preventDefault();
        setSettingsOpen(true);
        return;
      }

      // Open Import picker with Ctrl/Cmd + O
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        triggerImportImages();
        return;
      }

      // Open Batch Export modal with Ctrl/Cmd + E
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'e') {
        if (state.images.some((i) => i.includedInMatch)) {
          e.preventDefault();
          setExportModalOpen(true);
        }
        return;
      }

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

      // Delete / Backspace removes selected active image (undoable soft-delete)
      if (
        !state.focusedImageId &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        (e.key === 'Delete' || e.key === 'Backspace') &&
        state.selectedImageId
      ) {
        const target = state.images.find((i) => i.id === state.selectedImageId);
        if (target) {
          e.preventDefault();
          state.removeImage(target.id);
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
  }, [
    exportModalOpen,
    clearConfirmOpen,
    settingsOpen,
    aboutOpen,
    helpOpen,
    onboardingMode,
    triggerImportImages,
  ]);

  const includedImages = images.filter((i) => i.includedInMatch);
  const alphaCount = includedImages.filter((i) => i.hasAlpha).length;

  return (
    <MotionConfig reducedMotion="user">
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#0e0e0e] text-[#e8e8e8]">
      <input
        ref={globalFileInputRef}
        type="file"
        multiple
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            void importFiles(e.target.files, undefined, { source: 'picker' });
          }
          e.target.value = '';
        }}
      />

      <HeaderToolbar
        onImportImages={triggerImportImages}
        onOpenExportModal={() => setExportModalOpen(true)}
        onRequestClearAll={() => setClearConfirmOpen(true)}
        onOpenSettings={() => {
          setPulseBrandHub(false);
          setSettingsOpen(true);
        }}
        onOpenHelp={() => {
          setPulseBrandHub(false);
          setHelpOpen(true);
        }}
        onRestartTour={() => {
          setPulseBrandHub(false);
          void handleRestartTourFromHelp();
        }}
        onOpenAbout={() => {
          setPulseBrandHub(false);
          setAboutOpen(true);
        }}
        pulseBrandHub={pulseBrandHub}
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
        title={t.confirmClear.title(images.length)}
        description={t.confirmClear.desc}
        confirmLabel={t.confirmClear.confirm}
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

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />

      <AboutModal open={aboutOpen} onClose={() => setAboutOpen(false)} />

      <FloatingStatus
        progress={exportProgress}
        importProgress={importProgress}
        toast={toast}
        onDismissToast={dismissToast}
      />
    </div>
    </MotionConfig>
  );
};

export default App;
