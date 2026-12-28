import { describe, expect, it } from 'vitest';
import { guessInArea } from '@/services/firstGuess';
import { ImageFrame } from '@/types/domain';

/** A dark triangle on light sand: tip at (300, 100), base from 220 to 380 at y 300. */
function photo(tooth = true): ImageFrame {
  const [width, height] = [600, 400];
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dark = tooth && y >= 100 && y < 300 && Math.abs(x - 300) <= ((y - 100) / 200) * 80;
      const v = dark ? 50 : 200 + ((x * 7 + y * 13) % 9);
      data.set([v, v, v, 255], (y * width + x) * 4);
    }
  }
  return { width, height, data };
}

describe('first guess of the points', () => {
  it('finds the tip and both sides, in fractions of the whole photo', () => {
    const g = guessInArea(photo(), { x: 0.7, y: 0.8 }, { x: 0.3, y: 0.2 })!; // corners in any order
    expect(g.tip!.x).toBeCloseTo(0.5, 1);
    expect(Math.abs(g.tip!.y - 0.25)).toBeLessThan(0.03);
    expect(g.crownA!.x).toBeLessThan(0.5);
    expect(g.crownB!.x).toBeGreaterThan(0.5);
    expect(g.rootA!.y).toBeGreaterThan(0.65);
  });

  it('also works when the area is drawn loosely', () => {
    const g = guessInArea(photo(), { x: 0.1, y: 0.05 }, { x: 0.9, y: 0.95 })!;
    expect(Math.abs(g.tip!.x - 0.5)).toBeLessThan(0.03);
    expect(Math.abs(g.tip!.y - 0.25)).toBeLessThan(0.03);
  });

  it('gives no guess on plain sand or for a tiny area', () => {
    expect(guessInArea(photo(false), { x: 0.3, y: 0.2 }, { x: 0.7, y: 0.8 })).toBeNull();
    expect(guessInArea(photo(), { x: 0.5, y: 0.5 }, { x: 0.501, y: 0.501 })).toBeNull();
  });
});
