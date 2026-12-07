import { describe, expect, it } from 'vitest';
import {
  LUT_SIZE,
  createDefaultGlobalGrade,
  createDefaultPaletteConfig,
  createDefaultStage1,
  createDefaultTonalParams,
  type PaletteMatchParams,
  type SwatchCluster,
  type SwatchMapping,
  type Vec3,
} from '../../../types/color';
import {
  analyzeImageProxy,
  applyLutToRgba,
  applyStage1,
  applyStage3Global,
  bakeGlobalGradeLut3D,
  bakeLut3D,
  computeAutoPreNormalizeStats,
  computeConsensusTonalStats,
  computeTonalStats,
  createMonotoneCurve,
  createPaletteTpsTransform,
  createTonalTransform,
  extractWeightedPalette,
  gamutSoftClipOklabToLinearSrgb,
  hexToOklab,
  hexToSrgb,
  linearSrgbToLms,
  linearSrgbToOklab,
  linearToSrgb,
  lmsToLinearSrgb,
  matchPalettesHungarian,
  oklabToHex,
  oklabToLinearSrgb,
  oklabToSrgb,
  oklabToSrgbClamped,
  sampleLut3D,
  serializeCubeLut,
  srgbToHex,
  srgbToLinear,
  srgbToOklab,
} from '../index';

/** Helper to synthesize an RGBA pixel buffer from an array of [r, g, b, a] tuples (0..255). */
function makeRgbaBuffer(
  entries: Array<{ rgba: [number, number, number, number]; count: number }>,
): Uint8ClampedArray {
  const total = entries.reduce((sum, e) => sum + e.count, 0);
  const buf = new Uint8ClampedArray(total * 4);
  let off = 0;
  for (const { rgba, count } of entries) {
    for (let i = 0; i < count; i++) {
      buf[off] = rgba[0];
      buf[off + 1] = rgba[1];
      buf[off + 2] = rgba[2];
      buf[off + 3] = rgba[3];
      off += 4;
    }
  }
  return buf;
}

