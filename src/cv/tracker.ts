import { BoundingBox, DetectionCandidate } from '@/types/domain';

interface TrackState {
  trackId: string;
  bbox: BoundingBox;
  confidence: number;
  dwellFrames: number;
  missedFrames: number;
  alertTriggered: boolean;
  lastSeenMs: number;
  lastResult: DetectionCandidate;
}

function computeIoU(a: BoundingBox, b: BoundingBox): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);
  const interW = Math.max(0, x2 - x1);
  const interH = Math.max(0, y2 - y1);
  const interArea = interW * interH;
  const unionArea = a.width * a.height + b.width * b.height - interArea;
  return unionArea > 0 ? interArea / unionArea : 0;
}

function centroidDistanceNorm(a: BoundingBox, b: BoundingBox): number {
  const ax = a.x + a.width * 0.5;
  const ay = a.y + a.height * 0.5;
  const bx = b.x + b.width * 0.5;
  const by = b.y + b.height * 0.5;
  const diag = Math.max(1, Math.hypot(a.width, a.height));
  return Math.hypot(ax - bx, ay - by) / diag;
}

function lerpBox(prev: BoundingBox, next: BoundingBox, alpha: number): BoundingBox {
  return {
    x: prev.x * (1 - alpha) + next.x * alpha,
    y: prev.y * (1 - alpha) + next.y * alpha,
    width: prev.width * (1 - alpha) + next.width * alpha,
    height: prev.height * (1 - alpha) + next.height * alpha,
  };
}

/**
 * Multi-frame persistent candidate tracker using IoU + normalized centroid matching
 * and exponential moving average (EMA) bounding-box smoothing.
 */
export class CandidateTracker {
  private tracks: Map<string, TrackState> = new Map();
  private nextId = 1;
  private readonly maxMissedFrames: number;
  private readonly coastFrames: number;
  private readonly alertDwellThreshold: number;
  private readonly alertConfidenceThreshold: number;

  constructor(options?: {
    maxMissedFrames?: number;
    /** Frames an established candidate stays visible after it stops matching. */
    coastFrames?: number;
    alertDwellThreshold?: number;
    alertConfidenceThreshold?: number;
  }) {
    this.maxMissedFrames = options?.maxMissedFrames ?? 4;
    this.coastFrames = options?.coastFrames ?? 2;
    this.alertDwellThreshold = options?.alertDwellThreshold ?? 3;
    this.alertConfidenceThreshold = options?.alertConfidenceThreshold ?? 0.58;
  }

  public update(
    detections: DetectionCandidate[],
    frameWidth: number,
    frameHeight: number,
    timestampMs: number
  ): DetectionCandidate[] {
    const matchedTrackIds = new Set<string>();
    const results: DetectionCandidate[] = [];

    for (const det of detections) {
      let bestTrackId: string | null = null;
      let bestScore = 0;

      for (const [trackId, track] of this.tracks.entries()) {
        if (matchedTrackIds.has(trackId)) continue;
        const iou = computeIoU(track.bbox, det.bbox);
        const dist = centroidDistanceNorm(track.bbox, det.bbox);
        const score = iou * 0.7 + Math.max(0, 1 - dist * 0.8) * 0.3;
        if ((iou >= 0.2 || dist <= 0.85) && score > bestScore) {
          bestScore = score;
          bestTrackId = trackId;
        }
      }

      if (bestTrackId) {
        const prev = this.tracks.get(bestTrackId)!;
        matchedTrackIds.add(bestTrackId);
        const smoothedBbox = lerpBox(prev.bbox, det.bbox, 0.55);
        const smoothedConf = prev.confidence * 0.35 + det.confidence * 0.65;
        const dwellFrames = prev.dwellFrames + 1;
        const alertTriggered =
          prev.alertTriggered ||
          (dwellFrames >= this.alertDwellThreshold &&
            smoothedConf >= this.alertConfidenceThreshold);

        const result: DetectionCandidate = {
          ...det,
          trackId: bestTrackId,
          bbox: smoothedBbox,
          normalizedBbox: {
            x: smoothedBbox.x / Math.max(1, frameWidth),
            y: smoothedBbox.y / Math.max(1, frameHeight),
            width: smoothedBbox.width / Math.max(1, frameWidth),
            height: smoothedBbox.height / Math.max(1, frameHeight),
          },
          confidence: smoothedConf,
          dwellFrames,
          alertTriggered,
          lastSeenMs: timestampMs,
        };
        const updated: TrackState = {
          lastResult: result,
          trackId: bestTrackId,
          bbox: smoothedBbox,
          confidence: smoothedConf,
          dwellFrames,
          missedFrames: 0,
          alertTriggered,
          lastSeenMs: timestampMs,
        };
        this.tracks.set(bestTrackId, updated);

        results.push(result);
      } else {
        const trackId = `T-${String(this.nextId++).padStart(2, '0')}`;
        matchedTrackIds.add(trackId);
        const alertTriggered =
          this.alertDwellThreshold <= 1 &&
          det.confidence >= this.alertConfidenceThreshold;

        const result: DetectionCandidate = {
          ...det,
          trackId,
          dwellFrames: 1,
          alertTriggered,
          lastSeenMs: timestampMs,
        };
        const created: TrackState = {
          lastResult: result,
          trackId,
          bbox: det.bbox,
          confidence: det.confidence,
          dwellFrames: 1,
          missedFrames: 0,
          alertTriggered,
          lastSeenMs: timestampMs,
        };
        this.tracks.set(trackId, created);

        results.push(result);
      }
    }

    // Age and prune unmatched tracks
    for (const [trackId, track] of this.tracks.entries()) {
      if (!matchedTrackIds.has(trackId)) {
        track.missedFrames++;
        if (track.missedFrames > this.maxMissedFrames) {
          this.tracks.delete(trackId);
        } else if (track.dwellFrames >= 2 && track.missedFrames <= this.coastFrames) {
          results.push(track.lastResult);
        }
      }
    }

    return results;
  }

  public reset(): void {
    this.tracks.clear();
    this.nextId = 1;
  }
}
