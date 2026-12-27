export type NegativeClass = 'shell' | 'rock' | 'sea_glass' | 'debris';

export type ExposureState = 'surface' | 'partial_sand';

export type VerificationLabel =
  | 'uncertain_candidate'
  | 'probable_tooth'
  | 'confirmed_tooth';

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface ImageFrame {
  width: number;
  height: number;
  /** RGBA pixel buffer, length === width * height * 4 */
  data: Uint8ClampedArray;
  timestampMs?: number;
}

export interface EnhancementSettings {
  /** 0..1 adaptive local contrast strength */
  adaptiveContrast: number;
  /** 0..1 specular glare suppression */
  glareReduction: number;
  /** 0..1 Sobel/Scharr edge enhancement */
  edgeBoost: number;
  /** 0..1 enameloid-vs-sand color separation */
  colorSeparation: number;
  /** -1..1 digital exposure bias */
  exposureBias: number;
  /** Coastal lighting preset */
  preset: 'bright_sun' | 'wet_surf' | 'overcast' | 'shell_bed';
}

export interface MorphometricFeatures {
  areaPx: number;
  perimeterPx: number;
  crownAspectRatio: number;
  triangularity: number;
  apexAngleDeg: number;
  symmetryScore: number;
  rootIndentationRatio: number;
  rootToCrownWidthRatio: number;
  serrationDensity: number;
  serrationRegularity: number;
  enamelColorScore: number;
  textureContrast: number;
  enamelGlossRatio: number;
  solidity: number;
  partialExposureScore: number;
}

export interface NegativePenalties {
  shell: number;
  rock: number;
  sea_glass: number;
  debris: number;
  dominantReason: NegativeClass | null;
}

export interface SpeciesCandidate {
  speciesId: string;
  commonName: string;
  scientificName: string;
  probability: number;
  rationale: string[];
}

export interface DetectionCandidate {
  id: string;
  trackId: string;
  bbox: BoundingBox;
  /** Normalized 0..1 bounding box for responsive overlay rendering */
  normalizedBbox: BoundingBox;
  confidence: number;
  /** Epistemic + morphometric uncertainty 0..1 */
  uncertainty: number;
  exposureState: ExposureState;
  /** False when the find could not be separated from the sand and measured. */
  hasMeasurements?: boolean;
  morphometrics: MorphometricFeatures;
  negativePenalties: NegativePenalties;
  speciesCandidates: SpeciesCandidate[];
  dwellFrames: number;
  alertTriggered: boolean;
  lastSeenMs: number;
  verificationLabel: VerificationLabel;
  /** Compact normalized appearance histogram for cross-image duplicate checks */
  appearanceSignature?: number[];
  duplicateOf?: {
    photoId: string;
    trackId: string;
    similarity: number;
  } | null;
}

export interface TiledScanResult extends DetectionResult {
  tilesScanned: number;
  tileSize?: number;
  tileOverlap?: number;
  mergedPreNmsCount: number;
}

export interface PresetComparisonRow {
  preset: EnhancementSettings['preset'];
  candidateCount: number;
  rejectedCount: number;
  meanConfidence: number;
  meanUncertainty: number;
  processingTimeMs: number;
}

export interface GroundTruthBox {
  x: number;
  y: number;
  width: number;
  height: number;
  label: 'tooth' | 'partial_tooth' | 'shell' | 'rock' | 'sea_glass' | 'debris';
}

export interface EvaluationMetrics {
  truePositives: number;
  falsePositives: number;
  falseNegatives: number;
  precision: number | null;
  recall: number | null;
  f1: number | null;
}

export interface ModelWeightManifest {
  modelVersion: string;
  mode: 'trained_hybrid' | 'morphometric_baseline';
  trainedModelLoaded: boolean;
  licenseNote: string;
  trainingDataSummary: string;
  honestNotice: string;
}

export interface DetectionResult {
  candidates: DetectionCandidate[];
  rejectedCount?: number;
  processingTimeMs: number;
  frameWidth: number;
  frameHeight: number;
  modelStatus?: ModelWeightManifest;
}

/** Result of the original rule-based detector, kept as a comparison baseline. */
export interface HeuristicResult extends DetectionResult {
  rejectedCount: number;
  modelStatus: ModelWeightManifest;
}

export interface FossilSpeciesProfile {
  id: string;
  commonName: string;
  scientificName: string;
  hasSerrations: 'none' | 'fine' | 'coarse' | 'variable';
  crownShape: 'broad_triangular' | 'narrow_blade' | 'curved_hook' | 'cusped';
  rootShape: 'bilobed_u' | 'flared_heavy' | 'narrow_peg' | 'asymmetric';
  description: string;
  lookalikes: string[];
}

export interface GpsCoordinate {
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  capturedAtIso: string;
}

export type BeachZone =
  | 'swash_line'
  | 'shell_hash'
  | 'high_tide_wrack'
  | 'dune_scarp'
  | 'creek_gravel';

export type Condition = 'excellent' | 'good' | 'worn' | 'damaged';
export type Completeness = 'complete' | 'nearly' | 'partial' | 'fragment';

/** Another photo of the same find. The first photo stays in `photoUri`. */
export interface SpecimenPhoto {
  id: string;
  uri: string;
  caption: string;
}

/** One answer to "what is it?", kept so later ones do not erase earlier ones. */
export interface IdentificationRecord {
  id: string;
  atIso: string;
  method: 'assistant' | 'own' | 'expert';
  outcome: 'possible' | 'inconclusive' | 'not_a_tooth';
  /** Names of the types that were still possible, best first. */
  types: string[];
  reasons: string[];
  note: string;
}

/** Points are fractions of the photo's width and height, so they fit the photo at any size. */
export interface MeasurementRecord {
  id: string;
  atIso: string;
  /** Null for the find's first photo. */
  photoId: string | null;
  /** Photo width divided by its height. */
  aspect: number;
  scaleLabel: string;
  scaleMm: number;
  points: Record<string, Point2D>;
  /** Parts that are missing, so sizes that depend on them are minimums. */
  missing: string[];
  /** Size the collector typed in after checking, for example with calipers. */
  correctedLengthMm: number | null;
}

/** Records for collectors. Everything is optional. */
export interface SpecimenRecord {
  catalogNumber?: string;
  category?: string;
  condition?: Condition;
  completeness?: Completeness;
  formation?: string;
  geologicAge?: string;
  geologyNotes?: string;
  photos?: SpecimenPhoto[];
  identifications?: IdentificationRecord[];
  measurements?: MeasurementRecord[];
  /** The place is left out of every report and export. */
  placeProtected?: boolean;
}

export interface CollectionEntry {
  id: string;
  createdAtIso: string;
  updatedAtIso: string;
  title: string;
  speciesId: string | null;
  speciesName: string;
  confidence: number;
  uncertainty: number;
  exposureState: ExposureState;
  morphometrics: MorphometricFeatures | null;
  notes: string;
  photoUri: string | null;
  location: GpsCoordinate | null;
  /** Null until the user says where on the beach it was. */
  beachZone: BeachZone | null;
  /** Longest side of the tooth, measured or entered by the user. */
  estimatedLengthMm: number | null;
  verifiedByUser: boolean;
  /** Fields below were added later, so older finds do not have them. */
  /** Day of the find as YYYY-MM-DD, when it differs from the day it was saved. */
  discoveredOn?: string;
  /** How the length was obtained. */
  lengthSource?: 'photo_scale' | 'entered';
  tags?: string[];
  favorite?: boolean;
  specimen?: SpecimenRecord;
}

