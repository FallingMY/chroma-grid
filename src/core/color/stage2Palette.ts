import type {
  AutoPreNormalizeStats,
  PaletteMatchParams,
  Stage1Params,
  SwatchCluster,
  SwatchMapping,
  TonalStats,
  Vec3,
} from '../../types/color';
import {
  SRGB_U8_TO_LINEAR,
  clamp,
  clamp01,
  oklabToHex,
} from './oklab';
import { applyPreparedStage1, prepareStage1 } from './stage1';
import { buildLumaAlignmentCurve } from './stage2Tonal';

const ALPHA_THRESHOLD = 12;
const GRID_DIM = 32;
const GRID_TOTAL = GRID_DIM * GRID_DIM * GRID_DIM;
const AB_RANGE = 0.4;
const MERGE_DISTANCE = 0.04;
const TWO_PI = Math.PI * 2;

interface QuantBin {
  idx: number;
  L: number;
  a: number;
  b: number;
  count: number;
  weight: number;
}

interface RawCluster {
  L: number;
  a: number;
  b: number;
  powerWeight: number;
  pixelCount: number;
}

/**
 * Extracts a deterministic area-balanced OKLab palette using a 32x32x32 color grid,
 * power-law frequency damping (w = count^0.35), deterministic farthest-weighted K-Means++,
 * and close-cluster merging (< 0.04 OKLab).
 *
 * Strictly skips alpha <= 12 and applies Stage 1 first.
 */
