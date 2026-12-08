import { describe, expect, it } from 'vitest';
import {
  computeStageLayout,
  findBestVisualReorder,
  findInsertionTarget,
  reorderIdList,
} from '../stageLayout';

const MIXED_ITEMS = [
  { id: 'a', naturalWidth: 800, naturalHeight: 1200 }, // portrait 2:3
  { id: 'b', naturalWidth: 1600, naturalHeight: 900 }, // landscape 16:9
  { id: 'c', naturalWidth: 1000, naturalHeight: 1000 }, // square 1:1
  { id: 'd', naturalWidth: 900, naturalHeight: 1400 }, // tall portrait
  { id: 'e', naturalWidth: 1400, naturalHeight: 900 }, // landscape
  { id: 'f', naturalWidth: 1000, naturalHeight: 1200 }, // portrait
];

describe('computeStageLayout', () => {
  it('distributes mixed-aspect cards across all Masonry columns with zero negative gaps', () => {
    const res = computeStageLayout(MIXED_ITEMS, 'masonry', 1000, 4, 14);
    expect(res.orderedFrames.length).toBe(6);
    const usedCols = new Set(res.orderedFrames.map((f) => f.column));
    expect(usedCols.size).toBe(4);
    expect(res.totalHeight).toBeGreaterThan(0);

    // Every card preserves exact aspect ratio within 1px rounding
    for (const item of MIXED_ITEMS) {
      const f = res.frames.get(item.id)!;
      const expectedAspect = item.naturalWidth / item.naturalHeight;
      const actualAspect = f.width / f.height;
      expect(Math.abs(actualAspect - expectedAspect)).toBeLessThan(0.02);
    }
  });

  it('computes Uniform rows aligned at exact row max height without overlapping', () => {
    const res = computeStageLayout(MIXED_ITEMS, 'uniform', 960, 3, 16);
    expect(res.orderedFrames.length).toBe(6);
    const row0 = res.orderedFrames.slice(0, 3);
    const row1 = res.orderedFrames.slice(3, 6);
    const maxRow0H = Math.max(...row0.map((f) => f.height));
    for (const f of row1) {
      expect(f.y).toBe(maxRow0H + 16);
    }
  });

  it('computes Justified rows preserving natural aspect ratios and full-width complete rows', () => {
    const res = computeStageLayout(MIXED_ITEMS, 'justified', 960, 3, 14);
    expect(res.orderedFrames.length).toBe(6);
    const row0 = res.orderedFrames.filter((f) => f.row === 0);
    const lastInRow0 = row0[row0.length - 1];
    expect(lastInRow0.x + lastInRow0.width).toBe(960);
  });
});

describe('reorderIdList & findInsertionTarget', () => {
  it('inserts strictly before or after targetId', () => {
    expect(reorderIdList(['a', 'b', 'c', 'd'], 'a', 'c', 'before')).toEqual(['b', 'a', 'c', 'd']);
    expect(reorderIdList(['a', 'b', 'c', 'd'], 'a', 'c', 'after')).toEqual(['b', 'c', 'a', 'd']);
    expect(reorderIdList(['a', 'b', 'c', 'd'], 'd', 'b', 'before')).toEqual(['a', 'd', 'b', 'c']);
  });

  it('produces horizontal hairline in Masonry and vertical hairline in Justified', () => {
    const masonry = computeStageLayout(MIXED_ITEMS, 'masonry', 960, 3, 14);
    const targetB = masonry.frames.get('b')!;
    const hitM = findInsertionTarget(
      targetB.x + targetB.width / 2,
      targetB.y + 10,
      masonry.orderedFrames,
      'a',
      'masonry',
      14
    );
    expect(hitM?.targetId).toBe('b');
    expect(hitM?.side).toBe('before');
    expect(hitM?.hairline.orientation).toBe('horizontal');

    const justified = computeStageLayout(MIXED_ITEMS, 'justified', 960, 3, 14);
    const targetC = justified.frames.get('c')!;
    const hitJ = findInsertionTarget(
      targetC.x + targetC.width - 8,
      targetC.y + targetC.height / 2,
      justified.orderedFrames,
      'a',
      'justified',
      14
    );
    expect(hitJ?.targetId).toBe('c');
    expect(hitJ?.side).toBe('after');
    expect(hitJ?.hairline.orientation).toBe('vertical');
  });

  it('solves cross-column Masonry drop when source (idx 4, col 0) is dragged onto adjacent-index target (idx 5, col 2)', () => {
    // Exact reproduction of the user-reported 6-poster Masonry screenshot:
    // col0: Analogue (tall) + Solstice (idx 4)
    // col1: Nocturne (wide) + Hyperdrive (wide)
    // col2: Metro (tall) + Chroma cutout (idx 5)
    const posterSet = [
      { id: 'analogue', naturalWidth: 900, naturalHeight: 1120 },
      { id: 'nocturne', naturalWidth: 1200, naturalHeight: 800 },
      { id: 'metro', naturalWidth: 900, naturalHeight: 1120 },
      { id: 'hyperdrive', naturalWidth: 1200, naturalHeight: 800 },
      { id: 'solstice', naturalWidth: 1200, naturalHeight: 800 },
      { id: 'chroma', naturalWidth: 1000, naturalHeight: 1000 },
    ];
    const initial = computeStageLayout(posterSet, 'masonry', 1000, 3, 14);
    expect(initial.frames.get('solstice')?.column).toBe(0);
    expect(initial.frames.get('chroma')?.column).toBe(2);

    const bestOrder = findBestVisualReorder(
      posterSet,
      initial.frames,
      'solstice',
      'chroma',
      'masonry',
      1000,
      3,
      14
    );
    expect(bestOrder).not.toBeNull();

    const byId = new Map(posterSet.map((i) => [i.id, i]));
    const after = computeStageLayout(
      bestOrder!.map((id) => byId.get(id)!),
      'masonry',
      1000,
      3,
      14
    );

    // Solstice MUST land in col 2 (Chroma's old spot) and Chroma moves cleanly to col 0!
    expect(after.frames.get('solstice')?.column).toBe(2);
    expect(after.frames.get('solstice')?.x).toBe(initial.frames.get('chroma')?.x);
    expect(after.frames.get('solstice')?.y).toBe(initial.frames.get('chroma')?.y);
    expect(after.frames.get('chroma')?.column).toBe(0);
  });
});
