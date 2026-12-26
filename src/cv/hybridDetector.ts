import { FOSSIL_SPECIES_CATALOG } from '@/data/speciesCatalog';
import { extractMorphometricsAndPenalties } from '@/cv/morphometrics';
import { CandidateTracker } from '@/cv/tracker';
import { enhanceFrame } from '@/cv/visualEnhancement';
import {
  BoundingBox,
  DetectionCandidate,
  HeuristicResult,
  EnhancementSettings,
  ImageFrame,
  ModelWeightManifest,
  MorphometricFeatures,
  NegativePenalties,
  SpeciesCandidate,
} from '@/types/domain';

export interface TrainedLinearHeadWeights {
  version: string;
  licenseNote: string;
  trainingDataSummary: string;
  bias: number;
  weights: {
    triangularity: number;
    symmetryScore: number;
    enamelColorScore: number;
    enamelGlossRatio: number;
    serrationDensity: number;
    rootIndentationRatio: number;
    solidity: number;
    textureContrast: number;
  };
}

const DEFAULT_MANIFEST: ModelWeightManifest = {
  modelVersion: '1.0.0-morphometric-hybrid',
  mode: 'morphometric_baseline',
  trainedModelLoaded: false,
  licenseNote:
    'Morphometric + photometric ruleset (Apache-2.0 / MIT). Trained weights require properly licensed dataset import.',
  trainingDataSummary:
    'No external trained weights loaded yet. Supply licensed dataset or Dec 4, 2026 beach photos via ml/evaluate_photos.py.',
  honestNotice:
    'Running on-device morphometric baseline. Accuracy metrics are not claimed until evaluated on labeled beach imagery.',
};

/** Smallest share of its bounding box a region must fill to be measured. */
const MIN_REGION_FILL = 0.18;

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-Math.max(-12, Math.min(12, x))));
}

/**
 * Classifies fossil species hypotheses strictly from measurable morphometric features
 * and reports honest uncertainty.
 */
export function rankSpeciesHypotheses(
  f: MorphometricFeatures,
  confidence: number
): { candidates: SpeciesCandidate[]; uncertainty: number } {
  const scored: SpeciesCandidate[] = [];

  for (const sp of FOSSIL_SPECIES_CATALOG) {
    let score = 0.25;
    const rationale: string[] = [];

    if (sp.crownShape === 'broad_triangular' && f.crownAspectRatio <= 1.65 && f.triangularity > 0.55) {
      score += 0.28;
      rationale.push(`Broad triangular crown (aspect ${f.crownAspectRatio.toFixed(2)})`);
    } else if (sp.crownShape === 'narrow_blade' && f.crownAspectRatio > 1.55) {
      score += 0.3;
      rationale.push(`Slender blade profile (aspect ${f.crownAspectRatio.toFixed(2)})`);
    } else if (sp.crownShape === 'curved_hook' && f.symmetryScore < 0.72) {
      score += 0.25;
      rationale.push(`Asymmetric curved margin (symmetry ${(f.symmetryScore * 100).toFixed(0)}%)`);
    }

    if (sp.hasSerrations === 'coarse' && f.serrationDensity >= 0.42) {
      score += 0.25;
      rationale.push(`Coarse lateral serrations detected`);
    } else if (sp.hasSerrations === 'fine' && f.serrationDensity >= 0.2 && f.serrationDensity < 0.55) {
      score += 0.22;
      rationale.push(`Fine marginal serrations`);
    } else if (sp.hasSerrations === 'none' && f.serrationDensity < 0.28) {
      score += 0.24;
      rationale.push(`Smooth unserrated cutting edges`);
    }

    if (sp.rootShape === 'bilobed_u' && f.rootIndentationRatio >= 0.12) {
      score += 0.18;
      rationale.push(`Bilobed root indentation`);
    } else if (sp.rootShape === 'flared_heavy' && f.rootToCrownWidthRatio >= 1.05) {
      score += 0.18;
      rationale.push(`Heavy flared root base`);
    }

    if (rationale.length === 0) {
      rationale.push(`General crown geometry match (${f.apexAngleDeg}° apex)`);
    }

    scored.push({
      speciesId: sp.id,
      commonName: sp.commonName,
      scientificName: sp.scientificName,
      probability: score,
      rationale,
    });
  }

  scored.sort((a, b) => b.probability - a.probability);
  const top3 = scored.slice(0, 3);
  const sum = top3.reduce((acc, s) => acc + s.probability, 0) || 1;
  for (const s of top3) {
    s.probability = Number((s.probability / sum).toFixed(3));
  }

  // Uncertainty increases when confidence is low, candidate is partially buried, or top-2 species are close
  const margin = (top3[0]?.probability ?? 0) - (top3[1]?.probability ?? 0);
  const uncertainty = Math.max(
    0.12,
    Math.min(0.95, 1 - confidence * 0.6 - margin * 0.5 + (f.partialExposureScore > 0.5 ? 0.14 : 0))
  );

  return {
    candidates: top3,
    uncertainty: Number(uncertainty.toFixed(3)),
  };
}

