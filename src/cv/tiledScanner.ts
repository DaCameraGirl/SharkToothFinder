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

interface Tile {
  x: number;
  y: number;
  width: number;
  height: number;
}

function tileStarts(length: number, tileSize: number, stride: number): number[] {
  const starts: number[] = [];
  for (let pos = 0; pos < length; pos += stride) {
    starts.push(Math.min(pos, Math.max(0, length - tileSize)));
    if (pos + tileSize >= length) break;
  }
  return starts;
}

class TiledScan {
  readonly tiles: Tile[] = [];
  private readonly t0 = Date.now();
  private readonly detector = new HybridSharkToothDetector();
  private readonly tileSize: number;
  private readonly overlap: number;
  private readonly nmsThreshold: number;
  private readonly minConfidence: number;
  private readonly maxCandidates: number;
  private readonly found: DetectionCandidate[] = [];
  private rejected = 0;
  private scanned = 0;

  constructor(
    private readonly frame: ImageFrame,
    private readonly settings: EnhancementSettings,
    options?: TiledScanOptions
  ) {
    this.tileSize = Math.max(64, options?.tileSize ?? 320);
    this.overlap = Math.max(0.05, Math.min(0.5, options?.overlap ?? 0.25));
    this.nmsThreshold = options?.nmsIoUThreshold ?? 0.35;
    this.minConfidence = options?.minConfidence ?? 0.42;
    this.maxCandidates = options?.maxCandidates ?? 24;
    const stride = Math.max(32, Math.floor(this.tileSize * (1 - this.overlap)));
    for (const y of tileStarts(frame.height, this.tileSize, stride)) {
      for (const x of tileStarts(frame.width, this.tileSize, stride)) {
        this.tiles.push({
          x,
          y,
          width: Math.min(this.tileSize, frame.width - x),
          height: Math.min(this.tileSize, frame.height - y),
        });
      }
    }
  }

  scanTile(tile: Tile): void {
    const { frame } = this;
    this.scanned++;
    this.detector.resetTracker();
    const res = this.detector.detect(
      extractTileFrame(frame, tile.x, tile.y, tile.width, tile.height),
      this.settings,
      { minConfidence: this.minConfidence, maxCandidates: 12 }
    );
    this.rejected += res.rejectedCount;
    for (const c of res.candidates) {
      const bbox: BoundingBox = {
        x: c.bbox.x + tile.x,
        y: c.bbox.y + tile.y,
        width: c.bbox.width,
        height: c.bbox.height,
      };
      this.found.push({
        ...c,
        id: `tile_${this.scanned}_${c.id}`,
        bbox,
        normalizedBbox: {
          x: bbox.x / Math.max(1, frame.width),
          y: bbox.y / Math.max(1, frame.height),
          width: bbox.width / Math.max(1, frame.width),
          height: bbox.height / Math.max(1, frame.height),
        },
      });
    }
  }

  /** Merges detections repeated across overlapping tiles. */
  finish(): TiledScanResult {
    this.found.sort((a, b) => b.confidence - a.confidence);
    const kept: DetectionCandidate[] = [];
    for (const cand of this.found) {
      if (kept.some((k) => boxIoU(k.bbox, cand.bbox) >= this.nmsThreshold)) continue;
      kept.push({ ...cand, trackId: `T-${String(kept.length + 1).padStart(2, '0')}` });
      if (kept.length >= this.maxCandidates) break;
    }
    return {
      candidates: kept,
      rejectedCount: this.rejected,
      processingTimeMs: Math.max(1, Date.now() - this.t0),
      frameWidth: this.frame.width,
      frameHeight: this.frame.height,
      modelStatus: this.detector.getModelStatus(),
      tilesScanned: this.scanned,
      tileSize: this.tileSize,
      tileOverlap: this.overlap,
      mergedPreNmsCount: this.found.length,
    };
  }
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
  const scan = new TiledScan(frame, settings, options);
  for (const tile of scan.tiles) scan.scanTile(tile);
  return scan.finish();
}

export interface TiledScanProgress {
  onProgress?: (fraction: number) => void;
  /** Checked between tiles; returning true abandons the scan. */
  isCancelled?: () => boolean;
}

/**
 * Same result as `scanFullResolutionTiled`, but yields between tiles so the
 * screen keeps responding. Resolves to null when cancelled.
 */
export async function scanFullResolutionTiledAsync(
  frame: ImageFrame,
  settings: EnhancementSettings,
  options?: TiledScanOptions & TiledScanProgress
): Promise<TiledScanResult | null> {
  const scan = new TiledScan(frame, settings, options);
  for (let i = 0; i < scan.tiles.length; i++) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    if (options?.isCancelled?.()) return null;
    scan.scanTile(scan.tiles[i]!);
    options?.onProgress?.((i + 1) / scan.tiles.length);
  }
  return scan.finish();
}
