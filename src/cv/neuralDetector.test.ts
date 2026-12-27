import { describe, expect, it, vi } from 'vitest';
import { NeuralToothDetector } from '@/cv/neuralDetector';
import { decodeWindow, mergeBoxes, MODEL_INPUT, planWindows, windowToTensor } from '@/cv/neuralGeometry';
import { ImageFrame } from '@/types/domain';

const GRID = MODEL_INPUT / 8;

function frameOf(width: number, height: number, at: (x: number, y: number) => number): ImageFrame {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) data.fill(at(x, y), (y * width + x) * 4, (y * width + x) * 4 + 3);
  }
  return { width, height, data, timestampMs: 1 };
}

function peak(gx: number, gy: number, cells: number, score = 0.9) {
  const heat = new Float32Array(GRID * GRID).fill(-8);
  heat[gy * GRID + gx] = Math.log(score / (1 - score));
  return { heat, box: new Float32Array(GRID * GRID * 4).fill(cells) };
}

/** Stands in for the network: puts one peak on the darkest spot it is shown. */
async function darkestSpot(input: Float32Array) {
  let best = 0;
  for (let i = 0; i < MODEL_INPUT * MODEL_INPUT; i++) if (input[i]! < input[best]!) best = i;
  const x = best % MODEL_INPUT;
  const y = Math.floor(best / MODEL_INPUT);
  return input[best]! < 0.2
    ? peak(Math.floor(x / 8), Math.floor(y / 8), 2)
    : { heat: new Float32Array(GRID * GRID).fill(-8), box: new Float32Array(GRID * GRID * 4).fill(1) };
}

describe('planWindows', () => {
  it('covers every pixel at every level, starting with the whole photo', () => {
    const windows = planWindows(1600, 1200);
    expect(windows[0]).toEqual({ x: 0, y: 0, width: 1600, height: 1600 });
    for (const side of new Set(windows.map((w) => w.width))) {
      const level = windows.filter((w) => w.width === side);
      for (const [px, py] of [[0, 0], [1599, 0], [0, 1199], [1599, 1199], [803, 611]] as const) {
        expect(level.some((w) => px >= w.x && px < w.x + side && py >= w.y && py < w.y + side)).toBe(true);
      }
    }
    expect(windows.length).toBeLessThan(40);
  });

  it('does not enlarge small photos', () => {
    expect(planWindows(300, 200)).toHaveLength(1);
  });
});

describe('windowToTensor', () => {
  it('keeps position and brightness when shrinking, and pads with gray', () => {
    const t = windowToTensor(frameOf(640, 320, (x) => (x < 320 ? 0 : 255)), { x: 0, y: 0, width: 640, height: 640 });
    expect(t[80 * MODEL_INPUT + 100]).toBeCloseTo(0, 2);
    expect(t[80 * MODEL_INPUT + 220]).toBeCloseTo(1, 2);
    expect(t[250 * MODEL_INPUT + 100]).toBe(0.5);
  });
});

describe('decodeWindow and mergeBoxes', () => {
  it('returns boxes in photo pixels', () => {
    const [box] = decodeWindow(peak(10, 20, 2), { x: 100, y: 50, width: 640, height: 640 }, 2000, 2000, 0.5);
    expect(box).toMatchObject({ x: 100 + 68 * 2, y: 50 + 148 * 2, width: 64, height: 64 });
    expect(box!.score).toBeCloseTo(0.9, 4);
  });

  it('merges one tooth seen at two levels but keeps neighbors', () => {
    const merged = mergeBoxes(
      [
        { x: 0, y: 0, width: 50, height: 50, score: 0.8 },
        { x: 5, y: 5, width: 30, height: 30, score: 0.7 },
        { x: 60, y: 0, width: 50, height: 50, score: 0.6 },
      ],
      10
    );
    expect(merged.map((m) => m.score)).toEqual([0.8, 0.6]);
  });
});

describe('NeuralToothDetector', () => {
  const photo = frameOf(1000, 700, (x, y) => (x >= 700 && x < 760 && y >= 300 && y < 380 ? 10 : 190));

  it('finds one object across all levels and places it correctly', async () => {
    const result = await new NeuralToothDetector(async () => darkestSpot).scanPhoto(photo, { minConfidence: 0.5 });
    const top = result!.candidates[0]!;
    expect(top.bbox.x).toBeGreaterThan(640);
    expect(top.bbox.x + top.bbox.width).toBeLessThan(820);
    expect(top.verificationLabel).toBe('probable_tooth');
  });

  it('says nothing about species when a find is too small to measure', async () => {
    const small = frameOf(320, 320, (x, y) => (x >= 100 && x < 124 && y >= 100 && y < 124 ? 10 : 190));
    const result = await new NeuralToothDetector(async () => darkestSpot).scanPhoto(small, { minConfidence: 0.5 });
    expect(result!.candidates[0]!.speciesCandidates).toEqual([]);
  });

  it('keeps one track and alerts after repeated live sightings', async () => {
    const detector = new NeuralToothDetector(async () => darkestSpot);
    let last;
    for (let i = 0; i < 4; i++) last = await detector.detectLive({ ...photo, timestampMs: i }, { minConfidence: 0.5 });
    expect(last!.candidates).toHaveLength(1);
    expect(last!.candidates[0]).toMatchObject({ trackId: 'T-01', alertTriggered: true });
  });

  it('finds a small object in the middle of a live frame that the whole-frame read misses', async () => {
    // Only answers when the dark spot is large enough, like the real network.
    const needs30px = async (input: Float32Array) => {
      let dark = 0;
      for (let i = 0; i < MODEL_INPUT * MODEL_INPUT; i++) if (input[i]! < 0.2) dark++;
      return darkestSpot(dark >= 900 ? input : new Float32Array(input.length).fill(0.7));
    };
    const at = (left: number) => frameOf(640, 480, (x, y) => (x >= left && x < left + 40 && y >= 220 && y < 260 ? 10 : 190));
    const detector = new NeuralToothDetector(async () => needs30px);
    const middle = await detector.detectLive(at(300), { minConfidence: 0.5 });
    expect(middle.candidates).toHaveLength(1);
    expect(middle.candidates[0]!.bbox.x).toBeGreaterThan(280);
    expect(middle.candidates[0]!.bbox.x + middle.candidates[0]!.bbox.width).toBeLessThan(360);
    // Outside the middle it still needs to be closer.
    detector.resetTracker();
    expect((await detector.detectLive(at(20), { minConfidence: 0.5 })).candidates).toEqual([]);
  });

  it('stops when cancelled and reports a model that cannot load', async () => {
    const onProgress = vi.fn();
    const cancelled = await new NeuralToothDetector(async () => darkestSpot).scanPhoto(photo, {
      minConfidence: 0.5,
      isCancelled: () => true,
      onProgress,
    });
    expect(cancelled).toBeNull();
    expect(onProgress).not.toHaveBeenCalled();
    const broken = new NeuralToothDetector(async () => Promise.reject(new Error('no model')));
    await expect(broken.scanPhoto(photo, { minConfidence: 0.5 })).rejects.toThrow('no model');
  });
});
