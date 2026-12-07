import {
  LUT_SIZE,
  type GlobalGradeParams,
  type Lut3D,
  type PipelineBakeContext,
  type Vec3,
} from '../../types/color';
import {
  clamp01,
  gamutSoftClipOklabToLinearSrgb,
  linearSrgbToOklab,
  linearToSrgb,
  srgbToLinear,
} from './oklab';
import { applyPreparedStage1, prepareStage1 } from './stage1';
import { createPaletteTpsTransform } from './stage2Palette';
import { createTonalTransform } from './stage2Tonal';
import { applyPreparedStage3Global, prepareGlobalGrade } from './stage3Global';

const LUT_TOTAL_NODES = LUT_SIZE * LUT_SIZE * LUT_SIZE;
const LUT_TOTAL_FLOATS = LUT_TOTAL_NODES * 3;
const INV_255 = 1 / 255;

/** Precomputed 33^3 identity sRGB grid in R-fastest layout. */
export const BASE_GRID_SRGB = new Float32Array(LUT_TOTAL_FLOATS);
/** Precomputed 33^3 Linear sRGB grid in R-fastest layout. */
export const BASE_GRID_LINEAR = new Float32Array(LUT_TOTAL_FLOATS);
/** Precomputed 33^3 OKLab grid in R-fastest layout. */
export const BASE_GRID_OKLAB = new Float32Array(LUT_TOTAL_FLOATS);

(() => {
  const invMax = 1 / (LUT_SIZE - 1);
  const labScratch: Vec3 = [0, 0, 0];
  let idx = 0;
  for (let b = 0; b < LUT_SIZE; b++) {
    const bs = b * invMax;
    const bl = srgbToLinear(bs);
    for (let g = 0; g < LUT_SIZE; g++) {
      const gs = g * invMax;
      const gl = srgbToLinear(gs);
      for (let r = 0; r < LUT_SIZE; r++) {
        const rs = r * invMax;
        const rl = srgbToLinear(rs);

        BASE_GRID_SRGB[idx] = rs;
        BASE_GRID_SRGB[idx + 1] = gs;
        BASE_GRID_SRGB[idx + 2] = bs;

        BASE_GRID_LINEAR[idx] = rl;
        BASE_GRID_LINEAR[idx + 1] = gl;
        BASE_GRID_LINEAR[idx + 2] = bl;

        linearSrgbToOklab(rl, gl, bl, labScratch);
        BASE_GRID_OKLAB[idx] = labScratch[0];
        BASE_GRID_OKLAB[idx + 1] = labScratch[1];
        BASE_GRID_OKLAB[idx + 2] = labScratch[2];

        idx += 3;
      }
    }
  }
})();

/**
 * Bakes the full or per-image color pipeline into a 33x33x33 R-fastest Float32 3D LUT.
 *
 * - Reference image in 'single-image' mode automatically skips Stage 2 (identity).
 * - When `ctx.omitGlobalGrade === true`, bakes Stage 1 + Stage 2 + Stage 4 safe sRGB encoding.
 * - When `ctx.omitGlobalGrade` is false/omitted, bakes Stage 1 -> Stage 2 -> Stage 3 -> Stage 4.
 */