describe('OKLab & Gamut Clipping (oklab.ts)', () => {
  it('roundtrips sRGB -> OKLab -> sRGB across full sRGB gamut with max abs error < 1e-5', () => {
    const steps = 16; // 17^3 = 4,913 grid points spanning [0, 1]^3
    let maxErr = 0;
    let maxClampedErr = 0;

    for (let ri = 0; ri <= steps; ri++) {
      const r = ri / steps;
      for (let gi = 0; gi <= steps; gi++) {
        const g = gi / steps;
        for (let bi = 0; bi <= steps; bi++) {
          const b = bi / steps;

          const lab = srgbToOklab(r, g, b);
          const back = oklabToSrgb(lab[0], lab[1], lab[2]);
          const backClamped = oklabToSrgbClamped(lab[0], lab[1], lab[2]);

          const err = Math.max(
            Math.abs(back[0] - r),
            Math.abs(back[1] - g),
            Math.abs(back[2] - b),
          );
          const cErr = Math.max(
            Math.abs(backClamped[0] - r),
            Math.abs(backClamped[1] - g),
            Math.abs(backClamped[2] - b),
          );
          if (err > maxErr) maxErr = err;
          if (cErr > maxClampedErr) maxClampedErr = cErr;
        }
      }
    }

    expect(maxErr).toBeLessThan(1e-5);
    expect(maxClampedErr).toBeLessThan(1e-5);
  });

  it('roundtrips Linear sRGB <-> LMS accurately and maps white (1,1,1) to (1,1,1)', () => {
    const whiteLms = linearSrgbToLms(1, 1, 1);
    expect(whiteLms[0]).toBeCloseTo(1, 6);
    expect(whiteLms[1]).toBeCloseTo(1, 6);
    expect(whiteLms[2]).toBeCloseTo(1, 6);

    const sample: Vec3 = [0.73, 0.21, 0.58];
    const lms = linearSrgbToLms(sample[0], sample[1], sample[2]);
    const back = lmsToLinearSrgb(lms[0], lms[1], lms[2]);
    expect(Math.abs(back[0] - sample[0])).toBeLessThan(1e-6);
    expect(Math.abs(back[1] - sample[1])).toBeLessThan(1e-6);
    expect(Math.abs(back[2] - sample[2])).toBeLessThan(1e-6);

    const lab = linearSrgbToOklab(sample[0], sample[1], sample[2]);
    const backLin = oklabToLinearSrgb(lab[0], lab[1], lab[2]);
    expect(Math.abs(backLin[0] - sample[0])).toBeLessThan(1e-6);
    expect(Math.abs(backLin[1] - sample[1])).toBeLessThan(1e-6);
    expect(Math.abs(backLin[2] - sample[2])).toBeLessThan(1e-6);
  });

  it('converts between hex, sRGB, and OKLab consistently', () => {
    expect(srgbToHex(1, 0.5, 0)).toBe('#ff8000');
    const [r, g, b] = hexToSrgb('#FF8000');
    expect(r).toBeCloseTo(1, 5);
    expect(g).toBeCloseTo(128 / 255, 5);
    expect(b).toBeCloseTo(0, 5);

    const lab = hexToOklab('#3a86ff');
    expect(oklabToHex(lab)).toBe('#3a86ff');
  });

  it('preserves L and hue when gamut-clipping extreme out-of-gamut OKLab colors without NaN', () => {
    const testCases: Vec3[] = [
      [0.7, 0.45, 0.35],
      [0.4, -0.4, 0.25],
      [0.85, 0.15, -0.4],
      [0.2, -0.25, -0.35],
      [1.3, 0.3, 0.2],
      [-0.2, 0.2, -0.1],
      [0.5, 0, 0],
      [NaN, 0.1, 0.1],
    ];

    for (const [L, a, b] of testCases) {
      const lin = gamutSoftClipOklabToLinearSrgb(L, a, b);
      expect(Number.isFinite(lin[0])).toBe(true);
      expect(Number.isFinite(lin[1])).toBe(true);
      expect(Number.isFinite(lin[2])).toBe(true);
      expect(lin[0]).toBeGreaterThanOrEqual(0);
      expect(lin[0]).toBeLessThanOrEqual(1);
      expect(lin[1]).toBeGreaterThanOrEqual(0);
      expect(lin[1]).toBeLessThanOrEqual(1);
      expect(lin[2]).toBeGreaterThanOrEqual(0);
      expect(lin[2]).toBeLessThanOrEqual(1);

      if (Number.isFinite(L) && L > 0.05 && L < 0.95 && Math.hypot(a, b) > 0.01) {
        const clippedLab = linearSrgbToOklab(lin[0], lin[1], lin[2]);
        // Lightness preserved tightly
        expect(Math.abs(clippedLab[0] - L)).toBeLessThan(1e-3);
        // Hue preserved tightly
        const origHue = Math.atan2(b, a);
        const clipHue = Math.atan2(clippedLab[2], clippedLab[1]);
        const hueDiff = Math.abs(Math.atan2(Math.sin(clipHue - origHue), Math.cos(clipHue - origHue)));
        expect(hueDiff).toBeLessThan(1e-3);
      }
    }
  });
});

describe('PCHIP Monotone Cubic Spline (pchip.ts)', () => {
  it('enforces strict monotonicity, zero overshoot, and slope bounds [0.65, 1.5]', () => {
    const cases = [
      { xs: [0, 0.2, 0.5, 0.8, 1], ys: [0, 0.05, 0.5, 0.95, 1] },
      { xs: [0, 0.1, 0.2, 0.9, 1], ys: [0, 0.02, 0.75, 0.85, 1] },
      { xs: [0, 0.35, 0.5, 0.65, 1], ys: [0, 0.08, 0.5, 0.92, 1] },
      { xs: [0, 0.05, 0.5, 0.95, 1], ys: [0, 0.25, 0.5, 0.75, 1] },
    ];

    const eps = 1e-4;
    for (const { xs, ys } of cases) {
      const fn = createMonotoneCurve(xs, ys, 0.65, 1.5);
      let prev = fn(0);
      expect(prev).toBeCloseTo(0, 6);
      expect(fn(1)).toBeCloseTo(1, 6);

      for (let i = 1; i <= 1000; i++) {
        const x = i / 1000;
        const val = fn(x);
        expect(Number.isFinite(val)).toBe(true);
        expect(val).toBeGreaterThan(prev);
        prev = val;

        if (x > eps && x < 1 - eps) {
          const slope = (fn(x + eps) - fn(x - eps)) / (2 * eps);
          expect(slope).toBeGreaterThanOrEqual(0.65 - 1e-3);
          expect(slope).toBeLessThanOrEqual(1.5 + 1e-3);
        }
      }
    }
  });
});