/**
 * The original rule-based detector. The app finds teeth with `neuralDetector.ts`;
 * this one remains as the baseline that `npm run benchmark` compares against:
 * 1. Coastal visual enhancement (glare suppression, adaptive contrast, edge & color separation)
 * 2. Connected-component region proposal on dark/mineralized & high-edge enameloid pixels
 * 3. Morphometric & negative-example analysis (shells, rocks, sea glass, debris)
 * 4. Optional trained linear/MLP weights scoring + persistent multi-frame tracking
 */
export class HybridSharkToothDetector {
  private readonly tracker = new CandidateTracker();
  private trainedWeights: TrainedLinearHeadWeights | null = null;
  private manifest: ModelWeightManifest = DEFAULT_MANIFEST;

  public loadTrainedWeights(weights: TrainedLinearHeadWeights): void {
    this.trainedWeights = weights;
    this.manifest = {
      modelVersion: weights.version,
      mode: 'trained_hybrid',
      trainedModelLoaded: true,
      licenseNote: weights.licenseNote,
      trainingDataSummary: weights.trainingDataSummary,
      honestNotice:
        'Trained hybrid weights loaded. Species probabilities remain estimates with reported uncertainty.',
    };
  }

  public getModelStatus(): ModelWeightManifest {
    return this.manifest;
  }

  public resetTracker(): void {
    this.tracker.reset();
  }

