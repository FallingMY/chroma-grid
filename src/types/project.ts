import type {
  GlobalGradeParams,
  ImageAnalysis,
  MatchMode,
  PaletteConfig,
  ReferenceMode,
  Stage1Params,
  SwatchMapping,
  TonalMatchParams,
} from './color';

export type LayoutMode = 'masonry' | 'uniform' | 'justified';
export type ExportFormat = 'auto' | 'png' | 'jpeg' | 'webp';
export type ExportDestination = 'directory' | 'zip';

export interface ExportOptions {
  format: ExportFormat;
  quality: number; // 0.6 ~ 1.0 (for jpeg/webp)
  suffix: string;  // e.g. "_synced"
  destination: ExportDestination;
}

export interface ExportProgress {
  active: boolean;
  current: number;
  total: number;
  currentName: string;
  phase: 'decoding' | 'grading' | 'encoding' | 'writing' | 'done' | 'error';
  error?: string;
}

export interface ImageItem {
  id: string;
  name: string;
  file: File;
  /** Real local filesystem path when imported inside MyGo desktop runtime (enables native Go multi-core export) */
  sourcePath?: string;
  naturalWidth: number;
  naturalHeight: number;
  hasAlpha: boolean;
  proxyBitmap: ImageBitmap;
  /** Straight-alpha RGBA Uint8ClampedArray of the proxy (<= 1024px) for fast Stage 1/2 analysis */
  proxyPixels: Uint8ClampedArray;
  proxyWidth: number;
  proxyHeight: number;
  includedInMatch: boolean;
  stage1: Stage1Params;
  matchStrengthOverride: number | null;
  paletteOverrides: SwatchMapping[] | null;
  analysis: ImageAnalysis | null;
  /** Monotonic counter bumped whenever Stage 1 / analysis changes */
  revision: number;
}

/** Dedicated style reference image that never occupies the poster grid or batch exports */
export interface ExternalReferenceItem {
  id: string;
  name: string;
  naturalWidth: number;
  naturalHeight: number;
  hasAlpha: boolean;
  proxyBitmap: ImageBitmap;
  proxyPixels: Uint8ClampedArray;
  proxyWidth: number;
  proxyHeight: number;
  analysis: ImageAnalysis;
}

export interface CanvasSettings {
  bgColor: string;
  layoutMode: LayoutMode;
  gridColumns: number;
  gapPx: number;
  showOriginalHold: boolean;
  showAlphaChecker: boolean;
}

export interface ProjectPreset {
  version: 1;
  name: string;
  createdAt: string;
  referenceMode: ReferenceMode;
  matchMode: MatchMode;
  tonalParams: TonalMatchParams;
  paletteConfig: PaletteConfig;
  globalGrade: GlobalGradeParams;
  canvasBgColor?: string;
}
