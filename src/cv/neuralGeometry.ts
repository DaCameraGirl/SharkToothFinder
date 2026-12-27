import { BoundingBox, ImageFrame } from '@/types/domain';

/** The network reads one square RGB image of this size. */
export const MODEL_INPUT = 320;
export const MODEL_STRIDE = 8;
const GRID = MODEL_INPUT / MODEL_STRIDE;

export interface ModelOutput {
  /** Center scores before the sigmoid, one per grid cell. */
  heat: Float32Array;
  /** Distances to the left, top, right and bottom edges, in cells. */
  box: Float32Array;
}

export interface ScoredBox extends BoundingBox {
  score: number;
}

/** Longest photo side, in pixels, at each level of detail. */
export const PHOTO_LEVELS = [320, 640, 1280] as const;

/**
 * Source areas to read, in source pixels. The first covers the whole image so
 * large teeth fit; later ones are smaller overlapping squares for small teeth.
 */
export function planWindows(
  width: number,
  height: number,
  levels: readonly number[] = PHOTO_LEVELS,
  overlap = 0.25
): BoundingBox[] {
  const longest = Math.max(width, height);
  const windows: BoundingBox[] = [{ x: 0, y: 0, width: longest, height: longest }];
  for (const level of levels.slice(1)) {
    // Enlarging a small image adds no detail.
    if (level > longest * 1.15) break;
    const side = (MODEL_INPUT * longest) / level;
    const starts = (length: number) => {
      if (length <= side) return [0];
      const count = Math.ceil((length - side) / (side * (1 - overlap))) + 1;
      return Array.from({ length: count }, (_, i) => ((length - side) * i) / (count - 1));
    };
    for (const y of starts(height)) {
      for (const x of starts(width)) windows.push({ x, y, width: side, height: side });
    }
  }
  return windows;
}

/** Longest side of a live camera frame. Twice the network input, so the middle can be read at full detail. */
export const LIVE_FRAME_SIDE = MODEL_INPUT * 2;

/** The middle of a live frame, where people aim, read at twice the detail of the whole frame. */
export function centerWindow(width: number, height: number): BoundingBox | null {
  const side = Math.max(width, height) / 2;
  if (side < MODEL_INPUT * 0.75) return null; // too small a frame to hold more detail
  return { x: (width - side) / 2, y: Math.max(0, (height - side) / 2), width: side, height: side };
}

/** True when a box runs into the window edge, so it may be only part of an object. */
export function isCutByWindow(box: BoundingBox, window: BoundingBox): boolean {
  const margin = window.width * 0.015;
  return (
    box.x <= window.x + margin ||
    box.y <= window.y + margin ||
    box.x + box.width >= window.x + window.width - margin ||
    box.y + box.height >= window.y + window.height - margin
  );
}

/**
 * Resamples a square window to planar RGB in 0..1. Averages when shrinking so
 * sand grain does not alias into false edges. Outside the image is mid gray.
 */
