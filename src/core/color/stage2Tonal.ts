import type {
  AutoPreNormalizeStats,
  Stage1Params,
  TonalMatchParams,
  TonalStats,
  Vec2,
  Vec3,
} from '../../types/color';
import { SRGB_U8_TO_LINEAR, clamp, clamp01, smoothstep } from './oklab';
import { createMonotoneCurve } from './pchip';
import { applyPreparedStage1, prepareStage1 } from './stage1';

const ALPHA_THRESHOLD = 12; // Skip pixels with alpha <= 12 (alpha <= ~0.05)
const LUMA_HIST_BINS = 1024;
const CHROMA_HIST_BINS = 1200;
const CHROMA_HIST_MAX = 0.6;
const UI_HIST_BINS = 16;

function createEmptyTonalStats(): TonalStats {
  return {
    l02: 0,
    l50: 0.5,
    l98: 1,
    shadowMean: [0, 0],
    midtoneMean: [0, 0],
    highlightMean: [0, 0],
    c90: 0,
    isGrayscale: true,
    meanAB: [0, 0],
    covAB: [0, 0, 0],
    lumaHistogram: new Array<number>(UI_HIST_BINS).fill(0),
    validCount: 0,
  };
}

function histQuantile(hist: Uint32Array, total: number, q: number, maxVal: number): number {
  const target = q * total;
  let acc = 0;
  const last = hist.length - 1;
  for (let i = 0; i <= last; i++) {
    acc += hist[i];
    if (acc >= target) {
      return (i / last) * maxVal;
    }
  }
  return maxVal;
}

/**
 * Computes Stage 2A tonal & chroma distribution statistics from proxy RGBA pixels.
 * Strictly skips transparent pixels (alpha <= 12) and processes every valid pixel
 * through Stage 1 before accumulating statistics.
 */
