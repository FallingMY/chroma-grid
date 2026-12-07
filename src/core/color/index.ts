import type { ImageAnalysis, Stage1Params } from '../../types/color';
import { computeAutoPreNormalizeStats } from './stage1';
import { extractWeightedPalette } from './stage2Palette';
import { computeTonalStats } from './stage2Tonal';

export * from './oklab';
export * from './pchip';
export * from './stage1';
export * from './stage2Tonal';
export * from './stage2Palette';
export * from './stage3Global';
export * from './lut3d';

/**
 * Runs complete proxy image analysis:
 * 1. Pre-Stage1 Auto Pre-Normalize stats
 * 2. Post-Stage1 Stage 2A tonal/chroma stats
 * 3. Post-Stage1 Stage 2B area-weighted K-Means++ palette
 */
export function analyzeImageProxy(
  pixels: Uint8ClampedArray,
  stage1: Stage1Params,
  kCount: number,
): ImageAnalysis {
  const stage1Auto = computeAutoPreNormalizeStats(pixels);
  const tonal = computeTonalStats(pixels, stage1, stage1Auto);
  const palette = extractWeightedPalette(pixels, stage1, stage1Auto, kCount);
  return {
    stage1Auto,
    tonal,
    palette,
    paletteK: kCount,
  };
}
