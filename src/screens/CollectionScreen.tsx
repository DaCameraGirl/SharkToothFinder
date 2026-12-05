import React, { useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { COASTAL_THEME } from '@/theme/coastal';
import { BeachZone, CollectionEntry } from '@/types/domain';

interface CollectionScreenProps {
  entries: CollectionEntry[];
  onVerifyEntry: (id: string) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
}

const ZONE_LABELS: Record<BeachZone, string> = {
  swash_line: 'Swash Line',
  shell_hash: 'Shell Hash',
  high_tide_wrack: 'Wrack Line',
  dune_scarp: 'Dune Scarp',
  creek_gravel: 'Creek Gravel',
};

export const CollectionScreen: React.FC<CollectionScreenProps> = ({
  entries,
  onVerifyEntry,
  onDeleteEntry,
}) => {
  const [zoneFilter, setZoneFilter] = useState<BeachZone | 'all'>('all');

  const filtered =
    zoneFilter === 'all'
      ? entries
      : entries.filter((e) => e.beachZone === zoneFilter);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Personal Fossil Collection</Text>
        <Text style={styles.subtitle}>
          {entries.length} logged find(s) · Stored offline on device
        </Text>
      </View>

      <View style={styles.filterRow}>
        <Pressable
          onPress={() => setZoneFilter('all')}
          style={[styles.chip, zoneFilter === 'all' && styles.chipActive]}
        >
          <Text style={styles.chipText}>All</Text>
        </Pressable>
        {(Object.keys(ZONE_LABELS) as BeachZone[]).map((z) => (
          <Pressable
            key={z}
            onPress={() => setZoneFilter(z)}
            style={[styles.chip, zoneFilter === z && styles.chipActive]}
          >
            <Text style={styles.chipText}>{ZONE_LABELS[z]}</Text>
          </Pressable>
        ))}
      </View>

      {filtered.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTitle}>No Fossils Logged Yet</Text>
          <Text style={styles.emptyBody}>
            Use the Scanner tab to inspect a candidate and tap "Log Find to
            Personal Collection" to record species hypotheses, morphometrics,
            and optional GPS coordinates.
          </Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>{item.speciesName}</Text>
                <Text
                  style={[
                    styles.badge,
                    item.verifiedByUser && styles.badgeVerified,
                  ]}
                >
                  {item.verifiedByUser
                    ? 'Verified'
                    : `${Math.round(item.confidence * 100)}% ±${Math.round(
                        item.uncertainty * 100
                      )}%`}
                </Text>
              </View>
              <Text style={styles.meta}>
                {ZONE_LABELS[item.beachZone]} ·{' '}
                {new Date(item.createdAtIso).toLocaleDateString()}
                {item.location
                  ? ` · GPS ${item.location.latitude.toFixed(
                      4
                    )}, ${item.location.longitude.toFixed(4)}`
                  : ''}
              </Text>
              <Text style={styles.notes}>{item.notes}</Text>

              <View style={styles.cardActions}>
                {!item.verifiedByUser ? (
                  <Pressable
                    style={styles.verifyBtn}
                    onPress={() => onVerifyEntry(item.id)}
                  >
                    <Text style={styles.verifyBtnText}>Mark Verified</Text>
                  </Pressable>
                ) : null}
                <Pressable
                  style={styles.deleteBtn}
                  onPress={() => onDeleteEntry(item.id)}
                >
                  <Text style={styles.deleteBtnText}>Remove</Text>
                </Pressable>
              </View>
            </View>
          )}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COASTAL_THEME.colors.abyss,
    paddingHorizontal: 14,
  },
  header: {
    paddingVertical: 12,
  },
  title: {
    color: COASTAL_THEME.colors.textPrimary,
    fontSize: 20,
    fontWeight: '800',
  },
  subtitle: {
    color: COASTAL_THEME.colors.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 12,
  },
  chip: {
    backgroundColor: COASTAL_THEME.colors.slate,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COASTAL_THEME.colors.border,
  },
  chipActive: {
    backgroundColor: COASTAL_THEME.colors.seafoamDim,
    borderColor: COASTAL_THEME.colors.seafoam,
  },
  chipText: {
    color: COASTAL_THEME.colors.textPrimary,
    fontSize: 11,
    fontWeight: '700',
  },
  emptyBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  emptyTitle: {
    color: COASTAL_THEME.colors.textPrimary,
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 8,
  },
  emptyBody: {
    color: COASTAL_THEME.colors.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  listContent: {
    gap: 10,
    paddingBottom: 20,
  },
  card: {
    backgroundColor: COASTAL_THEME.colors.slate,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COASTAL_THEME.colors.border,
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
    fontWeight: '800',
    flex: 1,
  },
  badge: {
    color: COASTAL_THEME.colors.amber,
    fontSize: 12,
    fontWeight: '700',
  },
  badgeVerified: {
    color: COASTAL_THEME.colors.seafoam,
  },
  meta: {
    color: COASTAL_THEME.colors.textSecondary,
    fontSize: 11,
    marginTop: 4,
  },
  notes: {
    color: COASTAL_THEME.colors.sand,
    fontSize: 12,
    marginTop: 6,
  },
  cardActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  verifyBtn: {
    backgroundColor: COASTAL_THEME.colors.seafoamDim,
    borderColor: COASTAL_THEME.colors.seafoam,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  verifyBtnText: {
    color: COASTAL_THEME.colors.seafoam,
    fontSize: 12,
    fontWeight: '700',
  },
  deleteBtn: {
    backgroundColor: 'rgba(251, 113, 133, 0.14)',
    borderColor: COASTAL_THEME.colors.coral,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  deleteBtnText: {
    color: COASTAL_THEME.colors.coral,
    fontSize: 12,
    fontWeight: '700',
  },
});