export function extractWeightedPalette(
  pixels: Uint8ClampedArray,
  stage1: Stage1Params,
  autoStats: AutoPreNormalizeStats | null,
  k: number,
): SwatchCluster[] {
  const targetK = clamp(Math.round(k), 1, 16);
  const prep1 = prepareStage1(stage1, autoStats);

  const counts = new Uint32Array(GRID_TOTAL);
  const sumL = new Float64Array(GRID_TOTAL);
  const sumA = new Float64Array(GRID_TOTAL);
  const sumB = new Float64Array(GRID_TOTAL);

  const lab: Vec3 = [0, 0, 0];
  let totalValid = 0;

  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] <= ALPHA_THRESHOLD) continue;

    applyPreparedStage1(
      SRGB_U8_TO_LINEAR[pixels[i]],
      SRGB_U8_TO_LINEAR[pixels[i + 1]],
      SRGB_U8_TO_LINEAR[pixels[i + 2]],
      prep1,
      lab,
    );

    const L = clamp01(lab[0]);
    const a = lab[1];
    const b = lab[2];

    const biL = Math.min(GRID_DIM - 1, Math.max(0, Math.floor(L * GRID_DIM)));
    const biA = Math.min(
      GRID_DIM - 1,
      Math.max(0, Math.floor(((a + AB_RANGE) / (2 * AB_RANGE)) * GRID_DIM)),
    );
    const biB = Math.min(
      GRID_DIM - 1,
      Math.max(0, Math.floor(((b + AB_RANGE) / (2 * AB_RANGE)) * GRID_DIM)),
    );

    const binIdx = (biL * GRID_DIM + biA) * GRID_DIM + biB;
    counts[binIdx]++;
    sumL[binIdx] += L;
    sumA[binIdx] += a;
    sumB[binIdx] += b;
    totalValid++;
  }

  if (totalValid === 0) {
    return [];
  }

  const bins: QuantBin[] = [];
  for (let idx = 0; idx < GRID_TOTAL; idx++) {
    const cnt = counts[idx];
    if (cnt === 0) continue;
    bins.push({
      idx,
      L: sumL[idx] / cnt,
      a: sumA[idx] / cnt,
      b: sumB[idx] / cnt,
      count: cnt,
      weight: Math.pow(cnt, 0.35),
    });
  }

  const actualK = Math.min(targetK, bins.length);

  // Deterministic K-Means++ initialization (zero Math.random)
  const centroids: Vec3[] = [];
  let firstBin = bins[0];
  for (let i = 1; i < bins.length; i++) {
    if (bins[i].weight > firstBin.weight) {
      firstBin = bins[i];
    }
  }
  centroids.push([firstBin.L, firstBin.a, firstBin.b]);

  const minDistSq = new Float64Array(bins.length).fill(Infinity);

  for (let c = 1; c < actualK; c++) {
    const prev = centroids[c - 1];
    let bestIdx = -1;
    let bestScore = -1;

    for (let i = 0; i < bins.length; i++) {
      const bin = bins[i];
      const dL = bin.L - prev[0];
      const da = bin.a - prev[1];
      const db = bin.b - prev[2];
      const d2 = dL * dL + da * da + db * db;
      if (d2 < minDistSq[i]) {
        minDistSq[i] = d2;
      }
      const score = bin.weight * minDistSq[i];
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    if (bestIdx < 0 || bestScore <= 1e-10) {
      break;
    }
    const chosen = bins[bestIdx];
    centroids.push([chosen.L, chosen.a, chosen.b]);
  }

  const kRun = centroids.length;
  const assign = new Int32Array(bins.length);
  const accL = new Float64Array(kRun);
  const accA = new Float64Array(kRun);
  const accB = new Float64Array(kRun);
  const accW = new Float64Array(kRun);
  const accCnt = new Float64Array(kRun);

  // Lloyd's weighted K-Means iterations
  for (let iter = 0; iter < 25; iter++) {
    accL.fill(0);
    accA.fill(0);
    accB.fill(0);
    accW.fill(0);
    accCnt.fill(0);

    for (let i = 0; i < bins.length; i++) {
      const bin = bins[i];
      let nearest = 0;
      let nearestD2 = Infinity;
      for (let c = 0; c < kRun; c++) {
        const ctr = centroids[c];
        const dL = bin.L - ctr[0];
        const da = bin.a - ctr[1];
        const db = bin.b - ctr[2];
        const d2 = dL * dL + da * da + db * db;
        if (d2 < nearestD2) {
          nearestD2 = d2;
          nearest = c;
        }
      }
      assign[i] = nearest;
      accL[nearest] += bin.weight * bin.L;
      accA[nearest] += bin.weight * bin.a;
      accB[nearest] += bin.weight * bin.b;
      accW[nearest] += bin.weight;
      accCnt[nearest] += bin.count;
    }

    let maxShiftSq = 0;
    for (let c = 0; c < kRun; c++) {
      if (accW[c] <= 0) continue;
      const nL = accL[c] / accW[c];
      const nA = accA[c] / accW[c];
      const nB = accB[c] / accW[c];
      const ctr = centroids[c];
      const shiftSq =
        (nL - ctr[0]) * (nL - ctr[0]) +
        (nA - ctr[1]) * (nA - ctr[1]) +
        (nB - ctr[2]) * (nB - ctr[2]);
      if (shiftSq > maxShiftSq) maxShiftSq = shiftSq;
      ctr[0] = nL;
      ctr[1] = nA;
      ctr[2] = nB;
    }

    if (maxShiftSq < 1e-10) {
      break;
    }
  }

  let clusters: RawCluster[] = [];
  for (let c = 0; c < kRun; c++) {
    if (accCnt[c] <= 0) continue;
    clusters.push({
      L: centroids[c][0],
      a: centroids[c][1],
      b: centroids[c][2],
      powerWeight: accW[c],
      pixelCount: accCnt[c],
    });
  }

  // Merge clusters closer than MERGE_DISTANCE (0.04) in OKLab
  const mergeDistSq = MERGE_DISTANCE * MERGE_DISTANCE;
  while (clusters.length > 1) {
    let bestI = -1;
    let bestJ = -1;
    let bestD2 = mergeDistSq;

    for (let i = 0; i < clusters.length; i++) {
      for (let j = i + 1; j < clusters.length; j++) {
        const dL = clusters[i].L - clusters[j].L;
        const da = clusters[i].a - clusters[j].a;
        const db = clusters[i].b - clusters[j].b;
        const d2 = dL * dL + da * da + db * db;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestI = i;
          bestJ = j;
        }
      }
    }

    if (bestI < 0) break;

    const ci = clusters[bestI];
    const cj = clusters[bestJ];
    const wSum = ci.powerWeight + cj.powerWeight;
    clusters[bestI] = {
      L: (ci.L * ci.powerWeight + cj.L * cj.powerWeight) / wSum,
      a: (ci.a * ci.powerWeight + cj.a * cj.powerWeight) / wSum,
      b: (ci.b * ci.powerWeight + cj.b * cj.powerWeight) / wSum,
      powerWeight: wSum,
      pixelCount: ci.pixelCount + cj.pixelCount,
    };
    clusters.splice(bestJ, 1);
  }

  // Deterministic sort by (L, hue)
  clusters.sort((x, y) => {
    const dL = x.L - y.L;
    if (Math.abs(dL) > 1e-6) return dL;
    const hx = (Math.atan2(x.b, x.a) + TWO_PI) % TWO_PI;
    const hy = (Math.atan2(y.b, y.a) + TWO_PI) % TWO_PI;
    return hx - hy;
  });

  const totalPixels = clusters.reduce((acc, c) => acc + c.pixelCount, 0) || 1;
  return clusters.map((c) => {
    const labVec: Vec3 = [c.L, c.a, c.b];
    return {
      lab: labVec,
      srgbHex: oklabToHex(labVec),
      weight: c.pixelCount / totalPixels,
    };
  });
}

