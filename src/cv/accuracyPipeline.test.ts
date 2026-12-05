import { describe, expect, it } from 'vitest';
import { deduplicateAcrossAdjacentPhotos } from '@/cv/crossImageMatcher';
import { HybridSharkToothDetector } from '@/cv/hybridDetector';
import {
  comparePresetsOnFrame,
  computeEvaluationMetrics,
} from '@/cv/presetComparator';
import { scanFullResolutionTiled } from '@/cv/tiledScanner';
import { ENHANCEMENT_PRESETS } from '@/cv/visualEnhancement';
import { GroundTruthBox, ImageFrame } from '@/types/domain';

function makeSand(width: number, height: number): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const g = ((x * 13 + y * 29) % 15) - 7;
      data[idx] = 210 + g;
      data[idx + 1] = 194 + g;
      data[idx + 2] = 162 + g;
      data[idx + 3] = 255;
    }
  }
  return data;
}

function paintTooth(
  data: Uint8ClampedArray,
  width: number,
  cx: number,
  topY: number,
  toothH: number,
  maxHalfW: number,
  partialOnly = false
): void {
  const crownEnd = partialOnly ? toothH : Math.floor(toothH * 0.75);
  for (let dy = 0; dy < toothH; dy++) {
    const y = topY + dy;
    const t = Math.min(1, dy / Math.max(1, crownEnd));
    const halfW = Math.max(1, Math.round(t * maxHalfW));
    for (let dx = -halfW; dx <= halfW; dx++) {
      if (!partialOnly && dy > toothH - 4 && Math.abs(dx) < Math.floor(maxHalfW * 0.35)) {
        continue;
      }
      const idx = (y * width + (cx + dx)) * 4;
      const gloss = Math.abs(dx) <= 1 && dy > 4 && dy < crownEnd - 3;
      data[idx] = gloss ? 225 : 32;
      data[idx + 1] = gloss ? 226 : 34;
      data[idx + 2] = gloss ? 230 : 40;
      data[idx + 3] = 255;
    }
  }
}

function paintDarkRoundedRock(
  data: Uint8ClampedArray,
  width: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number
): void {
  for (let dy = -ry; dy <= ry; dy++) {
    for (let dx = -rx; dx <= rx; dx++) {
      if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1) {
        const idx = ((cy + dy) * width + (cx + dx)) * 4;
        data[idx] = 48;
        data[idx + 1] = 48;
        data[idx + 2] = 50;
        data[idx + 3] = 255;
      }
    }
  }
}

function paintSeaGlass(
  data: Uint8ClampedArray,
  width: number,
  cx: number,
  cy: number,
  r: number
): void {
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy <= r * r) {
        const idx = ((cy + dy) * width + (cx + dx)) * 4;
        data[idx] = 65;
        data[idx + 1] = 175;
        data[idx + 2] = 140;
        data[idx + 3] = 255;
      }
    }
  }
}

describe('Real-World Detection Accuracy Pipeline', () => {
  it('scans full-res image with overlapping tiles and merges seam detections via NMS', () => {
    const width = 560;
    const height = 420;
    const data = makeSand(width, height);
    // Place tooth directly on tile overlap seam (tileSize=320, overlap=0.25 -> stride=240)
    paintTooth(data, width, 248, 220, 44, 15, false);

    const frame: ImageFrame = { width, height, data, timestampMs: 1000 };
    const res = scanFullResolutionTiled(frame, ENHANCEMENT_PRESETS.shell_bed, {
      tileSize: 320,
      overlap: 0.25,
    });

    expect(res.tilesScanned).toBeGreaterThanOrEqual(4);
    expect(res.candidates.length).toBe(1);
    expect(res.candidates[0]!.verificationLabel).not.toBe('confirmed_tooth');
    expect(res.candidates[0]!.bbox.x).toBeGreaterThan(220);
    expect(res.candidates[0]!.bbox.y).toBeGreaterThan(200);
  });

  it('suppresses duplicate candidates across adjacent overlapping beach photos', () => {
    const width = 200;
    const height = 140;

    const data1 = makeSand(width, height);
    paintTooth(data1, width, 165, 45, 40, 14, false); // right overlap band

    const data2 = makeSand(width, height);
    paintTooth(data2, width, 35, 45, 40, 14, false); // same tooth in left overlap band
    paintTooth(data2, width, 155, 50, 38, 13, true); // new distinct partial tooth

    const d1 = new HybridSharkToothDetector().detect(
      { width, height, data: data1 },
      ENHANCEMENT_PRESETS.shell_bed
    );
    const d2 = new HybridSharkToothDetector().detect(
      { width, height, data: data2 },
      ENHANCEMENT_PRESETS.shell_bed
    );

    const dedup = deduplicateAcrossAdjacentPhotos([
      { photoId: 'dec04_01.jpg', frameWidth: width, frameHeight: height, candidates: d1.candidates },
      { photoId: 'dec04_02.jpg', frameWidth: width, frameHeight: height, candidates: d2.candidates },
    ]);

    expect(dedup.overlapEstablishedPairs).toBe(1);
    expect(dedup.suppressedDuplicates.length).toBe(1);
    expect(dedup.suppressedDuplicates[0]!.candidate.duplicateOf?.photoId).toBe('dec04_01.jpg');
    expect(dedup.uniqueCandidates.length).toBe(2);
  });

  it('detects partially buried tooth and rejects dark rock & sea glass negatives', () => {
    const width = 220;
    const height = 160;
    const data = makeSand(width, height);
    paintTooth(data, width, 50, 40, 36, 14, true); // partial crown only
    paintDarkRoundedRock(data, width, 125, 80, 18, 12); // blunt dark rock
    paintSeaGlass(data, width, 180, 110, 14); // green sea glass

    const res = new HybridSharkToothDetector().detect(
      { width, height, data },
      ENHANCEMENT_PRESETS.shell_bed
    );

    expect(res.candidates.length).toBe(1);
    expect(res.candidates[0]!.exposureState).toBe('partial_sand');
    expect(res.candidates[0]!.verificationLabel).not.toBe('confirmed_tooth');
    expect(res.rejectedCount).toBeGreaterThanOrEqual(1);
  });

  it('compares enhancement presets and computes real IoU precision/recall metrics', () => {
    const width = 140;
    const height = 140;
    const data = makeSand(width, height);
    paintTooth(data, width, 70, 40, 42, 14, false);
    const frame: ImageFrame = { width, height, data };

    const presetRows = comparePresetsOnFrame(frame);
    expect(presetRows).toHaveLength(4);
    expect(presetRows.map((r) => r.preset)).toEqual([
      'bright_sun',
      'wet_surf',
      'shell_bed',
      'overcast',
    ]);

    const res = new HybridSharkToothDetector().detect(frame, ENHANCEMENT_PRESETS.shell_bed);
    const gt: GroundTruthBox[] = [
      { x: 54, y: 38, width: 32, height: 46, label: 'tooth' },
    ];
    const metrics = computeEvaluationMetrics(res.candidates, gt, 0.3);
    expect(metrics.truePositives).toBe(1);
    expect(metrics.falsePositives).toBe(0);
    expect(metrics.falseNegatives).toBe(0);
    expect(metrics.precision).toBe(1);
    expect(metrics.recall).toBe(1);
    expect(metrics.f1).toBe(1);

    // Empty ground truth returns null metrics, never fabricated numbers
    const emptyMetrics = computeEvaluationMetrics([], []);
    expect(emptyMetrics.precision).toBeNull();
    expect(emptyMetrics.recall).toBeNull();
  });
});
