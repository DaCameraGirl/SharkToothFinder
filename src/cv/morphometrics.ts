import {
  BoundingBox,
  ImageFrame,
  MorphometricFeatures,
  NegativeClass,
  NegativePenalties,
} from '@/types/domain';

export interface MorphometricAnalysis {
  features: MorphometricFeatures;
  negativePenalties: NegativePenalties;
}

/**
 * Extracts measurable visual & geometric characteristics from a candidate region mask:
 * - Crown geometry (aspect ratio, triangularity, apex angle, symmetry, solidity)
 * - Root geometry (bilobed/U-root indentation, root-to-crown width ratio)
 * - Serrations (lateral margin high-frequency oscillation & regularity)
 * - Coloration, texture contrast, and enamel reflectivity/gloss
 * - Negative example penalties for shells, rocks, sea glass, and beach debris
 */
export function extractMorphometricsAndPenalties(
  frame: ImageFrame,
  luminance: Float32Array,
  edgeMap: Float32Array,
  glareMask: Uint8Array,
  mask: Uint8Array,
  bbox: BoundingBox
): MorphometricAnalysis {
  const { width, height, data } = frame;
  const x0 = Math.max(0, Math.floor(bbox.x));
  const y0 = Math.max(0, Math.floor(bbox.y));
  const x1 = Math.min(width - 1, Math.max(x0, Math.floor(bbox.x + bbox.width) - 1));
  const y1 = Math.min(height - 1, Math.max(y0, Math.floor(bbox.y + bbox.height) - 1));

  const bw = Math.max(1, x1 - x0 + 1);
  const bh = Math.max(1, y1 - y0 + 1);

  let areaPx = 0;
  let perimeterPx = 0;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let sumLuma = 0;
  let sumLumaSq = 0;
  let glareCount = 0;
  let darkEnamelCount = 0;
  let amberEnamelCount = 0;
  let whiteCalcareousCount = 0;
  let greenAquaGlassCount = 0;
  let edgeSum = 0;

  // Row-wise left/right extents for crown/root/serration/symmetry analysis
  const rowLeft = new Int32Array(bh).fill(-1);
  const rowRight = new Int32Array(bh).fill(-1);
  const rowCounts = new Int32Array(bh);

  for (let y = y0; y <= y1; y++) {
    const ry = y - y0;
    const rowOff = y * width;
    for (let x = x0; x <= x1; x++) {
      const pIdx = rowOff + x;
      if (mask[pIdx] !== 1) continue;

      areaPx++;
      rowCounts[ry] = (rowCounts[ry] ?? 0) + 1;
      if (rowLeft[ry] === -1 || x < (rowLeft[ry] ?? width)) rowLeft[ry] = x;
      if (rowRight[ry] === -1 || x > (rowRight[ry] ?? -1)) rowRight[ry] = x;

      // Check 4-neighbor boundary for perimeter
      const isBoundary =
        x === 0 ||
        x === width - 1 ||
        y === 0 ||
        y === height - 1 ||
        mask[pIdx - 1] !== 1 ||
        mask[pIdx + 1] !== 1 ||
        mask[pIdx - width] !== 1 ||
        mask[pIdx + width] !== 1;
      if (isBoundary) {
        perimeterPx++;
        edgeSum += edgeMap[pIdx] ?? 0;
      }

      const cIdx = pIdx * 4;
      const r = data[cIdx] ?? 0;
      const g = data[cIdx + 1] ?? 0;
      const b = data[cIdx + 2] ?? 0;
      const l = luminance[pIdx] ?? 0;

      sumR += r;
      sumG += g;
      sumB += b;
      sumLuma += l;
      sumLumaSq += l * l;

      if (glareMask[pIdx] === 1) glareCount++;

      // Color classification in RGB/Luma space
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC > 1 ? (maxC - minC) / maxC : 0;

      if (l < 95 && sat < 0.35) {
        darkEnamelCount++;
      } else if (r > g + 12 && g > b + 8 && l >= 60 && l <= 185) {
        amberEnamelCount++;
      } else if (l > 190 && sat < 0.2) {
        whiteCalcareousCount++;
      } else if ((g > r + 15 || b > r + 15) && sat > 0.22) {
        greenAquaGlassCount++;
      }
    }
  }

  const safeArea = Math.max(1, areaPx);
  const meanLuma = sumLuma / safeArea;
  const lumaVar = Math.max(0, sumLumaSq / safeArea - meanLuma * meanLuma);
  const textureContrast = Math.min(1, Math.sqrt(lumaVar) / 64);

  // Determine orientation: is the narrow apex at the top or bottom?
  const topBandEnd = Math.max(1, Math.floor(bh * 0.25));
  const botBandStart = Math.min(bh - 1, Math.floor(bh * 0.75));
  let topWidthSum = 0;
  let botWidthSum = 0;
  for (let ry = 0; ry < topBandEnd; ry++) {
    topWidthSum += rowCounts[ry] ?? 0;
  }
  for (let ry = botBandStart; ry < bh; ry++) {
    botWidthSum += rowCounts[ry] ?? 0;
  }
  const apexAtTop = topWidthSum <= botWidthSum;

  // Compute row widths ordered from apex (0) to root (bh - 1)
  const orderedWidths = new Float32Array(bh);
  const orderedCenters = new Float32Array(bh);
  for (let i = 0; i < bh; i++) {
    const ry = apexAtTop ? i : bh - 1 - i;
    const l = rowLeft[ry] ?? -1;
    const r = rowRight[ry] ?? -1;
    orderedWidths[i] = l >= 0 && r >= l ? r - l + 1 : 0;
    orderedCenters[i] = l >= 0 && r >= l ? (l + r) * 0.5 : x0 + bw * 0.5;
  }

  // Crown & root measurements
  const crownEnd = Math.max(2, Math.floor(bh * 0.7));
  let maxCrownWidth = 1;
  let rootWidth = 1;
  for (let i = 0; i < crownEnd; i++) {
    if ((orderedWidths[i] ?? 0) > maxCrownWidth) {
      maxCrownWidth = orderedWidths[i] ?? 1;
    }
  }
  for (let i = crownEnd; i < bh; i++) {
    if ((orderedWidths[i] ?? 0) > rootWidth) {
      rootWidth = orderedWidths[i] ?? 1;
    }
  }
  const rootToCrownWidthRatio = Math.min(2.5, rootWidth / Math.max(1, maxCrownWidth));

  // Triangularity: shark teeth taper monotonically from root/shoulder toward apex
  let monotonicMatches = 0;
  let monotonicChecks = 0;
  let idealTriangleArea = 0;
  for (let i = 1; i < crownEnd; i++) {
    const prev = orderedWidths[i - 1] ?? 0;
    const curr = orderedWidths[i] ?? 0;
    if (curr >= prev - 1.5) monotonicMatches++;
    monotonicChecks++;
    idealTriangleArea += (i / crownEnd) * maxCrownWidth;
  }
  const taperConsistency = monotonicChecks > 0 ? monotonicMatches / monotonicChecks : 0;
  const crownAreaRatio =
    idealTriangleArea > 1
      ? Math.min(1, areaPx / (idealTriangleArea * 1.35))
      : 0.5;
  const triangularity = Math.max(
    0,
    Math.min(1, taperConsistency * 0.65 + (1 - Math.abs(crownAreaRatio - 0.85)) * 0.35)
  );

  // Apex angle estimation from upper 45% of crown
  const apexSampleIdx = Math.max(1, Math.floor(bh * 0.4));
  const wAtApexSample = orderedWidths[apexSampleIdx] ?? 1;
  const halfAngleRad = Math.atan2(wAtApexSample * 0.5, apexSampleIdx);
  const apexAngleDeg = Math.round((halfAngleRad * 2 * 180) / Math.PI);

  // Penalize blunt/rounded pebbles whose upper 40% is wide (> 92 deg)
  const adjustedTriangularity =
    apexAngleDeg > 92 ? triangularity * 0.6 : triangularity;

  // Bilateral symmetry along crown centerline
  const centerIdx = Math.floor(bh * 0.5);
  const axisX = orderedCenters[centerIdx] ?? x0 + bw * 0.5;
  let symDiffSum = 0;
  let symSamples = 0;
  for (let i = 1; i < crownEnd; i++) {
    const w = orderedWidths[i] ?? 0;
    if (w > 0) {
      symDiffSum += Math.abs((orderedCenters[i] ?? axisX) - axisX) / Math.max(1, w);
      symSamples++;
    }
  }
  const symmetryScore =
    symSamples > 0 ? Math.max(0, Math.min(1, 1 - (symDiffSum / symSamples) * 1.4)) : 0.5;

  // Root indentation (bilobed U-notch at base row)
  const rootBaseRy = apexAtTop ? y1 : y0;
  const rootMidStart = Math.floor(x0 + bw * 0.35);
  const rootMidEnd = Math.ceil(x0 + bw * 0.65);
  let baseGaps = 0;
  let baseSpan = 0;
  for (let x = rootMidStart; x <= rootMidEnd; x++) {
    baseSpan++;
    if (mask[rootBaseRy * width + x] !== 1) baseGaps++;
  }
  const rootIndentationRatio = baseSpan > 0 ? baseGaps / baseSpan : 0;

  // Serration detection: high-frequency width derivative sign changes along crown margins
  let signChanges = 0;
  let lastDiff = 0;
  for (let i = 2; i < crownEnd - 1; i++) {
    const d = (orderedWidths[i] ?? 0) - (orderedWidths[i - 1] ?? 0);
    if (Math.abs(d) >= 1) {
      if ((d > 0 && lastDiff < 0) || (d < 0 && lastDiff > 0)) {
        signChanges++;
      }
      lastDiff = d;
    }
  }
  const serrationDensity = Math.min(1, signChanges / Math.max(4, crownEnd * 0.35));
  const serrationRegularity =
    serrationDensity > 0.15 ? Math.min(1, 0.4 + taperConsistency * 0.6) : 0.15;

  // Photometric scores
  const enamelFraction = (darkEnamelCount + amberEnamelCount) / safeArea;
  const enamelColorScore = Math.min(1, enamelFraction * 1.35);
  const glareFraction = glareCount / safeArea;
  // Wet fossil enamel has localized specular sheen (0.005..0.25), whereas matte rock is ~0 and sea glass blooms >0.30
  const enamelGlossRatio =
    glareFraction >= 0.005 && glareFraction <= 0.25
      ? 0.88
      : glareFraction > 0.25
        ? Math.max(0.2, 1 - glareFraction)
        : 0.55;

  const solidity = Math.min(1, areaPx / Math.max(1, bw * bh));
  const crownAspectRatio = bh / Math.max(1, bw);

  // Partial exposure: sharp triangular apex with no visible bilobed root notch
  const meanBoundaryEdge = perimeterPx > 0 ? edgeSum / perimeterPx : 0;
  const partialExposureScore =
    adjustedTriangularity > 0.55 &&
    rootIndentationRatio < 0.08 &&
    meanBoundaryEdge > 12
      ? Math.min(1, 0.5 + adjustedTriangularity * 0.35)
      : 0.15;

  // Negative example penalties
  const whiteFraction = whiteCalcareousCount / safeArea;
  const glassFraction = greenAquaGlassCount / safeArea;

  const shellPenalty = Math.min(
    1,
    whiteFraction * 0.72 + (1 - triangularity) * 0.25 + (solidity > 0.78 ? 0.2 : 0)
  );
  // Dark rocks / rounded pebbles often look dark like phosphate enamel,
  // but lack a sharp triangular apex, serrations, or bilobed root notch.
  const isBluntRounded =
    apexAngleDeg > 92 || (adjustedTriangularity < 0.5 && rootIndentationRatio < 0.08);
  const rockPenalty = Math.min(
    1,
    (1 - adjustedTriangularity) * 0.55 +
      (1 - enamelGlossRatio) * 0.22 +
      (isBluntRounded ? 0.34 : 0) +
      (adjustedTriangularity < 0.5 && textureContrast < 0.12 ? 0.18 : 0)
  );
  const seaGlassPenalty = Math.min(
    1,
    glassFraction * 0.78 + (glareFraction > 0.26 ? 0.35 : 0) + (1 - taperConsistency) * 0.2
  );
  const debrisPenalty = Math.min(
    1,
    (crownAspectRatio > 3.2 || crownAspectRatio < 0.35 ? 0.45 : 0) +
      (1 - symmetryScore) * 0.35 +
      (1 - solidity) * 0.25
  );

  const penaltiesMap: Array<[NegativeClass, number]> = [
    ['shell', shellPenalty],
    ['rock', rockPenalty],
    ['sea_glass', seaGlassPenalty],
    ['debris', debrisPenalty],
  ];
  penaltiesMap.sort((a, b) => b[1] - a[1]);
  const topPenalty = penaltiesMap[0];

  return {
    features: {
      areaPx,
      perimeterPx,
      crownAspectRatio,
      triangularity: adjustedTriangularity,
      apexAngleDeg,
      symmetryScore,
      rootIndentationRatio,
      rootToCrownWidthRatio,
      serrationDensity,
      serrationRegularity,
      enamelColorScore,
      textureContrast,
      enamelGlossRatio,
      solidity,
      partialExposureScore,
    },
    negativePenalties: {
      shell: shellPenalty,
      rock: rockPenalty,
      sea_glass: seaGlassPenalty,
      debris: debrisPenalty,
      dominantReason: topPenalty && topPenalty[1] >= 0.48 ? topPenalty[0] : null,
    },
  };
}
