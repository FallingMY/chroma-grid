import { create } from 'zustand';
import {
  analyzeImageProxy,
  bakeGlobalGradeLut3D,
  bakeLut3D,
  computeConsensusTonalStats,
  matchPalettesHungarian,
  serializeCubeLut,
} from '@/core/color';
import {
  createDemoPosterPack,
  exportBatchImages,
  exportSingleImage,
  getChromaRenderer,
  loadImageFile,
} from '@/engine';
import { getHostBridge } from '@/bridge/hostBridge';
import {
  createDefaultGlobalGrade,
  createDefaultPaletteConfig,
  createDefaultStage1,
  createDefaultTonalParams,
  type GlobalGradeParams,
  type MatchMode,
  type PaletteConfig,
  type PipelineBakeContext,
  type ReferenceMode,
  type Stage1Params,
  type SwatchCluster,
  type SwatchMapping,
  type TonalMatchParams,
  type TonalStats,
} from '@/types/color';
import type {
  CanvasSettings,
  ExportOptions,
  ExportProgress,
  ImageItem,
  LayoutMode,
  ProjectPreset,
} from '@/types/project';

interface HistorySnapshot {
  referenceMode: ReferenceMode;
  referenceImageId: string | null;
  matchMode: MatchMode;
  tonalParams: TonalMatchParams;
  paletteConfig: PaletteConfig;
  globalGrade: GlobalGradeParams;
  perImage: Record<
    string,
    {
      includedInMatch: boolean;
      stage1: Stage1Params;
      matchStrengthOverride: number | null;
      paletteOverrides: SwatchMapping[] | null;
    }
  >;
}

export interface ToastItem {
  id: number;
  message: string;
  tone?: 'info' | 'success' | 'error';
}

interface ProjectStore {
  images: ImageItem[];
  selectedImageId: string | null;
  focusedImageId: string | null;
  referenceMode: ReferenceMode;
  referenceImageId: string | null;
  matchMode: MatchMode;
  tonalParams: TonalMatchParams;
  paletteConfig: PaletteConfig;
  globalGrade: GlobalGradeParams;
  canvasSettings: CanvasSettings;
  inspectorOpen: boolean;
  inspectorTab: 'stage1' | 'stage2' | 'stage3';
  loadingFiles: boolean;
  reanalyzingImageId: string | null;
  lastExportOptions: ExportOptions;
  exportProgress: ExportProgress;
  toast: ToastItem | null;

  /** Monotonic ticks driving zero-lag canvas redraws without React recreating bitmaps */
  renderTick: number;
  imageRenderTicks: Record<string, number>;

  /** Undo / Redo history */
  past: HistorySnapshot[];
  future: HistorySnapshot[];

  // Derived helpers
  getConsensusTonal: () => TonalStats | null;
  getActiveReferenceTonal: () => TonalStats | null;
  getActiveReferencePalette: () => SwatchCluster[];
  getEffectiveMappingsForImage: (id: string) => SwatchMapping[];

  // Actions
  importFiles: (files: FileList | File[]) => Promise<void>;
  loadDemoPack: () => Promise<void>;
  removeImage: (id: string) => void;
  clearAllImages: () => void;
  reorderImages: (sourceId: string, targetId: string) => void;

  selectImage: (id: string | null) => void;
  setFocusedImage: (id: string | null) => void;
  setReferenceImage: (id: string) => void;
  setReferenceMode: (mode: ReferenceMode) => void;
  setMatchMode: (mode: MatchMode) => void;
  toggleImageIncluded: (id: string) => void;

  // Stage 1
  updateSelectedStage1: (patch: Partial<Stage1Params>) => void;
  resetSelectedStage1: () => void;
  applySelectedStage1ToAll: () => void;

  // Stage 2
  updateTonalParams: (patch: Partial<TonalMatchParams>) => void;
  resetTonalParams: () => void;
  updatePaletteConfig: (patch: Partial<PaletteConfig>) => void;
  resetPaletteConfig: () => void;
  setSelectedMatchStrengthOverride: (val: number | null) => void;
  updateSelectedSwatchMapping: (mappingId: string, patch: Partial<SwatchMapping>) => void;
  resetSelectedSwatchMappings: () => void;

  // Stage 3
  updateGlobalGrade: (patch: Partial<GlobalGradeParams>) => void;
  resetGlobalGrade: () => void;

