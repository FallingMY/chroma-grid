import type { Vec3 } from '../../types/color';

/** Clamp scalar x into [min, max]. */
export function clamp(x: number, min: number, max: number): number {
  return x < min ? min : x > max ? max : x;
}

/** Clamp scalar x into [0, 1]. */
export function clamp01(x: number): number {
  return x <= 0 ? 0 : x >= 1 ? 1 : x;
}

/** GLSL-style smoothstep supporting both edge0 < edge1 and edge0 > edge1. */
export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Precomputed 8-bit sRGB [0..255] -> Linear sRGB [0..1] lookup table. */
export const SRGB_U8_TO_LINEAR: Float32Array = (() => {
  const table = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    table[i] = srgbToLinear(i / 255);
  }
  return table;
})();

/** IEC 61966-2-1 sRGB -> Linear sRGB transfer function. */
export function srgbToLinear(c: number): number {
  if (c <= 0.04045) {
    return c / 12.92;
  }
  return Math.pow((c + 0.055) / 1.055, 2.4);
}

/** IEC 61966-2-1 Linear sRGB -> sRGB transfer function. */
export function linearToSrgb(c: number): number {
  if (c <= 0.0031308) {
    return 12.92 * c;
  }
  return 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

/** Björn Ottosson Linear sRGB -> Linear LMS. */
export function linearSrgbToLms(r: number, g: number, b: number, out?: Vec3): Vec3 {
  const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
  const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
  const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;
  if (out) {
    out[0] = l;
    out[1] = m;
    out[2] = s;
    return out;
  }
  return [l, m, s];
}

/** Björn Ottosson Linear LMS -> Linear sRGB. */
export function lmsToLinearSrgb(l: number, m: number, s: number, out?: Vec3): Vec3 {
  const r = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const b = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;
  if (out) {
    out[0] = r;
    out[1] = g;
    out[2] = b;
    return out;
  }
  return [r, g, b];
}

/** Linear LMS -> OKLab (via cube root). */
export function lmsToOklab(l: number, m: number, s: number, out?: Vec3): Vec3 {
  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);
  const L = 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_;
  const a = 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_;
  const b = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_;
  if (out) {
    out[0] = L;
    out[1] = a;
    out[2] = b;
    return out;
  }
  return [L, a, b];
}

/** Björn Ottosson Linear sRGB -> OKLab. */
export function linearSrgbToOklab(r: number, g: number, b: number, out?: Vec3): Vec3 {
  const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
  const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
  const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;
  return lmsToOklab(l, m, s, out);
}

/** Björn Ottosson OKLab -> Linear sRGB (unclamped). */
export function oklabToLinearSrgb(L: number, a: number, b: number, out?: Vec3): Vec3 {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  return lmsToLinearSrgb(l, m, s, out);
}

/** sRGB [0..1] -> OKLab. */
export function srgbToOklab(r: number, g: number, b: number, out?: Vec3): Vec3 {
  return linearSrgbToOklab(srgbToLinear(r), srgbToLinear(g), srgbToLinear(b), out);
}

/** OKLab -> unclamped sRGB (exact mathematical inverse for in-gamut colors). */
export function oklabToSrgb(L: number, a: number, b: number, out?: Vec3): Vec3 {
  const lin = oklabToLinearSrgb(L, a, b, out);
  lin[0] = linearToSrgb(lin[0]);
  lin[1] = linearToSrgb(lin[1]);
  lin[2] = linearToSrgb(lin[2]);
  return lin;
}

/**
 * Computes maximum saturation S = C / L for a given normalized OKLab hue direction (a, b)
 * where a^2 + b^2 = 1. Follows Björn Ottosson's exact sRGB gamut boundary derivation.
 */
export function computeMaxSaturation(a: number, b: number): number {
  let k0: number;
  let k1: number;
  let k2: number;
  let k3: number;
  let k4: number;
  let wl: number;
  let wm: number;
  let ws: number;

  if (-1.88170328 * a - 0.80936493 * b > 1) {
    // Red component hits zero first
    k0 = +1.19086277;
    k1 = +1.76576728;
    k2 = +0.59662641;
    k3 = +0.75515197;
    k4 = +0.56771245;
    wl = +4.0767416621;
    wm = -3.3077115913;
    ws = +0.2309699292;
  } else if (1.81444104 * a - 1.19445276 * b > 1) {
    // Green component hits zero first
    k0 = +0.73956515;
    k1 = -0.45954404;
    k2 = +0.08285427;
    k3 = +0.12541070;
    k4 = +0.14503204;
    wl = -1.2684380046;
    wm = +2.6097574011;
    ws = -0.3413193965;
  } else {
    // Blue component hits zero first
    k0 = +1.35733652;
    k1 = -0.00915799;
    k2 = -1.15130210;
    k3 = -0.50559606;
    k4 = +0.00692167;
    wl = -0.0041960863;
    wm = -0.7034186147;
    ws = +1.7076147010;
  }

  let S = k0 + k1 * a + k2 * b + k3 * a * a + k4 * a * b;

  const k_l = +0.3963377774 * a + 0.2158037573 * b;
  const k_m = -0.1055613458 * a - 0.0638541728 * b;
  const k_s = -0.0894841775 * a - 1.2914855480 * b;

  // One Halley's method step achieves machine-level precision
  const l_ = 1 + S * k_l;
  const m_ = 1 + S * k_m;
  const s_ = 1 + S * k_s;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const l_dS = 3 * k_l * l_ * l_;
  const m_dS = 3 * k_m * m_ * m_;
  const s_dS = 3 * k_s * s_ * s_;

  const l_dS2 = 6 * k_l * k_l * l_;
  const m_dS2 = 6 * k_m * k_m * m_;
  const s_dS2 = 6 * k_s * k_s * s_;

  const f = wl * l + wm * m + ws * s;
  const f1 = wl * l_dS + wm * m_dS + ws * s_dS;
  const f2 = wl * l_dS2 + wm * m_dS2 + ws * s_dS2;

  const denom = f1 * f1 - 0.5 * f * f2;
  if (Math.abs(denom) > 1e-12) {
    S -= (f * f1) / denom;
  }

  return S > 0 && Number.isFinite(S) ? S : 0;
}