export function computeTonalStats(
  pixels: Uint8ClampedArray,
  stage1: Stage1Params,
  autoStats: AutoPreNormalizeStats | null,
): TonalStats {
  const prep1 = prepareStage1(stage1, autoStats);
  const lumaHist = new Uint32Array(LUMA_HIST_BINS);
  const chromaHist = new Uint32Array(CHROMA_HIST_BINS);
  const uiHist = new Uint32Array(UI_HIST_BINS);

  let validCount = 0;
  let midRangeCount = 0;

  let sumWS = 0;
  let sumSa = 0;
  let sumSb = 0;

  let sumWM = 0;
  let sumMa = 0;
  let sumMb = 0;

  let sumWH = 0;
  let sumHa = 0;
  let sumHb = 0;

  let sumA = 0;
  let sumB = 0;
  let sumAA = 0;
  let sumAB = 0;
  let sumBB = 0;

  const lab: Vec3 = [0, 0, 0];

  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] <= ALPHA_THRESHOLD) continue;

    const rLin = SRGB_U8_TO_LINEAR[pixels[i]];
    const gLin = SRGB_U8_TO_LINEAR[pixels[i + 1]];
    const bLin = SRGB_U8_TO_LINEAR[pixels[i + 2]];

    applyPreparedStage1(rLin, gLin, bLin, prep1, lab);
    const L = clamp01(lab[0]);
    const a = lab[1];
    const b = lab[2];

    const lBin = Math.min(
      LUMA_HIST_BINS - 1,
      Math.max(0, Math.floor(L * (LUMA_HIST_BINS - 1) + 0.5)),
    );
    lumaHist[lBin]++;

    const uBin = Math.min(UI_HIST_BINS - 1, Math.floor(L * UI_HIST_BINS));
    uiHist[uBin]++;

    const C = Math.hypot(a, b);
    const cNorm = clamp01(C / CHROMA_HIST_MAX);
    const cBin = Math.min(
      CHROMA_HIST_BINS - 1,
      Math.max(0, Math.floor(cNorm * (CHROMA_HIST_BINS - 1) + 0.5)),
    );
    chromaHist[cBin]++;

    validCount++;

    // Exclude dead black & blown white from three-zone chroma & covariance statistics
    if (L >= 0.03 && L <= 0.97) {
      const wS = smoothstep(0.55, 0.05, L);
      const wH = smoothstep(0.45, 0.95, L);
      const wM = 1 - wS - wH;

      sumWS += wS;
      sumSa += wS * a;
      sumSb += wS * b;

      sumWM += wM;
      sumMa += wM * a;
      sumMb += wM * b;

      sumWH += wH;
      sumHa += wH * a;
      sumHb += wH * b;

      sumA += a;
      sumB += b;
      sumAA += a * a;
      sumAB += a * b;
      sumBB += b * b;
      midRangeCount++;
    }
  }

  if (validCount === 0) {
    return createEmptyTonalStats();
  }

  const l02 = histQuantile(lumaHist, validCount, 0.02, 1);
  const l50 = histQuantile(lumaHist, validCount, 0.5, 1);
  const l98 = histQuantile(lumaHist, validCount, 0.98, 1);
  const c90 = histQuantile(chromaHist, validCount, 0.9, CHROMA_HIST_MAX);

  const shadowMean: Vec2 = sumWS > 1e-6 ? [sumSa / sumWS, sumSb / sumWS] : [0, 0];
  const midtoneMean: Vec2 = sumWM > 1e-6 ? [sumMa / sumWM, sumMb / sumWM] : [0, 0];
  const highlightMean: Vec2 = sumWH > 1e-6 ? [sumHa / sumWH, sumHb / sumWH] : [0, 0];

  let meanA = 0;
  let meanB = 0;
  let cxx = 0;
  let cxy = 0;
  let cyy = 0;

  if (midRangeCount > 0) {
    meanA = sumA / midRangeCount;
    meanB = sumB / midRangeCount;
    cxx = Math.max(0, sumAA / midRangeCount - meanA * meanA);
    cyy = Math.max(0, sumBB / midRangeCount - meanB * meanB);
    const rawCxy = sumAB / midRangeCount - meanA * meanB;
    const maxOff = Math.sqrt(cxx * cyy);
    cxy = clamp(rawCxy, -maxOff, maxOff);
  }

  const lumaHistogram = new Array<number>(UI_HIST_BINS);
  for (let i = 0; i < UI_HIST_BINS; i++) {
    lumaHistogram[i] = uiHist[i] / validCount;
  }

  return {
    l02,
    l50,
    l98,
    shadowMean,
    midtoneMean,
    highlightMean,
    c90,
    isGrayscale: c90 < 0.01,
    meanAB: [meanA, meanB],
    covAB: [cxx, cxy, cyy],
    lumaHistogram,
    validCount,
  };
}