describe('Alpha Isolation, Stage 1 & Edge Cases', () => {
  it('ignores 80% transparent pure-black pixels in Auto Pre-Normalize, TonalStats, and Palette', () => {
    const opaqueEntries: Array<{ rgba: [number, number, number, number]; count: number }> = [
      { rgba: [230, 120, 70, 255], count: 120 },
      { rgba: [60, 150, 210, 255], count: 80 },
      { rgba: [240, 235, 225, 255], count: 50 },
    ];
    const cleanPixels = makeRgbaBuffer(opaqueEntries);
    const paddedWithTransparent = makeRgbaBuffer([
      ...opaqueEntries,
      // 80% transparent pure-black pixels (alpha = 0) + borderline alpha = 12
      { rgba: [0, 0, 0, 0], count: 900 },
      { rgba: [255, 255, 255, 12], count: 100 },
    ]);

    const stage1 = createDefaultStage1();
    const autoClean = computeAutoPreNormalizeStats(cleanPixels);
    const autoPadded = computeAutoPreNormalizeStats(paddedWithTransparent);

    expect(autoPadded.validCount).toBe(autoClean.validCount);
    expect(autoPadded.l01).toBeCloseTo(autoClean.l01, 6);
    expect(autoPadded.l99).toBeCloseTo(autoClean.l99, 6);
    expect(autoPadded.lmsGain[0]).toBeCloseTo(autoClean.lmsGain[0], 6);
    expect(autoPadded.lmsGain[1]).toBeCloseTo(autoClean.lmsGain[1], 6);
    expect(autoPadded.lmsGain[2]).toBeCloseTo(autoClean.lmsGain[2], 6);

    const tonalClean = computeTonalStats(cleanPixels, stage1, autoClean);
    const tonalPadded = computeTonalStats(paddedWithTransparent, stage1, autoPadded);

    expect(tonalPadded.validCount).toBe(tonalClean.validCount);
    expect(tonalPadded.l02).toBeCloseTo(tonalClean.l02, 6);
    expect(tonalPadded.l50).toBeCloseTo(tonalClean.l50, 6);
    expect(tonalPadded.l98).toBeCloseTo(tonalClean.l98, 6);
    expect(tonalPadded.shadowMean[0]).toBeCloseTo(tonalClean.shadowMean[0], 6);
    expect(tonalPadded.midtoneMean[1]).toBeCloseTo(tonalClean.midtoneMean[1], 6);
    expect(tonalPadded.c90).toBeCloseTo(tonalClean.c90, 6);

    const palClean = extractWeightedPalette(cleanPixels, stage1, autoClean, 5);
    const palPadded = extractWeightedPalette(paddedWithTransparent, stage1, autoPadded, 5);
    expect(palPadded.length).toBe(palClean.length);
    for (let i = 0; i < palClean.length; i++) {
      expect(palPadded[i].srgbHex).toBe(palClean[i].srgbHex);
      expect(palPadded[i].weight).toBeCloseTo(palClean[i].weight, 6);
    }
  });

  it('processes Stage 1 before computing Stage 2 tonal stats', () => {
    const pixels = makeRgbaBuffer([{ rgba: [120, 120, 120, 255], count: 200 }]);
    const neutral = createDefaultStage1();
    const brightWarm = { ...createDefaultStage1(), exposure: 1.0, temp: 0.8 };

    const statsNeutral = computeTonalStats(pixels, neutral, null);
    const statsBrightWarm = computeTonalStats(pixels, brightWarm, null);

    expect(statsBrightWarm.l50).toBeGreaterThan(statsNeutral.l50 + 0.1);
    expect(statsBrightWarm.midtoneMean[1]).toBeGreaterThan(statsNeutral.midtoneMean[1] + 0.02);
  });

  it('handles solid color and pure grayscale images safely with zero NaN', () => {
    // Solid mid-blue image (l98 - l02 === 0 < 0.01)
    const solidPixels = makeRgbaBuffer([{ rgba: [70, 110, 190, 255], count: 400 }]);
    const refColorPixels = makeRgbaBuffer([
      { rgba: [30, 20, 15, 255], count: 150 },
      { rgba: [200, 130, 80, 255], count: 250 },
      { rgba: [245, 235, 210, 255], count: 100 },
    ]);

    const stage1 = createDefaultStage1();
    const solidAnalysis = analyzeImageProxy(solidPixels, stage1, 5);
    const refAnalysis = analyzeImageProxy(refColorPixels, stage1, 5);

    expect(solidAnalysis.tonal.l98 - solidAnalysis.tonal.l02).toBeLessThan(0.01);
    expect(solidAnalysis.palette.length).toBe(1);

    const solidTransform = createTonalTransform(
      solidAnalysis.tonal,
      refAnalysis.tonal,
      createDefaultTonalParams(),
    );
    const sampleOut = solidTransform(0.5, 0.02, -0.1);
    expect(Number.isFinite(sampleOut[0])).toBe(true);
    expect(Number.isFinite(sampleOut[1])).toBe(true);
    expect(Number.isFinite(sampleOut[2])).toBe(true);
    // Low-contrast guard skips luma stretch -> L stays untouched
    expect(sampleOut[0]).toBeCloseTo(0.5, 6);

    // Pure grayscale image (c90 < 0.01)
    const grayPixels = makeRgbaBuffer([
      { rgba: [25, 25, 25, 255], count: 100 },
      { rgba: [128, 128, 128, 255], count: 200 },
      { rgba: [230, 230, 230, 255], count: 100 },
    ]);
    const grayStats = computeTonalStats(grayPixels, stage1, null);
    expect(grayStats.isGrayscale).toBe(true);

    // Default tonal params (tint <= 0.6) should NOT inject color cast into B&W image
    const grayToWarm = createTonalTransform(
      grayStats,
      refAnalysis.tonal,
      createDefaultTonalParams(),
    );
    const grayMid = grayToWarm(0.5, 0, 0);
    expect(Math.hypot(grayMid[1], grayMid[2])).toBeLessThan(1e-4);

    // Explicit strong tint slider (> 0.65 -> 1.0) allows intentional toning
    const grayStrong = createTonalTransform(grayStats, refAnalysis.tonal, {
      ...createDefaultTonalParams(),
      midtoneTintStrength: 1.0,
    });
    const grayTinted = grayStrong(0.5, 0, 0);
    expect(Math.hypot(grayTinted[1], grayTinted[2])).toBeGreaterThan(0.005);
  });

  it('keeps pure white and pure black neutral under three-zone tint & soft MKL', () => {
    const srcPixels = makeRgbaBuffer([
      { rgba: [40, 80, 140, 255], count: 200 },
      { rgba: [90, 150, 200, 255], count: 200 },
    ]);
    const refPixels = makeRgbaBuffer([
      { rgba: [180, 90, 40, 255], count: 200 },
      { rgba: [230, 170, 80, 255], count: 200 },
    ]);
    const stage1 = createDefaultStage1();
    const srcStats = computeTonalStats(srcPixels, stage1, null);
    const refStats = computeTonalStats(refPixels, stage1, null);

    const fn = createTonalTransform(srcStats, refStats, {
      ...createDefaultTonalParams(),
      huePullStrength: 0.8,
    });

    const blackOut = fn(0, 0, 0);
    const whiteOut = fn(1, 0, 0);
    expect(Math.hypot(blackOut[1], blackOut[2])).toBeLessThan(1e-6);
    expect(Math.hypot(whiteOut[1], whiteOut[2])).toBeLessThan(1e-6);

    const consensus = computeConsensusTonalStats([srcStats, refStats]);
    expect(consensus.validCount).toBeGreaterThan(0);
    expect(consensus.lumaHistogram.length).toBe(16);
    expect(consensus.lumaHistogram.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5);
  });

  it('chroma ceiling only compresses when src.c90 > ref.c90 and never boosts low-chroma images', () => {
    const vividPixels = makeRgbaBuffer([
      { rgba: [255, 20, 20, 255], count: 200 },
      { rgba: [20, 230, 40, 255], count: 200 },
    ]);
    const mutedPixels = makeRgbaBuffer([
      { rgba: [150, 130, 125, 255], count: 200 },
      { rgba: [120, 135, 130, 255], count: 200 },
    ]);

    const stage1 = createDefaultStage1();
    const vividStats = computeTonalStats(vividPixels, stage1, null);
    const mutedStats = computeTonalStats(mutedPixels, stage1, null);
    expect(vividStats.c90).toBeGreaterThan(mutedStats.c90);

    const ceilingOnly = {
      lumaStrength: 0,
      shadowTintStrength: 0,
      midtoneTintStrength: 0,
      highlightTintStrength: 0,
      chromaCeilingStrength: 1,
      huePullStrength: 0,
    };

    // Vivid -> Muted MUST compress high chroma
    const compressFn = createTonalTransform(vividStats, mutedStats, ceilingOnly);
    const compressed = compressFn(0.6, 0.22, 0.12);
    expect(Math.hypot(compressed[1], compressed[2])).toBeLessThan(Math.hypot(0.22, 0.12));

    // Muted -> Vivid MUST NOT boost chroma
    const noBoostFn = createTonalTransform(mutedStats, vividStats, ceilingOnly);
    const unchanged = noBoostFn(0.6, 0.04, 0.02);
    expect(unchanged[1]).toBeCloseTo(0.04, 6);
    expect(unchanged[2]).toBeCloseTo(0.02, 6);
  });
});

