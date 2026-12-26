/**
 * Facts about the shipped detector. Scores come from `ml/detector/evaluate.py`;
 * update them whenever the model file changes.
 */
export const MODEL_CARD = {
  version: '2.0.0',
  /** Finds below this score are labeled uncertain. */
  probableScore: 0.6,
  /** Minimum scores behind the "Candidates shown" setting. */
  sensitivity: { fewer: 0.6, normal: 0.45, more: 0.3 },
} as const;