function paletteDistance(s: Vec3, t: Vec3): number {
  const dL = s[0] - t[0];
  const da = s[1] - t[1];
  const db = s[2] - t[2];
  return Math.sqrt(2.0 * dL * dL + da * da + db * db);
}

/**
 * Exact Kuhn–Munkres (Hungarian) algorithm for rectangular cost matrix of size n x m
 * with n <= m. Returns an array of length n giving the assigned column index [0..m-1] for each row.
 */
function solveHungarianRect(cost: number[][]): number[] {
  const n = cost.length;
  const m = cost[0].length;

  const u = new Float64Array(n + 1);
  const v = new Float64Array(m + 1);
  const p = new Int32Array(m + 1);
  const way = new Int32Array(m + 1);

  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Float64Array(m + 1).fill(Infinity);
    const used = new Uint8Array(m + 1);

    do {
      used[j0] = 1;
      const i0 = p[j0];
      let delta = Infinity;
      let j1 = 0;
      const row = cost[i0 - 1];

      for (let j = 1; j <= m; j++) {
        if (used[j]) continue;
        const cur = row[j - 1] - u[i0] - v[j];
        if (cur < minv[j]) {
          minv[j] = cur;
          way[j] = j0;
        }
        if (minv[j] < delta) {
          delta = minv[j];
          j1 = j;
        }
      }

      for (let j = 0; j <= m; j++) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else {
          minv[j] -= delta;
        }
      }
      j0 = j1;
    } while (p[j0] !== 0);

    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0 !== 0);
  }

  const assignment = new Array<number>(n).fill(0);
  for (let j = 1; j <= m; j++) {
    if (p[j] > 0) {
      assignment[p[j] - 1] = j - 1;
    }
  }
  return assignment;
}

/**
 * Optimal bipartite palette pairing using the exact Hungarian algorithm
 * with lightness-weighted OKLab distance D_ij = sqrt(2*(Ls-Lt)^2 + (as-at)^2 + (bs-bt)^2).
 * Supports rectangular swatch counts gracefully.
 */
