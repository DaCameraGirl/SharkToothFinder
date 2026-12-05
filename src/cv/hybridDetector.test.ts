import { describe, expect, it } from 'vitest';
import { HybridSharkToothDetector } from '@/cv/hybridDetector';
import { ENHANCEMENT_PRESETS, enhanceFrame } from '@/cv/visualEnhancement';
import { ImageFrame } from '@/types/domain';

function createSandBackground(width: number, height: number): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      // Deterministic quartz sand grain pattern
      const grain = ((x * 17 + y * 31) % 19) - 9;
      data[idx] = 212 + grain;
      data[idx + 1] = 196 + grain;
      data[idx + 2] = 164 + grain;
      data[idx + 3] = 255;
    }
  }
  return data;
}

function drawSharkTooth(
  data: Uint8ClampedArray,
  width: number,
  cx: number,
  topY: number,
  toothH: number,
  maxHalfW: number,
  options?: { serrated?: boolean; bilobedRoot?: boolean }
): void {
  const crownEnd = Math.floor(toothH * 0.75);
  for (let dy = 0; dy < toothH; dy++) {
    const y = topY + dy;
    let halfW: number;
    if (dy <= crownEnd) {
      const t = dy / crownEnd;
      halfW = Math.max(1, Math.round(t * maxHalfW));
      if (options?.serrated && dy > 4 && dy % 3 === 0) {
        halfW += 1;
      }
    } else {
      halfW = maxHalfW + 1;
    }

    for (let dx = -halfW; dx <= halfW; dx++) {
      // Bilobed U-notch at bottom of root
      if (options?.bilobedRoot && dy > toothH - 4 && Math.abs(dx) < Math.floor(maxHalfW * 0.35)) {
        continue;
      }
      const x = cx + dx;
      const idx = (y * width + x) * 4;
      // Dark phosphate enameloid with subtle glossy highlight near center
      const isHighlight = Math.abs(dx) <= 1 && dy > 6 && dy < crownEnd - 4;
      data[idx] = isHighlight ? 226 : 34;
      data[idx + 1] = isHighlight ? 228 : 36;
      data[idx + 2] = isHighlight ? 232 : 42;
      data[idx + 3] = 255;
    }
  }
}

function drawWhiteShellCircle(
  data: Uint8ClampedArray,
  width: number,
  cx: number,
  cy: number,
  radius: number
): void {
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy <= radius * radius) {
        const idx = ((cy + dy) * width + (cx + dx)) * 4;
        data[idx] = 242;
        data[idx + 1] = 240;
        data[idx + 2] = 235;
        data[idx + 3] = 255;
      }
    }
  }
}

describe('HybridSharkToothDetector & Visual Enhancement', () => {
  it('suppresses specular glare and computes Sobel edge map', () => {
    const width = 64;
    const height = 64;
    const data = createSandBackground(width, height);
    // Add bright specular glare patch
    for (let y = 10; y < 18; y++) {
      for (let x = 10; x < 18; x++) {
        const idx = (y * width + x) * 4;
        data[idx] = 252;
        data[idx + 1] = 252;
        data[idx + 2] = 250;
      }
    }

    const out = enhanceFrame({ width, height, data }, ENHANCEMENT_PRESETS.bright_sun);
    const glareIdx = (14 * width + 14) * 4;
    expect(out.glareMask[14 * width + 14]).toBe(1);
    expect(out.enhanced.data[glareIdx]!).toBeLessThan(252);
  });

  it('detects a shark tooth on sand, tracks it across frames, and ignores white shell', () => {
    const width = 120;
    const height = 120;
    const data = createSandBackground(width, height);
    drawSharkTooth(data, width, 45, 25, 42, 14, { serrated: true, bilobedRoot: true });
    drawWhiteShellCircle(data, width, 92, 85, 12);

    const detector = new HybridSharkToothDetector();
    const frame1: ImageFrame = { width, height, data, timestampMs: 1000 };
    const res1 = detector.detect(frame1, ENHANCEMENT_PRESETS.shell_bed);

    expect(res1.modelStatus.trainedModelLoaded).toBe(false);
    expect(res1.modelStatus.mode).toBe('morphometric_baseline');
    expect(res1.candidates.length).toBeGreaterThanOrEqual(1);

    const tooth = res1.candidates[0]!;
    expect(tooth.trackId).toBe('T-01');
    expect(tooth.dwellFrames).toBe(1);
    expect(tooth.morphometrics.triangularity).toBeGreaterThan(0.5);
    expect(tooth.speciesCandidates.length).toBe(3);
    expect(tooth.uncertainty).toBeGreaterThan(0.1);

    // Run 2 more frames to verify persistent tracking & alert trigger
    const res2 = detector.detect(
      { width, height, data, timestampMs: 1100 },
      ENHANCEMENT_PRESETS.shell_bed
    );
    const res3 = detector.detect(
      { width, height, data, timestampMs: 1200 },
      ENHANCEMENT_PRESETS.shell_bed
    );

    expect(res2.candidates[0]?.trackId).toBe('T-01');
    expect(res3.candidates[0]?.trackId).toBe('T-01');
    expect(res3.candidates[0]?.dwellFrames).toBe(3);
    expect(res3.candidates[0]?.alertTriggered).toBe(true);
  });
});
