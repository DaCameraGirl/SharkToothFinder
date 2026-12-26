import React from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { COASTAL_THEME } from '@/theme/coastal';
import { DetectionCandidate } from '@/types/domain';

interface LoupeModalProps {
  candidate: DetectionCandidate | null;
  sourceImageUri: string | null;
  magnifiedCropUri?: string | null;
  zoomLevel: number;
  onChangeZoom: (next: number) => void;
  onClose: () => void;
  onSaveToCollection: (candidate: DetectionCandidate) => void;
}

export const LoupeModal: React.FC<LoupeModalProps> = ({
  candidate,
  sourceImageUri,
  magnifiedCropUri,
  zoomLevel,
  onChangeZoom,
  onClose,
  onSaveToCollection,
}) => {
  if (!candidate) return null;
  const f = candidate.morphometrics;
  const neg = candidate.negativePenalties;
  const displayUri = magnifiedCropUri ?? sourceImageUri;
  const statusLabel =
    candidate.verificationLabel === 'probable_tooth'
      ? 'Probable Tooth (Unverified)'
      : 'Uncertain Candidate';

  return (
    <Modal visible={Boolean(candidate)} animationType="slide" transparent>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text style={styles.title}>
                Magnified Inspection · {candidate.trackId}
              </Text>
              <Text style={styles.subtitle}>
                {statusLabel} · Match score {Math.round(candidate.confidence * 100)} of 100 ·{' '}
                {candidate.exposureState === 'partial_sand'
                  ? 'Partially Exposed in Sand'
                  : 'Surface Exposed'}
              </Text>
            </View>
            <Pressable style={styles.closeBtn} onPress={onClose}>
              <Text style={styles.closeBtnText}>Close</Text>
            </Pressable>
          </View>

          <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
            {/* Magnified Loupe Viewport */}
            <View style={styles.loupeBox}>
              {displayUri ? (
                <Image
                  source={{ uri: displayUri }}
                  style={[
                    styles.loupeImage,
                    { transform: [{ scale: magnifiedCropUri ? Math.max(1, zoomLevel * 0.65) : zoomLevel }] },
                  ]}
                  resizeMode="contain"
                />
              ) : (
                <View style={styles.loupeFallback}>
                  <Text style={styles.loupeFallbackText}>
                    Live Frame Region ({Math.round(candidate.bbox.width)}×
                    {Math.round(candidate.bbox.height)} px)
                  </Text>
                </View>
              )}
              <View style={styles.zoomBar}>
                {[1.5, 2.5, 4.0].map((z) => (
                  <Pressable
                    key={z}
                    onPress={() => onChangeZoom(z)}
                    style={[
                      styles.zoomChip,
                      Math.abs(zoomLevel - z) < 0.1 && styles.zoomChipActive,
                    ]}
                  >
                    <Text style={styles.zoomChipText}>{z}x</Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {/* Top Species Hypotheses with Uncertainty */}
            <Text style={styles.sectionTitle}>Species to Compare</Text>
            <Text style={styles.note}>
              {candidate.speciesCandidates.length > 0
                ? 'Suggested from outline and edges only. These are not an identification.'
                : 'Not enough detail to suggest a species. Take a closer photo of the whole tooth, root included.'}
            </Text>
            {candidate.speciesCandidates.map((sp) => (
              <View key={sp.speciesId} style={styles.card}>
                <Text style={styles.cardTitle}>{sp.commonName}</Text>
                <Text style={styles.scientific}>{sp.scientificName}</Text>
                <Text style={styles.rationale}>{sp.rationale.join(' · ')}</Text>
              </View>
            ))}

            {candidate.hasMeasurements === false ? (
              <Text style={styles.note}>
                This find does not stand out enough from the sand to measure its shape.
              </Text>
            ) : (
              <>
            {/* Measurable Morphometric Characteristics */}
            <Text style={styles.sectionTitle}>Measurable Visual Characteristics</Text>
            <View style={styles.grid}>
              <Metric label="Triangularity" value={`${Math.round(f.triangularity * 100)}%`} />
              <Metric label="Apex Angle" value={`${f.apexAngleDeg}°`} />
              <Metric label="Symmetry" value={`${Math.round(f.symmetryScore * 100)}%`} />
              <Metric label="Root Notch" value={`${Math.round(f.rootIndentationRatio * 100)}%`} />
              <Metric label="Serrations" value={`${Math.round(f.serrationDensity * 100)}%`} />
              <Metric label="Enamel Color" value={`${Math.round(f.enamelColorScore * 100)}%`} />
              <Metric label="Enamel Gloss" value={`${Math.round(f.enamelGlossRatio * 100)}%`} />
              <Metric label="Aspect Ratio" value={f.crownAspectRatio.toFixed(2)} />
            </View>

            {/* Negative Example Rejection Scores */}
            <Text style={styles.sectionTitle}>Lookalike Rejection Checks</Text>
            <View style={styles.grid}>
              <Metric label="Shell Risk" value={`${Math.round(neg.shell * 100)}%`} />
              <Metric label="Rock Risk" value={`${Math.round(neg.rock * 100)}%`} />
              <Metric label="Sea Glass" value={`${Math.round(neg.sea_glass * 100)}%`} />
              <Metric label="Debris" value={`${Math.round(neg.debris * 100)}%`} />
            </View>
              </>
            )}
          </ScrollView>

          <Pressable
            style={styles.saveBtn}
            onPress={() => onSaveToCollection(candidate)}
          >
            <Text style={styles.saveBtnText}>Log Find to Personal Collection</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
};

const Metric: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <View style={styles.metricCell}>
    <Text style={styles.metricLabel}>{label}</Text>
    <Text style={styles.metricValue}>{value}</Text>
  </View>
);

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COASTAL_THEME.colors.abyss,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1,
    borderColor: COASTAL_THEME.colors.border,
    maxHeight: '88%',
    padding: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  headerText: {
    flex: 1,
    marginRight: 12,
  },
  title: {
    color: COASTAL_THEME.colors.textPrimary,
    fontSize: 18,
    fontWeight: '700',
  },
  subtitle: {
    color: COASTAL_THEME.colors.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  closeBtn: {
    backgroundColor: COASTAL_THEME.colors.tidepool,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  closeBtnText: {
    color: COASTAL_THEME.colors.textPrimary,
    fontWeight: '700',
    fontSize: 13,
  },
  body: {
    marginBottom: 12,
  },
  loupeBox: {
    height: 180,
    borderRadius: 16,
    backgroundColor: COASTAL_THEME.colors.slate,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COASTAL_THEME.colors.seafoam,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  loupeImage: {
    width: '100%',
    height: '100%',
  },
  loupeFallback: {
    padding: 16,
    alignItems: 'center',
  },
  loupeFallbackText: {
    color: COASTAL_THEME.colors.sand,
    fontWeight: '600',
  },
  zoomBar: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    flexDirection: 'row',
    gap: 6,
  },
  zoomChip: {
    backgroundColor: COASTAL_THEME.colors.overlayDark,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COASTAL_THEME.colors.border,
  },
  zoomChipActive: {
    borderColor: COASTAL_THEME.colors.amber,
    backgroundColor: COASTAL_THEME.colors.amberDim,
  },
  zoomChipText: {
    color: COASTAL_THEME.colors.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  sectionTitle: {
    color: COASTAL_THEME.colors.seafoam,
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: 8,
    marginBottom: 8,
  },
  card: {
    backgroundColor: COASTAL_THEME.colors.slate,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COASTAL_THEME.colors.border,
  },
  note: {
    color: COASTAL_THEME.colors.sand,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 8,
  },
  cardTitle: {
    color: COASTAL_THEME.colors.textPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  scientific: {
    color: COASTAL_THEME.colors.textSecondary,
    fontStyle: 'italic',
    fontSize: 12,
    marginTop: 2,
  },
  rationale: {
    color: COASTAL_THEME.colors.sand,
    fontSize: 12,
    marginTop: 4,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  metricCell: {
    width: '23%',
    minWidth: 74,
    backgroundColor: COASTAL_THEME.colors.slate,
    borderRadius: 10,
    padding: 8,
    borderWidth: 1,
    borderColor: COASTAL_THEME.colors.border,
  },
  metricLabel: {
    color: COASTAL_THEME.colors.textSecondary,
    fontSize: 10,
  },
  metricValue: {
    color: COASTAL_THEME.colors.textPrimary,
    fontSize: 14,
    fontWeight: '700',
    marginTop: 2,
  },
  saveBtn: {
    backgroundColor: COASTAL_THEME.colors.seafoam,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  saveBtnText: {
    color: COASTAL_THEME.colors.abyss,
    fontWeight: '800',
    fontSize: 15,
  },
});
