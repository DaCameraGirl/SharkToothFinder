import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { CollectionScreen } from '@/screens/CollectionScreen';
import { DiscoveryMapScreen } from '@/screens/DiscoveryMapScreen';
import { GuideScreen } from '@/screens/GuideScreen';
import { ScannerScreen } from '@/screens/ScannerScreen';
import {
  deleteCollectionEntry,
  loadCollection,
  upsertCollectionEntry,
} from '@/services/collectionStore';
import { deletePhoto } from '@/services/photoStore';
import { COASTAL_THEME } from '@/theme/coastal';
import { CollectionEntry } from '@/types/domain';

type TabKey = 'scan' | 'collection' | 'map' | 'guide';

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'scan', label: 'Scanner' },
  { key: 'collection', label: 'Collection' },
  { key: 'map', label: 'Map' },
  { key: 'guide', label: 'Guide' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('scan');
  const [collection, setCollection] = useState<CollectionEntry[]>([]);

  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    loadCollection()
      .then(setCollection)
      .catch(() => setLoadFailed(true));
  }, []);

  const handleAddEntry = async (entry: CollectionEntry) => {
    const next = await upsertCollectionEntry(entry);
    setCollection(next);
  };

  const handleVerifyEntry = async (id: string) => {
    const target = collection.find((c) => c.id === id);
    if (!target) return;
    const next = await upsertCollectionEntry({
      ...target,
      verifiedByUser: true,
      updatedAtIso: new Date().toISOString(),
    });
    setCollection(next);
  };

  const handleDeleteEntry = async (id: string) => {
    const removed = collection.find((c) => c.id === id);
    const next = await deleteCollectionEntry(id);
    setCollection(next);
    deletePhoto(removed?.photoUri ?? null);
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <StatusBar style="light" />
        <View style={styles.header}>
          <Text style={styles.brand}>Shark Tooth Finder</Text>
          <Text style={styles.brandTag}>Coastal CV</Text>
        </View>

        {loadFailed ? (
          <Text style={styles.loadError} accessibilityRole="alert">
            Your collection could not be read. Your finds have not been changed. Restart the
            app to try again.
          </Text>
        ) : null}

        <View style={styles.content}>
          {activeTab === 'scan' ? (
            <ScannerScreen onAddCollectionEntry={handleAddEntry} />
          ) : null}
          {activeTab === 'collection' ? (
            <CollectionScreen
              entries={collection}
              onVerifyEntry={handleVerifyEntry}
              onDeleteEntry={handleDeleteEntry}
            />
          ) : null}
          {activeTab === 'map' ? (
            <DiscoveryMapScreen entries={collection} />
          ) : null}
          {activeTab === 'guide' ? <GuideScreen /> : null}
        </View>

        {/* One-handed bottom navigation bar */}
        <View style={styles.tabBar}>
          {TABS.map((t) => {
            const active = activeTab === t.key;
            return (
              <Pressable
                key={t.key}
                onPress={() => setActiveTab(t.key)}
                style={[styles.tabItem, active && styles.tabItemActive]}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COASTAL_THEME.colors.abyss,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COASTAL_THEME.colors.border,
  },
  brand: {
    color: COASTAL_THEME.colors.textPrimary,
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  brandTag: {
    color: COASTAL_THEME.colors.seafoam,
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  content: {
    flex: 1,
  },
  loadError: {
    color: COASTAL_THEME.colors.coral,
    fontSize: 14,
    fontWeight: '700',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: COASTAL_THEME.colors.border,
    backgroundColor: COASTAL_THEME.colors.slate,
    paddingHorizontal: 8,
    paddingVertical: 6,
    gap: 6,
  },
  tabItem: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tabItemActive: {
    backgroundColor: COASTAL_THEME.colors.seafoamDim,
    borderWidth: 1,
    borderColor: COASTAL_THEME.colors.seafoam,
  },
  tabText: {
    color: COASTAL_THEME.colors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  tabTextActive: {
    color: COASTAL_THEME.colors.seafoam,
  },
});
