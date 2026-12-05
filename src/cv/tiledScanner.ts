import { HybridSharkToothDetector } from '@/cv/hybridDetector';
import {
  BoundingBox,
  DetectionCandidate,
  EnhancementSettings,
  ImageFrame,
  TiledScanResult,
} from '@/types/domain';

export interface TiledScanOptions {
  tileSize?: number;
  overlap?: number;
  nmsIoUThreshold?: number;
  minConfidence?: number;
  maxCandidates?: number;
}

function boxIoU(a: BoundingBox, b: BoundingBox): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const union = a.width * a.height + b.width * b.height - inter;
  return union > 0 ? inter / union : 0;
}

function extractTileFrame(
  src: ImageFrame,
  startX: number,
  startY: number,
  tileW: number,
  tileH: number
): ImageFrame {
  const tileData = new Uint8ClampedArray(tileW * tileH * 4);
  for (let y = 0; y < tileH; y++) {
    const srcRowStart = ((startY + y) * src.width + startX) * 4;
    const dstRowStart = y * tileW * 4;
    tileData.set(
      src.data.subarray(srcRowStart, srcRowStart + tileW * 4),
      dstRowStart
    );
  }
  return {
    width: tileW,
    height: tileH,
    data: tileData,
    timestampMs: src.timestampMs,
  };
}

/**
 * Scans a full-resolution photograph using overlapping tiles so small (6-15 mm)
 * shark teeth retain pixel resolution, then merges boundary detections via NMS.
 */
export function scanFullResolutionTiled(
  frame: ImageFrame,
  settings: EnhancementSettings,
  options?: TiledScanOptions
): TiledScanResult {
  const t0 = Date.now();
  const tileSize = Math.max(64, options?.tileSize ?? 320);
  const overlap = Math.max(0.05, Math.min(0.5, options?.overlap ?? 0.25));
  const nmsThreshold = options?.nmsIoUThreshold ?? 0.35;
  const minConfidence = options?.minConfidence ?? 0.42;
  const maxCandidates = options?.maxCandidates ?? 24;

  const stride = Math.max(32, Math.floor(tileSize * (1 - overlap)));
  const tileDetector = new HybridSharkToothDetector();

  const allMapped: DetectionCandidate[] = [];
  let totalRejected = 0;
  let tilesScanned = 0;

  const xStarts: number[] = [];
  for (let x = 0; x < frame.width; x += stride) {
    xStarts.push(Math.min(x, Math.max(0, frame.width - tileSize)));
    if (x + tileSize >= frame.width) break;
  }
  const yStarts: number[] = [];
  for (let y = 0; y < frame.height; y += stride) {
    yStarts.push(Math.min(y, Math.max(0, frame.height - tileSize)));
    if (y + tileSize >= frame.height) break;
  }

  for (const ty of yStarts) {
    const tileH = Math.min(tileSize, frame.height - ty);
    for (const tx of xStarts) {
      const tileW = Math.min(tileSize, frame.width - tx);
      tilesScanned++;
      tileDetector.resetTracker();

      const tileFrame = extractTileFrame(frame, tx, ty, tileW, tileH);
      const res = tileDetector.detect(tileFrame, settings, {
        minConfidence,
        maxCandidates: 12,
      });
      totalRejected += res.rejectedCount;

      for (const c of res.candidates) {
        const fullBox: BoundingBox = {
          x: c.bbox.x + tx,
          y: c.bbox.y + ty,
          width: c.bbox.width,
          height: c.bbox.height,
        };
        allMapped.push({
          ...c,
          id: `tile_${tilesScanned}_${c.id}`,
          bbox: fullBox,
          normalizedBbox: {
            x: fullBox.x / Math.max(1, frame.width),
            y: fullBox.y / Math.max(1, frame.height),
            width: fullBox.width / Math.max(1, frame.width),
            height: fullBox.height / Math.max(1, frame.height),
          },
        });
      }
    }
  }

  // Cross-tile Non-Maximum Suppression (NMS)
  allMapped.sort((a, b) => b.confidence - a.confidence);
  const kept: DetectionCandidate[] = [];
  for (const cand of allMapped) {
    const overlapsExisting = kept.some(
      (k) => boxIoU(k.bbox, cand.bbox) >= nmsThreshold
    );
    if (!overlapsExisting) {
      kept.push({
        ...cand,
        trackId: `T-${String(kept.length + 1).padStart(2, '0')}`,
      });
      if (kept.length >= maxCandidates) break;
    }
  }

  return {
    candidates: kept,
    rejectedCount: totalRejected,
    processingTimeMs: Math.max(1, Date.now() - t0),
    frameWidth: frame.width,
    frameHeight: frame.height,
    modelStatus: tileDetector.getModelStatus(),
    tilesScanned,
    tileSize,
    tileOverlap: overlap,
    mergedPreNmsCount: allMapped.length,
  };
}
