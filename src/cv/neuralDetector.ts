import { rankSpeciesHypotheses } from '@/cv/hybridDetector';
import { extractMorphometricsAndPenalties } from '@/cv/morphometrics';
import {
  centerWindow,
  decodeWindow,
  isCutByWindow,
  mergeBoxes,
  ModelOutput,
  planWindows,
  ScoredBox,
  windowToTensor,
} from '@/cv/neuralGeometry';
import { isolateObject } from '@/cv/objectMask';
import { CandidateTracker } from '@/cv/tracker';
import { ENHANCEMENT_PRESETS, enhanceFrame } from '@/cv/visualEnhancement';
import { MODEL_CARD } from '@/data/modelCard';
import {
  DetectionCandidate,
  DetectionResult,
  ImageFrame,
  MorphometricFeatures,
  NegativePenalties,
  TiledScanResult,
} from '@/types/domain';

export type RunModel = (input: Float32Array) => Promise<ModelOutput>;

export interface DetectOptions {
  minConfidence: number;
  maxCandidates?: number;
}

/** Below this many pixels across, serrations and roots cannot be measured. */
const MIN_SPECIES_SIDE = 56;

const NO_FEATURES: MorphometricFeatures = {
  areaPx: 0,
  perimeterPx: 0,
  crownAspectRatio: 0,
  triangularity: 0,
  apexAngleDeg: 0,
  symmetryScore: 0,
  rootIndentationRatio: 0,
  rootToCrownWidthRatio: 0,
  serrationDensity: 0,
  serrationRegularity: 0,
  enamelColorScore: 0,
  textureContrast: 0,
  enamelGlossRatio: 0,
  solidity: 0,
  partialExposureScore: 0,
};
const NO_PENALTIES: NegativePenalties = { shell: 0, rock: 0, sea_glass: 0, debris: 0, dominantReason: null };
const NEUTRAL = { ...ENHANCEMENT_PRESETS.overcast, adaptiveContrast: 0, glareReduction: 0, edgeBoost: 0, colorSeparation: 0, exposureBias: 0 };

/** Coarse colors and outline, for recognizing one find in overlapping photos. */
function signature(frame: ImageFrame, box: ScoredBox): number[] {
  const out: number[] = [];
  for (let gy = 0; gy < 4; gy++) {
    for (let gx = 0; gx < 4; gx++) {
      const x = Math.min(frame.width - 1, Math.floor(box.x + ((gx + 0.5) / 4) * box.width));
      const y = Math.min(frame.height - 1, Math.floor(box.y + ((gy + 0.5) / 4) * box.height));
      const i = (y * frame.width + x) * 4;
      out.push((frame.data[i]! + frame.data[i + 1]! + frame.data[i + 2]!) / 765);
    }
  }
  const mean = out.reduce((a, b) => a + b, 0) / out.length;
  return [...out.map((v) => Number((v - mean).toFixed(3))), Number((box.width / box.height / 4).toFixed(3))];
}

function describe(frame: ImageFrame, box: ScoredBox, index: number): DetectionCandidate {
  const region = isolateObject(frame, box);
  let features = NO_FEATURES;
  let penalties = NO_PENALTIES;
  if (region) {
    const e = enhanceFrame(region.crop, NEUTRAL);
    const measured = extractMorphometricsAndPenalties(e.enhanced, e.luminance, e.edgeMap, e.glareMask, region.mask, region.bbox);
    features = measured.features;
    penalties = measured.negativePenalties;
  }
  const partial = region !== null && features.partialExposureScore >= 0.55;
  const probable = box.score >= MODEL_CARD.probableScore;
  const enoughDetail = region !== null && probable && !partial && Math.min(box.width, box.height) >= MIN_SPECIES_SIDE;
  return {
    id: `cand_${Math.round(box.x)}_${Math.round(box.y)}_${index}`,
    trackId: `T-${String(index + 1).padStart(2, '0')}`,
    bbox: { x: box.x, y: box.y, width: box.width, height: box.height },
    normalizedBbox: {
      x: box.x / frame.width,
      y: box.y / frame.height,
      width: box.width / frame.width,
      height: box.height / frame.height,
    },
    confidence: Number(box.score.toFixed(3)),
    uncertainty: Number((1 - box.score).toFixed(3)),
    exposureState: partial ? 'partial_sand' : 'surface',
    hasMeasurements: region !== null,
    morphometrics: features,
    negativePenalties: penalties,
    speciesCandidates: enoughDetail ? rankSpeciesHypotheses(features, box.score).candidates : [],
    dwellFrames: 1,
    alertTriggered: false,
    lastSeenMs: frame.timestampMs ?? Date.now(),
    verificationLabel: probable ? 'probable_tooth' : 'uncertain_candidate',
    appearanceSignature: signature(frame, box),
    duplicateOf: null,
  };
}

/**
 * Finds teeth with the trained network, then measures each find with the
 * morphometric code. Measurements describe a find; they never create one.
 */
export class NeuralToothDetector {
  private readonly tracker = new CandidateTracker({ alertConfidenceThreshold: MODEL_CARD.probableScore });
  private buffer: Float32Array | undefined;

  constructor(private readonly loadModel: () => Promise<RunModel>) {}

  resetTracker(): void {
    this.tracker.reset();
  }

  private async read(frame: ImageFrame, window: ReturnType<typeof planWindows>[number], run: RunModel, minScore: number) {
    this.buffer = windowToTensor(frame, window, this.buffer);
    return decodeWindow(await run(this.buffer), window, frame.width, frame.height, minScore);
  }

  /** Reads the whole frame and then its middle at twice the detail, with stable tracks from frame to frame. */
  async detectLive(frame: ImageFrame, options: DetectOptions): Promise<DetectionResult> {
    const t0 = Date.now();
    const run = await this.loadModel();
    const [whole] = planWindows(frame.width, frame.height, []);
    const found = await this.read(frame, whole!, run, options.minConfidence);
    const center = centerWindow(frame.width, frame.height);
    if (center) {
      const close = await this.read(frame, center, run, options.minConfidence);
      found.push(...close.filter((b) => !isCutByWindow(b, center)));
    }
    const boxes = mergeBoxes(found, options.maxCandidates ?? 8);
    return {
      candidates: this.tracker.update(
        boxes.map((b, i) => describe(frame, b, i)),
        frame.width,
        frame.height,
        frame.timestampMs ?? Date.now()
      ),
      processingTimeMs: Math.max(1, Date.now() - t0),
      frameWidth: frame.width,
      frameHeight: frame.height,
    };
  }

  /** Reads a photo at several levels of detail. Resolves to null when cancelled. */
  async scanPhoto(
    frame: ImageFrame,
    options: DetectOptions & { onProgress?: (fraction: number) => void; isCancelled?: () => boolean }
  ): Promise<TiledScanResult | null> {
    const t0 = Date.now();
    const run = await this.loadModel();
    const windows = planWindows(frame.width, frame.height);
    const found: ScoredBox[] = [];
    for (let i = 0; i < windows.length; i++) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0)); // keep the screen responsive
      if (options.isCancelled?.()) return null;
      found.push(...(await this.read(frame, windows[i]!, run, options.minConfidence)));
      options.onProgress?.((i + 1) / windows.length);
    }
    return {
      candidates: mergeBoxes(found, options.maxCandidates ?? 24).map((b, i) => describe(frame, b, i)),
      processingTimeMs: Math.max(1, Date.now() - t0),
      frameWidth: frame.width,
      frameHeight: frame.height,
      tilesScanned: windows.length,
      mergedPreNmsCount: found.length,
    };
  }
}