const _cuspScratch: Vec3 = [0, 0, 0];
const _cuspPair: [number, number] = [0, 0];

function findCuspInPlace(a: number, b: number, out: [number, number]): void {
  const S_cusp = computeMaxSaturation(a, b);
  oklabToLinearSrgb(1, S_cusp * a, S_cusp * b, _cuspScratch);
  const maxComp = Math.max(_cuspScratch[0], _cuspScratch[1], _cuspScratch[2]);
  const L_cusp = maxComp > 1e-12 ? Math.cbrt(1 / maxComp) : 1;
  out[0] = L_cusp;
  out[1] = L_cusp * S_cusp;
}

/**
 * Finds the sRGB gamut cusp (L_cusp, C_cusp) for a normalized hue direction (a, b).
 */
export function findCusp(a: number, b: number): [number, number] {
  const out: [number, number] = [0, 0];
  findCuspInPlace(a, b, out);
  return out;
}

/**
 * Finds intersection parameter t along the ray from (L0, 0) to (L1, C1)
 * in the constant-hue half-plane (a, b) where a^2 + b^2 = 1.
 */
export function findGamutIntersection(
  a: number,
  b: number,
  L1: number,
  C1: number,
  L0: number,
  L_cusp: number,
  C_cusp: number,
): number {
  let t: number;

  if ((L1 - L0) * C_cusp - (L_cusp - L0) * C1 <= 0) {
    // Lower half (exact straight edge from black [0,0] to cusp)
    const denom = C1 * L_cusp + C_cusp * (L0 - L1);
    t = Math.abs(denom) > 1e-12 ? (C_cusp * L0) / denom : 0;
  } else {
    // Upper half (curved boundary from cusp to white [1,0])
    const denom = C1 * (L_cusp - 1) + C_cusp * (L0 - L1);
    t = Math.abs(denom) > 1e-12 ? (C_cusp * (L0 - 1)) / denom : 0;

    const dL = L1 - L0;
    const dC = C1;

    const k_l = +0.3963377774 * a + 0.2158037573 * b;
    const k_m = -0.1055613458 * a - 0.0638541728 * b;
    const k_s = -0.0894841775 * a - 1.2914855480 * b;

    const l_dt = dL + dC * k_l;
    const m_dt = dL + dC * k_m;
    const s_dt = dL + dC * k_s;

    // Two Halley iterations for tight convergence
    for (let iter = 0; iter < 2; iter++) {
      const L = L0 * (1 - t) + t * L1;
      const C = t * C1;

      const l_ = L + C * k_l;
      const m_ = L + C * k_m;
      const s_ = L + C * k_s;

      const l = l_ * l_ * l_;
      const m = m_ * m_ * m_;
      const s = s_ * s_ * s_;

      const ldt = 3 * l_dt * l_ * l_;
      const mdt = 3 * m_dt * m_ * m_;
      const sdt = 3 * s_dt * s_ * s_;

      const ldt2 = 6 * l_dt * l_dt * l_;
      const mdt2 = 6 * m_dt * m_dt * m_;
      const sdt2 = 6 * s_dt * s_dt * s_;

      const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s - 1;
      const r1 = 4.0767416621 * ldt - 3.3077115913 * mdt + 0.2309699292 * sdt;
      const r2 = 4.0767416621 * ldt2 - 3.3077115913 * mdt2 + 0.2309699292 * sdt2;
      const rDen = r1 * r1 - 0.5 * r * r2;
      const u_r = Math.abs(rDen) > 1e-12 ? r1 / rDen : -1;
      const t_r = u_r >= 0 ? -r * u_r : 1e6;

      const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s - 1;
      const g1 = -1.2684380046 * ldt + 2.6097574011 * mdt - 0.3413193965 * sdt;
      const g2 = -1.2684380046 * ldt2 + 2.6097574011 * mdt2 - 0.3413193965 * sdt2;
      const gDen = g1 * g1 - 0.5 * g * g2;
      const u_g = Math.abs(gDen) > 1e-12 ? g1 / gDen : -1;
      const t_g = u_g >= 0 ? -g * u_g : 1e6;

      const b_ = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s - 1;
      const b1 = -0.0041960863 * ldt - 0.7034186147 * mdt + 1.7076147010 * sdt;
      const b2 = -0.0041960863 * ldt2 - 0.7034186147 * mdt2 + 1.7076147010 * sdt2;
      const bDen = b1 * b1 - 0.5 * b_ * b2;
      const u_b = Math.abs(bDen) > 1e-12 ? b1 / bDen : -1;
      const t_b = u_b >= 0 ? -b_ * u_b : 1e6;

      const step = Math.min(t_r, Math.min(t_g, t_b));
      if (Number.isFinite(step) && step < 1e5) {
        t += step;
      }
    }
  }

  return clamp(Number.isFinite(t) ? t : 0, 0, 1);
}

