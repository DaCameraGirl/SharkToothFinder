import { describe, expect, it } from 'vitest';
import { groupSimilar, photoFingerprint } from '@/services/similarPhotos';
import { ImageFrame } from '@/types/domain';

/** A dark tooth shape on sand, drawn at any size, with optional brightness change and noise. */
function frame(size: number, shape: (x: number, y: number) => boolean, light = 1, noise = 0): ImageFrame {
  const data = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const x = (i % size) / size;
    const y = Math.floor(i / size) / size;
    const sand = 170 + 40 * Math.sin(x * 9) * Math.cos(y * 7);
    const v = (shape(x, y) ? 40 : sand) * light + noise * Math.sin(i * 12.9898);
    data.set([v, v, v, 255], i * 4);
  }
  return { width: size, height: size, data };
}
const tooth = (x: number, y: number) => y > 0.2 && y < 0.8 && Math.abs(x - 0.5) < (0.8 - y) * 0.5;
const other = (x: number, y: number) => (x - 0.3) ** 2 + (y - 0.6) ** 2 < 0.05;

describe('similar photos', () => {
  it('groups the same photo at another size, brightness and quality, and leaves others alone', () => {
    const prints = [
      { id: 'a', print: photoFingerprint(frame(64, tooth)) },
      { id: 'b', print: photoFingerprint(frame(64, other)) },
      { id: 'c', print: photoFingerprint(frame(48, tooth, 0.8, 4)) },
    ];
    expect(groupSimilar(prints)).toEqual([['a', 'c']]);
  });

  it('never matches photos with nothing in them', () => {
    const flat = frame(64, () => false, 0);
    expect(photoFingerprint(flat)).toBeNull();
    expect(groupSimilar([{ id: 'a', print: null }, { id: 'b', print: null }])).toEqual([]);
  });
});