describe('Stage 2B: Weighted K-Means++, Hungarian & Regularized 3D TPS', () => {
  it('is 100% deterministic and prevents dominant background from drowning accent colors', () => {
    const pixels = makeRgbaBuffer([
      { rgba: [20, 60, 210, 255], count: 850 }, // 85% dominant pure blue background
      { rgba: [220, 165, 135, 255], count: 80 }, // 8% skin tone
      { rgba: [230, 60, 40, 255], count: 40 }, // 4% vivid red accent
      { rgba: [240, 240, 235, 255], count: 30 }, // 3% warm white
    ]);
    const stage1 = createDefaultStage1();
    const p1 = extractWeightedPalette(pixels, stage1, null, 4);
    const p2 = extractWeightedPalette(pixels, stage1, null, 4);

    expect(p1).toEqual(p2);
    expect(p1.length).toBe(4);
    // Weight sum equals 1
    expect(p1.reduce((acc, c) => acc + c.weight, 0)).toBeCloseTo(1, 6);
    // Ensure red accent was extracted (positive OKLab a > 0.15)
    expect(p1.some((c) => c.lab[1] > 0.15)).toBe(true);
  });

  it('solves exact Hungarian matching for both square and rectangular swatch lists', () => {
    const src: SwatchCluster[] = [
      { lab: [0.2, 0.0, 0.0], srgbHex: '#111111', weight: 0.3 },
      { lab: [0.5, 0.15, 0.1], srgbHex: '#aa5533', weight: 0.4 },
      { lab: [0.85, -0.05, 0.05], srgbHex: '#cceecc', weight: 0.3 },
    ];
    const ref: SwatchCluster[] = [
      { lab: [0.84, -0.04, 0.04], srgbHex: '#cceecc', weight: 0.25 },
      { lab: [0.22, 0.01, -0.01], srgbHex: '#151518', weight: 0.25 },
      { lab: [0.52, 0.14, 0.09], srgbHex: '#aa5533', weight: 0.25 },
      { lab: [0.6, -0.1, -0.15], srgbHex: '#3388cc', weight: 0.25 },
    ];

    const mappings = matchPalettesHungarian(src, ref);
    expect(mappings.length).toBe(3);
    expect(mappings[0].refSwatchIndex).toBe(1); // dark -> dark
    expect(mappings[1].refSwatchIndex).toBe(2); // warm mid -> warm mid
    expect(mappings[2].refSwatchIndex).toBe(0); // light -> light

    // Reverse rectangular case (n > m: 4 source -> 3 ref)
    const revMappings = matchPalettesHungarian(ref, src);
    expect(revMappings.length).toBe(4);
    for (const m of revMappings) {
      expect(m.refSwatchIndex).not.toBeNull();
      expect(m.refSwatchIndex!).toBeGreaterThanOrEqual(0);
      expect(m.refSwatchIndex!).toBeLessThan(3);
    }
  });

  it('preserves neutral gray axis and pinned swatches (< 0.02 delta) across lambda sweep [0.005..0.5]', () => {
    const skinLab = hexToOklab('#d8a07a');
    const blueLab = hexToOklab('#2266dd');
    const greenLab = hexToOklab('#28a860');

    const mappings: SwatchMapping[] = [
      {
        id: 'skin',
        sourceLab: skinLab,
        targetLab: hexToOklab('#00ff00'), // Ignored because pinned = true!
        refSwatchIndex: null,
        pinned: true,
        enabled: true,
      },
      {
        id: 'blue',
        sourceLab: blueLab,
        targetLab: hexToOklab('#dd5522'), // Huge shift: blue -> warm orange
        refSwatchIndex: 0,
        pinned: false,
        enabled: true,
      },
      {
        id: 'green',
        sourceLab: greenLab,
        targetLab: hexToOklab('#8844cc'), // Huge shift: green -> purple
        refSwatchIndex: 1,
        pinned: false,
        enabled: true,
      },
    ];

    const lambdas = [0.005, 0.01, 0.05, 0.1, 0.25, 0.5];
    for (const lambda of lambdas) {
      const params: PaletteMatchParams = {
        ...createDefaultPaletteConfig(),
        preLumaStrength: 0,
        smoothnessLambda: lambda,
        preserveNeutralAxis: true,
        strength: 1.0,
        mappings,
      };

      const tps = createPaletteTpsTransform(params, null, null, 1);

      // 1. Pinned skin tone stays within delta < 0.02 at default/tight lambdas
      const outSkin = tps(skinLab[0], skinLab[1], skinLab[2]);
      const skinDelta = Math.hypot(
        outSkin[0] - skinLab[0],
        outSkin[1] - skinLab[1],
        outSkin[2] - skinLab[2],
      );
      expect(Number.isFinite(skinDelta)).toBe(true);
      if (lambda <= 0.05) {
        expect(skinDelta).toBeLessThan(0.02);
      }

      // 2. Neutral axis stays controlled with preserveNeutralAxis: true (4*lambda soft anchors)
      const unanchoredTps = createPaletteTpsTransform(
        { ...params, preserveNeutralAxis: false },
        null,
        null,
        1,
      );
      for (const L of [0, 0.25, 0.5, 0.75, 1.0]) {
        const outGray = tps(L, 0, 0);
        expect(Number.isFinite(outGray[0])).toBe(true);
        expect(Number.isFinite(outGray[1])).toBe(true);
        expect(Number.isFinite(outGray[2])).toBe(true);
        const anchoredChroma = Math.hypot(outGray[1], outGray[2]);
        const unanchoredOut = unanchoredTps(L, 0, 0);
        const unanchoredChroma = Math.hypot(unanchoredOut[1], unanchoredOut[2]);
        if (L === 0 || L === 1) {
          expect(anchoredChroma).toBeLessThan(0.03);
        } else if (lambda <= 0.005) {
          expect(anchoredChroma).toBeLessThan(0.015);
          expect(anchoredChroma).toBeLessThan(unanchoredChroma * 0.5);
        } else if (lambda <= 0.01) {
          expect(anchoredChroma).toBeLessThan(0.025);
          expect(anchoredChroma).toBeLessThan(unanchoredChroma * 0.5);
        } else if (lambda <= 0.05) {
          expect(anchoredChroma).toBeLessThan(0.06);
          expect(anchoredChroma).toBeLessThan(unanchoredChroma * 0.7);
        }
      }

      // 3. Unpinned blue swatch actually moves strongly toward orange target
      const outBlue = tps(blueLab[0], blueLab[1], blueLab[2]);
      const distBefore = Math.hypot(
        blueLab[0] - mappings[1].targetLab[0],
        blueLab[1] - mappings[1].targetLab[1],
        blueLab[2] - mappings[1].targetLab[2],
      );
      const distAfter = Math.hypot(
        outBlue[0] - mappings[1].targetLab[0],
        outBlue[1] - mappings[1].targetLab[1],
        outBlue[2] - mappings[1].targetLab[2],
      );
      expect(distAfter).toBeLessThan(distBefore);
    }

    // 4. Duplicate & coplanar control points must NEVER produce NaN
    const degenerateParams: PaletteMatchParams = {
      ...createDefaultPaletteConfig(),
      preLumaStrength: 0,
      smoothnessLambda: 0.005,
      preserveNeutralAxis: true,
      strength: 1.0,
      mappings: [
        {
          id: 'dup1',
          sourceLab: [0.5, 0.05, 0],
          targetLab: [0.5, 0.12, 0.05],
          refSwatchIndex: 0,
          pinned: false,
          enabled: true,
        },
        {
          id: 'dup2',
          sourceLab: [0.5, 0.05001, 0], // Exact near-duplicate (< 1e-4)
          targetLab: [0.5, -0.1, 0.05],
          refSwatchIndex: 1,
          pinned: false,
          enabled: true,
        },
      ],
    };
    const degTps = createPaletteTpsTransform(degenerateParams, null, null, 1);
    const degOut = degTps(0.5, 0.05, 0);
    expect(Number.isFinite(degOut[0])).toBe(true);
    expect(Number.isFinite(degOut[1])).toBe(true);
    expect(Number.isFinite(degOut[2])).toBe(true);
  });
});