function median(values: number[]): number {
  const n = values.length;
  if (n === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = n >> 1;
  return n % 2 === 1 ? sorted[mid] : 0.5 * (sorted[mid - 1] + sorted[mid]);
}

/**
 * Computes virtual Collective Consensus reference stats as the component-wise median
 * across all included images (with averaged 16-bin lumaHistogram).
 */
export function computeConsensusTonalStats(statsList: TonalStats[]): TonalStats {
  const valid = statsList.filter((s) => s.validCount > 0);
  if (valid.length === 0) {
    return createEmptyTonalStats();
  }
  if (valid.length === 1) {
    const s = valid[0];
    return {
      l02: s.l02,
      l50: s.l50,
      l98: s.l98,
      shadowMean: [s.shadowMean[0], s.shadowMean[1]],
      midtoneMean: [s.midtoneMean[0], s.midtoneMean[1]],
      highlightMean: [s.highlightMean[0], s.highlightMean[1]],
      c90: s.c90,
      isGrayscale: s.isGrayscale,
      meanAB: [s.meanAB[0], s.meanAB[1]],
      covAB: [s.covAB[0], s.covAB[1], s.covAB[2]],
      lumaHistogram: [...s.lumaHistogram],
      validCount: s.validCount,
    };
  }

  let l02 = median(valid.map((s) => s.l02));
  let l50 = median(valid.map((s) => s.l50));
  let l98 = median(valid.map((s) => s.l98));
  if (l50 < l02) l50 = l02;
  if (l98 < l50) l98 = l50;

  const shadowMean: Vec2 = [
    median(valid.map((s) => s.shadowMean[0])),
    median(valid.map((s) => s.shadowMean[1])),
  ];
  const midtoneMean: Vec2 = [
    median(valid.map((s) => s.midtoneMean[0])),
    median(valid.map((s) => s.midtoneMean[1])),
  ];
  const highlightMean: Vec2 = [
    median(valid.map((s) => s.highlightMean[0])),
    median(valid.map((s) => s.highlightMean[1])),
  ];

  const c90 = Math.max(0, median(valid.map((s) => s.c90)));
  const meanAB: Vec2 = [
    median(valid.map((s) => s.meanAB[0])),
    median(valid.map((s) => s.meanAB[1])),
  ];

  const cxx = Math.max(0, median(valid.map((s) => s.covAB[0])));
  const cyy = Math.max(0, median(valid.map((s) => s.covAB[2])));
  const maxOff = Math.sqrt(cxx * cyy);
  const cxy = clamp(median(valid.map((s) => s.covAB[1])), -maxOff, maxOff);

  const lumaHistogram = new Array<number>(UI_HIST_BINS).fill(0);
  for (const s of valid) {
    for (let i = 0; i < UI_HIST_BINS; i++) {
      lumaHistogram[i] += (s.lumaHistogram[i] ?? 0) / valid.length;
    }
  }

  const totalCount = valid.reduce((acc, s) => acc + s.validCount, 0);

  return {
    l02,
    l50,
    l98,
    shadowMean,
    midtoneMean,
    highlightMean,
    c90,
    isGrayscale: c90 < 0.01,
    meanAB,
    covAB: [cxx, cxy, cyy],
    lumaHistogram,
    validCount: Math.round(totalCount / valid.length),
  };
}

/** Closed-form symmetric 2x2 SPD matrix square root: [p, q, r] -> [[p,q],[q,r]]^(1/2). */
function sqrtSym2x2(p: number, q: number, r: number): [number, number, number] {
  const det = Math.max(1e-12, p * r - q * q);
  const s = Math.sqrt(det);
  const t = Math.sqrt(Math.max(1e-12, p + r + 2 * s));
  const invT = 1 / t;
  return [(p + s) * invT, q * invT, (r + s) * invT];
}

/** Symmetric 2x2 matrix inverse: [p, q, r] -> [[p,q],[q,r]]^(-1). */
function invSym2x2(p: number, q: number, r: number): [number, number, number] {
  const det = Math.max(1e-12, p * r - q * q);
  const invDet = 1 / det;
  return [r * invDet, -q * invDet, p * invDet];
}

/**
 * Computes the regularized 2D Monge-Kantorovich Linear (MKL) chroma transport matrix
 * T = S^(-1/2) (S^(1/2) R S^(1/2))^(1/2) S^(-1/2) with spectral clamping in [0.5, 1.8].
 * Returns symmetric [m00, m01, m11].
 */
function computeSoftMklMatrix2D(
  srcCov: [number, number, number],
  refCov: [number, number, number],
): [number, number, number] {
  const reg = 1.5e-4;
  const sp = Math.max(0, srcCov[0]) + reg;
  const sq = srcCov[1];
  const sr = Math.max(0, srcCov[2]) + reg;

  const rp = Math.max(0, refCov[0]) + reg;
  const rq = refCov[1];
  const rr = Math.max(0, refCov[2]) + reg;

  // S^(1/2) and S^(-1/2)
  const [a0, a1, a2] = sqrtSym2x2(sp, sq, sr);
  const [i0, i1, i2] = invSym2x2(a0, a1, a2);

  // Inner = S^(1/2) * R * S^(1/2) (symmetric)
  // First B = S^(1/2) * R
  const b00 = a0 * rp + a1 * rq;
  const b01 = a0 * rq + a1 * rr;
  const b10 = a1 * rp + a2 * rq;
  const b11 = a1 * rq + a2 * rr;

  // Inner = B * S^(1/2)
  const inP = b00 * a0 + b01 * a1;
  const inQ = 0.5 * (b00 * a1 + b01 * a2 + b10 * a0 + b11 * a1);
  const inR = b10 * a1 + b11 * a2;

  const [m0, m1, m2] = sqrtSym2x2(inP, inQ, inR);

  // T = S^(-1/2) * M * S^(-1/2)
  const c00 = i0 * m0 + i1 * m1;
  const c01 = i0 * m1 + i1 * m2;
  const c10 = i1 * m0 + i2 * m1;
  const c11 = i1 * m1 + i2 * m2;

  const t00 = c00 * i0 + c01 * i1;
  const t01 = 0.5 * (c00 * i1 + c01 * i2 + c10 * i0 + c11 * i1);
  const t11 = c10 * i1 + c11 * i2;

  // Spectral clamp eigenvalues of symmetric 2x2 T to [0.5, 1.8] to prevent blowups
  const tr = t00 + t11;
  const diff = t00 - t11;
  const disc = Math.hypot(diff, 2 * t01);
  const ev1 = clamp(0.5 * (tr + disc), 0.5, 1.8);
  const ev2 = clamp(0.5 * (tr - disc), 0.5, 1.8);

  const avg = 0.5 * (ev1 + ev2);
  if (disc <= 1e-10) {
    return [avg, 0, avg];
  }
  const half = 0.5 * (ev1 - ev2);
  const u = diff / disc;
  const v = (2 * t01) / disc;
  return [avg + half * u, half * v, avg - half * u];
}

/**
 * Builds a PCHIP luma alignment curve from source to reference tonal percentiles.
 * Returns null when contrast span is too narrow (< 0.01) to safely stretch.
 */
export function buildLumaAlignmentCurve(
  src: TonalStats,
  ref: TonalStats,
): ((x: number) => number) | null {
  if (src.l98 - src.l02 < 0.01 || ref.l98 - ref.l02 < 0.01) {
    return null;
  }

  const xs: number[] = [0];
  const ys: number[] = [0];

  const srcPts = [src.l02, src.l50, src.l98];
  const refPts = [ref.l02, ref.l50, ref.l98];

  for (let i = 0; i < 3; i++) {
    const sx = clamp(srcPts[i], 0, 1);
    const ry = clamp(refPts[i], 0, 1);
    if (sx - xs[xs.length - 1] > 1e-3 && 1 - sx > 1e-3) {
      xs.push(sx);
      ys.push(Math.max(ys[ys.length - 1], ry));
    }
  }

  xs.push(1);
  ys.push(1);

  return createMonotoneCurve(xs, ys, 0.65, 1.5);
}

/**
 * Creates a fast Stage 2A Tonal-Zone transform closure mapping OKLab (L, a, b) -> OKLab Vec3.
 */
export function createTonalTransform(
  src: TonalStats,
  ref: TonalStats,
  params: TonalMatchParams,
  strengthScale = 1,
): (L: number, a: number, b: number, out?: Vec3) => Vec3 {
  const scale = clamp(strengthScale, 0, 2);
  if (scale <= 1e-6 || src.validCount === 0 || ref.validCount === 0) {
    return (L, a, b, out) => {
      if (out) {
        out[0] = L;
        out[1] = a;
        out[2] = b;
        return out;
      }
      return [L, a, b];
    };
  }

  // 1. PCHIP luma alignment
  const lumaStrength = clamp(params.lumaStrength * scale, 0, 1);
  const lumaCurve = lumaStrength > 1e-6 ? buildLumaAlignmentCurve(src, ref) : null;

  // 2. Three-zone tint shift (with automatic grayscale protection)
  const rawS = clamp(params.shadowTintStrength * scale, 0, 1);
  const rawM = clamp(params.midtoneTintStrength * scale, 0, 1);
  const rawH = clamp(params.highlightTintStrength * scale, 0, 1);

  // When source is grayscale (c90 < 0.01), suppress default tint shifts so B&W images stay clean
  // unless the user explicitly drives the tint slider past 0.65.
  const effS = src.isGrayscale ? smoothstep(0.65, 1.0, rawS) * 0.5 : rawS;
  const effM = src.isGrayscale ? smoothstep(0.65, 1.0, rawM) * 0.5 : rawM;
  const effH = src.isGrayscale ? smoothstep(0.65, 1.0, rawH) * 0.5 : rawH;

  const dSa = (ref.shadowMean[0] - src.shadowMean[0]) * effS;
  const dSb = (ref.shadowMean[1] - src.shadowMean[1]) * effS;
  const dMa = (ref.midtoneMean[0] - src.midtoneMean[0]) * effM;
  const dMb = (ref.midtoneMean[1] - src.midtoneMean[1]) * effM;
  const dHa = (ref.highlightMean[0] - src.highlightMean[0]) * effH;
  const dHb = (ref.highlightMean[1] - src.highlightMean[1]) * effH;

  const hasTintShift =
    Math.abs(dSa) +
      Math.abs(dSb) +
      Math.abs(dMa) +
      Math.abs(dMb) +
      Math.abs(dHa) +
      Math.abs(dHb) >
    1e-7;

  // 3. Soft OKLab 2D MKL chroma alignment
  const huePull = clamp(params.huePullStrength * scale, 0, 1);
  const useMkl = huePull > 1e-6 && !src.isGrayscale && !ref.isGrayscale;
  let m00 = 1;
  let m01 = 0;
  let m11 = 1;
  if (useMkl) {
    const [t00, t01, t11] = computeSoftMklMatrix2D(src.covAB, ref.covAB);
    m00 = 1 + huePull * (t00 - 1);
    m01 = huePull * t01;
    m11 = 1 + huePull * (t11 - 1);
  }
  const srcMeanA = src.meanAB[0];
  const srcMeanB = src.meanAB[1];

  // 4. Chroma ceiling soft compression (ONLY when src.c90 > ref.c90)
  const ceilStrength = clamp(params.chromaCeilingStrength * scale, 0, 1);
  const useCeiling = ceilStrength > 1e-6 && src.c90 > ref.c90 + 1e-5;
  const knee = 0.6 * ref.c90;
  const eSrc = Math.max(src.c90 - knee, 1e-5);
  const eRef = Math.max(ref.c90 - knee, 0.002);
  // Closed-form Reinhard knee headroom so C_soft(src.c90) === ref.c90 with C1 continuity at knee
  const headroom = eSrc > eRef ? (eRef * eSrc) / (eSrc - eRef) : 1e6;

  return function tonalTransform(L: number, a: number, b: number, out?: Vec3): Vec3 {
    const res: Vec3 = out ?? [0, 0, 0];

    let outL = L;
    if (lumaCurve !== null) {
      const clampedL = clamp01(L);
      const mapped = lumaCurve(clampedL);
      // Preserve headroom if L > 1
      const deltaL = mapped - clampedL;
      outL = L + lumaStrength * deltaL;
    }

    let outA = a;
    let outB = b;

    const rolloff =
      hasTintShift || useMkl
        ? smoothstep(0.0, 0.06, outL) * smoothstep(1.0, 0.94, outL)
        : 0;

    if (useMkl && rolloff > 0) {
      const ca = outA - srcMeanA;
      const cb = outB - srcMeanB;
      const rotA = srcMeanA + m00 * ca + m01 * cb;
      const rotB = srcMeanB + m01 * ca + m11 * cb;
      outA += rolloff * (rotA - outA);
      outB += rolloff * (rotB - outB);
    }

    if (hasTintShift && rolloff > 0) {
      const wS = smoothstep(0.55, 0.05, outL);
      const wH = smoothstep(0.45, 0.95, outL);
      const wM = 1 - wS - wH;
      outA += rolloff * (wS * dSa + wM * dMa + wH * dHa);
      outB += rolloff * (wS * dSb + wM * dMb + wH * dHb);
    }

    if (useCeiling) {
      const C = Math.hypot(outA, outB);
      if (C > knee) {
        const excess = C - knee;
        const cSoft = knee + (excess * headroom) / (excess + headroom);
        const cFinal = C + ceilStrength * (cSoft - C);
        const factor = cFinal / C;
        outA *= factor;
        outB *= factor;
      }
    }

    res[0] = outL;
    res[1] = outA;
    res[2] = outB;
    return res;
  };
}
