import type { GlobalGradeParams, Vec3 } from '../../types/color';
import { clamp, clamp01, smoothstep } from './oklab';

const DEG_TO_RAD = Math.PI / 180;
const TWO_PI = Math.PI * 2;

/** Returns true when all Stage 3 parameters are at neutral defaults. */
export function isGlobalGradeIdentity(params: GlobalGradeParams): boolean {
  return (
    params.temp === 0 &&
    params.tint === 0 &&
    params.contrast === 0 &&
    params.saturation === 0 &&
    params.matteFade === 0 &&
    params.splitShadowStrength === 0 &&
    params.splitHighlightStrength === 0
  );
}

/** Precomputed trig & scalar factors for fast Stage 3 evaluation. */
export interface PreparedGlobalGrade {
  isIdentity: boolean;
  tempShift: number;
  tintShift: number;
  contrast: number;
  satScale: number;
  matteFade: number;
  shadowA: number;
  shadowB: number;
  hasSplitShadow: boolean;
  highlightA: number;
  highlightB: number;
  hasSplitHighlight: boolean;
}

export function prepareGlobalGrade(params: GlobalGradeParams): PreparedGlobalGrade {
  const isIdentity = isGlobalGradeIdentity(params);
  const shadowAmp = clamp(params.splitShadowStrength, 0, 0.3) * 0.18;
  const shadowRad = params.splitShadowHue * DEG_TO_RAD;
  const highlightAmp = clamp(params.splitHighlightStrength, 0, 0.3) * 0.18;
  const highlightRad = params.splitHighlightHue * DEG_TO_RAD;

  return {
    isIdentity,
    tempShift: clamp(params.temp, -1, 1) * 0.06,
    tintShift: clamp(params.tint, -1, 1) * 0.06,
    contrast: clamp(params.contrast, -1, 1),
    satScale: Math.max(0, 1 + clamp(params.saturation, -1, 1)),
    matteFade: clamp(params.matteFade, 0, 0.15),
    shadowA: shadowAmp * Math.cos(shadowRad),
    shadowB: shadowAmp * Math.sin(shadowRad),
    hasSplitShadow: shadowAmp > 1e-6,
    highlightA: highlightAmp * Math.cos(highlightRad),
    highlightB: highlightAmp * Math.sin(highlightRad),
    hasSplitHighlight: highlightAmp > 1e-6,
  };
}

/** Hot-path Stage 3 Global Master Grade using precomputed constants. */
export function applyPreparedStage3Global(
  L: number,
  a: number,
  b: number,
  prep: PreparedGlobalGrade,
  out?: Vec3,
): Vec3 {
  const res: Vec3 = out ?? [L, a, b];
  if (prep.isIdentity) {
    res[0] = L;
    res[1] = a;
    res[2] = b;
    return res;
  }

  let outL = L;
  let outA = a * prep.satScale;
  let outB = b * prep.satScale;

  // 1. Global Contrast: smooth strictly monotone S-curve around L = 0.5
  if (prep.contrast !== 0) {
    const t = clamp01(outL);
    outL += -0.12 * prep.contrast * Math.sin(TWO_PI * t);
  }

  // 2. Global Temp / Tint in OKLab (b, a) with smooth endpoint roll-off
  if (prep.tempShift !== 0 || prep.tintShift !== 0) {
    const rolloff = smoothstep(0.0, 0.06, outL) * smoothstep(1.0, 0.94, outL);
    outA += rolloff * prep.tintShift;
    outB += rolloff * prep.tempShift;
  }

  // 3. Split Toning (Shadows & Highlights) with endpoint protection
  if (prep.hasSplitShadow) {
    const wS = smoothstep(0.55, 0.05, outL) * smoothstep(0.0, 0.04, outL);
    outA += wS * prep.shadowA;
    outB += wS * prep.shadowB;
  }

  if (prep.hasSplitHighlight) {
    const wH = smoothstep(0.45, 0.95, outL) * smoothstep(1.0, 0.96, outL);
    outA += wH * prep.highlightA;
    outB += wH * prep.highlightB;
  }

  // 4. Global Matte / Fade (smooth lift of shadow floor)
  if (prep.matteFade > 0) {
    const fade = prep.matteFade;
    const t = clamp01(outL);
    const lifted = fade + outL * (1 - fade) + 0.12 * fade * (1 - t) * (1 - t) * t;
    outL = lifted;
  }

  res[0] = outL;
  res[1] = outA;
  res[2] = outB;
  return res;
}

/**
 * Applies Stage 3 Global Master Grade in OKLab:
 * contrast S-curve, saturation scaling, global temp/tint, split toning, and matte fade.
 */
export function applyStage3Global(
  L: number,
  a: number,
  b: number,
  params: GlobalGradeParams,
  out?: Vec3,
): Vec3 {
  const prep = prepareGlobalGrade(params);
  return applyPreparedStage3Global(L, a, b, prep, out);
}
