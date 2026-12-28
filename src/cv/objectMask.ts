import { BoundingBox, ImageFrame } from '@/types/domain';

export interface CropRegion {
  crop: ImageFrame;
  /** The found object inside the crop. */
  bbox: BoundingBox;
  mask: Uint8Array;
  /** Where the crop starts in the frame, and how many frame pixels one crop pixel covers. */
  origin: { x: number; y: number };
  shrink: number;
}

const MAX_CROP = 160;

/**
 * Separates a found object from the sand around it, so its shape can be
 * measured. Returns null when the object does not stand out clearly enough, or fills less than
 * `leastShare` of the box.
 */
export function isolateObject(frame: ImageFrame, box: BoundingBox, leastShare = 0.25): CropRegion | null {
  const pad = Math.max(3, Math.max(box.width, box.height) * 0.2);
  const x0 = Math.max(0, Math.floor(box.x - pad));
  const y0 = Math.max(0, Math.floor(box.y - pad));
  const x1 = Math.min(frame.width, Math.ceil(box.x + box.width + pad));
  const y1 = Math.min(frame.height, Math.ceil(box.y + box.height + pad));
  const shrink = Math.max(1, Math.max(x1 - x0, y1 - y0) / MAX_CROP);
  const w = Math.floor((x1 - x0) / shrink);
  const h = Math.floor((y1 - y0) / shrink);
  if (w < 12 || h < 12) return null;

  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const s = ((y0 + Math.floor((y + 0.5) * shrink)) * frame.width + x0 + Math.floor((x + 0.5) * shrink)) * 4;
      data.set(frame.data.subarray(s, s + 4), (y * w + x) * 4);
    }
  }
  const crop: ImageFrame = { width: w, height: h, data, timestampMs: frame.timestampMs };
  const bx0 = (box.x - x0) / shrink;
  const by0 = (box.y - y0) / shrink;
  const bx1 = bx0 + box.width / shrink;
  const by1 = by0 + box.height / shrink;
  const inside = (x: number, y: number) => x >= bx0 && x < bx1 && y >= by0 && y < by1;

  // Surroundings: average color and spread outside the box.
  const sum = [0, 0, 0];
  let n = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (inside(x, y)) continue;
      for (let c = 0; c < 3; c++) sum[c]! += data[(y * w + x) * 4 + c]!;
      n++;
    }
  }
  if (n < 20) return null;
  const mean = sum.map((v) => v / n);
  const distance = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    return Math.hypot(data[i]! - mean[0]!, data[i + 1]! - mean[1]!, data[i + 2]! - mean[2]!);
  };
  let spread = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) if (!inside(x, y)) spread += distance(x, y);
  }
  const cut = Math.max(24, (spread / n) * 1.8);

  // Largest connected area that differs from the surroundings.
  const state = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) if (inside(x, y) && distance(x, y) > cut) state[y * w + x] = 1;
  }
  let best: number[] = [];
  for (let start = 0; start < state.length; start++) {
    if (state[start] !== 1) continue;
    const region = [start];
    state[start] = 2;
    for (let head = 0; head < region.length; head++) {
      const i = region[head]!;
      const x = i % w;
      const near = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w];
      for (const j of near) {
        if (j >= 0 && j < state.length && state[j] === 1) {
          state[j] = 2;
          region.push(j);
        }
      }
    }
    if (region.length > best.length) best = region;
  }
  if (best.length < (bx1 - bx0) * (by1 - by0) * leastShare) return null;

  const mask = new Uint8Array(w * h);
  let [minX, minY, maxX, maxY] = [w, h, 0, 0];
  for (const i of best) {
    mask[i] = 1;
    const x = i % w;
    const y = (i / w) | 0;
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  return { crop, mask, origin: { x: x0, y: y0 }, shrink, bbox: { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 } };
}