  public detect(
    frame: ImageFrame,
    settings: EnhancementSettings,
    options?: { minConfidence?: number; maxCandidates?: number }
  ): HeuristicResult {
    const t0 = Date.now();
    const minConfidence = options?.minConfidence ?? 0.42;
    const maxCandidates = options?.maxCandidates ?? 8;

    const { enhanced, luminance, edgeMap, glareMask } = enhanceFrame(frame, settings);
    const { width, height, data } = enhanced;
    const pixelCount = width * height;

    // Stage 1: Foreground proposal mask (mineralized dark/amber enamel or strong enclosed edge contrast)
    const proposalMask = new Uint8Array(pixelCount);
    for (let i = 0; i < pixelCount; i++) {
      const idx = i * 4;
      const r = data[idx] ?? 0;
      const g = data[idx + 1] ?? 0;
      const b = data[idx + 2] ?? 0;
      const l = luminance[i] ?? 0;
      const e = edgeMap[i] ?? 0;

      const isDarkEnamel = l < 105 && Math.max(r, g, b) - Math.min(r, g, b) < 55;
      const isAmberFossil = r > g + 14 && g > b + 8 && l >= 55 && l < 170;
      const isStrongBoundary = e > 42 && l < 155;

      if (isDarkEnamel || isAmberFossil || isStrongBoundary) {
        proposalMask[i] = 1;
      }
    }

    // Stage 2: Connected component labeling (4-connected iterative BFS)
    const visited = new Uint8Array(pixelCount);
    const minRegionArea = Math.max(24, Math.floor(pixelCount * 0.00045));
    const maxRegionArea = Math.floor(pixelCount * 0.35);

    const rawCandidates: DetectionCandidate[] = [];
    let rejectedCount = 0;
    const queue = new Int32Array(pixelCount);
    // Holds only the region being measured, so neighbours cannot distort its shape.
    const regionMask = new Uint8Array(pixelCount);

    for (let startIdx = 0; startIdx < pixelCount; startIdx++) {
      if (proposalMask[startIdx] !== 1 || visited[startIdx] === 1) continue;

      let head = 0;
      let tail = 0;
      queue[tail++] = startIdx;
      visited[startIdx] = 1;

      let minX = width;
      let minY = height;
      let maxX = 0;
      let maxY = 0;
      let count = 0;

      while (head < tail) {
        const curr = queue[head++]!;
        const cx = curr % width;
        const cy = (curr / width) | 0;
        count++;

        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        // 4-neighbors
        if (cx > 0) {
          const n = curr - 1;
          if (proposalMask[n] === 1 && visited[n] === 0) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
        if (cx < width - 1) {
          const n = curr + 1;
          if (proposalMask[n] === 1 && visited[n] === 0) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
        if (cy > 0) {
          const n = curr - width;
          if (proposalMask[n] === 1 && visited[n] === 0) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
        if (cy < height - 1) {
          const n = curr + width;
          if (proposalMask[n] === 1 && visited[n] === 0) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
      }

      if (count < minRegionArea || count > maxRegionArea) continue;

      const bbox: BoundingBox = {
        x: minX,
        y: minY,
        width: maxX - minX + 1,
        height: maxY - minY + 1,
      };

      // Reject ultra-thin noise lines or full-frame shadows
      if (bbox.width < 5 || bbox.height < 5) continue;
      // A tooth is a filled shape; sparse webs of sand texture are not worth measuring
      if (count < bbox.width * bbox.height * MIN_REGION_FILL) {
        rejectedCount++;
        continue;
      }

      for (let q = 0; q < tail; q++) regionMask[queue[q]!] = 1;

      const { features, negativePenalties } = extractMorphometricsAndPenalties(
        enhanced,
        luminance,
        edgeMap,
        glareMask,
        regionMask,
        bbox
      );
      for (let q = 0; q < tail; q++) regionMask[queue[q]!] = 0;

      const confidence = this.scoreCandidate(features, negativePenalties);

      const isPartialCrown =
        features.partialExposureScore >= 0.55 &&
        features.rootIndentationRatio < 0.1 &&
        features.apexAngleDeg >= 18 &&
        features.apexAngleDeg <= 85;
      const effectiveFloor =
        isPartialCrown && negativePenalties.dominantReason === null
          ? minConfidence * 0.88
          : minConfidence;

      if (
        confidence < effectiveFloor ||
        (negativePenalties.dominantReason !== null && confidence < 0.62)
      ) {
        rejectedCount++;
        continue;
      }

      const { candidates: speciesCandidates, uncertainty } = rankSpeciesHypotheses(
        features,
        confidence
      );

      const exposureState = isPartialCrown ? 'partial_sand' : 'surface';
      const verificationLabel =
        confidence >= 0.72 && uncertainty <= 0.4
          ? 'probable_tooth'
          : 'uncertain_candidate';

      const appearanceSignature = [
        Number(features.triangularity.toFixed(3)),
        Number(features.symmetryScore.toFixed(3)),
        Number(features.enamelColorScore.toFixed(3)),
        Number(features.enamelGlossRatio.toFixed(3)),
        Number(features.serrationDensity.toFixed(3)),
        Number((features.apexAngleDeg / 180).toFixed(3)),
        Number(Math.min(1, features.crownAspectRatio / 3).toFixed(3)),
        Number(features.solidity.toFixed(3)),
      ];

      rawCandidates.push({
        id: `cand_${minX}_${minY}_${rawCandidates.length}`,
        trackId: 'pending',
        bbox,
        normalizedBbox: {
          x: bbox.x / Math.max(1, width),
          y: bbox.y / Math.max(1, height),
          width: bbox.width / Math.max(1, width),
          height: bbox.height / Math.max(1, height),
        },
        confidence: Number(confidence.toFixed(3)),
        uncertainty,
        exposureState,
        morphometrics: features,
        negativePenalties,
        speciesCandidates,
        dwellFrames: 1,
        alertTriggered: false,
        lastSeenMs: frame.timestampMs ?? Date.now(),
        verificationLabel,
        appearanceSignature,
        duplicateOf: null,
      });
    }

    rawCandidates.sort((a, b) => b.confidence - a.confidence);
    const topCandidates = rawCandidates.slice(0, maxCandidates);
    const tracked = this.tracker.update(
      topCandidates,
      width,
      height,
      frame.timestampMs ?? Date.now()
    );

    return {
      candidates: tracked,
      rejectedCount,
      processingTimeMs: Math.max(1, Date.now() - t0),
      frameWidth: width,
      frameHeight: height,
      modelStatus: this.manifest,
    };
  }

  private scoreCandidate(
    f: MorphometricFeatures,
    penalties: NegativePenalties
  ): number {
    let baseScore: number;

    if (this.trainedWeights) {
      const w = this.trainedWeights.weights;
      const z =
        this.trainedWeights.bias +
        f.triangularity * w.triangularity +
        f.symmetryScore * w.symmetryScore +
        f.enamelColorScore * w.enamelColorScore +
        f.enamelGlossRatio * w.enamelGlossRatio +
        f.serrationDensity * w.serrationDensity +
        f.rootIndentationRatio * w.rootIndentationRatio +
        f.solidity * w.solidity +
        f.textureContrast * w.textureContrast;
      baseScore = sigmoid(z);
    } else {
      // Morphometric baseline weighted linear combination
      baseScore =
        f.triangularity * 0.34 +
        f.enamelColorScore * 0.24 +
        f.symmetryScore * 0.14 +
        f.enamelGlossRatio * 0.1 +
        f.rootIndentationRatio * 0.08 +
        f.serrationDensity * 0.05 +
        f.solidity * 0.05;
    }

    const maxNegPenalty = Math.max(
      penalties.shell,
      penalties.rock,
      penalties.sea_glass,
      penalties.debris
    );

    return Math.max(0, Math.min(0.99, baseScore - maxNegPenalty * 0.42));
  }
}
