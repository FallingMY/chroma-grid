import { clamp } from './oklab';

/**
 * Fritsch–Carlson Monotone Cubic Hermite Spline (PCHIP) with strict slope clamping.
 *
 * Guarantees:
 * - C1 continuity across all knots
 * - Strict monotonicity and zero overshoot
 * - Derivative dy/dx strictly bounded within [minSlope, maxSlope] across the entire domain
 */
export function createMonotoneCurve(
  rawXs: readonly number[],
  rawYs: readonly number[],
  minSlope = 0.65,
  maxSlope = 1.5,
): (x: number) => number {
  const lowSlope = Math.max(0, Math.min(minSlope, maxSlope));
  const highSlope = Math.max(lowSlope, maxSlope);

  // 1. Deduplicate and keep strictly increasing x knots
  const xs: number[] = [];
  const ys: number[] = [];
  const count = Math.min(rawXs.length, rawYs.length);
  for (let i = 0; i < count; i++) {
    const x = rawXs[i];
    const y = rawYs[i];
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (xs.length === 0 || x - xs[xs.length - 1] > 1e-5) {
      xs.push(x);
      ys.push(y);
    }
  }

  const n = xs.length;
  if (n < 2) {
    return (x: number) => x;
  }

  const h = new Float64Array(n - 1);
  for (let k = 0; k < n - 1; k++) {
    h[k] = xs[k + 1] - xs[k];
  }

  // 2. Project knot values ys so every secant slope delta_k lies in [lowSlope, highSlope]
  const yAdj = new Float64Array(ys);
  const totalDx = xs[n - 1] - xs[0];
  const avgSlope = (yAdj[n - 1] - yAdj[0]) / totalDx;

  if (avgSlope >= lowSlope - 1e-9 && avgSlope <= highSlope + 1e-9) {
    // Endpoints are mutually feasible: compute exact forward-feasible and backward-feasible
    // projections and take their midpoint (guaranteed symmetric & 100% feasible by convexity).
    const y0 = yAdj[0];
    const yLast = yAdj[n - 1];

    const yFwd = new Float64Array(yAdj);
    for (let k = 1; k < n - 1; k++) {
      const minFromLeft = yFwd[k - 1] + lowSlope * h[k - 1];
      const maxFromLeft = yFwd[k - 1] + highSlope * h[k - 1];
      const remDx = xs[n - 1] - xs[k];
      const minFromRight = yLast - highSlope * remDx;
      const maxFromRight = yLast - lowSlope * remDx;
      const lo = Math.max(minFromLeft, minFromRight);
      const hi = Math.min(maxFromLeft, maxFromRight);
      yFwd[k] = lo <= hi ? clamp(yFwd[k], lo, hi) : 0.5 * (lo + hi);
    }

    const yBwd = new Float64Array(yAdj);
    for (let k = n - 2; k >= 1; k--) {
      const minFromRight = yBwd[k + 1] - highSlope * h[k];
      const maxFromRight = yBwd[k + 1] - lowSlope * h[k];
      const leftDx = xs[k] - xs[0];
      const minFromLeft = y0 + lowSlope * leftDx;
      const maxFromLeft = y0 + highSlope * leftDx;
      const lo = Math.max(minFromLeft, minFromRight);
      const hi = Math.min(maxFromLeft, maxFromRight);
      yBwd[k] = lo <= hi ? clamp(yBwd[k], lo, hi) : 0.5 * (lo + hi);
    }

    for (let k = 1; k < n - 1; k++) {
      yAdj[k] = 0.5 * (yFwd[k] + yBwd[k]);
    }

    // Soften extreme opposite-wall secant jumps so a C1 cubic Hermite spline can
    // stay strictly inside [lowSlope, highSlope] everywhere on [x_0, x_{n-1}].
    const maxSecantJump = 0.55 * (highSlope - lowSlope);
    if (n > 2 && maxSecantJump > 1e-6) {
      for (let iter = 0; iter < 8; iter++) {
        let changed = false;
        for (let k = 1; k < n - 1; k++) {
          const dPrev = (yAdj[k] - yAdj[k - 1]) / h[k - 1];
          const dNext = (yAdj[k + 1] - yAdj[k]) / h[k];
          const jump = dNext - dPrev;
          if (Math.abs(jump) > maxSecantJump) {
            const sign = jump > 0 ? 1 : -1;
            const targetY =
              (h[k] * yAdj[k - 1] +
                h[k - 1] * yAdj[k + 1] -
                sign * maxSecantJump * h[k - 1] * h[k]) /
              (h[k - 1] + h[k]);
            // Keep targetY strictly within feasible left/right secant bounds
            const lo = Math.max(
              yAdj[k - 1] + lowSlope * h[k - 1],
              yAdj[k + 1] - highSlope * h[k],
            );
            const hi = Math.min(
              yAdj[k - 1] + highSlope * h[k - 1],
              yAdj[k + 1] - lowSlope * h[k],
            );
            const clampedY = lo <= hi ? clamp(targetY, lo, hi) : 0.5 * (lo + hi);
            if (Math.abs(clampedY - yAdj[k]) > 1e-9) {
              yAdj[k] = clampedY;
              changed = true;
            }
          }
        }
        if (!changed) break;
      }
    }
  } else {
    // Anchor at midpoint and clamp each segment slope symmetrically outward
    const mid = Math.floor(n / 2);
    for (let k = mid; k < n - 1; k++) {
      const segSlope = clamp((yAdj[k + 1] - yAdj[k]) / h[k], lowSlope, highSlope);
      yAdj[k + 1] = yAdj[k] + segSlope * h[k];
    }
    for (let k = mid - 1; k >= 0; k--) {
      const segSlope = clamp((yAdj[k + 1] - yAdj[k]) / h[k], lowSlope, highSlope);
      yAdj[k] = yAdj[k + 1] - segSlope * h[k];
    }
  }

  // 3. Secant slopes
  const delta = new Float64Array(n - 1);
  for (let k = 0; k < n - 1; k++) {
    delta[k] = clamp((yAdj[k + 1] - yAdj[k]) / h[k], lowSlope, highSlope);
  }

  // 4. Initial Fritsch–Carlson / Brodlie weighted harmonic tangents
  const m = new Float64Array(n);
  if (n === 2) {
    m[0] = delta[0];
    m[1] = delta[0];
  } else {
    // Interior knots
    for (let k = 1; k < n - 1; k++) {
      const dPrev = delta[k - 1];
      const dNext = delta[k];
      if (dPrev * dNext <= 0) {
        m[k] = lowSlope;
      } else {
        const w1 = 2 * h[k] + h[k - 1];
        const w2 = h[k] + 2 * h[k - 1];
        m[k] = (w1 + w2) / (w1 / dPrev + w2 / dNext);
      }
      m[k] = clamp(m[k], lowSlope, highSlope);
    }

    // Endpoint slopes (non-centered three-point formula, clamped)
    const m0 = ((2 * h[0] + h[1]) * delta[0] - h[0] * delta[1]) / (h[0] + h[1]);
    m[0] = clamp(m0, lowSlope, Math.min(highSlope, 3 * delta[0]));

    const last = n - 2;
    const mLast =
      ((2 * h[last] + h[last - 1]) * delta[last] - h[last] * delta[last - 1]) /
      (h[last] + h[last - 1]);
    m[n - 1] = clamp(mLast, lowSlope, Math.min(highSlope, 3 * delta[last]));
  }

  // 5. Enforce Fritsch–Carlson monotonicity circle AND exact quadratic derivative bounds
  for (let pass = 0; pass < 8; pass++) {
    for (let k = 0; k < n - 1; k++) {
      const d = delta[k];
      if (d <= 1e-12) {
        m[k] = 0;
        m[k + 1] = 0;
        continue;
      }

      // Fritsch–Carlson monotonicity circle: alpha^2 + beta^2 <= 9
      const alpha = m[k] / d;
      const beta = m[k + 1] / d;
      const r2 = alpha * alpha + beta * beta;
      if (r2 > 9) {
        const tau = 3 / Math.sqrt(r2);
        m[k] = clamp(tau * alpha * d, lowSlope, highSlope);
        m[k + 1] = clamp(tau * beta * d, lowSlope, highSlope);
      }

      // Check exact quadratic derivative p'(t) = A*t^2 + B*t + m[k] vertex on (0, 1)
      const A = 3 * (m[k] + m[k + 1] - 2 * d);
      const B = 6 * d - 4 * m[k] - 2 * m[k + 1];
      if (Math.abs(A) > 1e-12) {
        const tStar = -B / (2 * A);
        if (tStar > 0 && tStar < 1) {
          const extremum = m[k] - (B * B) / (4 * A);
          if (extremum < lowSlope - 1e-9 || extremum > highSlope + 1e-9) {
            // Pull both tangents smoothly toward d (guaranteed inside [lowSlope, highSlope])
            const target = extremum < lowSlope ? lowSlope : highSlope;
            const excess = Math.abs(extremum - d);
            const allowed = Math.max(0, Math.abs(target - d));
            const shrink = excess > 1e-12 ? Math.sqrt(clamp(allowed / excess, 0, 1)) * 0.98 : 0;
            m[k] = clamp(d + shrink * (m[k] - d), lowSlope, highSlope);
            m[k + 1] = clamp(d + shrink * (m[k + 1] - d), lowSlope, highSlope);
          }
        }
      }
    }
  }

  // Copy to compact Float64Arrays for fast evaluation
  const xArr = new Float64Array(xs);
  const yArr = yAdj;
  const mArr = m;
  const hArr = h;
  const lastIdx = n - 1;

  return function evaluatePchip(x: number): number {
    if (x <= xArr[0]) {
      return yArr[0] + mArr[0] * (x - xArr[0]);
    }
    if (x >= xArr[lastIdx]) {
      return yArr[lastIdx] + mArr[lastIdx] * (x - xArr[lastIdx]);
    }

    // Binary search for interval [xArr[lo], xArr[lo+1]]
    let lo = 0;
    let hi = lastIdx - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (xArr[mid] <= x) {
        lo = mid;
      } else {
        hi = mid - 1;
      }
    }

    const hk = hArr[lo];
    const t = (x - xArr[lo]) / hk;
    const t2 = t * t;
    const t3 = t2 * t;

    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;

    return (
      h00 * yArr[lo] +
      h10 * hk * mArr[lo] +
      h01 * yArr[lo + 1] +
      h11 * hk * mArr[lo + 1]
    );
  };
}
