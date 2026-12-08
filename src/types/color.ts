export type Vec3 = [number, number, number];
export type Vec2 = [number, number];

export type MatchMode = 'tonal' | 'palette';
export type ReferenceMode = 'single-image' | 'external' | 'consensus';

export interface Stage1Params {
  autoPreNormalize: boolean;
  exposure: number; // -2.0 ~ 2.0 EV
  blacks: number;   // -0.5 ~ 0.5
  whites: number;   // -0.5 ~ 0.5
  temp: number;     // -1.0 ~ 1.0 (LMS warm/cool)
  tint: number;     // -1.0 ~ 1.0 (LMS green/magenta)
}

export interface TonalMatchParams {
  lumaStrength: number;          // 0 ~ 1, default 0.5
  shadowTintStrength: number;    // 0 ~ 1, default 0.6
  midtoneTintStrength: number;   // 0 ~ 1, default 0.4
  highlightTintStrength: number; // 0 ~ 1, default 0.6
  chromaCeilingStrength: number; // 0 ~ 1, default 0.7
  huePullStrength: number;       // 0 ~ 1, default 0.0 (Soft OKLab MKL chroma alignment)
}

export interface SwatchCluster {
  lab: Vec3;
  srgbHex: string;
  weight: number; // normalized 0..1 visual proportion
}

export interface SwatchMapping {
  id: string;
  sourceLab: Vec3;
  targetLab: Vec3;
  refSwatchIndex: number | null; // null = custom color or pinned
  pinned: boolean;               // true => targetLab locked to sourceLab
  enabled: boolean;              // false => excluded from TPS solve
}

export interface PaletteConfig {
  kCount: number;               // 3 ~ 8, default 5
  preLumaStrength: number;      // 0 ~ 1, default 0.5
  smoothnessLambda: number;     // 0.005 ~ 0.5, default 0.05
  preserveNeutralAxis: boolean; // default true
  chromaOnly: boolean;          // default false
  strength: number;             // 0 ~ 1, default 0.8
}

export interface PaletteMatchParams extends PaletteConfig {
  mappings: SwatchMapping[];
}

export interface GlobalGradeParams {
  temp: number;                  // -1.0 ~ 1.0
  tint: number;                  // -1.0 ~ 1.0
  contrast: number;              // -1.0 ~ 1.0
  saturation: number;            // -1.0 ~ 1.0
  matteFade: number;             // 0 ~ 0.15
  splitShadowHue: number;        // 0 ~ 360
  splitShadowStrength: number;   // 0 ~ 0.3
  splitHighlightHue: number;     // 0 ~ 360
  splitHighlightStrength: number;// 0 ~ 0.3
}

/** Computed from raw proxy pixels (pre-Stage1) for Auto Pre-Normalize */
export interface AutoPreNormalizeStats {
  lmsGain: Vec3;
  l01: number;
  l99: number;
  validCount: number;
}

/** Computed from Stage-1-processed proxy pixels */
export interface TonalStats {
  l02: number;
  l50: number;
  l98: number;
  shadowMean: Vec2;
  midtoneMean: Vec2;
  highlightMean: Vec2;
  c90: number;
  isGrayscale: boolean;
  meanAB: Vec2;
  /** Symmetric 2x2 covariance [cxx, cxy, cyy] in OKLab (a,b) plane */
  covAB: [number, number, number];
  /** 16-bin normalized lightness histogram for compact UI diagnostics */
  lumaHistogram: number[];
  validCount: number;
}

export interface ImageAnalysis {
  stage1Auto: AutoPreNormalizeStats;
  tonal: TonalStats;
  palette: SwatchCluster[];
  paletteK: number;
}

/**
 * Standard 3D LUT container in R-fastest layout:
 * index(r, g, b) = ((b * size + g) * size + r) * 3
 * All values are sRGB Float32 in [0, 1].
 */
export interface Lut3D {
  size: number;
  data: Float32Array;
}

export interface PipelineBakeContext {
  stage1: Stage1Params;
  stage1AutoStats?: AutoPreNormalizeStats | null;
  matchMode: MatchMode;
  isReference: boolean;
  referenceMode: ReferenceMode;
  sourceTonal: TonalStats | null;
  targetTonal: TonalStats | null;
  tonalParams: TonalMatchParams;
  paletteParams: PaletteMatchParams | null;
  matchStrengthOverride: number | null;
  globalGrade: GlobalGradeParams;
  /**
   * When true, bakes only Stage 1 + Stage 2 (+ Stage 4 safe clamp for storage)
   * leaving Stage 3 + final Stage 4 for the live shared GPU shader.
   * When false (default), bakes the complete Stage 1 -> 2 -> 3 -> 4 pipeline
   * for exact原分辨率 export and .cube LUT export.
   */
  omitGlobalGrade?: boolean;
}

export const LUT_SIZE = 33;

export const createDefaultStage1 = (): Stage1Params => ({
  autoPreNormalize: false,
  exposure: 0,
  blacks: 0,
  whites: 0,
  temp: 0,
  tint: 0,
});

export const createDefaultTonalParams = (): TonalMatchParams => ({
  lumaStrength: 0.55,
  shadowTintStrength: 0.6,
  midtoneTintStrength: 0.4,
  highlightTintStrength: 0.6,
  chromaCeilingStrength: 0.7,
  huePullStrength: 0,
});

export const createDefaultPaletteConfig = (): PaletteConfig => ({
  kCount: 5,
  preLumaStrength: 0.5,
  smoothnessLambda: 0.05,
  preserveNeutralAxis: true,
  chromaOnly: false,
  strength: 0.8,
});

export const createDefaultGlobalGrade = (): GlobalGradeParams => ({
  temp: 0,
  tint: 0,
  contrast: 0,
  saturation: 0,
  matteFade: 0,
  splitShadowHue: 220,
  splitShadowStrength: 0,
  splitHighlightHue: 45,
  splitHighlightStrength: 0,
});
