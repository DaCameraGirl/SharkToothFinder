import { ImageFrame } from '@/types/domain';

/** Average brightness on a small grid, so size, light and picture quality matter little. */
export type Fingerprint = Float32Array;

const GRID = 16;
/** Set from real photos with ml/check_similar_photos.py. */
export const SAME_PHOTO = 0.95;

export function photoFingerprint(frame: ImageFrame): Fingerprint | null {
  const { width, height, data } = frame;
  const sum = new Float32Array(GRID * GRID);
  const count = new Float32Array(GRID * GRID);
  for (let y = 0; y < height; y++) {
    const row = Math.floor((y * GRID) / height) * GRID;
    for (let x = 0; x < width; x++) {
      const cell = row + Math.floor((x * GRID) / width);
      const i = (y * width + x) * 4;
      sum[cell]! += data[i]! * 0.3 + data[i + 1]! * 0.59 + data[i + 2]! * 0.11;
      count[cell]! += 1;
    }
  }
  const cells = sum.map((v, i) => v / Math.max(1, count[i]!));
  const mean = cells.reduce((a, b) => a + b, 0) / cells.length;
  const spread = Math.sqrt(cells.reduce((a, b) => a + (b - mean) ** 2, 0));
  // An almost even picture would match every other even picture.
  return spread < 2 * GRID ? null : cells.map((v) => (v - mean) / spread);
}

/** 1 for the same picture, about 0 for unrelated ones. */
export function likeness(a: Fingerprint, b: Fingerprint): number {
  return a.reduce((total, v, i) => total + v * b[i]!, 0);
}

/** Ids whose photos look the same, in the order given. */
export function groupSimilar(prints: Array<{ id: string; print: Fingerprint | null }>): string[][] {
  const groups: Array<typeof prints> = [];
  for (const p of prints) {
    if (!p.print) continue;
    const home = groups.find((g) => likeness(g[0]!.print!, p.print!) >= SAME_PHOTO);
    if (home) home.push(p);
    else groups.push([p]);
  }
  return groups.filter((g) => g.length > 1).map((g) => g.map((p) => p.id));
}