export function windowToTensor(frame: ImageFrame, window: BoundingBox, out?: Float32Array): Float32Array {
  const n = MODEL_INPUT;
  const plane = n * n;
  const tensor = (out ?? new Float32Array(plane * 3)).fill(0.5);
  const { data, width, height } = frame;
  const step = window.width / n;
  const taps = Math.max(1, Math.min(4, Math.round(step)));
  const norm = 1 / (taps * taps * 255);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const cx = window.x + (x + 0.5) * step;
      const cy = window.y + (y + 0.5) * step;
      if (cx >= width || cy >= height) continue;
      let r = 0;
      let g = 0;
      let b = 0;
      for (let j = 0; j < taps; j++) {
        const fy = window.y + (y + (j + 0.5) / taps) * step - 0.5;
        const y0 = Math.max(0, Math.min(height - 1, Math.floor(fy)));
        const y1 = Math.min(height - 1, y0 + 1);
        const wy = Math.max(0, Math.min(1, fy - y0));
        for (let i = 0; i < taps; i++) {
          const fx = window.x + (x + (i + 0.5) / taps) * step - 0.5;
          const x0 = Math.max(0, Math.min(width - 1, Math.floor(fx)));
          const x1 = Math.min(width - 1, x0 + 1);
          const wx = Math.max(0, Math.min(1, fx - x0));
          const a = (y0 * width + x0) * 4;
          const c = (y0 * width + x1) * 4;
          const d = (y1 * width + x0) * 4;
          const e = (y1 * width + x1) * 4;
          const wa = (1 - wx) * (1 - wy);
          const wc = wx * (1 - wy);
          const wd = (1 - wx) * wy;
          const we = wx * wy;
          r += data[a]! * wa + data[c]! * wc + data[d]! * wd + data[e]! * we;
          g += data[a + 1]! * wa + data[c + 1]! * wc + data[d + 1]! * wd + data[e + 1]! * we;
          b += data[a + 2]! * wa + data[c + 2]! * wc + data[d + 2]! * wd + data[e + 2]! * we;
        }
      }
      const p = y * n + x;
      tensor[p] = r * norm;
      tensor[p + plane] = g * norm;
      tensor[p + plane * 2] = b * norm;
    }
  }
  return tensor;
}

/** Local peaks of the center map as boxes in source pixels, clipped to the image. */
export function decodeWindow(
  output: ModelOutput,
  window: BoundingBox,
  frameWidth: number,
  frameHeight: number,
  minScore: number
): ScoredBox[] {
  const { heat, box } = output;
  const cells = GRID * GRID;
  const cut = Math.log(minScore / (1 - minScore));
  const scale = window.width / MODEL_INPUT;
  const found: ScoredBox[] = [];
  for (let gy = 0; gy < GRID; gy++) {
    for (let gx = 0; gx < GRID; gx++) {
      const i = gy * GRID + gx;
      const h = heat[i]!;
      if (h < cut) continue;
      let peak = true;
      for (let y = Math.max(0, gy - 1); peak && y <= Math.min(GRID - 1, gy + 1); y++) {
        for (let x = Math.max(0, gx - 1); x <= Math.min(GRID - 1, gx + 1); x++) {
          if (heat[y * GRID + x]! > h) {
            peak = false;
            break;
          }
        }
      }
      if (!peak) continue;
      const cx = (gx + 0.5) * MODEL_STRIDE;
      const cy = (gy + 0.5) * MODEL_STRIDE;
      const x1 = Math.max(0, window.x + (cx - box[i]! * MODEL_STRIDE) * scale);
      const y1 = Math.max(0, window.y + (cy - box[i + cells]! * MODEL_STRIDE) * scale);
      const x2 = Math.min(frameWidth, window.x + (cx + box[i + cells * 2]! * MODEL_STRIDE) * scale);
      const y2 = Math.min(frameHeight, window.y + (cy + box[i + cells * 3]! * MODEL_STRIDE) * scale);
      if (x2 - x1 < 2 || y2 - y1 < 2) continue;
      found.push({ x: x1, y: y1, width: x2 - x1, height: y2 - y1, score: 1 / (1 + Math.exp(-h)) });
    }
  }
  return found;
}

/** Keeps the strongest box for each object, including across levels of detail. */
export function mergeBoxes(boxes: ScoredBox[], maxBoxes: number): ScoredBox[] {
  const kept: ScoredBox[] = [];
  for (const b of [...boxes].sort((p, q) => q.score - p.score)) {
    const repeated = kept.some((k) => {
      const w = Math.min(k.x + k.width, b.x + b.width) - Math.max(k.x, b.x);
      const h = Math.min(k.y + k.height, b.y + b.height) - Math.max(k.y, b.y);
      if (w <= 0 || h <= 0) return false;
      const inter = w * h;
      const areaK = k.width * k.height;
      const areaB = b.width * b.height;
      return inter / (areaK + areaB - inter) > 0.4 || inter / Math.min(areaK, areaB) > 0.7;
    });
    if (repeated) continue;
    kept.push(b);
    if (kept.length >= maxBoxes) break;
  }
  return kept;
}
