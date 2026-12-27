import React, { useRef, useState } from 'react';
import { Image, Modal, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Chip } from '@/components/ui';
import { findDay } from '@/services/collectionQuery';
import { resolvePhotoUri } from '@/services/photoStore';
import { COASTAL_THEME } from '@/theme/coastal';
import { CollectionEntry } from '@/types/domain';

/** Starts in the middle of the photo. Drag to look around. */
const ZoomPhoto: React.FC<{ uri: string | null; label: string; box: number; zoom: number }> = ({ uri, label, box, zoom }) => {
  const across = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const down = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const middle = (box * (zoom - 1)) / 2;
  return (
    <ScrollView
      ref={across}
      horizontal
      nestedScrollEnabled
      style={[styles.photo, { width: box, height: box }]}
      onContentSizeChange={() => across.current?.scrollTo({ x: middle, animated: false })}
    >
      <ScrollView
        ref={down}
        nestedScrollEnabled
        style={{ height: box }}
        onContentSizeChange={() => down.current?.scrollTo({ y: middle, animated: false })}
      >
        {uri ? (
          <Image source={{ uri }} style={{ width: box * zoom, height: box * zoom }} resizeMode="contain" accessibilityLabel={label} />
        ) : (
          <Text style={styles.meta}>No photo</Text>
        )}
      </ScrollView>
    </ScrollView>
  );
};

/** Two finds next to each other. Both photos always have the same zoom, so shapes can be compared. */
export const CompareModal: React.FC<{ pair: [CollectionEntry, CollectionEntry]; onClose: () => void }> = ({ pair, onClose }) => {
  const [zoom, setZoom] = useState(1);
  const { width, height } = useWindowDimensions();
  const wide = width > height;
  const box = wide ? Math.min((width - 44) / 2, height * 0.6) : Math.min(width - 32, height * 0.32);

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.root}>
        <View style={styles.bar}>
          <Text style={styles.title} accessibilityRole="header">
            Compare
          </Text>
          <Button label="Close" onPress={onClose} />
        </View>
        <View style={styles.bar}>
          <Text style={styles.meta}>Zoom both</Text>
          <View style={styles.row}>
            {[1, 2, 4].map((z) => (
              <Chip key={z} label={`${z}x`} selected={zoom === z} onPress={() => setZoom(z)} />
            ))}
          </View>
        </View>
        <ScrollView contentContainerStyle={[styles.pair, wide && styles.wide]}>
          {pair.map((entry) => {
            const uri = resolvePhotoUri(entry.photoUri);
            return (
              <View key={entry.id} style={styles.item}>
                <ZoomPhoto key={zoom} uri={uri} label={`Photo of ${entry.title}`} box={box} zoom={zoom} />
                <Text style={styles.name}>{entry.title}</Text>
                <Text style={styles.meta}>
                  {findDay(entry)}
                  {entry.estimatedLengthMm === null ? ', not measured' : `, ${entry.estimatedLengthMm} mm`}
                </Text>
              </View>
            );
          })}
        </ScrollView>
        <Text style={styles.meta}>Photos are not shown to scale. Use the lengths to compare size.</Text>
      </SafeAreaView>
    </Modal>
  );
};

const C = COASTAL_THEME.colors;
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.abyss, padding: 16, gap: 10 },
  bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  row: { flexDirection: 'row', gap: 8 },
  title: { color: C.textPrimary, fontSize: 22, fontWeight: '800' },
  pair: { gap: 12, alignItems: 'center' },
  wide: { flexDirection: 'row', justifyContent: 'center' },
  item: { gap: 4 },
  photo: { borderRadius: 12, backgroundColor: C.tidepool, flexGrow: 0 },
  name: { color: C.textPrimary, fontSize: 16, fontWeight: '700' },
  meta: { color: C.sand, fontSize: 14, lineHeight: 20 },
});
