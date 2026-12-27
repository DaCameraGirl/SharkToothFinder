import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Rect, Text as SvgText } from 'react-native-svg';
import { FilterBar } from '@/components/FilterBar';
import { Locked } from '@/components/Locked';
import { Button, Chip, Field } from '@/components/ui';
import { CollectionQuery, DEFAULT_QUERY, findDay, localDay, queryCollection } from '@/services/collectionQuery';
import { useMembership } from '@/services/membership';
import { roughPlace } from '@/services/mapProjection';
import { layoutSpots, mapColors, Spot } from '@/services/mapView';
import { findPosition } from '@/services/position';
import { categoryName, NO_CATEGORY, NOT_IDENTIFIED, typeName } from '@/services/specimen';
import { COASTAL_THEME } from '@/theme/coastal';
import { CollectionEntry } from '@/types/domain';

const W = 340;
const H = 300;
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
  const { can } = useMembership();
  const pro = can('maps');
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState<CollectionQuery>(DEFAULT_QUERY);
  const [grouped, setGrouped] = useState(true);
  const [colorBy, setColorBy] = useState<'none' | 'type' | 'category'>('none');
  /** Ids of a group that was opened to look closer. */
  const [inside, setInside] = useState<string[] | null>(null);
  const [here, setHere] = useState<{ latitude: number; longitude: number } | null>(null);
  const [message, setMessage] = useState('');

  const shown = useMemo(() => {
    const from = days === null ? null : new Date(Date.now() - (days - 1) * 86_400_000).toISOString();
    const own = pro ? query : DEFAULT_QUERY;
    const recent = from && localDay(from);
    return queryCollection(entries, { ...own, from: [own.from, recent].reduce((a, b) => (a && b ? (a > b ? a : b) : (a ?? b)), null) ?? null }).filter(
      (e) => e.location !== null && (!pro || !inside || inside.includes(e.id))
    );
  }, [entries, days, pro, query, inside]);
  const layout = useMemo(() => layoutSpots(shown, inside ? null : here, W, H, pro && grouped), [shown, here, inside, pro, grouped]);
  const colors = useMemo(
    () => (!pro || colorBy === 'none' ? null : colorBy === 'type' ? mapColors(entries, typeName, NOT_IDENTIFIED) : mapColors(entries, categoryName, NO_CATEGORY)),
    [entries, pro, colorBy]
  );
  const colorOf = (s: Spot) => {
    if (!colors) return COASTAL_THEME.colors.amber;
    const kinds = new Set(s.entries.map(colors.indexOf));
    return COASTAL_THEME.mapGroups[kinds.size === 1 ? [...kinds][0]! : 3]!;
  };
  const spot = layout?.spots.find((s) => s.id === selectedId) ?? null;

  const locate = async () => {
    setMessage('Looking for your position...');
    const position = await findPosition();
    if (position === 'denied') {
      setMessage('Location access is off. You can turn it on in the settings of your device.');
    } else if (position === 'unavailable') {
      setMessage('Your position is not available right now.');
    } else {
      setHere({ latitude: position.latitude, longitude: position.longitude });
      setMessage('Your position is the blue green dot. It is not saved.');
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
            {layout.spots.map((s) => {
              const many = s.entries.length > 1;
              const r = (many ? 13 : 8) + (s.id === selectedId ? 3 : 0);
              return (
                <React.Fragment key={s.id}>
                  <Circle
                    cx={s.x}
                    cy={s.y}
                    r={r}
                    fill={colorOf(s)}
                    stroke={s.id === selectedId ? COASTAL_THEME.colors.textPrimary : COASTAL_THEME.colors.slate}
                    strokeWidth={s.id === selectedId ? 3 : 2}
                    onPress={() => setSelectedId(s.id)}
                  />
                  {many ? (
                    <SvgText x={s.x} y={s.y + 4.5} fill={COASTAL_THEME.colors.abyss} fontSize={13} fontWeight="800" textAnchor="middle" onPress={() => setSelectedId(s.id)}>
                      {s.entries.length}
                    </SvgText>
                  ) : null}
                </React.Fragment>
              );
            })}
            {layout.here ? (
              <Circle cx={layout.here.x} cy={layout.here.y} r={8} fill={COASTAL_THEME.colors.seafoam} stroke={COASTAL_THEME.colors.textPrimary} strokeWidth={1.5} />
            ) : null}
            <Line x1={14} y1={H - 14} x2={14 + layout.scale.length} y2={H - 14} stroke={COASTAL_THEME.colors.sand} strokeWidth={3} />
            <SvgText x={14} y={H - 22} fill={COASTAL_THEME.colors.sand} fontSize={13} fontWeight="700">
              {layout.scale.meters >= 1000 ? `${layout.scale.meters / 1000} km` : `${layout.scale.meters} m`}
            </SvgText>
          </Svg>
        </View>
      ) : (
        <Text style={styles.empty}>
          {shown.length === 0 && entries.some((e) => e.location) ? 'No finds with a location match.' : 'No finds with a location.'} To add one, turn on "Save location with finds"
          under Tune in the scanner before you save.
        </Text>
      )}

      {layout && colors ? (
        <View style={styles.row}>
          {[...colors.names, 'Other, unknown or mixed'].map((name, i) => (
            <View key={name} style={styles.legend}>
              <View style={[styles.dot, { backgroundColor: COASTAL_THEME.mapGroups[name.startsWith('Other, ') ? 3 : i] }]} />
              <Text style={styles.body}>{name}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {inside ? <Button label="Back to the whole map" onPress={() => (setInside(null), setSelectedId(null))} /> : null}

      <View style={styles.row}>
        <Button label={open ? 'Hide map tools' : 'Map tools'} onPress={() => setOpen(!open)} />
        <Button label="Show my position" onPress={() => void locate()} />
        {shown.length > 0 ? (
          <Button label={exact ? 'Hide exact places' : 'Show exact places'} onPress={() => setExact(!exact)} />
        ) : null}
      </View>
      {open && !pro ? <Locked feature="maps" /> : null}
      {open && pro ? (
        <>
          <Field label="Search the map" placeholder="Name, notes, tag or number" value={query.text} onChangeText={(text) => setQuery({ ...query, text })} autoCorrect={false} />
          <View style={styles.row}>
            <Chip label="Group nearby finds" selected={grouped} onPress={() => setGrouped(!grouped)} />
            <Chip label="Color by type" selected={colorBy === 'type'} onPress={() => setColorBy(colorBy === 'type' ? 'none' : 'type')} />
            <Chip label="Color by category" selected={colorBy === 'category'} onPress={() => setColorBy(colorBy === 'category' ? 'none' : 'category')} />
          </View>
          <FilterBar entries={entries} query={query} onChange={(part) => setQuery((q) => ({ ...q, ...part }))} />
        </>
      ) : null}
      {message ? (
        <Text style={styles.body} accessibilityLiveRegion="polite">
          {message}
        </Text>
      ) : null}

      {spot && spot.entries.length > 1 ? <Button label={`Look closer at these ${spot.entries.length} finds`} onPress={() => (setInside(spot.entries.map((e) => e.id)), setSelectedId(null))} /> : null}
      {(spot?.entries ?? shown).map((e) => (
        <View key={e.id} style={styles.card}>
          <Text style={styles.cardTitle}>{e.title}</Text>
          <Text style={styles.meta}>
            {findDay(e)},{' '}
            {exact
              ? `${e.location!.latitude.toFixed(5)}, ${e.location!.longitude.toFixed(5)}`
              : roughPlace(e.location!.latitude, e.location!.longitude)}
            {e.specimen?.placeProtected ? '. Protected, stays out of reports and exports' : ''}
          </Text>
        </View>
      ))}
      {spot ? <Button label="Show all finds" onPress={() => setSelectedId(null)} /> : null}
    </ScrollView>
  );
};

const C = COASTAL_THEME.colors;
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.abyss },
  content: { ...COASTAL_THEME.column, padding: 14, gap: 12, paddingBottom: 28 },
  title: { color: C.textPrimary, fontSize: 22, fontWeight: '800' },
  body: { color: C.sand, fontSize: 14, lineHeight: 20 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  map: { width: '100%', maxWidth: 560, aspectRatio: W / H, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: C.border },
  empty: { color: C.textPrimary, fontSize: 15, lineHeight: 22, padding: 20, borderRadius: 14, backgroundColor: C.slate },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  card: { padding: 12, borderRadius: 12, backgroundColor: C.slate, borderWidth: 1, borderColor: C.border, gap: 2 },
  cardTitle: { color: C.textPrimary, fontSize: 16, fontWeight: '700' },
  meta: { color: C.textSecondary, fontSize: 14 },
});