export function matchPalettesHungarian(
  src: SwatchCluster[],
  ref: SwatchCluster[],
): SwatchMapping[] {
  const n = src.length;
  const m = ref.length;
  if (n === 0) return [];

  if (m === 0) {
    return src.map((s, i) => ({
      id: `swatch-${i}`,
      sourceLab: [s.lab[0], s.lab[1], s.lab[2]],
      targetLab: [s.lab[0], s.lab[1], s.lab[2]],
      refSwatchIndex: null,
      pinned: false,
      enabled: true,
    }));
  }

  let matchedRefIndices: number[];

  if (n <= m) {
    const cost: number[][] = [];
    for (let i = 0; i < n; i++) {
      const row = new Array<number>(m);
      for (let j = 0; j < m; j++) {
        row[j] = paletteDistance(src[i].lab, ref[j].lab);
      }
      cost.push(row);
    }
    matchedRefIndices = solveHungarianRect(cost);
  } else {
    // More source swatches than reference swatches: solve transposed m x n optimally,
    // then pair any remaining unmatched source swatches with their nearest reference swatch.
    const transposed: number[][] = [];
    for (let j = 0; j < m; j++) {
      const row = new Array<number>(n);
      for (let i = 0; i < n; i++) {
        row[i] = paletteDistance(src[i].lab, ref[j].lab);
      }
      transposed.push(row);
    }
    const refToSrc = solveHungarianRect(transposed);
    matchedRefIndices = new Array<number>(n).fill(-1);
    for (let j = 0; j < m; j++) {
      matchedRefIndices[refToSrc[j]] = j;
    }
    for (let i = 0; i < n; i++) {
      if (matchedRefIndices[i] !== -1) continue;
      let bestJ = 0;
      let bestD = Infinity;
      for (let j = 0; j < m; j++) {
        const d = paletteDistance(src[i].lab, ref[j].lab);
        if (d < bestD) {
          bestD = d;
          bestJ = j;
        }
      }
      matchedRefIndices[i] = bestJ;
    }
  }

  return src.map((s, i) => {
    const refIdx = matchedRefIndices[i];
    const t = ref[refIdx];
    return {
      id: `swatch-${i}`,
      sourceLab: [s.lab[0], s.lab[1], s.lab[2]],
      targetLab: [t.lab[0], t.lab[1], t.lab[2]],
      refSwatchIndex: refIdx,
      pinned: false,
      enabled: true,
    };
  });
}

interface TpsControlPoint {
  src: Vec3;
  disp: Vec3; // target - src
  lambdaWeight: number; // multiplier on baseLambda
  pinned: boolean;
}

/**
 * Solves A * X = B for an n x n dense matrix A and n x 3 RHS B
 * using Gaussian elimination with partial pivoting.
 * Returns null if a near-singular pivot is encountered.
 */
function solveLinearSystem3(
  A: Float64Array,
  B: Float64Array,
  n: number,
  pivotTol = 1e-9,
): Float64Array | null {
  // Work on copies so caller can retry cleanly on failure
  const mat = new Float64Array(A);
  const rhs = new Float64Array(B);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxAbs = Math.abs(mat[col * n + col]);
    for (let row = col + 1; row < n; row++) {
      const val = Math.abs(mat[row * n + col]);
      if (val > maxAbs) {
        maxAbs = val;
        pivotRow = row;
      }
    }

    if (!Number.isFinite(maxAbs) || maxAbs < pivotTol) {
      return null;
    }

    if (pivotRow !== col) {
      for (let k = col; k < n; k++) {
        const idx1 = col * n + k;
        const idx2 = pivotRow * n + k;
        const tmp = mat[idx1];
        mat[idx1] = mat[idx2];
        mat[idx2] = tmp;
      }
      for (let c = 0; c < 3; c++) {
        const idx1 = col * 3 + c;
        const idx2 = pivotRow * 3 + c;
        const tmp = rhs[idx1];
        rhs[idx1] = rhs[idx2];
        rhs[idx2] = tmp;
      }
    }

    const diag = mat[col * n + col];
    for (let row = col + 1; row < n; row++) {
      const factor = mat[row * n + col] / diag;
      if (factor === 0) continue;
      mat[row * n + col] = 0;
      for (let k = col + 1; k < n; k++) {
        mat[row * n + k] -= factor * mat[col * n + k];
      }
      rhs[row * 3] -= factor * rhs[col * 3];
      rhs[row * 3 + 1] -= factor * rhs[col * 3 + 1];
      rhs[row * 3 + 2] -= factor * rhs[col * 3 + 2];
    }
  }

  // Back substitution
  const x = new Float64Array(n * 3);
  for (let row = n - 1; row >= 0; row--) {
    let s0 = rhs[row * 3];
    let s1 = rhs[row * 3 + 1];
    let s2 = rhs[row * 3 + 2];
    for (let k = row + 1; k < n; k++) {
      const a = mat[row * n + k];
      s0 -= a * x[k * 3];
      s1 -= a * x[k * 3 + 1];
      s2 -= a * x[k * 3 + 2];
    }
    const diag = mat[row * n + row];
    const x0 = s0 / diag;
    const x1 = s1 / diag;
    const x2 = s2 / diag;
    if (!Number.isFinite(x0) || !Number.isFinite(x1) || !Number.isFinite(x2)) {
      return null;
    }
    x[row * 3] = x0;
    x[row * 3 + 1] = x1;
    x[row * 3 + 2] = x2;
  }

  return x;
}