export function bakeLut3D(ctx: PipelineBakeContext): Lut3D {
  const data = new Float32Array(LUT_TOTAL_FLOATS);

  const prep1 = prepareStage1(ctx.stage1, ctx.stage1AutoStats);

  // Reference image identity rule for single-image reference mode
  const skipStage2 = ctx.isReference && ctx.referenceMode === 'single-image';
  const strengthScale = ctx.matchStrengthOverride ?? 1;

  let stage2Fn: ((L: number, a: number, b: number, out?: Vec3) => Vec3) | null = null;
  if (!skipStage2 && strengthScale > 1e-6) {
    if (ctx.matchMode === 'tonal' && ctx.sourceTonal && ctx.targetTonal) {
      stage2Fn = createTonalTransform(
        ctx.sourceTonal,
        ctx.targetTonal,
        ctx.tonalParams,
        strengthScale,
      );
    } else if (ctx.matchMode === 'palette' && ctx.paletteParams) {
      stage2Fn = createPaletteTpsTransform(
        ctx.paletteParams,
        ctx.sourceTonal,
        ctx.targetTonal,
        strengthScale,
      );
    }
  }

  const prep3 = ctx.omitGlobalGrade ? null : prepareGlobalGrade(ctx.globalGrade);
  const hasStage3 = prep3 !== null && !prep3.isIdentity;

  // Ultra-fast identity bypass
  if (prep1.isIdentity && stage2Fn === null && !hasStage3) {
    data.set(BASE_GRID_SRGB);
    return { size: LUT_SIZE, data };
  }

  const lab: Vec3 = [0, 0, 0];
  const linRgb: Vec3 = [0, 0, 0];

  for (let idx = 0; idx < LUT_TOTAL_FLOATS; idx += 3) {
    // Stage 1
    if (prep1.isIdentity) {
      lab[0] = BASE_GRID_OKLAB[idx];
      lab[1] = BASE_GRID_OKLAB[idx + 1];
      lab[2] = BASE_GRID_OKLAB[idx + 2];
    } else {
      applyPreparedStage1(
        BASE_GRID_LINEAR[idx],
        BASE_GRID_LINEAR[idx + 1],
        BASE_GRID_LINEAR[idx + 2],
        prep1,
        lab,
      );
    }

    // Stage 2
    if (stage2Fn !== null) {
      stage2Fn(lab[0], lab[1], lab[2], lab);
    }

    // Stage 3
    if (hasStage3 && prep3 !== null) {
      applyPreparedStage3Global(lab[0], lab[1], lab[2], prep3, lab);
    }

    // Stage 4: Björn Ottosson hue-preserving gamut clip + sRGB encode
    gamutSoftClipOklabToLinearSrgb(lab[0], lab[1], lab[2], linRgb);
    data[idx] = clamp01(linearToSrgb(linRgb[0]));
    data[idx + 1] = clamp01(linearToSrgb(linRgb[1]));
    data[idx + 2] = clamp01(linearToSrgb(linRgb[2]));
  }

  return { size: LUT_SIZE, data };
}

/**
 * Bakes ONLY Stage 3 (Global Master Grade) + Stage 4 (Gamut Soft-Clip) into a shared 33^3 LUT.
 * Runs in < 0.8ms so dragging global sliders requires zero per-image LUT rebakes.
 */
export function bakeGlobalGradeLut3D(globalGrade: GlobalGradeParams): Lut3D {
  const data = new Float32Array(LUT_TOTAL_FLOATS);
  const prep3 = prepareGlobalGrade(globalGrade);

  if (prep3.isIdentity) {
    data.set(BASE_GRID_SRGB);
    return { size: LUT_SIZE, data };
  }

  const lab: Vec3 = [0, 0, 0];
  const linRgb: Vec3 = [0, 0, 0];

  for (let idx = 0; idx < LUT_TOTAL_FLOATS; idx += 3) {
    applyPreparedStage3Global(
      BASE_GRID_OKLAB[idx],
      BASE_GRID_OKLAB[idx + 1],
      BASE_GRID_OKLAB[idx + 2],
      prep3,
      lab,
    );
    gamutSoftClipOklabToLinearSrgb(lab[0], lab[1], lab[2], linRgb);
    data[idx] = clamp01(linearToSrgb(linRgb[0]));
    data[idx + 1] = clamp01(linearToSrgb(linRgb[1]));
    data[idx + 2] = clamp01(linearToSrgb(linRgb[2]));
  }

  return { size: LUT_SIZE, data };
}

/**
 * Exact Float32 trilinear interpolation of an R-fastest 3D LUT at sRGB coordinates (r, g, b) in [0, 1].
 */