  // Canvas & UI
  updateCanvasSettings: (patch: Partial<CanvasSettings>) => void;
  setShowOriginalHold: (hold: boolean) => void;
  setLayoutMode: (mode: LayoutMode) => void;
  setInspectorOpen: (open: boolean) => void;
  setInspectorTab: (tab: 'stage1' | 'stage2' | 'stage3') => void;

  // History
  commitHistory: () => void;
  undo: () => void;
  redo: () => void;

  // Presets & Exports
  exportPresetJson: () => Promise<void>;
  importPresetJson: (file: File) => Promise<void>;
  exportSelectedCubeLut: () => Promise<void>;
  exportSingleImageById: (id: string) => Promise<void>;
  runBatchExport: (options: ExportOptions) => Promise<void>;
  showToast: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

const MAX_HISTORY = 50;
const stage1Timers = new Map<string, ReturnType<typeof setTimeout>>();
let toastTimer: ReturnType<typeof setTimeout> | null = null;
let rafBatchAllPending = false;
let globalLutInitialized = false;

function uid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `img_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function cloneSnapshot(s: ProjectStore): HistorySnapshot {
  const perImage: HistorySnapshot['perImage'] = {};
  for (const img of s.images) {
    perImage[img.id] = {
      includedInMatch: img.includedInMatch,
      stage1: { ...img.stage1 },
      matchStrengthOverride: img.matchStrengthOverride,
      paletteOverrides: img.paletteOverrides
        ? img.paletteOverrides.map((m) => ({
            ...m,
            sourceLab: [...m.sourceLab] as [number, number, number],
            targetLab: [...m.targetLab] as [number, number, number],
          }))
        : null,
    };
  }
  return {
    referenceMode: s.referenceMode,
    referenceImageId: s.referenceImageId,
    matchMode: s.matchMode,
    tonalParams: { ...s.tonalParams },
    paletteConfig: { ...s.paletteConfig },
    globalGrade: { ...s.globalGrade },
    perImage,
  };
}

function getConsensusFromState(state: Pick<ProjectStore, 'images'>): TonalStats | null {
  const list: TonalStats[] = [];
  for (const img of state.images) {
    if (img.includedInMatch && img.analysis?.tonal) {
      list.push(img.analysis.tonal);
    }
  }
  if (list.length === 0) return null;
  return computeConsensusTonalStats(list);
}

function getRefTonalFromState(
  state: Pick<ProjectStore, 'images' | 'referenceMode' | 'referenceImageId'>
): TonalStats | null {
  if (state.referenceMode === 'consensus') {
    return getConsensusFromState(state);
  }
  const ref = state.images.find((i) => i.id === state.referenceImageId);
  return ref?.analysis?.tonal ?? null;
}

function getRefPaletteFromState(
  state: Pick<ProjectStore, 'images' | 'referenceImageId'>
): SwatchCluster[] {
  const ref = state.images.find((i) => i.id === state.referenceImageId);
  return ref?.analysis?.palette ?? [];
}

function resolveMappingsForItem(
  item: ImageItem,
  refPalette: SwatchCluster[]
): SwatchMapping[] {
  const srcPalette = item.analysis?.palette ?? [];
  if (srcPalette.length === 0 || refPalette.length === 0) return [];
  if (item.paletteOverrides && item.paletteOverrides.length === srcPalette.length) {
    return item.paletteOverrides;
  }
  return matchPalettesHungarian(srcPalette, refPalette);
}

function buildBakeContext(
  state: Pick<
    ProjectStore,
    | 'images'
    | 'referenceMode'
    | 'referenceImageId'
    | 'matchMode'
    | 'tonalParams'
    | 'paletteConfig'
    | 'globalGrade'
  >,
  item: ImageItem,
  omitGlobalGrade: boolean
): PipelineBakeContext {
  const isReference =
    state.referenceMode === 'single-image' && state.referenceImageId === item.id;
  const targetTonal = getRefTonalFromState(state);
  const refPalette = getRefPaletteFromState(state);

  const effectiveMode: MatchMode =
    state.matchMode === 'palette' && refPalette.length > 0 ? 'palette' : 'tonal';

  const mappings =
    effectiveMode === 'palette' && !isReference
      ? resolveMappingsForItem(item, refPalette)
      : [];

  return {
    stage1: item.stage1,
    stage1AutoStats: item.analysis?.stage1Auto ?? null,
    matchMode: effectiveMode,
    isReference: isReference || !item.includedInMatch,
    referenceMode: state.referenceMode,
    sourceTonal: item.analysis?.tonal ?? null,
    targetTonal,
    tonalParams: state.tonalParams,
    paletteParams:
      effectiveMode === 'palette'
        ? {
            ...state.paletteConfig,
            mappings,
          }
        : null,
    matchStrengthOverride: item.matchStrengthOverride,
    globalGrade: state.globalGrade,
    omitGlobalGrade,
  };
}

function ensureGlobalLutSynced(globalGrade: GlobalGradeParams): void {
  const renderer = getChromaRenderer();
  const lut = bakeGlobalGradeLut3D(globalGrade);
  renderer.setGlobalLut(lut);
  globalLutInitialized = true;
}

function rebakeSingleImageLut(
  state: ProjectStore,
  id: string,
  set: (partial: Partial<ProjectStore> | ((s: ProjectStore) => Partial<ProjectStore>)) => void
): void {
  const item = state.images.find((i) => i.id === id);
  if (!item) return;
  if (!globalLutInitialized) {
    ensureGlobalLutSynced(state.globalGrade);
  }
  const renderer = getChromaRenderer();
  const ctx = buildBakeContext(state, item, true);
  const lut = bakeLut3D(ctx);
  renderer.setImageLut(id, lut);
  set((s) => ({
    imageRenderTicks: {
      ...s.imageRenderTicks,
      [id]: (s.imageRenderTicks[id] ?? 0) + 1,
    },
  }));
}

function rebakeAllImageLutsImmediate(
  get: () => ProjectStore,
  set: (partial: Partial<ProjectStore> | ((s: ProjectStore) => Partial<ProjectStore>)) => void
): void {
  const state = get();
  if (!globalLutInitialized) {
    ensureGlobalLutSynced(state.globalGrade);
  }
  const renderer = getChromaRenderer();
  const nextTicks: Record<string, number> = { ...state.imageRenderTicks };
  for (const item of state.images) {
    const ctx = buildBakeContext(state, item, true);
    const lut = bakeLut3D(ctx);
    renderer.setImageLut(item.id, lut);
    nextTicks[item.id] = (nextTicks[item.id] ?? 0) + 1;
  }
  set((s) => ({
    imageRenderTicks: nextTicks,
    renderTick: s.renderTick + 1,
  }));
}

function scheduleRebakeAll(
  get: () => ProjectStore,
  set: (partial: Partial<ProjectStore> | ((s: ProjectStore) => Partial<ProjectStore>)) => void
): void {
  if (rafBatchAllPending) return;
  rafBatchAllPending = true;
  requestAnimationFrame(() => {
    rafBatchAllPending = false;
    rebakeAllImageLutsImmediate(get, set);
  });
}

export const useProjectStore = create<ProjectStore>((set, get) => ({
  images: [],
  selectedImageId: null,
  focusedImageId: null,
  referenceMode: 'single-image',
  referenceImageId: null,
  matchMode: 'tonal',
  tonalParams: createDefaultTonalParams(),
  paletteConfig: createDefaultPaletteConfig(),
  globalGrade: createDefaultGlobalGrade(),
  canvasSettings: {
    bgColor: '#121212',
    layoutMode: 'masonry',
    gridColumns: 3,
    gapPx: 14,
    showOriginalHold: false,
    showAlphaChecker: true,
  },
  inspectorOpen: true,
  inspectorTab: 'stage2',
  loadingFiles: false,
  reanalyzingImageId: null,
  lastExportOptions: {
    format: 'auto',
    quality: 0.95,
    suffix: '_synced',
    destination: getHostBridge().capabilities.canWriteDirectoryDirectly ? 'directory' : 'zip',
  },
  exportProgress: {
    active: false,
    current: 0,
    total: 0,
    currentName: '',
    phase: 'done',
  },
  toast: null,
  renderTick: 0,
  imageRenderTicks: {},
  past: [],
  future: [],

  getConsensusTonal: () => getConsensusFromState(get()),
  getActiveReferenceTonal: () => getRefTonalFromState(get()),
  getActiveReferencePalette: () => getRefPaletteFromState(get()),
  getEffectiveMappingsForImage: (id: string) => {
    const state = get();
    const item = state.images.find((i) => i.id === id);
    if (!item) return [];
    return resolveMappingsForItem(item, getRefPaletteFromState(state));
  },

  showToast: (message, tone = 'success') => {
    if (toastTimer) clearTimeout(toastTimer);
    const id = Date.now();
    set({ toast: { id, message, tone } });
    toastTimer = setTimeout(() => {
      set((s) => (s.toast?.id === id ? { toast: null } : {}));
    }, 3200);
  },

  commitHistory: () => {
    const snap = cloneSnapshot(get());
    set((s) => ({
      past: [...s.past.slice(-(MAX_HISTORY - 1)), snap],
      future: [],
    }));
  },

  undo: () => {
    const state = get();
    if (state.past.length === 0) return;
    const prev = state.past[state.past.length - 1];
    const currentSnap = cloneSnapshot(state);
    const nextImages = state.images.map((img) => {
      const saved = prev.perImage[img.id];
      if (!saved) return img;
      const stage1Changed = JSON.stringify(saved.stage1) !== JSON.stringify(img.stage1);
      return {
        ...img,
        includedInMatch: saved.includedInMatch,
        stage1: { ...saved.stage1 },
        matchStrengthOverride: saved.matchStrengthOverride,
        paletteOverrides: saved.paletteOverrides,
        analysis: stage1Changed
          ? analyzeImageProxy(img.proxyPixels, saved.stage1, prev.paletteConfig.kCount)
          : img.analysis,
        revision: img.revision + 1,
      };
    });
    set({
      images: nextImages,
      referenceMode: prev.referenceMode,
      referenceImageId: prev.referenceImageId,
      matchMode: prev.matchMode,
      tonalParams: { ...prev.tonalParams },
      paletteConfig: { ...prev.paletteConfig },
      globalGrade: { ...prev.globalGrade },
      past: state.past.slice(0, -1),
      future: [currentSnap, ...state.future.slice(0, MAX_HISTORY - 1)],
    });
    ensureGlobalLutSynced(prev.globalGrade);
    rebakeAllImageLutsImmediate(get, set);
    get().showToast('已撤销上一步操作', 'info');
  },

  redo: () => {
    const state = get();
    if (state.future.length === 0) return;
    const next = state.future[0];
    const currentSnap = cloneSnapshot(state);
    const nextImages = state.images.map((img) => {
      const saved = next.perImage[img.id];
      if (!saved) return img;
      const stage1Changed = JSON.stringify(saved.stage1) !== JSON.stringify(img.stage1);
      return {
        ...img,
        includedInMatch: saved.includedInMatch,
        stage1: { ...saved.stage1 },
        matchStrengthOverride: saved.matchStrengthOverride,
        paletteOverrides: saved.paletteOverrides,
        analysis: stage1Changed
          ? analyzeImageProxy(img.proxyPixels, saved.stage1, next.paletteConfig.kCount)
          : img.analysis,
        revision: img.revision + 1,
      };
    });
    set({
      images: nextImages,
      referenceMode: next.referenceMode,
      referenceImageId: next.referenceImageId,
      matchMode: next.matchMode,
      tonalParams: { ...next.tonalParams },
      paletteConfig: { ...next.paletteConfig },
      globalGrade: { ...next.globalGrade },
      past: [...state.past.slice(-(MAX_HISTORY - 1)), currentSnap],
      future: state.future.slice(1),
    });
    ensureGlobalLutSynced(next.globalGrade);
    rebakeAllImageLutsImmediate(get, set);
    get().showToast('已重做操作', 'info');
  },

  importFiles: async (fileList) => {
    const allFiles = Array.from(fileList);
    const files = allFiles.filter(
      (f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|avif|bmp)$/i.test(f.name)
    );
    const skippedUnsupported = allFiles.length - files.length;
    if (files.length === 0) {
      get().showToast('未检测到有效图片文件（支持 PNG / JPG / WebP）', 'error');
      return;
    }

    set({ loadingFiles: true });
    const renderer = getChromaRenderer();
    const kCount = get().paletteConfig.kCount;
    const newItems: ImageItem[] = [];
    const failedNames: string[] = [];

    try {
      for (const file of files) {
        try {
          const loaded = await loadImageFile(file, 1024);
          const id = uid();
          const stage1 = createDefaultStage1();
          const analysis = analyzeImageProxy(loaded.proxyPixels, stage1, kCount);
          renderer.setImageSource(id, loaded.proxyBitmap);
          newItems.push({
            id,
            name: file.name,
            file,
            naturalWidth: loaded.naturalWidth,
            naturalHeight: loaded.naturalHeight,
            hasAlpha: loaded.hasAlpha,
            proxyBitmap: loaded.proxyBitmap,
            proxyPixels: loaded.proxyPixels,
            proxyWidth: loaded.proxyWidth,
            proxyHeight: loaded.proxyHeight,
            includedInMatch: true,
            stage1,
            matchStrengthOverride: null,
            paletteOverrides: null,
            analysis,
            revision: 1,
          });
        } catch (err) {
          console.error(`Failed to load ${file.name}:`, err);
          failedNames.push(file.name);
        }
      }

      if (newItems.length === 0) {
        get().showToast('图片解码失败，请检查文件是否损坏', 'error');
        return;
      }

      set((s) => {
        const merged = [...s.images, ...newItems];
        const nextRefId = s.referenceImageId ?? newItems[0].id;
        // On fresh multi-image import, select the first non-REF target image so Stage 2 controls are immediately interactive
        const nextSelected =
          s.selectedImageId ?? (newItems.length > 1 ? newItems[1].id : newItems[0].id);
        return {
          images: merged,
          referenceImageId: nextRefId,
          selectedImageId: nextSelected,
        };
      });

      ensureGlobalLutSynced(get().globalGrade);
      rebakeAllImageLutsImmediate(get, set);
      const totalFailed = failedNames.length + skippedUnsupported;
      if (totalFailed > 0) {
        get().showToast(
          `已导入 ${newItems.length} 张素材，${totalFailed} 个文件跳过或解码失败`,
          'info'
        );
      } else {
        get().showToast(`已导入 ${newItems.length} 张素材`, 'success');
      }
    } finally {
      set({ loadingFiles: false });
    }
  },

  loadDemoPack: async () => {
    set({ loadingFiles: true });
    try {
      const files = await createDemoPosterPack();
      await get().importFiles(files);
      get().showToast('已载入 6 张多场景海报测试图（含透明 PNG 抠图）', 'success');
    } finally {
      set({ loadingFiles: false });
    }
  },

  removeImage: (id) => {
    const state = get();
    const target = state.images.find((i) => i.id === id);
    if (!target) return;

    const timer = stage1Timers.get(id);
    if (timer) {
      clearTimeout(timer);
      stage1Timers.delete(id);
    }

    getChromaRenderer().removeImage(id);
    try {
      target.proxyBitmap.close();
    } catch {
      // ignore already closed
    }

    const remaining = state.images.filter((i) => i.id !== id);
    const nextRefId =
      state.referenceImageId === id ? (remaining[0]?.id ?? null) : state.referenceImageId;
    const nextSelId =
      state.selectedImageId === id ? (remaining[0]?.id ?? null) : state.selectedImageId;
    const nextFocusId = state.focusedImageId === id ? null : state.focusedImageId;

    set({
      images: remaining,
      referenceImageId: nextRefId,
      selectedImageId: nextSelId,
      focusedImageId: nextFocusId,
    });
    rebakeAllImageLutsImmediate(get, set);
    get().showToast(`已移除 ${target.name}`, 'info');
  },

  clearAllImages: () => {
    const state = get();
    const count = state.images.length;
    const renderer = getChromaRenderer();
    for (const t of stage1Timers.values()) clearTimeout(t);
    stage1Timers.clear();
    for (const img of state.images) {
      renderer.removeImage(img.id);
      try {
        img.proxyBitmap.close();
      } catch {
        // ignore
      }
    }
    set({
      images: [],
      selectedImageId: null,
      focusedImageId: null,
      referenceImageId: null,
      reanalyzingImageId: null,
      imageRenderTicks: {},
      past: [],
      future: [],
    });
    if (count > 0) {
      get().showToast(`已清空 ${count} 张图片`, 'info');
    }
  },

  reorderImages: (sourceId, targetId) => {
    if (sourceId === targetId) return;
    set((s) => {
      const fromIdx = s.images.findIndex((i) => i.id === sourceId);
      const toIdx = s.images.findIndex((i) => i.id === targetId);
      if (fromIdx < 0 || toIdx < 0) return {};
      const next = [...s.images];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return { images: next };
    });
  },

  selectImage: (id) => set({ selectedImageId: id }),
  setFocusedImage: (id) => set({ focusedImageId: id, selectedImageId: id ?? get().selectedImageId }),

  setReferenceImage: (id) => {
    get().commitHistory();
    set((s) => ({
      referenceMode: 'single-image',
      referenceImageId: id,
      // Reset custom palette overrides when switching reference so Hungarian re-pairs cleanly
      images: s.images.map((img) => ({ ...img, paletteOverrides: null })),
    }));
    rebakeAllImageLutsImmediate(get, set);
  },

  setReferenceMode: (mode) => {
    const state = get();
    if (state.referenceMode === mode) return;
    get().commitHistory();
    const forcedTonal = mode === 'consensus' && state.matchMode === 'palette';
    set({
      referenceMode: mode,
      // Consensus has no single reference palette — switch cleanly to Tonal mode to prevent phantom reference mapping
      matchMode: forcedTonal ? 'tonal' : state.matchMode,
    });
    rebakeAllImageLutsImmediate(get, set);
    if (forcedTonal) {
      get().showToast('共性均值模式无单一参考色板，已自动切换为「影调三区」', 'info');
    }
  },

  setMatchMode: (mode) => {
    const state = get();
    if (state.matchMode === mode && !(mode === 'palette' && state.referenceMode === 'consensus')) {
      return;
    }
    get().commitHistory();
    const switchedRefMode = mode === 'palette' && state.referenceMode === 'consensus';
    const nextRefId =
      state.referenceImageId ?? (state.images.length > 0 ? state.images[0].id : null);
    set({
      matchMode: mode,
      referenceMode: switchedRefMode ? 'single-image' : state.referenceMode,
      referenceImageId: nextRefId,
    });
    rebakeAllImageLutsImmediate(get, set);
    if (switchedRefMode) {
      get().showToast('色板重构需要明确参考色板，已自动切换为「指定参考图」', 'info');
    }
  },

  toggleImageIncluded: (id) => {
    get().commitHistory();
    set((s) => ({
      images: s.images.map((img) =>
        img.id === id ? { ...img, includedInMatch: !img.includedInMatch } : img
      ),
    }));
    rebakeAllImageLutsImmediate(get, set);
  },

  updateSelectedStage1: (patch) => {
    const id = get().selectedImageId;
    if (!id) return;

    set((s) => ({
      images: s.images.map((img) =>
        img.id === id
          ? { ...img, stage1: { ...img.stage1, ...patch }, revision: img.revision + 1 }
          : img
      ),
    }));

    // Instant 0ms rebake for crisp dragging feedback
    rebakeSingleImageLut(get(), id, set);

    // Debounced 150ms re-analysis of Stage 2 stats after Stage 1 settles
    set({ reanalyzingImageId: id });
    const prevTimer = stage1Timers.get(id);
    if (prevTimer) clearTimeout(prevTimer);
    stage1Timers.set(
      id,
      setTimeout(() => {
        stage1Timers.delete(id);
        const curr = get();
        const target = curr.images.find((i) => i.id === id);
        if (!target) {
          set({ reanalyzingImageId: null });
          return;
        }
        const freshAnalysis = analyzeImageProxy(
          target.proxyPixels,
          target.stage1,
          curr.paletteConfig.kCount
        );
        const affectsAll =
          curr.referenceMode === 'consensus' || curr.referenceImageId === id;

        set((s) => ({
          reanalyzingImageId: s.reanalyzingImageId === id ? null : s.reanalyzingImageId,
          images: s.images.map((img) => {
            if (img.id === id) {
              return {
                ...img,
                analysis: freshAnalysis,
                paletteOverrides: null,
              };
            }
            if (affectsAll && curr.referenceImageId === id) {
              return { ...img, paletteOverrides: null };
            }
            return img;
          }),
        }));

        if (affectsAll) {
          rebakeAllImageLutsImmediate(get, set);
        } else {
          rebakeSingleImageLut(get(), id, set);
        }
      }, 150)
    );
  },

  resetSelectedStage1: () => {
    const id = get().selectedImageId;
    if (!id) return;
    get().commitHistory();
    get().updateSelectedStage1(createDefaultStage1());
  },

  applySelectedStage1ToAll: () => {
    const state = get();
    const sel = state.images.find((i) => i.id === state.selectedImageId);
    if (!sel) return;
    get().commitHistory();
    const copied = { ...sel.stage1 };
    const kCount = state.paletteConfig.kCount;
    set((s) => ({
      images: s.images.map((img) => ({
        ...img,
        stage1: { ...copied },
        analysis: analyzeImageProxy(img.proxyPixels, copied, kCount),
        paletteOverrides: null,
        revision: img.revision + 1,
      })),
    }));
    rebakeAllImageLutsImmediate(get, set);
    get().showToast('已将单图预处理参数应用至全部图片', 'success');
  },

  updateTonalParams: (patch) => {
    set((s) => ({ tonalParams: { ...s.tonalParams, ...patch } }));
    scheduleRebakeAll(get, set);
  },

  resetTonalParams: () => {
    get().commitHistory();
    set({ tonalParams: createDefaultTonalParams() });
    rebakeAllImageLutsImmediate(get, set);
  },

  updatePaletteConfig: (patch) => {
    const prevK = get().paletteConfig.kCount;
    const nextK = patch.kCount ?? prevK;
    set((s) => ({ paletteConfig: { ...s.paletteConfig, ...patch } }));

    if (nextK !== prevK) {
      // Re-cluster palettes deterministically with new K
      set((s) => ({
        images: s.images.map((img) => ({
          ...img,
          analysis: analyzeImageProxy(img.proxyPixels, img.stage1, nextK),
          paletteOverrides: null,
        })),
      }));
      rebakeAllImageLutsImmediate(get, set);
    } else {
      scheduleRebakeAll(get, set);
    }
  },

  resetPaletteConfig: () => {
    get().commitHistory();
    const def = createDefaultPaletteConfig();
    const prevK = get().paletteConfig.kCount;
    set({ paletteConfig: def });
    if (prevK !== def.kCount) {
      set((s) => ({
        images: s.images.map((img) => ({
          ...img,
          analysis: analyzeImageProxy(img.proxyPixels, img.stage1, def.kCount),
          paletteOverrides: null,
        })),
      }));
    }
    rebakeAllImageLutsImmediate(get, set);
  },

  setSelectedMatchStrengthOverride: (val) => {
    const id = get().selectedImageId;
    if (!id) return;
    set((s) => ({
      images: s.images.map((img) =>
        img.id === id ? { ...img, matchStrengthOverride: val } : img
      ),
    }));
    rebakeSingleImageLut(get(), id, set);
  },

  updateSelectedSwatchMapping: (mappingId, patch) => {
    const state = get();
    const id = state.selectedImageId;
    if (!id) return;
    const item = state.images.find((i) => i.id === id);
    if (!item) return;

    get().commitHistory();
    const base = resolveMappingsForItem(item, getRefPaletteFromState(state));
    const nextMappings = base.map((m) => (m.id === mappingId ? { ...m, ...patch } : m));

    set((s) => ({
      images: s.images.map((img) =>
        img.id === id ? { ...img, paletteOverrides: nextMappings } : img
      ),
    }));
    rebakeSingleImageLut(get(), id, set);
  },

  resetSelectedSwatchMappings: () => {
    const id = get().selectedImageId;
    if (!id) return;
    get().commitHistory();
    set((s) => ({
      images: s.images.map((img) =>
        img.id === id ? { ...img, paletteOverrides: null } : img
      ),
    }));
    rebakeSingleImageLut(get(), id, set);
  },

  updateGlobalGrade: (patch) => {
    const next = { ...get().globalGrade, ...patch };
    set({ globalGrade: next });
    // Ultra-fast <0.8ms shared global LUT upload — ZERO per-image rebaking!
    ensureGlobalLutSynced(next);
    set((s) => ({ renderTick: s.renderTick + 1 }));
  },

  resetGlobalGrade: () => {
    get().commitHistory();
    const def = createDefaultGlobalGrade();
    set({ globalGrade: def });
    ensureGlobalLutSynced(def);
    set((s) => ({ renderTick: s.renderTick + 1 }));
  },

  updateCanvasSettings: (patch) =>
    set((s) => ({ canvasSettings: { ...s.canvasSettings, ...patch } })),

  setShowOriginalHold: (hold) =>
    set((s) =>
      s.canvasSettings.showOriginalHold === hold
        ? {}
        : { canvasSettings: { ...s.canvasSettings, showOriginalHold: hold } }
    ),

  setLayoutMode: (mode) =>
    set((s) => ({ canvasSettings: { ...s.canvasSettings, layoutMode: mode } })),

  setInspectorOpen: (open) => set({ inspectorOpen: open }),
  setInspectorTab: (tab) => set({ inspectorTab: tab }),

  exportPresetJson: async () => {
    const s = get();
    const preset: ProjectPreset = {
      version: 1,
      name: 'ChromaGrid Preset',
      createdAt: new Date().toISOString(),
      referenceMode: s.referenceMode,
      matchMode: s.matchMode,
      tonalParams: { ...s.tonalParams },
      paletteConfig: { ...s.paletteConfig },
      globalGrade: { ...s.globalGrade },
      canvasBgColor: s.canvasSettings.bgColor,
    };
    await getHostBridge().saveText(
      `chromagrid-preset-${Date.now()}.json`,
      JSON.stringify(preset, null, 2),
      'application/json'
    );
    s.showToast('已保存色彩参数预设 JSON', 'success');
  },

  importPresetJson: async (file) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<ProjectPreset>;
      if (parsed.version !== 1) {
        throw new Error('不支持的预设版本');
      }
      get().commitHistory();
      const nextGlobal = { ...createDefaultGlobalGrade(), ...(parsed.globalGrade ?? {}) };
      const nextTonal = { ...createDefaultTonalParams(), ...(parsed.tonalParams ?? {}) };
      const nextPalette = { ...createDefaultPaletteConfig(), ...(parsed.paletteConfig ?? {}) };
      const prevK = get().paletteConfig.kCount;

      set((s) => ({
        referenceMode: parsed.referenceMode ?? s.referenceMode,
        matchMode: parsed.matchMode ?? s.matchMode,
        tonalParams: nextTonal,
        paletteConfig: nextPalette,
        globalGrade: nextGlobal,
        canvasSettings: parsed.canvasBgColor
          ? { ...s.canvasSettings, bgColor: parsed.canvasBgColor }
          : s.canvasSettings,
        images:
          nextPalette.kCount !== prevK
            ? s.images.map((img) => ({
                ...img,
                analysis: analyzeImageProxy(img.proxyPixels, img.stage1, nextPalette.kCount),
                paletteOverrides: null,
              }))
            : s.images,
      }));
      ensureGlobalLutSynced(nextGlobal);
      rebakeAllImageLutsImmediate(get, set);
      get().showToast(`已载入预设：${file.name}`, 'success');
    } catch (err) {
      get().showToast(`预设解析失败：${(err as Error).message}`, 'error');
    }
  },

  exportSelectedCubeLut: async () => {
    const state = get();
    const target =
      state.images.find((i) => i.id === state.selectedImageId) ?? state.images[0];
    if (!target) {
      state.showToast('请先导入并选中一张图片', 'error');
      return;
    }
    const ctx = buildBakeContext(state, target, false);
    const fullLut = bakeLut3D(ctx);
    const baseName = target.name.replace(/\.[^.]+$/, '');
    const cubeContent = serializeCubeLut(fullLut, `ChromaGrid - ${baseName}`);
    await getHostBridge().saveText(`${baseName}_chromagrid.cube`, cubeContent);
    state.showToast(`已导出 33 点 3D LUT：${baseName}_chromagrid.cube`, 'success');
  },

  exportSingleImageById: async (id) => {
    const state = get();
    if (state.exportProgress.active) return;
    const item = state.images.find((i) => i.id === id);
    if (!item) return;

    const opts = state.lastExportOptions;
    set({
      exportProgress: {
        active: true,
        current: 0,
        total: 1,
        currentName: item.name,
        phase: 'decoding',
      },
    });
    try {
      const fullLut = bakeLut3D(buildBakeContext(state, item, false));
      const res = await exportSingleImage(
        item,
        fullLut,
        { format: opts.format, quality: opts.quality, suffix: opts.suffix },
        (p) => set({ exportProgress: p })
      );
      set((s) => ({ exportProgress: { ...s.exportProgress, active: false, phase: 'done' } }));
      get().showToast(`已导出原图：${res.fileName} (${res.width}×${res.height})`, 'success');
    } catch (err) {
      set((s) => ({
        exportProgress: {
          ...s.exportProgress,
          active: false,
          phase: 'error',
          error: (err as Error).message,
        },
      }));
      get().showToast(`导出失败：${(err as Error).message}`, 'error');
    }
  },

  runBatchExport: async (options) => {
    const state = get();
    if (state.exportProgress.active) return;
    const targets = state.images.filter((i) => i.includedInMatch);
    if (targets.length === 0) {
      state.showToast('没有勾选参与导出的图片', 'error');
      return;
    }

    set({ lastExportOptions: options });
    const tasks = targets.map((item) => ({
      item,
      fullLut: bakeLut3D(buildBakeContext(state, item, false)),
    }));

    try {
      const result = await exportBatchImages(tasks, options, (p) =>
        set({ exportProgress: p })
      );
      set((s) => ({ exportProgress: { ...s.exportProgress, active: false } }));
      if (result.cancelled) {
        get().showToast('已取消导出', 'info');
        return;
      }
      if (result.destination === 'directory') {
        get().showToast(
          `已直写 ${result.exportedCount} 张原分辨率图到目录「${result.directoryName ?? '选定目录'}」`,
          'success'
        );
      } else {
        get().showToast(
          `已打包导出 ${result.exportedCount} 张原图至 ${result.zipFileName ?? 'ZIP 归档'}`,
          'success'
        );
      }
    } catch (err) {
      set((s) => ({
        exportProgress: {
          ...s.exportProgress,
          active: false,
          phase: 'error',
          error: (err as Error).message,
        },
      }));
      get().showToast(`批量导出失败：${(err as Error).message}`, 'error');
    }
  },
}));