function oklabDist(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

interface TpsSolution {
  nPts: number;
  pts: Float64Array; // nPts * 3
  weights: Float64Array; // nPts * 3
  affine: Float64Array; // 4 * 3: [c0, cL, ca, cb] per channel
}

/**
 * Solves the 3D regularized thin-plate spline system using the conditionally positive-definite
 * 3D biharmonic kernel K_ij = -r_ij with diagonal regularization K + diag(lambda_i).
 * Automatically retries with larger lambda and falls back to constant-affine TPS if points are coplanar.
 */
function solveRegularized3DTps(
  controlPoints: TpsControlPoint[],
  baseLambda: number,
): TpsSolution | null {
  const n = controlPoints.length;
  if (n === 0) return null;

  const trySolve = (lambdaScale: number, affineDim: 4 | 1): TpsSolution | null => {
    const dim = n + affineDim;
    const A = new Float64Array(dim * dim);
    const B = new Float64Array(dim * 3);

    for (let i = 0; i < n; i++) {
      const pi = controlPoints[i];
      // Diagonal regularization: K_ii = 0, so K_ii + lambda_i = lambda_i > 0
      A[i * dim + i] = baseLambda * lambdaScale * pi.lambdaWeight;

      for (let j = i + 1; j < n; j++) {
        const pj = controlPoints[j];
        // Critical 3D biharmonic kernel: K_ij = -||x_i - x_j||_2
        const negR = -oklabDist(pi.src, pj.src);
        A[i * dim + j] = negR;
        A[j * dim + i] = negR;
      }

      // Polynomial block P (and transpose P^T)
      A[i * dim + n] = 1;
      A[n * dim + i] = 1;
      if (affineDim === 4) {
        A[i * dim + n + 1] = pi.src[0];
        A[i * dim + n + 2] = pi.src[1];
        A[i * dim + n + 3] = pi.src[2];
        A[(n + 1) * dim + i] = pi.src[0];
        A[(n + 2) * dim + i] = pi.src[1];
        A[(n + 3) * dim + i] = pi.src[2];
      }

      B[i * 3] = pi.disp[0];
      B[i * 3 + 1] = pi.disp[1];
      B[i * 3 + 2] = pi.disp[2];
    }

    const sol = solveLinearSystem3(A, B, dim);
    if (!sol) return null;

    const pts = new Float64Array(n * 3);
    const weights = new Float64Array(n * 3);
    for (let i = 0; i < n; i++) {
      pts[i * 3] = controlPoints[i].src[0];
      pts[i * 3 + 1] = controlPoints[i].src[1];
      pts[i * 3 + 2] = controlPoints[i].src[2];
      weights[i * 3] = sol[i * 3];
      weights[i * 3 + 1] = sol[i * 3 + 1];
      weights[i * 3 + 2] = sol[i * 3 + 2];
    }

    const affine = new Float64Array(12);
    // Constant term c0
    affine[0] = sol[n * 3];
    affine[1] = sol[n * 3 + 1];
    affine[2] = sol[n * 3 + 2];
    if (affineDim === 4) {
      for (let k = 1; k < 4; k++) {
        affine[k * 3] = sol[(n + k) * 3];
        affine[k * 3 + 1] = sol[(n + k) * 3 + 1];
        affine[k * 3 + 2] = sol[(n + k) * 3 + 2];
      }
    }

    return { nPts: n, pts, weights, affine };
  };

  // Attempt full 3D linear-affine TPS with progressive regularization escalation
  if (n >= 4) {
    for (const scale of [1, 4, 16]) {
      const sol = trySolve(scale, 4);
      if (sol) return sol;
    }
  }

  // Fallback for coplanar / degenerate point configurations: constant-offset 3D biharmonic RBF
  for (const scale of [1, 4, 16]) {
    const sol = trySolve(scale, 1);
    if (sol) return sol;
  }

  return null;
}

/**
 * Creates a Stage 2B Regularized 3D TPS palette transform closure mapping OKLab (L, a, b) -> OKLab Vec3.
 */
export function createPaletteTpsTransform(
  params: PaletteMatchParams,
  srcTonal: TonalStats | null,
  refTonal: TonalStats | null,
  strengthScale = 1,
): (L: number, a: number, b: number, out?: Vec3) => Vec3 {
  const scale = clamp(strengthScale, 0, 2);
  const strength = clamp(params.strength * scale, 0, 1);
  const preLumaStrength = clamp(params.preLumaStrength * scale, 0, 1);

  const lumaCurve =
    preLumaStrength > 1e-6 && srcTonal && refTonal
      ? buildLumaAlignmentCurve(srcTonal, refTonal)
      : null;

  const applyPreLuma = (L: number): number => {
    if (lumaCurve === null) return L;
    const clampedL = clamp01(L);
    return L + preLumaStrength * (lumaCurve(clampedL) - clampedL);
  };

  if (strength <= 1e-6) {
    return (L, a, b, out) => {
      const res: Vec3 = out ?? [0, 0, 0];
      res[0] = applyPreLuma(L);
      res[1] = a;
      res[2] = b;
      return res;
    };
  }

  const baseLambda = clamp(params.smoothnessLambda, 0.005, 0.5);

  // 1. Collect enabled user control points, enforcing pinned => target = source
  const rawUser: TpsControlPoint[] = [];
  for (const m of params.mappings) {
    if (!m.enabled) continue;
    const preL = applyPreLuma(m.sourceLab[0]);
    const srcPos: Vec3 = [preL, m.sourceLab[1], m.sourceLab[2]];
    const tgtPos: Vec3 = m.pinned
      ? [m.sourceLab[0], m.sourceLab[1], m.sourceLab[2]]
      : [m.targetLab[0], m.targetLab[1], m.targetLab[2]];

    rawUser.push({
      src: srcPos,
      disp: [
        params.chromaOnly ? 0 : tgtPos[0] - srcPos[0],
        tgtPos[1] - srcPos[1],
        tgtPos[2] - srcPos[2],
      ],
      // Tighter lambda weight on pinned points keeps locked skin/brand colors rock-solid
      lambdaWeight: m.pinned ? 0.25 : 1.0,
      pinned: m.pinned,
    });
  }

  // 2. Deduplicate / merge control points closer than 0.04 (and hard 1e-4) to prevent ringing
  const merged: TpsControlPoint[] = [];
  const used = new Uint8Array(rawUser.length);

  for (let i = 0; i < rawUser.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const group: TpsControlPoint[] = [rawUser[i]];

    for (let j = i + 1; j < rawUser.length; j++) {
      if (used[j]) continue;
      if (oklabDist(rawUser[i].src, rawUser[j].src) < MERGE_DISTANCE) {
        used[j] = 1;
        group.push(rawUser[j]);
      }
    }

    if (group.length === 1) {
      merged.push(group[0]);
    } else {
      // If any point in the merged cluster is pinned, honor the pinned constraint
      const pinnedPts = group.filter((p) => p.pinned);
      const activeGroup = pinnedPts.length > 0 ? pinnedPts : group;
      const inv = 1 / activeGroup.length;
      const avgSrc: Vec3 = [0, 0, 0];
      const avgDisp: Vec3 = [0, 0, 0];
      for (const p of activeGroup) {
        avgSrc[0] += p.src[0] * inv;
        avgSrc[1] += p.src[1] * inv;
        avgSrc[2] += p.src[2] * inv;
        avgDisp[0] += p.disp[0] * inv;
        avgDisp[1] += p.disp[1] * inv;
        avgDisp[2] += p.disp[2] * inv;
      }
      merged.push({
        src: avgSrc,
        disp: avgDisp,
        lambdaWeight: pinnedPts.length > 0 ? 0.25 : 1.0,
        pinned: pinnedPts.length > 0,
      });
    }
  }

  // If there are no non-zero displacements among user points, skip TPS solve
  const hasNonZeroDisp = merged.some(
    (p) =>
      Math.abs(p.disp[0]) > 1e-7 ||
      Math.abs(p.disp[1]) > 1e-7 ||
      Math.abs(p.disp[2]) > 1e-7,
  );

  if (merged.length === 0 || !hasNonZeroDisp) {
    return (L, a, b, out) => {
      const res: Vec3 = out ?? [0, 0, 0];
      res[0] = applyPreLuma(L);
      res[1] = a;
      res[2] = b;
      return res;
    };
  }

  // 3. Append fixed boundary anchors [0,0,0] and [1,0,0], plus neutral axis anchors
  const controlPoints: TpsControlPoint[] = [...merged];
  const tryAddAnchor = (pos: Vec3, lambdaWeight: number, minSeparation: number) => {
    for (const existing of controlPoints) {
      if (oklabDist(existing.src, pos) < minSeparation) {
        return;
      }
    }
    controlPoints.push({
      src: pos,
      disp: [0, 0, 0],
      lambdaWeight,
      pinned: true,
    });
  };

  tryAddAnchor([0, 0, 0], 0.25, 1e-4);
  tryAddAnchor([1, 0, 0], 0.25, 1e-4);

  if (params.preserveNeutralAxis) {
    // Neutral gray axis soft-locked with heavier regularization 4 * lambda
    tryAddAnchor([0.25, 0, 0], 4.0, 0.015);
    tryAddAnchor([0.5, 0, 0], 4.0, 0.015);
    tryAddAnchor([0.75, 0, 0], 4.0, 0.015);
  }

  const sol = solveRegularized3DTps(controlPoints, baseLambda);
  if (!sol) {
    return (L, a, b, out) => {
      const res: Vec3 = out ?? [0, 0, 0];
      res[0] = applyPreLuma(L);
      res[1] = a;
      res[2] = b;
      return res;
    };
  }

  const { nPts, pts, weights, affine } = sol;
  const chromaOnly = params.chromaOnly;

  return function paletteTpsTransform(L: number, a: number, b: number, out?: Vec3): Vec3 {
    const res: Vec3 = out ?? [0, 0, 0];
    const pL = applyPreLuma(L);

    let gL = affine[0] + affine[3] * pL + affine[6] * a + affine[9] * b;
    let gA = affine[1] + affine[4] * pL + affine[7] * a + affine[10] * b;
    let gB = affine[2] + affine[5] * pL + affine[8] * a + affine[11] * b;

    for (let i = 0; i < nPts; i++) {
      const idx = i * 3;
      const dL = pL - pts[idx];
      const da = a - pts[idx + 1];
      const db = b - pts[idx + 2];
      // Matching 3D biharmonic kernel phi(r) = -r
      const phi = -Math.sqrt(dL * dL + da * da + db * db);
      gL += weights[idx] * phi;
      gA += weights[idx + 1] * phi;
      gB += weights[idx + 2] * phi;
    }

    const outL = chromaOnly ? pL : pL + strength * gL;
    const outA = a + strength * gA;
    const outB = b + strength * gB;

    res[0] = Number.isFinite(outL) ? outL : pL;
    res[1] = Number.isFinite(outA) ? outA : a;
    res[2] = Number.isFinite(outB) ? outB : b;
    return res;
  };
}