export function sampleLut3D(
  lut: Lut3D,
  r: number,
  g: number,
  b: number,
  out: Vec3,
): void {
  const size = lut.size;
  const maxIdx = size - 1;
  const data = lut.data;

  const rf = clamp01(r) * maxIdx;
  const gf = clamp01(g) * maxIdx;
  const bf = clamp01(b) * maxIdx;

  const r0 = Math.floor(rf);
  const g0 = Math.floor(gf);
  const b0 = Math.floor(bf);

  const r1 = r0 < maxIdx ? r0 + 1 : maxIdx;
  const g1 = g0 < maxIdx ? g0 + 1 : maxIdx;
  const b1 = b0 < maxIdx ? b0 + 1 : maxIdx;

  const dr = rf - r0;
  const dg = gf - g0;
  const db = bf - b0;

  const strideG = size * 3;
  const strideB = size * strideG;

  const b0Off = b0 * strideB;
  const b1Off = b1 * strideB;
  const g0Off = g0 * strideG;
  const g1Off = g1 * strideG;
  const r0Off = r0 * 3;
  const r1Off = r1 * 3;

  const i000 = b0Off + g0Off + r0Off;
  const i100 = b0Off + g0Off + r1Off;
  const i010 = b0Off + g1Off + r0Off;
  const i110 = b0Off + g1Off + r1Off;
  const i001 = b1Off + g0Off + r0Off;
  const i101 = b1Off + g0Off + r1Off;
  const i011 = b1Off + g1Off + r0Off;
  const i111 = b1Off + g1Off + r1Off;

  // Interpolate R -> G -> B for each channel
  for (let ch = 0; ch < 3; ch++) {
    const c00 = data[i000 + ch] + dr * (data[i100 + ch] - data[i000 + ch]);
    const c10 = data[i010 + ch] + dr * (data[i110 + ch] - data[i010 + ch]);
    const c01 = data[i001 + ch] + dr * (data[i101 + ch] - data[i001 + ch]);
    const c11 = data[i011 + ch] + dr * (data[i111 + ch] - data[i011 + ch]);

    const c0 = c00 + dg * (c10 - c00);
    const c1 = c01 + dg * (c11 - c01);

    out[ch] = c0 + db * (c1 - c0);
  }
}

/**
 * Applies a 3D LUT to straight-alpha RGBA pixel buffer using CPU Float32 trilinear interpolation.
 * Preserves the alpha channel byte-for-byte untouched.
 */
export function applyLutToRgba(
  src: Uint8ClampedArray,
  dst: Uint8ClampedArray,
  lut: Lut3D,
): void {
  const len = Math.min(src.length, dst.length);
  const tmp: Vec3 = [0, 0, 0];

  for (let i = 0; i < len; i += 4) {
    sampleLut3D(lut, src[i] * INV_255, src[i + 1] * INV_255, src[i + 2] * INV_255, tmp);
    dst[i] = Math.round(clamp01(tmp[0]) * 255);
    dst[i + 1] = Math.round(clamp01(tmp[1]) * 255);
    dst[i + 2] = Math.round(clamp01(tmp[2]) * 255);
    dst[i + 3] = src[i + 3];
  }
}

/**
 * Serializes a 3D LUT into standard Adobe .cube format.
 * Strictly R-fastest order (b outer -> g middle -> r inner), 6 decimal places.
 */
export function serializeCubeLut(lut: Lut3D, title: string): string {
  const cleanTitle = title.replace(/[\r\n"]/g, ' ').trim() || 'ChromaGrid LUT';
  const size = lut.size;
  const data = lut.data;

  const lines: string[] = [
    `TITLE "${cleanTitle}"`,
    `LUT_3D_SIZE ${size}`,
    'DOMAIN_MIN 0.0 0.0 0.0',
    'DOMAIN_MAX 1.0 1.0 1.0',
  ];

  for (let b = 0; b < size; b++) {
    for (let g = 0; g < size; g++) {
      for (let r = 0; r < size; r++) {
        const idx = ((b * size + g) * size + r) * 3;
        const rVal = clamp01(data[idx]).toFixed(6);
        const gVal = clamp01(data[idx + 1]).toFixed(6);
        const bVal = clamp01(data[idx + 2]).toFixed(6);
        lines.push(`${rVal} ${gVal} ${bVal}`);
      }
    }
  }

  return lines.join('\n') + '\n';
}
