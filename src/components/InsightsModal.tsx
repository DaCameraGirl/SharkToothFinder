import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Page, pageText } from '@/components/Page';
import { Chip } from '@/components/ui';
import { Count, insights } from '@/services/analytics';
import { COASTAL_THEME } from '@/theme/coastal';
import { CollectionEntry } from '@/types/domain';

const TALL = 120;
const MOST_ROWS = 8;
const finds = (n: number) => `${n} ${n === 1 ? 'find' : 'finds'}`;

/** Upright bars for steps in time or size. Touching or pointing at one says its value. */
const Columns: React.FC<{ data: Count[]; unit?: string; table: boolean }> = ({ data, unit = '', table }) => {
  const [picked, setPicked] = useState<number | null>(null);
  if (table) return <Table data={data} unit={unit} />;
  const top = Math.max(1, ...data.map((d) => d.count));
  const highest = data.filter((d) => d.count === top);
  const shown = picked === null ? highest[0]! : data[picked]!;
  return (
    <View>
      <Text style={pageText.small}>
        {picked === null && highest.length > 1 ? `Tap a bar to see its count. The highest is ${top}.` : `${picked === null ? 'Most: ' : ''}${shown.label}${unit}, ${finds(shown.count)}`}
      </Text>
      <View style={styles.columns}>
        {data.map((d, i) => (
          <Pressable
            key={d.label}
            style={styles.slot}
            onPress={() => setPicked(i)}
            onHoverIn={() => setPicked(i)}
            onHoverOut={() => setPicked(null)}
            accessibilityRole="button"
            accessibilityLabel={`${d.label}${unit}, ${finds(d.count)}`}
          >
            <View style={[styles.column, { height: (d.count / top) * TALL }, picked === i && styles.picked]} />
          </Pressable>
        ))}
      </View>
      <View style={styles.ends}>
        <Text style={pageText.small}>{data[0]!.label}</Text>
        <Text style={pageText.small}>{data.at(-1)!.label}</Text>
      </View>
    </View>
  );
};

const Table: React.FC<{ data: Count[]; unit?: string }> = ({ data, unit = '' }) => (
  <View>
    {data.map((d) => (
      <View key={d.label} style={styles.tableRow}>
        <Text style={pageText.body}>
          {d.label}
          {unit}
        </Text>
        <Text style={pageText.strong}>{d.count}</Text>
      </View>
    ))}
  </View>
);

/** Lying bars for named groups. The name and the value are always written out. */
const Bars: React.FC<{ data: Count[]; of?: number }> = ({ data, of }) => {
  const top = of ?? Math.max(1, ...data.map((d) => d.count));
  const rest = data.slice(MOST_ROWS);
  const rows = rest.length > 1 ? [...data.slice(0, MOST_ROWS), { label: `${rest.length} others`, count: rest.reduce((s, d) => s + d.count, 0) }] : data;
  return (
    <View style={styles.bars}>
      {rows.map((d) => (
        <View key={d.label} accessible accessibilityLabel={`${d.label}, ${of ? `${d.count} of ${of}` : finds(d.count)}`}>
          <Text style={pageText.body}>{d.label}</Text>
          <View style={styles.barRow}>
            {d.count ? <View style={[styles.bar, { width: `${Math.min(100, (d.count / top) * 100) * 0.86}%` }]} /> : null}
            <Text style={pageText.strong}>{d.count}</Text>
          </View>
        </View>
      ))}
    </View>
  );
};

/** Figures about the collection. All of them are counted from saved finds. */
export const InsightsModal: React.FC<{ entries: CollectionEntry[]; onClose: () => void }> = ({ entries, onClose }) => {
  const [table, setTable] = useState(false);
  const r = useMemo(() => insights(entries), [entries]);
  if (r.total === 0) {
    return (
      <Page title="Insights" onClose={onClose}>
        <Text style={pageText.body}>Save a find first. Everything here is counted from your own collection.</Text>
      </Page>
    );
  }
  return (
    <Page title="Insights" onClose={onClose}>
      <Text style={pageText.small}>Counted from your saved finds. Nothing is estimated.</Text>
      <View style={styles.tiles}>
        {([['Finds', r.total], ['Identified', r.identified], ['Trips', r.trips.length], ['Spots', r.spots]] as const).map(([label, n]) => (
          <View key={label} style={styles.tile}>
            <Text style={styles.figure}>{n}</Text>
            <Text style={pageText.small}>{label}</Text>
          </View>
        ))}
      </View>
      <View style={pageText.row}>
        <Chip label="Charts" selected={!table} onPress={() => setTable(false)} />
        <Chip label="Tables" selected={table} onPress={() => setTable(true)} />
      </View>

      <Text style={pageText.heading}>Finds per month</Text>
      {r.byMonth.length ? <Columns data={r.byMonth} table={table} /> : null}

      <Text style={pageText.heading}>Length in mm</Text>
      {r.bySize.length ? <Columns data={r.bySize} unit=" mm" table={table} /> : null}
      <Text style={pageText.small}>
        {r.measured} of {r.total} have a length.
      </Text>

      <Text style={pageText.heading}>Identification</Text>
      {table ? <Table data={r.byType} /> : <Bars data={r.byType} />}
      <Text style={pageText.heading}>Categories</Text>
      {table ? <Table data={r.byCategory} /> : <Bars data={r.byCategory} />}
      <Text style={pageText.heading}>Completeness</Text>
      {table ? <Table data={r.byCompleteness} /> : <Bars data={r.byCompleteness} />}
      <Text style={pageText.heading}>What your records contain</Text>
      <Text style={pageText.small}>Out of {finds(r.total)}.</Text>
      {table ? <Table data={r.records} /> : <Bars data={r.records} of={r.total} />}

      <Text style={pageText.heading}>Trips</Text>
      <Text style={pageText.small}>Finds of one day within about 5 km count as one trip.</Text>
      {r.trips.slice(0, 50).map((t) => (
        <View key={t.ids[0]} style={pageText.panel}>
          <Text style={pageText.strong}>
            {t.day}, {finds(t.finds)}
          </Text>
          <Text style={pageText.small}>
            {[t.longestMm === null ? 'Nothing measured' : `Longest ${t.longestMm} mm`, t.types.length ? t.types.join(', ') : 'nothing identified', ...(t.hasPlace ? [] : ['no place saved'])].join(', ')}
          </Text>
        </View>
      ))}
      {r.trips.length > 50 ? <Text style={pageText.small}>The 50 latest of {r.trips.length} trips.</Text> : null}
    </Page>
  );
};

const C = COASTAL_THEME.colors;
const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { flexGrow: 1, minWidth: 76, padding: 12, borderRadius: 14, backgroundColor: C.slate, borderWidth: 1, borderColor: C.border },
  figure: { color: C.textPrimary, fontSize: 28, fontWeight: '800' },
  columns: { flexDirection: 'row', alignItems: 'flex-end', height: TALL + 8, borderBottomWidth: 1, borderBottomColor: C.border, marginTop: 6 },
  slot: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'flex-end', paddingHorizontal: 1 },
  column: { width: '100%', maxWidth: 24, backgroundColor: C.chart, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  picked: { backgroundColor: C.seafoam },
  ends: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  bars: { gap: 10 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bar: { height: 14, minWidth: 2, backgroundColor: C.chart, borderTopRightRadius: 4, borderBottomRightRadius: 4 },
  tableRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: C.border },
});
