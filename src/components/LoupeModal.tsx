import React from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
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
  /** Saving can take a few seconds while the phone looks for its position. */
  saving: boolean;
  onSaveToCollection: (candidate: DetectionCandidate) => void;
}

export const LoupeModal: React.FC<LoupeModalProps> = ({
  candidate,
  sourceImageUri,
  magnifiedCropUri,
  zoomLevel,
  onChangeZoom,
  onClose,
  saving,
  onSaveToCollection,
}) => {
  const { height } = useWindowDimensions();
  if (!candidate) return null;
  const f = candidate.morphometrics;
  const displayUri = magnifiedCropUri ?? sourceImageUri;
  const statusLabel =
    candidate.verificationLabel === 'probable_tooth'
      ? 'Likely a tooth, please check it'
      : 'Not sure about this one';

  return (
    <Modal visible={Boolean(candidate)} animationType="slide" transparent>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text style={styles.title}>
                Take a closer look
              </Text>
              <Text style={styles.subtitle}>
                {statusLabel}
                {candidate.exposureState === 'partial_sand' ? '. It may be partly buried.' : '.'}
              </Text>
            </View>
            <Pressable style={styles.closeBtn} onPress={onClose}>
              <Text style={styles.closeBtnText}>Close</Text>
            </Pressable>
          </View>

          <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
            {/* Magnified Loupe Viewport */}
            <View style={[styles.loupeBox, { height: Math.max(180, Math.round(height * 0.3)) }]}>
              {displayUri ? (
                <Image
                  source={{ uri: displayUri }}
                  style={[
                    styles.loupeImage,
                    { transform: [{ scale: zoomLevel }] },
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
                {[1, 2, 4].map((z) => (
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
                <Text style={styles.rationale}>{sp.rationale.join('. ')}</Text>
              </View>
            ))}

            <Text style={styles.sectionTitle}>Check it yourself</Text>
            {[
              'Two clean edges meet in a point.',
              'The crown is smooth and glossy, and the root is duller and rougher.',
              'Shell often has ridges, layers or a curve like part of a bowl.',
            ].map((clue) => (
              <Text key={clue} style={styles.note}>{clue}</Text>
            ))}

            {candidate.hasMeasurements !== false && (
              <>
                <Text style={styles.sectionTitle}>Shape in this picture</Text>
                <View style={styles.grid}>
                  <Metric label="Angle at the point" value={`${Math.round(f.apexAngleDeg)}°`} />
                  <Metric label="Length to width" value={`${f.crownAspectRatio.toFixed(1)} to 1`} />
                </View>
                <Text style={styles.note}>
                  Estimated from the outline. A tilted tooth or phone changes both. For a real length,
                  save it and measure against a coin.
                </Text>
              </>
            )}
          </ScrollView>

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: saving }}
            disabled={saving}
            style={[styles.saveBtn, saving && styles.saveBtnBusy]}
            onPress={() => onSaveToCollection(candidate)}
          >
            <Text style={styles.saveBtnText}>{saving ? 'Saving...' : 'Save to my finds'}</Text>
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
    fontSize: 14,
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
    fontSize: 14,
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
    fontSize: 14,
    marginTop: 2,
  },
  rationale: {
    color: COASTAL_THEME.colors.sand,
    fontSize: 14,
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
    fontSize: 13,
  },
  metricValue: {
    color: COASTAL_THEME.colors.textPrimary,
    fontSize: 17,
    fontWeight: '700',
    marginTop: 2,
  },
  saveBtn: {
    backgroundColor: COASTAL_THEME.colors.seafoam,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  saveBtnBusy: { opacity: 0.55 },
  saveBtnText: {
    color: COASTAL_THEME.colors.abyss,
    fontWeight: '800',
    fontSize: 15,
  },
});
