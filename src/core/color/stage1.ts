import type { AutoPreNormalizeStats, Stage1Params, Vec3 } from '../../types/color';
import {
  SRGB_U8_TO_LINEAR,
  clamp,
  clamp01,
  lmsToOklab,
} from './oklab';

const ALPHA_THRESHOLD = 12; // Skip pixels with alpha <= 12 (alpha <= ~0.05)
const HIST_BINS = 1024;

/**
 * Computes pre-Stage1 statistics from raw RGBA proxy pixels for one-click Auto Pre-Normalize.
 * Strictly skips transparent pixels (alpha <= 12).
 */
export function computeAutoPreNormalizeStats(
  pixels: Uint8ClampedArray,
): AutoPreNormalizeStats {
  const hist = new Uint32Array(HIST_BINS);
  let validCount = 0;
  let sumL = 0;
  let sumM = 0;
  let sumS = 0;

  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] <= ALPHA_THRESHOLD) continue;

    const r = SRGB_U8_TO_LINEAR[pixels[i]];
    const g = SRGB_U8_TO_LINEAR[pixels[i + 1]];
    const b = SRGB_U8_TO_LINEAR[pixels[i + 2]];

    const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
    const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
    const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;

    sumL += l;
    sumM += m;
    sumS += s;

    const L =
      0.2104542553 * Math.cbrt(l) +
      0.7936177850 * Math.cbrt(m) -
      0.0040720468 * Math.cbrt(s);

    const bin = Math.min(HIST_BINS - 1, Math.max(0, Math.floor(clamp01(L) * (HIST_BINS - 1) + 0.5)));
    hist[bin]++;
    validCount++;
  }

  if (validCount === 0) {
    return {
      lmsGain: [1, 1, 1],
      l01: 0,
      l99: 1,
      validCount: 0,
    };
  }

  // Mild Gray-World in Linear LMS: 50% geometric damping toward neutral, clamped to [0.75, 1.35]
  const meanL = sumL / validCount;
  const meanM = sumM / validCount;
  const meanS = sumS / validCount;
  const avg = (meanL + meanM + meanS) / 3;

  let gL = 1;
  let gM = 1;
  let gS = 1;
  if (avg > 1e-4) {
    const rawL = avg / Math.max(meanL, 1e-4);
    const rawM = avg / Math.max(meanM, 1e-4);
    const rawS = avg / Math.max(meanS, 1e-4);

    // 50% damping toward 1.0 (geometric root)
    gL = clamp(Math.sqrt(rawL), 0.75, 1.35);
    gM = clamp(Math.sqrt(rawM), 0.75, 1.35);
    gS = clamp(Math.sqrt(rawS), 0.75, 1.35);

    // Normalize overall lightness response so Gray-World doesn't shift mid-gray brightness
    const lumaNorm =
      0.2104542553 * Math.cbrt(gL) +
      0.7936177850 * Math.cbrt(gM) -
      0.0040720468 * Math.cbrt(gS);
    if (lumaNorm > 1e-4) {
      const invNorm3 = 1 / (lumaNorm * lumaNorm * lumaNorm);
      gL = clamp(gL * invNorm3, 0.75, 1.35);
      gM = clamp(gM * invNorm3, 0.75, 1.35);
      gS = clamp(gS * invNorm3, 0.75, 1.35);
    }
  }

  const l01 = histogramPercentile(hist, validCount, 0.01);
  const l99 = histogramPercentile(hist, validCount, 0.99);

  return {
    lmsGain: [gL, gM, gS],
    l01,
    l99,
    validCount,
  };
}

function histogramPercentile(
  hist: Uint32Array,
  total: number,
  q: number,
): number {
  const target = q * total;
  let acc = 0;
  for (let i = 0; i < hist.length; i++) {
    acc += hist[i];
    if (acc >= target) {
      return i / (hist.length - 1);
    }
  }
  return 1;
}

/** Precomputed Stage 1 constants for fast per-pixel / LUT-node execution. */
export interface PreparedStage1 {
  isIdentity: boolean;
  expScale: number;
  wbL: number;
  wbM: number;
  wbS: number;
  useAutoLuma: boolean;
  autoMidSrc: number;
  autoMidDst: number;
  autoScale: number;
  blacks: number;
  whites: number;
}

