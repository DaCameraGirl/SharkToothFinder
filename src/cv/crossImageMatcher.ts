import { DetectionCandidate } from '@/types/domain';

export interface AdjacentPhotoDetections {
  photoId: string;
  frameWidth: number;
  frameHeight: number;
  candidates: DetectionCandidate[];
}

export interface CrossImageDeduplicationResult {
  uniqueCandidates: Array<{ photoId: string; candidate: DetectionCandidate }>;
  suppressedDuplicates: Array<{ photoId: string; candidate: DetectionCandidate }>;
  overlapEstablishedPairs: number;
}

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    const va = a[i] ?? 0;
    const vb = b[i] ?? 0;
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 1e-6 ? dot / denom : 0;
}

function isInAdjacentOverlapBand(
  prevNormX: number,
  currNormX: number,
  prevNormY: number,
  currNormY: number,
  similarity: number
): boolean {
  // Horizontal pan overlap: right side of previous photo -> left side of current photo (or vice versa)
  const horizontalPan =
    (prevNormX >= 0.55 && currNormX <= 0.45) ||
    (currNormX >= 0.55 && prevNormX <= 0.45);
  // Vertical pan overlap: bottom side -> top side (or vice versa)
  const verticalPan =
    (prevNormY >= 0.55 && currNormY <= 0.45) ||
    (currNormY >= 0.55 && prevNormY <= 0.45);
  // Near-identical re-shot of same framing requires tighter spatial & similarity match
  const sameSpot =
    similarity >= 0.992 &&
    Math.abs(prevNormX - currNormX) <= 0.08 &&
    Math.abs(prevNormY - currNormY) <= 0.08;

  return horizontalPan || verticalPan || sameSpot;
}

/**
 * Suppresses duplicate detections across adjacent beach photographs ONLY when
 * image overlap and morphometric/appearance similarity can be established reliably.
 */
export function deduplicateAcrossAdjacentPhotos(
  photos: AdjacentPhotoDetections[],
  similarityThreshold = 0.965
): CrossImageDeduplicationResult {
  const uniqueCandidates: Array<{ photoId: string; candidate: DetectionCandidate }> = [];
  const suppressedDuplicates: Array<{ photoId: string; candidate: DetectionCandidate }> = [];
  const establishedPairs = new Set<string>();

  for (let pIdx = 0; pIdx < photos.length; pIdx++) {
    const photo = photos[pIdx]!;
    const prevPhoto = pIdx > 0 ? photos[pIdx - 1]! : null;

    for (const cand of photo.candidates) {
      let matchedDuplicate: {
        photoId: string;
        trackId: string;
        similarity: number;
      } | null = null;

      if (prevPhoto && cand.appearanceSignature) {
        const currCx = cand.normalizedBbox.x + cand.normalizedBbox.width * 0.5;
        const currCy = cand.normalizedBbox.y + cand.normalizedBbox.height * 0.5;

        for (const prevCand of prevPhoto.candidates) {
          if (!prevCand.appearanceSignature) continue;
          if (prevCand.exposureState !== cand.exposureState) continue;
          const prevCx =
            prevCand.normalizedBbox.x + prevCand.normalizedBbox.width * 0.5;
          const prevCy =
            prevCand.normalizedBbox.y + prevCand.normalizedBbox.height * 0.5;

          const sizeRatioW =
            Math.max(cand.normalizedBbox.width, prevCand.normalizedBbox.width) /
            Math.max(1e-4, Math.min(cand.normalizedBbox.width, prevCand.normalizedBbox.width));
          const sizeRatioH =
            Math.max(cand.normalizedBbox.height, prevCand.normalizedBbox.height) /
            Math.max(1e-4, Math.min(cand.normalizedBbox.height, prevCand.normalizedBbox.height));

          if (sizeRatioW > 1.35 || sizeRatioH > 1.35) continue;

          const sim = cosineSimilarity(
            cand.appearanceSignature,
            prevCand.appearanceSignature
          );
          if (!isInAdjacentOverlapBand(prevCx, currCx, prevCy, currCy, sim)) {
            continue;
          }
          if (sim >= similarityThreshold) {
            matchedDuplicate = {
              photoId: prevPhoto.photoId,
              trackId: prevCand.trackId,
              similarity: Number(sim.toFixed(4)),
            };
            establishedPairs.add(`${prevPhoto.photoId}->${photo.photoId}`);
            break;
          }
        }
      }

      if (matchedDuplicate) {
        suppressedDuplicates.push({
          photoId: photo.photoId,
          candidate: { ...cand, duplicateOf: matchedDuplicate },
        });
      } else {
        uniqueCandidates.push({
          photoId: photo.photoId,
          candidate: { ...cand, duplicateOf: null },
        });
      }
    }
  }

  return {
    uniqueCandidates,
    suppressedDuplicates,
    overlapEstablishedPairs: establishedPairs.size,
  };
}
