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
import { getTranslations } from '@/i18n/useI18n';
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
  ImportProgress,
  LayoutMode,
  ProjectPreset,
} from '@/types/project';

interface HistorySnapshot {
  imageOrder: string[];
  selectedImageId: string | null;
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

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastItem {
  id: number;
  message: string;
  tone?: 'info' | 'success' | 'error';
  action?: ToastAction;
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
  importProgress: ImportProgress;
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
  importFiles: (
    files: FileList | File[],
    sourcePaths?: Array<string | undefined>,
    opts?: { source?: 'paste' | 'picker' | 'drop' }
  ) => Promise<void>;
  importLocalPaths: (paths: string[]) => Promise<void>;
  importViaNativePicker: () => Promise<boolean>;
  loadDemoPack: () => Promise<void>;
  removeImage: (id: string) => void;
  clearAllImages: () => void;
  disposeAllResources: () => void;
  reorderImages: (sourceId: string, targetId: string, side?: 'before' | 'after') => void;
  commitActiveOrder: (orderedActiveIds: string[]) => void;
  restoreAllExcluded: () => void;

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
  updateDefaultExportOptions: (patch: Partial<ExportOptions>) => void;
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
  exportCubeLutById: (id: string) => Promise<void>;
  resetImageAdjustments: (id: string) => void;
  exportSingleImageById: (id: string) => Promise<void>;
  runBatchExport: (options: ExportOptions) => Promise<void>;
  showToast: (
    message: string,
    tone?: 'info' | 'success' | 'error',
    action?: ToastAction
  ) => void;
  dismissToast: () => void;
}

const MAX_HISTORY = 50;
const MAX_SOFT_DELETED_ITEMS = 10;
const MAX_SOFT_DELETED_BYTES = 120 * 1024 * 1024; // 120 MB cap for undoable deleted images

interface SoftDeletedEntry {
  item: ImageItem;
  bytes: number;
  deletedAt: number;
}

const softDeletedPool = new Map<string, SoftDeletedEntry>();
const stage1Timers = new Map<string, ReturnType<typeof setTimeout>>();
let toastTimer: ReturnType<typeof setTimeout> | null = null;
let rafBatchAllPending = false;
let globalLutInitialized = false;

function estimateImageItemBytes(item: ImageItem): number {
  const fileBytes = item.file?.size ?? 0;
  const proxyBytes = item.proxyPixels?.byteLength ?? 0;
  return fileBytes + proxyBytes;
}

function disposeImageItemMemory(item: ImageItem): void {
  try {
    item.proxyBitmap.close();
  } catch {
    // ignore already closed
  }
}

function flushSoftDeletedPool(): void {
  for (const entry of softDeletedPool.values()) {
    disposeImageItemMemory(entry.item);
  }
  softDeletedPool.clear();
}

function pruneSoftDeletedPool(past: HistorySnapshot[], future: HistorySnapshot[]): void {
  const referenced = new Set<string>();
  for (const snap of past) {
    for (const id of snap.imageOrder) referenced.add(id);
  }
  for (const snap of future) {
    for (const id of snap.imageOrder) referenced.add(id);
  }

  for (const [id, entry] of softDeletedPool.entries()) {
    if (!referenced.has(id)) {
      disposeImageItemMemory(entry.item);
      softDeletedPool.delete(id);
    }
  }

  let totalBytes = 0;
  for (const entry of softDeletedPool.values()) {
    totalBytes += entry.bytes;
  }

  if (softDeletedPool.size <= MAX_SOFT_DELETED_ITEMS && totalBytes <= MAX_SOFT_DELETED_BYTES) {
    return;
  }

  const ordered = Array.from(softDeletedPool.entries()).sort(
    (a, b) => a[1].deletedAt - b[1].deletedAt
  );
  for (const [id, entry] of ordered) {
    if (softDeletedPool.size <= MAX_SOFT_DELETED_ITEMS && totalBytes <= MAX_SOFT_DELETED_BYTES) {
      break;
    }
    disposeImageItemMemory(entry.item);
    softDeletedPool.delete(id);
    totalBytes -= entry.bytes;
  }
}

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
    imageOrder: s.images.map((i) => i.id),
    selectedImageId: s.selectedImageId,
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
  state: Pick<ProjectStore, 'images' | 'referenceMode' | 'referenceImageId'>
): SwatchCluster[] {
  if (state.referenceMode === 'consensus') {
    return [];
  }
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
    isReference: isReference || !item.includedInMatch || targetTonal === null,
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

const PREFS_STORAGE_KEY = 'chromagrid_prefs_v1';

interface StoredPrefs {
  bgColor?: string;
  showAlphaChecker?: boolean;
  exportFormat?: ExportOptions['format'];
  exportSuffix?: string;
}

function loadStoredPrefs(): StoredPrefs {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as StoredPrefs;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveStoredPrefs(patch: StoredPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    const next = { ...loadStoredPrefs(), ...patch };
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

const initialPrefs = loadStoredPrefs();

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
    bgColor: initialPrefs.bgColor ?? '#121212',
    layoutMode: 'masonry',
    gridColumns: 3,
    gapPx: 14,
    showOriginalHold: false,
    showAlphaChecker: initialPrefs.showAlphaChecker ?? true,
  },
  inspectorOpen: true,
  inspectorTab: 'stage2',
  loadingFiles: false,
  importProgress: {
    active: false,
    current: 0,
    total: 0,
    currentName: '',
  },
  reanalyzingImageId: null,
  lastExportOptions: {
    format: initialPrefs.exportFormat ?? 'auto',
    quality: 0.95,
    suffix: initialPrefs.exportSuffix ?? '_synced',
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

  showToast: (message, tone = 'success', action) => {
    if (toastTimer) clearTimeout(toastTimer);
    const id = Date.now();
    set({ toast: { id, message, tone, action } });
    toastTimer = setTimeout(
      () => {
        set((s) => (s.toast?.id === id ? { toast: null } : {}));
      },
      action ? 5400 : 3400
    );
  },

  dismissToast: () => {
    if (toastTimer) clearTimeout(toastTimer);
    set({ toast: null });
  },

  commitHistory: () => {
    const snap = cloneSnapshot(get());
    set((s) => {
      const nextPast = [...s.past.slice(-(MAX_HISTORY - 1)), snap];
      pruneSoftDeletedPool(nextPast, []);
      return {
        past: nextPast,
        future: [],
      };
    });
  },

  undo: () => {
    const state = get();
    if (state.past.length === 0) return;
    const prev = state.past[state.past.length - 1];
    const currentSnap = cloneSnapshot(state);
    const renderer = getChromaRenderer();

    const currentById = new Map(state.images.map((img) => [img.id, img]));
    const restoredIds = new Set<string>();
    const nextImages: ImageItem[] = [];

    for (const id of prev.imageOrder) {
      let base = currentById.get(id);
      if (!base) {
        const pooled = softDeletedPool.get(id);
        if (pooled) {
          base = pooled.item;
          softDeletedPool.delete(id);
          renderer.setImageSource(id, base.proxyBitmap);
        }
      }
      if (!base) continue;
      restoredIds.add(id);
      const saved = prev.perImage[id];
      if (!saved) {
        nextImages.push(base);
        continue;
      }
      const stage1Changed = JSON.stringify(saved.stage1) !== JSON.stringify(base.stage1);
      nextImages.push({
        ...base,
        includedInMatch: saved.includedInMatch,
        stage1: { ...saved.stage1 },
        matchStrengthOverride: saved.matchStrengthOverride,
        paletteOverrides: saved.paletteOverrides,
        analysis: stage1Changed
          ? analyzeImageProxy(base.proxyPixels, saved.stage1, prev.paletteConfig.kCount)
          : base.analysis,
        revision: base.revision + 1,
      });
    }

    // Any image currently present that didn't exist in `prev` goes to softDeletedPool for Redo
    for (const img of state.images) {
      if (!restoredIds.has(img.id)) {
        renderer.removeImage(img.id);
        softDeletedPool.set(img.id, {
          item: img,
          bytes: estimateImageItemBytes(img),
          deletedAt: Date.now(),
        });
      }
    }

    const nextPast = state.past.slice(0, -1);
    const nextFuture = [currentSnap, ...state.future.slice(0, MAX_HISTORY - 1)];
    pruneSoftDeletedPool(nextPast, nextFuture);

    const nextRefId = nextImages.some((i) => i.id === prev.referenceImageId)
      ? prev.referenceImageId
      : (nextImages[0]?.id ?? null);
    const nextSelId = nextImages.some((i) => i.id === prev.selectedImageId)
      ? prev.selectedImageId
      : (nextImages.find((i) => i.includedInMatch)?.id ?? nextImages[0]?.id ?? null);

    set({
      images: nextImages,
      referenceMode: prev.referenceMode,
      referenceImageId: nextRefId,
      selectedImageId: nextSelId,
      matchMode: prev.matchMode,
      tonalParams: { ...prev.tonalParams },
      paletteConfig: { ...prev.paletteConfig },
      globalGrade: { ...prev.globalGrade },
      past: nextPast,
      future: nextFuture,
    });
    ensureGlobalLutSynced(prev.globalGrade);
    rebakeAllImageLutsImmediate(get, set);
    get().showToast(getTranslations().toasts.undone, 'info');
  },

  redo: () => {
    const state = get();
    if (state.future.length === 0) return;
    const next = state.future[0];
    const currentSnap = cloneSnapshot(state);
    const renderer = getChromaRenderer();

    const currentById = new Map(state.images.map((img) => [img.id, img]));
    const restoredIds = new Set<string>();
    const nextImages: ImageItem[] = [];

    for (const id of next.imageOrder) {
      let base = currentById.get(id);
      if (!base) {
        const pooled = softDeletedPool.get(id);
        if (pooled) {
          base = pooled.item;
          softDeletedPool.delete(id);
          renderer.setImageSource(id, base.proxyBitmap);
        }
      }
      if (!base) continue;
      restoredIds.add(id);
      const saved = next.perImage[id];
      if (!saved) {
        nextImages.push(base);
        continue;
      }
      const stage1Changed = JSON.stringify(saved.stage1) !== JSON.stringify(base.stage1);
      nextImages.push({
        ...base,
        includedInMatch: saved.includedInMatch,
        stage1: { ...saved.stage1 },
        matchStrengthOverride: saved.matchStrengthOverride,
        paletteOverrides: saved.paletteOverrides,
        analysis: stage1Changed
          ? analyzeImageProxy(base.proxyPixels, saved.stage1, next.paletteConfig.kCount)
          : base.analysis,
        revision: base.revision + 1,
      });
    }

    for (const img of state.images) {
      if (!restoredIds.has(img.id)) {
        renderer.removeImage(img.id);
        softDeletedPool.set(img.id, {
          item: img,
          bytes: estimateImageItemBytes(img),
          deletedAt: Date.now(),
        });
      }
    }

    const nextPast = [...state.past.slice(-(MAX_HISTORY - 1)), currentSnap];
    const nextFuture = state.future.slice(1);
    pruneSoftDeletedPool(nextPast, nextFuture);

    const nextRefId = nextImages.some((i) => i.id === next.referenceImageId)
      ? next.referenceImageId
      : (nextImages[0]?.id ?? null);
    const nextSelId = nextImages.some((i) => i.id === next.selectedImageId)
      ? next.selectedImageId
      : (nextImages.find((i) => i.includedInMatch)?.id ?? nextImages[0]?.id ?? null);

    set({
      images: nextImages,
      referenceMode: next.referenceMode,
      referenceImageId: nextRefId,
      selectedImageId: nextSelId,
      matchMode: next.matchMode,
      tonalParams: { ...next.tonalParams },
      paletteConfig: { ...next.paletteConfig },
      globalGrade: { ...next.globalGrade },
      past: nextPast,
      future: nextFuture,
    });
    ensureGlobalLutSynced(next.globalGrade);
    rebakeAllImageLutsImmediate(get, set);
    get().showToast(getTranslations().toasts.redone, 'info');
  },

  importFiles: async (fileList, sourcePaths, opts) => {
    const t = getTranslations().toasts;
    const allFiles = Array.from(fileList);
    const entries: Array<{ file: File; sourcePath?: string }> = [];
    for (let i = 0; i < allFiles.length; i++) {
      const f = allFiles[i];
      if (f.type.startsWith('image/') || /\.(png|jpe?g|webp|avif|bmp)$/i.test(f.name)) {
        entries.push({ file: f, sourcePath: sourcePaths?.[i] });
      }
    }
    const skippedUnsupported = allFiles.length - entries.length;
    if (entries.length === 0) {
      get().showToast(t.noValidImages, 'error');
      return;
    }

    set({
      loadingFiles: true,
      importProgress: {
        active: entries.length > 1,
        current: 0,
        total: entries.length,
        currentName: entries[0]?.file.name ?? '',
      },
    });
    const renderer = getChromaRenderer();
    const kCount = get().paletteConfig.kCount;
    const newItems: ImageItem[] = [];
    const failedNames: string[] = [];

    try {
      for (let i = 0; i < entries.length; i++) {
        const { file, sourcePath } = entries[i];
        if (entries.length > 1) {
          set({
            importProgress: {
              active: true,
              current: i + 1,
              total: entries.length,
              currentName: file.name,
            },
          });
        }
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
            sourcePath,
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
        get().showToast(t.decodeFailed, 'error');
        return;
      }

      set((s) => {
        const merged = [...s.images, ...newItems];
        const nextRefId = s.referenceImageId ?? newItems[0].id;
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
      if (opts?.source === 'paste') {
        get().showToast(t.pastedOk(newItems.length), 'success');
      } else if (totalFailed > 0) {
        get().showToast(t.importedPartial(newItems.length, totalFailed), 'info');
      } else {
        get().showToast(t.importedOk(newItems.length), 'success');
      }
    } finally {
      set({
        loadingFiles: false,
        importProgress: { active: false, current: 0, total: 0, currentName: '' },
      });
    }
  },

  importLocalPaths: async (paths) => {
    const bridge = getHostBridge();
    const expanded = await bridge.resolveImagePaths(paths);
    if (expanded.length === 0) {
      get().showToast(getTranslations().toasts.noValidImages, 'error');
      return;
    }

    // Deduplicate paths already loaded in this session
    const existingSet = new Set(
      get()
        .images.map((img) => img.sourcePath?.toLowerCase())
        .filter((p): p is string => Boolean(p))
    );
    const uniquePaths = expanded.filter((p) => !existingSet.has(p.toLowerCase()));
    const skippedDuplicates = expanded.length - uniquePaths.length;

    if (uniquePaths.length === 0) {
      if (skippedDuplicates > 0) {
        get().showToast(getTranslations().toasts.duplicatesSkipped(skippedDuplicates), 'info');
      }
      return;
    }

    set({ loadingFiles: true });
    const files: File[] = [];
    const resolvedPaths: string[] = [];
    try {
      for (const p of uniquePaths) {
        try {
          const local = await bridge.readLocalFile(p);
          const file = new File([local.bytes as unknown as BlobPart], local.name, {
            type: local.mime,
          });
          files.push(file);
          resolvedPaths.push(local.path);
        } catch (err) {
          console.error(`Failed to read local file ${p}:`, err);
        }
      }
      if (files.length > 0) {
        await get().importFiles(files, resolvedPaths, { source: 'drop' });
      } else {
        get().showToast(getTranslations().toasts.decodeFailed, 'error');
      }
    } finally {
      set({ loadingFiles: false });
    }
  },

  importViaNativePicker: async () => {
    const bridge = getHostBridge();
    if (!bridge.capabilities.supportsNativeFilePicker) {
      return false;
    }
    const paths = await bridge.pickImportFilePaths();
    if (paths === null) return false;
    if (paths.length > 0) {
      await get().importLocalPaths(paths);
    }
    return true;
  },

  loadDemoPack: async () => {
    set({ loadingFiles: true });
    try {
      const files = await createDemoPosterPack();
      await get().importFiles(files);
      get().showToast(getTranslations().toasts.demoLoaded, 'success');
    } finally {
      set({ loadingFiles: false });
    }
  },

  removeImage: (id) => {
    const state = get();
    const target = state.images.find((i) => i.id === id);
    if (!target) return;

    // Push full snapshot BEFORE removal so Ctrl/Cmd+Z or Toast Undo restores exact order & grading
    get().commitHistory();

    const timer = stage1Timers.get(id);
    if (timer) {
      clearTimeout(timer);
      stage1Timers.delete(id);
    }

    getChromaRenderer().removeImage(id);

    // Park in memory-capped soft-deleted pool instead of immediately destroying proxyBitmap
    softDeletedPool.set(id, {
      item: target,
      bytes: estimateImageItemBytes(target),
      deletedAt: Date.now(),
    });
    pruneSoftDeletedPool(get().past, get().future);

    const remaining = state.images.filter((i) => i.id !== id);
    const affectsOtherLuts =
      state.referenceMode === 'consensus' || state.referenceImageId === id;
    const nextRefId =
      state.referenceImageId === id
        ? (remaining.find((i) => i.includedInMatch)?.id ?? remaining[0]?.id ?? null)
        : state.referenceImageId;
    const nextSelId =
      state.selectedImageId === id
        ? (remaining.find((i) => i.includedInMatch)?.id ?? remaining[0]?.id ?? null)
        : state.selectedImageId;
    const nextFocusId = state.focusedImageId === id ? null : state.focusedImageId;

    set({
      images: remaining,
      referenceImageId: nextRefId,
      selectedImageId: nextSelId,
      focusedImageId: nextFocusId,
    });
    if (affectsOtherLuts) {
      rebakeAllImageLutsImmediate(get, set);
    }
    const t = getTranslations().toasts;
    get().showToast(t.removed(target.name), 'info', {
      label: t.undoAction,
      onClick: () => get().undo(),
    });
  },

  clearAllImages: () => {
    const state = get();
    const count = state.images.length;
    const renderer = getChromaRenderer();
    for (const t of stage1Timers.values()) clearTimeout(t);
    stage1Timers.clear();
    flushSoftDeletedPool();
    for (const img of state.images) {
      renderer.removeImage(img.id);
      disposeImageItemMemory(img);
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
      get().showToast(getTranslations().toasts.cleared(count), 'info');
    }
  },

  disposeAllResources: () => {
    const state = get();
    const renderer = getChromaRenderer();
    for (const timer of stage1Timers.values()) clearTimeout(timer);
    stage1Timers.clear();
    flushSoftDeletedPool();
    for (const img of state.images) {
      renderer.removeImage(img.id);
      disposeImageItemMemory(img);
    }
  },

  reorderImages: (sourceId, targetId, side = 'before') => {
    if (sourceId === targetId) return;
    const state = get();
    const fromIdx = state.images.findIndex((i) => i.id === sourceId);
    const toIdx = state.images.findIndex((i) => i.id === targetId);
    if (fromIdx < 0 || toIdx < 0) return;

    const moving = state.images[fromIdx];
    const without = state.images.filter((i) => i.id !== sourceId);
    const targetPos = without.findIndex((i) => i.id === targetId);
    if (targetPos < 0) return;

    const insertAt = side === 'after' ? targetPos + 1 : targetPos;
    const next = [...without];
    next.splice(insertAt, 0, moving);

    if (next.every((img, idx) => img.id === state.images[idx].id)) return;
    get().commitHistory();
    set({ images: next });
  },

  commitActiveOrder: (orderedActiveIds) => {
    const state = get();
    const byId = new Map(state.images.map((i) => [i.id, i]));
    const activeSet = new Set(orderedActiveIds);
    const nextActive: ImageItem[] = [];
    for (const id of orderedActiveIds) {
      const item = byId.get(id);
      if (item && item.includedInMatch) nextActive.push(item);
    }
    const excluded = state.images.filter((i) => !i.includedInMatch || !activeSet.has(i.id));
    const next = [...nextActive, ...excluded];
    if (
      next.length === state.images.length &&
      next.every((img, idx) => img.id === state.images[idx].id)
    ) {
      return;
    }
    get().commitHistory();
    set({ images: next });
  },

  selectImage: (id) => set({ selectedImageId: id }),
  setFocusedImage: (id) =>
    set({ focusedImageId: id, selectedImageId: id ?? get().selectedImageId }),

  setReferenceImage: (id) => {
    get().commitHistory();
    set((s) => ({
      referenceMode: 'single-image',
      referenceImageId: id,
      images: s.images.map((img) => ({ ...img, paletteOverrides: null })),
    }));
    rebakeAllImageLutsImmediate(get, set);
  },

  setReferenceMode: (mode) => {
    const state = get();
    if (state.referenceMode === mode) return;
    get().commitHistory();
    const forcedTonal = mode === 'consensus' && state.matchMode === 'palette';
    set((s) => ({
      referenceMode: mode,
      matchMode: forcedTonal ? 'tonal' : s.matchMode,
      images:
        mode !== 'consensus'
          ? s.images.map((img) => ({ ...img, paletteOverrides: null }))
          : s.images,
    }));
    rebakeAllImageLutsImmediate(get, set);
    if (forcedTonal) {
      get().showToast(getTranslations().toasts.consensusSwitchedTonal, 'info');
    }
  },

  setMatchMode: (mode) => {
    const state = get();
    if (state.matchMode === mode && !(mode === 'palette' && state.referenceMode === 'consensus')) {
      return;
    }
    get().commitHistory();
    const switchedRefMode = mode === 'palette' && state.referenceMode === 'consensus';
    const nextRefMode: ReferenceMode = switchedRefMode ? 'single-image' : state.referenceMode;
    const nextRefId =
      state.referenceImageId ?? (state.images.length > 0 ? state.images[0].id : null);
    set({
      matchMode: mode,
      referenceMode: nextRefMode,
      referenceImageId: nextRefId,
    });
    rebakeAllImageLutsImmediate(get, set);
    if (switchedRefMode) {
      get().showToast(getTranslations().toasts.paletteSwitchedSingleRef, 'info');
    }
  },

  toggleImageIncluded: (id) => {
    const state = get();
    const target = state.images.find((i) => i.id === id);
    if (!target) return;

    const nextIncluded = !target.includedInMatch;
    const isRef = state.referenceMode === 'single-image' && state.referenceImageId === id;

    get().commitHistory();
    set((s) => {
      const nextImages = s.images.map((img) =>
        img.id === id ? { ...img, includedInMatch: nextIncluded } : img
      );
      let nextSelected = s.selectedImageId;
      if (!nextIncluded && s.selectedImageId === id) {
        const firstActive = nextImages.find((img) => img.includedInMatch);
        nextSelected = firstActive?.id ?? id;
      } else if (nextIncluded) {
        nextSelected = id;
      }
      return {
        images: nextImages,
        selectedImageId: nextSelected,
      };
    });
    const needsAllRebake = state.referenceMode === 'consensus';
    if (needsAllRebake) {
      rebakeAllImageLutsImmediate(get, set);
    } else {
      rebakeSingleImageLut(get(), id, set);
    }

    const t = getTranslations().toasts;
    if (!nextIncluded) {
      get().showToast(
        isRef ? t.shelvedAsRef(target.name) : t.shelvedImage(target.name),
        'info'
      );
    } else {
      get().showToast(t.restoredImage(target.name), 'success');
    }
  },

  restoreAllExcluded: () => {
    const state = get();
    const count = state.images.filter((i) => !i.includedInMatch).length;
    if (count === 0) return;
    get().commitHistory();
    set((s) => ({
      images: s.images.map((img) => (img.includedInMatch ? img : { ...img, includedInMatch: true })),
    }));
    rebakeAllImageLutsImmediate(get, set);
    get().showToast(getTranslations().toasts.restoredAllExcluded(count), 'success');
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

    rebakeSingleImageLut(get(), id, set);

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
          curr.referenceMode === 'consensus' ||
          (curr.referenceMode === 'single-image' && curr.referenceImageId === id);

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
            if (affectsAll && curr.referenceMode === 'single-image' && curr.referenceImageId === id) {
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
    get().showToast(getTranslations().toasts.appliedStage1All, 'success');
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

  updateCanvasSettings: (patch) => {
    set((s) => ({ canvasSettings: { ...s.canvasSettings, ...patch } }));
    const toPersist: StoredPrefs = {};
    if (patch.bgColor !== undefined) toPersist.bgColor = patch.bgColor;
    if (patch.showAlphaChecker !== undefined) toPersist.showAlphaChecker = patch.showAlphaChecker;
    if (Object.keys(toPersist).length > 0) saveStoredPrefs(toPersist);
  },

  updateDefaultExportOptions: (patch) => {
    set((s) => ({ lastExportOptions: { ...s.lastExportOptions, ...patch } }));
    const toPersist: StoredPrefs = {};
    if (patch.format !== undefined) toPersist.exportFormat = patch.format;
    if (patch.suffix !== undefined) toPersist.exportSuffix = patch.suffix;
    if (Object.keys(toPersist).length > 0) saveStoredPrefs(toPersist);
  },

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
    s.showToast(getTranslations().toasts.presetSaved, 'success');
  },

  importPresetJson: async (file) => {
    const t = getTranslations().toasts;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<ProjectPreset>;
      if (parsed.version !== 1) {
        throw new Error('Unsupported preset version');
      }
      get().commitHistory();
      const nextGlobal = { ...createDefaultGlobalGrade(), ...(parsed.globalGrade ?? {}) };
      const nextTonal = { ...createDefaultTonalParams(), ...(parsed.tonalParams ?? {}) };
      const nextPalette = { ...createDefaultPaletteConfig(), ...(parsed.paletteConfig ?? {}) };
      const prevK = get().paletteConfig.kCount;

      const presetRefMode =
        (parsed.referenceMode as string | undefined) === 'external'
          ? 'single-image'
          : parsed.referenceMode;

      set((s) => ({
        referenceMode: presetRefMode ?? s.referenceMode,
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
      get().showToast(t.presetLoaded(file.name), 'success');
    } catch (err) {
      get().showToast(t.presetError((err as Error).message), 'error');
    }
  },

  exportCubeLutById: async (id) => {
    const state = get();
    const t = getTranslations().toasts;
    const target = state.images.find((i) => i.id === id);
    if (!target) {
      state.showToast(t.selectImageFirst, 'error');
      return;
    }
    const ctx = buildBakeContext(state, target, false);
    const fullLut = bakeLut3D(ctx);
    const baseName = target.name.replace(/\.[^.]+$/, '');
    const cubeName = `${baseName}_chromagrid.cube`;
    const cubeContent = serializeCubeLut(fullLut, `ChromaGrid - ${baseName}`);
    await getHostBridge().saveText(cubeName, cubeContent);
    state.showToast(t.cubeExported(cubeName), 'success');
  },

  exportSelectedCubeLut: async () => {
    const state = get();
    const target =
      state.images.find((i) => i.id === state.selectedImageId) ?? state.images[0];
    if (!target) {
      state.showToast(getTranslations().toasts.selectImageFirst, 'error');
      return;
    }
    await state.exportCubeLutById(target.id);
  },

  resetImageAdjustments: (id) => {
    const state = get();
    const target = state.images.find((i) => i.id === id);
    if (!target) return;
    get().commitHistory();
    const freshStage1 = createDefaultStage1();
    const freshAnalysis = analyzeImageProxy(
      target.proxyPixels,
      freshStage1,
      state.paletteConfig.kCount
    );
    set((s) => ({
      images: s.images.map((img) =>
        img.id === id
          ? {
              ...img,
              stage1: freshStage1,
              matchStrengthOverride: null,
              paletteOverrides: null,
              analysis: freshAnalysis,
              revision: img.revision + 1,
            }
          : img
      ),
    }));
    rebakeAllImageLutsImmediate(get, set);
    get().showToast(getTranslations().toasts.cardReset(target.name), 'info');
  },

  exportSingleImageById: async (id) => {
    const state = get();
    const t = getTranslations().toasts;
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
      get().showToast(t.singleExported(res.fileName, res.width, res.height), 'success');
    } catch (err) {
      set((s) => ({
        exportProgress: {
          ...s.exportProgress,
          active: false,
          phase: 'error',
          error: (err as Error).message,
        },
      }));
      get().showToast(t.exportFailed((err as Error).message), 'error');
    }
  },

  runBatchExport: async (options) => {
    const state = get();
    const t = getTranslations().toasts;
    if (state.exportProgress.active) return;
    const targets = state.images.filter((i) => i.includedInMatch);
    if (targets.length === 0) {
      state.showToast(t.noIncludedImages, 'error');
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
        get().showToast(t.exportCancelled, 'info');
        return;
      }
      if (result.destination === 'directory') {
        get().showToast(
          t.batchExportedDir(
            result.exportedCount,
            result.directoryName ?? 'Folder',
            result.usedNativeEngine
          ),
          'success'
        );
      } else {
        get().showToast(
          t.batchExportedZip(result.exportedCount, result.zipFileName ?? 'ZIP'),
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
      get().showToast(t.batchExportFailed((err as Error).message), 'error');
    }
  },
}));