/** Precomputes Stage 1 gains & contrast parameters outside hot loops. */
export function prepareStage1(
  params: Stage1Params,
  autoStats?: AutoPreNormalizeStats | null,
): PreparedStage1 {
  const useAuto = Boolean(params.autoPreNormalize && autoStats && autoStats.validCount > 0);
  const isIdentity =
    !useAuto &&
    params.exposure === 0 &&
    params.blacks === 0 &&
    params.whites === 0 &&
    params.temp === 0 &&
    params.tint === 0;

  if (isIdentity) {
    return {
      isIdentity: true,
      expScale: 1,
      wbL: 1,
      wbM: 1,
      wbS: 1,
      useAutoLuma: false,
      autoMidSrc: 0.5,
      autoMidDst: 0.5,
      autoScale: 1,
      blacks: 0,
      whites: 0,
    };
  }

  const expScale = params.exposure === 0 ? 1 : Math.pow(2, clamp(params.exposure, -4, 4));
  const temp = clamp(params.temp, -1, 1);
  const tint = clamp(params.tint, -1, 1);

  // Von Kries Linear LMS white balance gains
  let wbL = Math.pow(2, 0.22 * temp + 0.1 * tint);
  let wbM = Math.pow(2, -0.18 * tint);
  let wbS = Math.pow(2, -0.3 * temp + 0.1 * tint);

  // Preserve neutral-gray OKLab L under manual WB shift
  const lumaScale =
    0.2104542553 * Math.cbrt(wbL) +
    0.7936177850 * Math.cbrt(wbM) -
    0.0040720468 * Math.cbrt(wbS);
  if (lumaScale > 1e-4) {
    const inv3 = 1 / (lumaScale * lumaScale * lumaScale);
    wbL *= inv3;
    wbM *= inv3;
    wbS *= inv3;
  }

  let useAutoLuma = false;
  let autoMidSrc = 0.5;
  let autoMidDst = 0.5;
  let autoScale = 1;

  if (useAuto && autoStats) {
    wbL *= autoStats.lmsGain[0];
    wbM *= autoStats.lmsGain[1];
    wbS *= autoStats.lmsGain[2];

    const span = autoStats.l99 - autoStats.l01;
    if (span >= 0.02) {
      const targetLow = autoStats.l01 + 0.5 * (0.03 - autoStats.l01);
      const targetHigh = autoStats.l99 + 0.5 * (0.97 - autoStats.l99);
      autoScale = clamp((targetHigh - targetLow) / span, 0.8, 1.35);
      autoMidSrc = 0.5 * (autoStats.l01 + autoStats.l99);
      autoMidDst = 0.5 * (targetLow + targetHigh);
      useAutoLuma = true;
    }
  }

  return {
    isIdentity: false,
    expScale,
    wbL,
    wbM,
    wbS,
    useAutoLuma,
    autoMidSrc,
    autoMidDst,
    autoScale,
    blacks: clamp(params.blacks, -0.5, 0.5),
    whites: clamp(params.whites, -0.5, 0.5),
  };
}

/** Hot-path Stage 1 evaluation using precomputed PreparedStage1 state. */
export function applyPreparedStage1(
  rLin: number,
  gLin: number,
  bLin: number,
  prep: PreparedStage1,
  out?: Vec3,
): Vec3 {
  const r = rLin * prep.expScale;
  const g = gLin * prep.expScale;
  const b = bLin * prep.expScale;

  // Linear sRGB -> Linear LMS with Von Kries diagonal scaling
  const l = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) * prep.wbL;
  const m = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) * prep.wbM;
  const s = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b) * prep.wbS;

  const lab = lmsToOklab(l, m, s, out);
  let L = lab[0];

  if (prep.useAutoLuma) {
    L = prep.autoMidDst + (L - prep.autoMidSrc) * prep.autoScale;
  }

  if (prep.blacks !== 0 || prep.whites !== 0) {
    const t = clamp01(L);
    const invT = 1 - t;
    // Monotone smooth endpoint remapping (derivative >= 0.4 across [-0.5, 0.5])
    L += 0.3 * prep.blacks * invT * invT + 0.3 * prep.whites * t * t;
  }

  lab[0] = L < 0 ? 0 : L;
  return lab;
}

/**
 * Applies Stage 1 (Exposure in Linear RGB, Von Kries WB in Linear LMS,
 * optional Auto Pre-Normalize, and smooth OKLab blacks/whites remapping).
 * Returns OKLab [L, a, b].
 */
export function applyStage1(
  rLin: number,
  gLin: number,
  bLin: number,
  params: Stage1Params,
  autoStats?: AutoPreNormalizeStats | null,
  out?: Vec3,
): Vec3 {
  const prep = prepareStage1(params, autoStats);
  return applyPreparedStage1(rLin, gLin, bLin, prep, out);
}
