/**
 * Facts about the shipped detector. Scores come from `ml/detector/curve.py` on validation photos;
 * update them whenever the model file changes.
 */
export const MODEL_CARD = {
  version: '2.2.0',
  /** Finds below this score are labeled uncertain. */
  probableScore: 0.65,
  /** Minimum scores behind the "Candidates shown" setting. */
  sensitivity: { fewer: 0.65, normal: 0.55, more: 0.45 },
} as const;
