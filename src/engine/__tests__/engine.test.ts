import { describe, expect, it } from 'vitest';
import { buildOutputFilename } from '../exporter';
import { applyLutTrilinearInPlace } from '../exportWorker';

function makeIdentityLut(size: number): Float32Array {
  const data = new Float32Array(size * size * size * 3);
  const inv = 1 / (size - 1);
  let ptr = 0;
  for (let b = 0; b < size; b++) {
    for (let g = 0; g < size; g++) {
      for (let r = 0; r < size; r++) {
        data[ptr++] = r * inv;
        data[ptr++] = g * inv;
        data[ptr++] = b * inv;
      }
    }
  }
  return data;
}

describe('buildOutputFilename', () => {
  it('appends suffix and replaces extension safely', () => {
    expect(buildOutputFilename('01_editorial_ref.png', '_synced', 'jpg')).toBe(
      '01_editorial_ref_synced.jpg'
    );
    expect(buildOutputFilename('poster.v2.final.webp', '_graded', '.PNG')).toBe(
      'poster.v2.final_graded.png'
    );
  });

  it('sanitizes invalid filename characters and deduplicates case-insensitively', () => {
    const used = new Set<string>();
    expect(buildOutputFilename('shot:01*?.png', '_sync', 'png', used)).toBe('shot_01___sync.png');
    expect(buildOutputFilename('SHOT:01*?.jpg', '_sync', 'png', used)).toBe(
      'SHOT_01___sync_2.png'
    );
    expect(buildOutputFilename('shot:01*?.webp', '_sync', 'png', used)).toBe(
      'shot_01___sync_3.png'
    );
  });
});

describe('applyLutTrilinearInPlace', () => {
  it('reproduces all RGB values identically under an identity 33^3 LUT while preserving alpha byte-for-byte', () => {
    const size = 33;
    const identity = makeIdentityLut(size);
    const pixels = new Uint8ClampedArray([
      0, 0, 0, 255,
      255, 255, 255, 255,
      123, 45, 210, 128,
      200, 150, 50, 1,
      99, 88, 77, 0,
    ]);
    const original = new Uint8ClampedArray(pixels);

    applyLutTrilinearInPlace(pixels, identity, size);

    expect(Array.from(pixels)).toEqual(Array.from(original));
  });

  it('applies non-trivial channel swap LUT accurately without altering alpha', () => {
    const size = 33;
    const swap = new Float32Array(size * size * size * 3);
    const inv = 1 / (size - 1);
    let ptr = 0;
    for (let b = 0; b < size; b++) {
      for (let g = 0; g < size; g++) {
        for (let r = 0; r < size; r++) {
          // Swap R and B, invert G
          swap[ptr++] = b * inv;
          swap[ptr++] = 1 - g * inv;
          swap[ptr++] = r * inv;
        }
      }
    }

    const pixels = new Uint8ClampedArray([
      32, 100, 224, 173,
      255, 0, 64, 42,
      180, 90, 10, 0,
    ]);

    applyLutTrilinearInPlace(pixels, swap, size);

    expect(pixels[0]).toBe(224);
    expect(pixels[1]).toBe(155);
    expect(pixels[2]).toBe(32);
    expect(pixels[3]).toBe(173);

    expect(pixels[4]).toBe(64);
    expect(pixels[5]).toBe(255);
    expect(pixels[6]).toBe(255);
    expect(pixels[7]).toBe(42);

    // Fully transparent pixel untouched
    expect(pixels[8]).toBe(180);
    expect(pixels[9]).toBe(90);
    expect(pixels[10]).toBe(10);
    expect(pixels[11]).toBe(0);
  });
});
