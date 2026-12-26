import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Location from 'expo-location';
import Svg, { Circle, Line, Rect, Text as SvgText } from 'react-native-svg';
import { Button, Chip } from '@/components/ui';
import { DEFAULT_QUERY, findDay, localDay, queryCollection } from '@/services/collectionQuery';
import { layoutMap, roughPlace } from '@/services/mapProjection';
import { COASTAL_THEME } from '@/theme/coastal';
import { CollectionEntry } from '@/types/domain';

const W = 340;
const H = 300;
const HERE = 'here';
const PERIODS = [
  { label: 'All time', days: null },
  { label: 'Last 7 days', days: 7 },
  { label: 'Last 30 days', days: 30 },
  { label: 'Last year', days: 365 },
] as const;

/** Shows where finds were made, relative to each other. Nothing leaves the device. */
export const DiscoveryMapScreen: React.FC<{ entries: CollectionEntry[] }> = ({ entries }) => {
  const [days, setDays] = useState<number | null>(null);
  const [exact, setExact] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [here, setHere] = useState<{ latitude: number; longitude: number } | null>(null);
  const [message, setMessage] = useState('');

  const shown = useMemo(() => {
    const from = days === null ? null : new Date(Date.now() - (days - 1) * 86_400_000).toISOString();
    return queryCollection(entries, { ...DEFAULT_QUERY, from: from && localDay(from) }).filter((e) => e.location !== null);
  }, [entries, days]);
  const layout = useMemo(
    () =>
      layoutMap(
        [...shown.map((e) => ({ id: e.id, ...e.location! })), ...(here ? [{ id: HERE, ...here }] : [])],
        W,
        H
      ),
    [shown, here]
  );
  const selected = shown.find((e) => e.id === selectedId) ?? null;

  const locate = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setMessage('Location access is off. You can turn it on in the settings of your device.');
        return;
      }
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setHere({ latitude: coords.latitude, longitude: coords.longitude });
      setMessage('Your position is the blue green dot. It is not saved.');
    } catch {
      setMessage('Your position is not available right now.');
    }
  };

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <Text style={styles.title} accessibilityRole="header">
        Where I found them
      </Text>
      <Text style={styles.body}>
        North is up. This map works offline and shows distances between your finds, without streets or a coastline.
      </Text>
      <View style={styles.row}>
        {PERIODS.map((p) => (
          <Chip key={p.label} label={p.label} selected={days === p.days} onPress={() => setDays(p.days)} />
        ))}
      </View>

      {layout ? (
        <View style={styles.map}>
          <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`}>
            <Rect width={W} height={H} fill={COASTAL_THEME.colors.slate} />
            {layout.points.map((p) => (
              <Circle
                key={p.id}
                cx={p.x}
                cy={p.y}
                r={p.id === selectedId ? 11 : 8}
                fill={p.id === HERE ? COASTAL_THEME.colors.seafoam : COASTAL_THEME.colors.amber}
                stroke={COASTAL_THEME.colors.textPrimary}
                strokeWidth={p.id === selectedId ? 3 : 1.5}
                onPress={p.id === HERE ? undefined : () => setSelectedId(p.id)}
              />
            ))}
            <Line x1={14} y1={H - 14} x2={14 + layout.scale.length} y2={H - 14} stroke={COASTAL_THEME.colors.sand} strokeWidth={3} />
            <SvgText x={14} y={H - 22} fill={COASTAL_THEME.colors.sand} fontSize={13} fontWeight="700">
              {layout.scale.meters >= 1000 ? `${layout.scale.meters / 1000} km` : `${layout.scale.meters} m`}
            </SvgText>
          </Svg>
        </View>
      ) : (
        <Text style={styles.empty}>
          No finds with a location{days === null ? '' : ' in this period'}. To add one, turn on "Save location with finds"
          under Tune in the scanner before you save.
        </Text>
      )}

      <View style={styles.row}>
        <Button label="Show my position" onPress={() => void locate()} />
        {shown.length > 0 ? (
          <Button label={exact ? 'Hide exact places' : 'Show exact places'} onPress={() => setExact(!exact)} />
        ) : null}
      </View>
      {message ? (
        <Text style={styles.body} accessibilityLiveRegion="polite">
          {message}
        </Text>
      ) : null}

      {(selected ? [selected] : shown).map((e) => (
        <View key={e.id} style={styles.card}>
          <Text style={styles.cardTitle}>{e.title}</Text>
          <Text style={styles.meta}>
            {findDay(e)},{' '}
            {exact
              ? `${e.location!.latitude.toFixed(5)}, ${e.location!.longitude.toFixed(5)}`
              : roughPlace(e.location!.latitude, e.location!.longitude)}
          </Text>
        </View>
      ))}
      {selected ? <Button label="Show all finds" onPress={() => setSelectedId(null)} /> : null}
    </ScrollView>
  );
};

const C = COASTAL_THEME.colors;
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.abyss },
  content: { padding: 14, gap: 12, paddingBottom: 28 },
  title: { color: C.textPrimary, fontSize: 22, fontWeight: '800' },
  body: { color: C.sand, fontSize: 14, lineHeight: 20 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  map: { width: '100%', maxWidth: 560, aspectRatio: W / H, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: C.border },
  empty: { color: C.textPrimary, fontSize: 15, lineHeight: 22, padding: 20, borderRadius: 14, backgroundColor: C.slate },
  card: { padding: 12, borderRadius: 12, backgroundColor: C.slate, borderWidth: 1, borderColor: C.border, gap: 2 },
  cardTitle: { color: C.textPrimary, fontSize: 16, fontWeight: '700' },
  meta: { color: C.textSecondary, fontSize: 14 },
});
