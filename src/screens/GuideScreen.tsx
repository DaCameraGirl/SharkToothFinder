import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { MODEL_CARD } from '@/data/modelCard';
import { BEACH_SCAN_GUIDANCE, FOSSIL_SPECIES_CATALOG } from '@/data/speciesCatalog';
import { COASTAL_THEME } from '@/theme/coastal';

export const GuideScreen: React.FC = () => {
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Beach Scanning & Fossil Guide</Text>

      {/* Honest Model & Optical Limitation Disclosure */}
      <View style={styles.noticeCard}>
        <Text style={styles.noticeTitle}>What the Scanner Can and Cannot Do</Text>
        <Text style={styles.noticeBody}>
          Detector {MODEL_CARD.version}. It was trained on openly licensed photos of real fossil
          teeth, shells and beach debris. It misses teeth and sometimes marks shells, so check
          every find yourself.
        </Text>
        <Text style={styles.noticeBody}>
          Important: Ordinary smartphone cameras cannot penetrate sand. Only
          surface-exposed or partially emerging fossils can be detected.
        </Text>
      </View>

      <Text style={styles.sectionHeader}>Guided Beach Scanning</Text>
      {BEACH_SCAN_GUIDANCE.map((tip) => (
        <View key={tip.id} style={styles.card}>
          <Text style={styles.cardTitle}>{tip.title}</Text>
          <Text style={styles.cardBody}>{tip.detail}</Text>
        </View>
      ))}

      <Text style={styles.sectionHeader}>Fossil Species Reference</Text>
      {FOSSIL_SPECIES_CATALOG.map((sp) => (
        <View key={sp.id} style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>{sp.commonName}</Text>
            <Text style={styles.sizeBadge}>
              {sp.typicalSizeMm[0]}–{sp.typicalSizeMm[1]} mm
            </Text>
          </View>
          <Text style={styles.scientific}>
            {sp.scientificName} · {sp.epoch}
          </Text>
          <Text style={styles.cardBody}>{sp.description}</Text>
          <Text style={styles.lookalikes}>
            Serrations: {sp.hasSerrations} · Lookalikes: {sp.lookalikes.join(', ')}
          </Text>
        </View>
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COASTAL_THEME.colors.abyss,
  },
  content: {
    padding: 14,
    gap: 10,
    paddingBottom: 28,
  },
  title: {
    color: COASTAL_THEME.colors.textPrimary,
    fontSize: 20,
    fontWeight: '800',
  },
  sectionHeader: {
    color: COASTAL_THEME.colors.seafoam,
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: 8,
  },
  noticeCard: {
    backgroundColor: COASTAL_THEME.colors.amberDim,
    borderColor: COASTAL_THEME.colors.amber,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 4,
  },
  noticeTitle: {
    color: COASTAL_THEME.colors.amber,
    fontSize: 14,
    fontWeight: '800',
  },
  noticeBody: {
    color: COASTAL_THEME.colors.textPrimary,
    fontSize: 12,
    lineHeight: 17,
  },
  card: {
    backgroundColor: COASTAL_THEME.colors.slate,
    borderColor: COASTAL_THEME.colors.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    color: COASTAL_THEME.colors.textPrimary,
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
  },
  sizeBadge: {
    color: COASTAL_THEME.colors.seafoam,
    fontSize: 12,
    fontWeight: '700',
  },
  scientific: {
    color: COASTAL_THEME.colors.textSecondary,
    fontStyle: 'italic',
    fontSize: 12,
    marginTop: 2,
    marginBottom: 4,
  },
  cardBody: {
    color: COASTAL_THEME.colors.sand,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 4,
  },
  lookalikes: {
    color: COASTAL_THEME.colors.textSecondary,
    fontSize: 11,
    marginTop: 6,
  },
});
