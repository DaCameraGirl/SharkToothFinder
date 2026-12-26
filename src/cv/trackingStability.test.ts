import { describe, expect, it } from 'vitest';
import { scanFullResolutionTiled, scanFullResolutionTiledAsync } from '@/cv/tiledScanner';
import { CandidateTracker } from '@/cv/tracker';
import { ENHANCEMENT_PRESETS } from '@/cv/visualEnhancement';
import { AlertGate } from '@/services/alertGate';
import { DetectionCandidate, ImageFrame } from '@/types/domain';

const det = (x = 50) =>
  ({
    trackId: 'pending',
    confidence: 0.8,
    bbox: { x, y: 50, width: 20, height: 20 },
    normalizedBbox: { x: x / 200, y: 0.25, width: 0.1, height: 0.1 },
  }) as DetectionCandidate;

describe('stable live tracking', () => {
  it('holds an established box through a brief miss, keeps its ID, then drops it', () => {
    const t = new CandidateTracker();
    t.update([det()], 200, 200, 0);
    t.update([det()], 200, 200, 1);
    expect(t.update([], 200, 200, 2).map((c) => c.trackId)).toEqual(['T-01']);
    expect(t.update([det()], 200, 200, 3)[0]!.trackId).toBe('T-01');
    t.update([], 200, 200, 4);
    t.update([], 200, 200, 5);
    expect(t.update([], 200, 200, 6)).toEqual([]);
  });

  it('does not hold a one-frame flicker', () => {
    const t = new CandidateTracker();
    t.update([det()], 200, 200, 0);
    expect(t.update([], 200, 200, 1)).toEqual([]);
  });

  it('alerts once per track, not on every frame', () => {
    const gate = new AlertGate();
    const a = { ...det(), trackId: 'T-01', alertTriggered: true };
    const b = { ...det(), trackId: 'T-02', alertTriggered: true };
    expect(gate.next([a], 0)?.trackId).toBe('T-01');
    expect(gate.next([a], 10_000)).toBeNull();
    expect(gate.next([a, b], 20_000)?.trackId).toBe('T-02');
  });
});

describe('scanFullResolutionTiledAsync', () => {
  const width = 500;
  const height = 400;
  const data = new Uint8ClampedArray(width * height * 4).fill(205);
  for (let dy = 0; dy < 40; dy++) {
    const half = Math.round((dy / 40) * 14);
    for (let dx = -half; dx <= half; dx++) data.fill(30, ((180 + dy) * width + 250 + dx) * 4, ((180 + dy) * width + 250 + dx) * 4 + 3);
  }
  const frame: ImageFrame = { width, height, data, timestampMs: 1 };

  it('matches the synchronous scan and reports progress', async () => {
    const progress: number[] = [];
    const a = scanFullResolutionTiled(frame, ENHANCEMENT_PRESETS.shell_bed);
    const b = await scanFullResolutionTiledAsync(frame, ENHANCEMENT_PRESETS.shell_bed, {
      onProgress: (p) => progress.push(p),
    });
    expect(a.candidates.length).toBeGreaterThan(0);
    expect(b!.candidates).toEqual(a.candidates);
    expect(progress.at(-1)).toBe(1);
  });

  it('stops when cancelled', async () => {
    expect(
      await scanFullResolutionTiledAsync(frame, ENHANCEMENT_PRESETS.shell_bed, { isCancelled: () => true })
    ).toBeNull();
  });
});