/**
 * Exact Björn Ottosson sRGB gamut clipping preserving OKLab lightness L and hue angle.
 * In-gamut colors pass through untouched; out-of-gamut colors are mapped onto the exact
 * legal sRGB boundary at constant (L, hue) with zero hue shift and no NaN/Infinity.
 */
export function gamutSoftClipOklabToLinearSrgb(
  L: number,
  a: number,
  b: number,
  out?: Vec3,
): Vec3 {
  const res: Vec3 = out ?? [0, 0, 0];

  if (!Number.isFinite(L) || !Number.isFinite(a) || !Number.isFinite(b)) {
    res[0] = 0;
    res[1] = 0;
    res[2] = 0;
    return res;
  }

  // Fast path: check if already inside legal sRGB gamut
  oklabToLinearSrgb(L, a, b, res);
  if (
    res[0] >= 0 &&
    res[0] <= 1 &&
    res[1] >= 0 &&
    res[1] <= 1 &&
    res[2] >= 0 &&
    res[2] <= 1
  ) {
    return res;
  }

  // Endpoint lightness bounds collapse chroma naturally to pure black / pure white
  if (L <= 0) {
    res[0] = 0;
    res[1] = 0;
    res[2] = 0;
    return res;
  }
  if (L >= 1) {
    res[0] = 1;
    res[1] = 1;
    res[2] = 1;
    return res;
  }

  const C = Math.hypot(a, b);
  if (C <= 1e-7) {
    const gray = clamp01(L * L * L);
    res[0] = gray;
    res[1] = gray;
    res[2] = gray;
    return res;
  }

  const aHat = a / C;
  const bHat = b / C;
  findCuspInPlace(aHat, bHat, _cuspPair);

  // Constant-L projection onto sRGB gamut boundary
  const t = findGamutIntersection(aHat, bHat, L, C, L, _cuspPair[0], _cuspPair[1]);
  const clippedC = t * C;

  oklabToLinearSrgb(L, clippedC * aHat, clippedC * bHat, res);
  res[0] = clamp01(res[0]);
  res[1] = clamp01(res[1]);
  res[2] = clamp01(res[2]);
  return res;
}

/** OKLab -> gamut-safe sRGB [0..1] preserving L and hue. */
export function oklabToSrgbClamped(L: number, a: number, b: number, out?: Vec3): Vec3 {
  const res = gamutSoftClipOklabToLinearSrgb(L, a, b, out);
  res[0] = clamp01(linearToSrgb(res[0]));
  res[1] = clamp01(linearToSrgb(res[1]));
  res[2] = clamp01(linearToSrgb(res[2]));
  return res;
}

/** sRGB [0..1] -> #rrggbb hex string. */
export function srgbToHex(r: number, g: number, b: number): string {
  const ri = Math.round(clamp01(r) * 255);
  const gi = Math.round(clamp01(g) * 255);
  const bi = Math.round(clamp01(b) * 255);
  return (
    '#' +
    ri.toString(16).padStart(2, '0') +
    gi.toString(16).padStart(2, '0') +
    bi.toString(16).padStart(2, '0')
  );
}

/** #rgb or #rrggbb hex string -> sRGB [0..1]. */
export function hexToSrgb(hex: string): Vec3 {
  const cleaned = hex.trim().replace(/^#/, '');
  if (cleaned.length === 3) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r / 255, g / 255, b / 255];
    }
  } else if (cleaned.length >= 6) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r / 255, g / 255, b / 255];
    }
  }
  return [0, 0, 0];
}

/** OKLab -> gamut-safe #rrggbb hex string. */
export function oklabToHex(lab: Vec3): string {
  const srgb = oklabToSrgbClamped(lab[0], lab[1], lab[2]);
  return srgbToHex(srgb[0], srgb[1], srgb[2]);
}

/** #rgb / #rrggbb hex string -> OKLab. */
export function hexToOklab(hex: string): Vec3 {
  const [r, g, b] = hexToSrgb(hex);
  return srgbToOklab(r, g, b);
}
