import { DetectionCandidate } from '@/types/domain';

const MIN_GAP_MS = 1800;

/** Decides which candidate deserves an alert: each track at most once, spaced apart. */
export class AlertGate {
  private readonly alerted = new Set<string>();
  private lastMs = -Infinity;

  next(candidates: DetectionCandidate[], nowMs: number): DetectionCandidate | null {
    if (nowMs - this.lastMs < MIN_GAP_MS) return null;
    const fresh = candidates.find((c) => c.alertTriggered && !this.alerted.has(c.trackId));
    if (!fresh) return null;
    this.alerted.add(fresh.trackId);
    this.lastMs = nowMs;
    return fresh;
  }

  reset(): void {
    this.alerted.clear();
    this.lastMs = -Infinity;
  }
}
