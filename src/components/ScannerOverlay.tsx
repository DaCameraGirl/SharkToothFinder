import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Rect } from 'react-native-svg';
import { COASTAL_THEME } from '@/theme/coastal';
import { FitMode, isBoxVisible, mapNormalizedBoxToView, Size } from '@/cv/viewportMapping';
import { DetectionCandidate } from '@/types/domain';

interface ScannerOverlayProps {
  candidates: DetectionCandidate[];
  selectedCandidateId: string | null;
  onSelectCandidate: (candidate: DetectionCandidate) => void;
  containerWidth: number;
  containerHeight: number;
  /** Size of the analyzed image, and how it is fitted into the viewfinder. */
  imageSize: Size;
  fit: FitMode;
  mirrored: boolean;
}

export const ScannerOverlay: React.FC<ScannerOverlayProps> = ({
  candidates,
  selectedCandidateId,
  onSelectCandidate,
  containerWidth,
  containerHeight,
  imageSize,
  fit,
  mirrored,
}) => {
  if (containerWidth <= 0 || containerHeight <= 0) return null;
  const view = { width: containerWidth, height: containerHeight };
  const placed = candidates
    .map((cand) => ({
      cand,
      box: mapNormalizedBoxToView(cand.normalizedBbox, imageSize, view, fit, mirrored),
    }))
    .filter(({ box }) => isBoxVisible(box, view));

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Svg
        width={containerWidth}
        height={containerHeight}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      >
        {/* Center alignment reticle for 15-30cm beach scanning */}
        <Line
          x1={containerWidth * 0.5 - 14}
          y1={containerHeight * 0.5}
          x2={containerWidth * 0.5 + 14}
          y2={containerHeight * 0.5}
          stroke="rgba(248, 250, 252, 0.35)"
          strokeWidth={1.5}
        />
        <Line
          x1={containerWidth * 0.5}
          y1={containerHeight * 0.5 - 14}
          x2={containerWidth * 0.5}
          y2={containerHeight * 0.5 + 14}
          stroke="rgba(248, 250, 252, 0.35)"
          strokeWidth={1.5}
        />

        {placed.map(({ cand, box }) => {
          const { x, y } = box;
          const w = Math.max(24, box.width);
          const h = Math.max(24, box.height);
          const isSelected = cand.id === selectedCandidateId;
          const stroke = isSelected
            ? COASTAL_THEME.colors.amber
            : cand.alertTriggered
              ? COASTAL_THEME.colors.seafoam
              : 'rgba(45, 212, 191, 0.65)';

          return (
            <Rect
              key={cand.trackId}
              x={x}
              y={y}
              width={w}
              height={h}
              rx={6}
              stroke={stroke}
              strokeWidth={isSelected ? 3 : 2}
              fill={isSelected ? 'rgba(245, 158, 11, 0.14)' : 'rgba(45, 212, 191, 0.08)'}
            />
          );
        })}
      </Svg>

      {placed.map(({ cand, box }) => {
        const w = Math.max(48, box.width);
        const h = Math.max(48, box.height);
        // Centre the enlarged tap area on the find and keep it on screen
        const x = Math.max(4, Math.min(containerWidth - w - 4, box.x + (box.width - w) / 2));
        const y = Math.max(4, Math.min(containerHeight - h - 4, box.y + (box.height - h) / 2));
        const topSpecies = cand.speciesCandidates[0];
        const confPct = Math.round(cand.confidence * 100);

        return (
          <Pressable
            key={`${cand.trackId}_tap`}
            onPress={() => onSelectCandidate(cand)}
            accessibilityRole="button"
            accessibilityLabel={`Inspect candidate ${cand.trackId}, ${confPct} percent match score`}
            style={[
              styles.hitTarget,
              {
                left: x,
                top: y,
                width: w,
                height: h,
              },
            ]}
          >
            <View
              style={[
                styles.badge,
                cand.exposureState === 'partial_sand' && styles.badgePartial,
              ]}
            >
              <Text style={styles.badgeText}>
                {cand.trackId} · {confPct}%
                {cand.exposureState === 'partial_sand' ? ' · PARTIAL' : ''}
              </Text>
              {topSpecies ? (
                <Text style={styles.speciesText} numberOfLines={1}>
                  {topSpecies.commonName}
                </Text>
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  hitTarget: {
    position: 'absolute',
  },
  badge: {
    position: 'absolute',
    top: -28,
    left: 0,
    backgroundColor: COASTAL_THEME.colors.overlayDark,
    borderColor: COASTAL_THEME.colors.seafoam,
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    minWidth: 92,
  },
  badgePartial: {
    borderColor: COASTAL_THEME.colors.amber,
  },
  badgeText: {
    color: COASTAL_THEME.colors.textPrimary,
    fontSize: 10,
    fontWeight: '700',
  },
  speciesText: {
    color: COASTAL_THEME.colors.sand,
    fontSize: 9,
    fontWeight: '600',
  },
});
