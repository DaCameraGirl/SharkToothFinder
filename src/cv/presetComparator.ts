import { HybridSharkToothDetector } from '@/cv/hybridDetector';
import { ENHANCEMENT_PRESETS } from '@/cv/visualEnhancement';
import {
  BoundingBox,
  DetectionCandidate,
  EnhancementSettings,
  EvaluationMetrics,
  GroundTruthBox,
  ImageFrame,
  PresetComparisonRow,
} from '@/types/domain';

function computeIoU(a: BoundingBox, b: BoundingBox): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const union = a.width * a.height + b.width * b.height - inter;
  return union > 0 ? inter / union : 0;
}

/**
 * Benchmarks all 4 coastal enhancement presets on the same image frame
 * so users can compare detection counts and uncertainty across beach lighting.
 */
export function comparePresetsOnFrame(frame: ImageFrame): PresetComparisonRow[] {
  const presets: EnhancementSettings['preset'][] = [
    'bright_sun',
    'wet_surf',
    'shell_bed',
    'overcast',
  ];

  return presets.map((preset) => {
    const detector = new HybridSharkToothDetector();
    const res = detector.detect(frame, ENHANCEMENT_PRESETS[preset]);
    const count = res.candidates.length;
    const meanConf =
      count > 0
        ? res.candidates.reduce((s, c) => s + c.confidence, 0) / count
        : 0;
    const meanUnc =
      count > 0
        ? res.candidates.reduce((s, c) => s + c.uncertainty, 0) / count
        : 0;

    return {
      preset,
      candidateCount: count,
      rejectedCount: res.rejectedCount,
      meanConfidence: Number(meanConf.toFixed(3)),
      meanUncertainty: Number(meanUnc.toFixed(3)),
      processingTimeMs: res.processingTimeMs,
    };
  });
}

/**
 * Computes real IoU-matched Precision, Recall, and F1 against independently
 * verified ground-truth boxes. Never fabricates metrics when ground truth is empty.
 */
export function computeEvaluationMetrics(
  predictions: DetectionCandidate[],
  groundTruth: GroundTruthBox[],
  iouThreshold = 0.3
): EvaluationMetrics {
  const positiveTruth = groundTruth.filter(
    (g) => g.label === 'tooth' || g.label === 'partial_tooth'
  );

  if (positiveTruth.length === 0 && predictions.length === 0) {
    return {
      truePositives: 0,
      falsePositives: 0,
      falseNegatives: 0,
      precision: null,
      recall: null,
      f1: null,
    };
  }

  const matchedTruth = new Set<number>();
  let tp = 0;
  let fp = 0;

  for (const pred of predictions) {
    let bestIdx = -1;
    let bestIoU = 0;
    for (let i = 0; i < positiveTruth.length; i++) {
      if (matchedTruth.has(i)) continue;
      const iou = computeIoU(pred.bbox, positiveTruth[i]!);
      if (iou >= iouThreshold && iou > bestIoU) {
        bestIoU = iou;
        bestIdx = i;
      }
    }

    if (bestIdx >= 0) {
      matchedTruth.add(bestIdx);
      tp++;
    } else {
      fp++;
    }
  }

  const fn = positiveTruth.length - matchedTruth.size;
  const precision = tp + fp > 0 ? Number((tp / (tp + fp)).toFixed(4)) : null;
  const recall = tp + fn > 0 ? Number((tp / (tp + fn)).toFixed(4)) : null;
  const f1 =
    precision !== null && recall !== null && precision + recall > 0
      ? Number(((2 * precision * recall) / (precision + recall)).toFixed(4))
      : null;

  return {
    truePositives: tp,
    falsePositives: fp,
    falseNegatives: fn,
    precision,
    recall,
    f1,
  };
}