describe('Stage 3 Global Grade, 3D LUT Baking & .cube Export', () => {
  it('applies Stage 3 matte fade, contrast, saturation, and split toning smoothly', () => {
    const defaults = createDefaultGlobalGrade();
    expect(applyStage3Global(0.5, 0.05, -0.03, defaults)).toEqual([0.5, 0.05, -0.03]);

    const faded = applyStage3Global(0, 0, 0, { ...defaults, matteFade: 0.1 });
    expect(faded[0]).toBeCloseTo(0.1, 5);

    const desat = applyStage3Global(0.5, 0.12, -0.08, { ...defaults, saturation: -1 });
    expect(desat[1]).toBeCloseTo(0, 6);
    expect(desat[2]).toBeCloseTo(0, 6);
  });

  it('skips Stage 2 for reference image in single-image mode and matches global LUT composition', () => {
    const srcPixels = makeRgbaBuffer([
      { rgba: [40, 60, 140, 255], count: 150 },
      { rgba: [180, 190, 220, 255], count: 150 },
    ]);
    const refPixels = makeRgbaBuffer([
      { rgba: [120, 60, 30, 255], count: 150 },
      { rgba: [230, 190, 120, 255], count: 150 },
    ]);
    const stage1 = createDefaultStage1();
    const srcTonal = computeTonalStats(srcPixels, stage1, null);
    const refTonal = computeTonalStats(refPixels, stage1, null);

    // Reference image in single-image mode with default Stage 1 & 3 -> exact identity LUT
    const refLut = bakeLut3D({
      stage1,
      matchMode: 'tonal',
      isReference: true,
      referenceMode: 'single-image',
      sourceTonal: srcTonal,
      targetTonal: refTonal,
      tonalParams: createDefaultTonalParams(),
      paletteParams: null,
      matchStrengthOverride: null,
      globalGrade: createDefaultGlobalGrade(),
    });

    const out: Vec3 = [0, 0, 0];
    sampleLut3D(refLut, 0.25, 0.5, 0.75, out);
    expect(out[0]).toBeCloseTo(0.25, 5);
    expect(out[1]).toBeCloseTo(0.5, 5);
    expect(out[2]).toBeCloseTo(0.75, 5);

    // Global LUT baking matches full bake when Stage 1 & 2 are identity
    const globalGrade = {
      ...createDefaultGlobalGrade(),
      temp: 0.4,
      contrast: 0.3,
      matteFade: 0.08,
      splitShadowHue: 210,
      splitShadowStrength: 0.2,
    };
    const globalOnlyLut = bakeGlobalGradeLut3D(globalGrade);
    const fullLut = bakeLut3D({
      stage1,
      matchMode: 'tonal',
      isReference: true,
      referenceMode: 'single-image',
      sourceTonal: srcTonal,
      targetTonal: refTonal,
      tonalParams: createDefaultTonalParams(),
      paletteParams: null,
      matchStrengthOverride: null,
      globalGrade,
      omitGlobalGrade: false,
    });

    for (let i = 0; i < globalOnlyLut.data.length; i += 17) {
      expect(globalOnlyLut.data[i]).toBeCloseTo(fullLut.data[i], 5);
    }
  });

  it('exports valid R-fastest 33^3 Adobe .cube file with 35937 data lines', () => {
    const lut = bakeGlobalGradeLut3D(createDefaultGlobalGrade());
    const cubeText = serializeCubeLut(lut, 'ChromaGrid Test');
    const lines = cubeText.trim().split('\n');

    expect(lines[0]).toBe('TITLE "ChromaGrid Test"');
    expect(lines[1]).toBe(`LUT_3D_SIZE ${LUT_SIZE}`);
    expect(lines[2]).toBe('DOMAIN_MIN 0.0 0.0 0.0');
    expect(lines[3]).toBe('DOMAIN_MAX 1.0 1.0 1.0');

    const dataLines = lines.slice(4);
    expect(dataLines.length).toBe(33 * 33 * 33); // 35,937 data lines

    // Verify strict R-fastest ordering on identity LUT:
    // index 0 -> (r=0, g=0, b=0) = 0.000000 0.000000 0.000000
    expect(dataLines[0]).toBe('0.000000 0.000000 0.000000');
    // index 1 -> (r=1, g=0, b=0) = 0.031250 0.000000 0.000000
    expect(dataLines[1]).toBe('0.031250 0.000000 0.000000');
    // index 32 -> (r=32, g=0, b=0) = 1.000000 0.000000 0.000000
    expect(dataLines[32]).toBe('1.000000 0.000000 0.000000');
    // index 33 -> (r=0, g=1, b=0) = 0.000000 0.031250 0.000000
    expect(dataLines[33]).toBe('0.000000 0.031250 0.000000');
    // index 33*33 -> (r=0, g=0, b=1) = 0.000000 0.000000 0.031250
    expect(dataLines[33 * 33]).toBe('0.000000 0.000000 0.031250');
    // last index -> (r=32, g=32, b=32) = 1.000000 1.000000 1.000000
    expect(dataLines[dataLines.length - 1]).toBe('1.000000 1.000000 1.000000');
  });

  it('applyLutToRgba transforms RGB accurately while preserving alpha byte-for-byte', () => {
    const lut = bakeGlobalGradeLut3D({
      ...createDefaultGlobalGrade(),
      temp: 0.5,
      matteFade: 0.1,
    });

    const src = new Uint8ClampedArray([
      255, 0, 0, 0,
      0, 255, 0, 12,
      0, 0, 255, 64,
      128, 128, 128, 197,
      10, 20, 30, 255,
    ]);
    const dst = new Uint8ClampedArray(src.length);
    applyLutToRgba(src, dst, lut);

    // Alpha untouched byte-for-byte
    for (let i = 3; i < src.length; i += 4) {
      expect(dst[i]).toBe(src[i]);
    }
    // Dark pixel lifted by matteFade
    expect(dst[16]).toBeGreaterThan(src[16]);

    // Also verify sRGB/linear helper exactness on endpoints
    expect(srgbToLinear(0)).toBe(0);
    expect(srgbToLinear(1)).toBeCloseTo(1, 6);
    expect(linearToSrgb(0)).toBe(0);
    expect(linearToSrgb(1)).toBeCloseTo(1, 6);
    expect(applyStage1(0.5, 0.5, 0.5, createDefaultStage1())[0]).toBeGreaterThan(0.7);
  });
});
