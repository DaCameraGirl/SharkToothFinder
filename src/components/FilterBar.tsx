import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Chip, Field } from '@/components/ui';
import { CollectionQuery, FILTER_KEYS, FILTERS } from '@/services/collectionQuery';
import { COASTAL_THEME } from '@/theme/coastal';
import { CollectionEntry } from '@/types/domain';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const NO_FILTERS: Partial<CollectionQuery> = { from: null, to: null, ...Object.fromEntries(FILTER_KEYS.map((k) => [k, undefined])) };

/** Filters by what is recorded. Only values that occur in the collection are offered. */
export const FilterBar: React.FC<{ entries: CollectionEntry[]; query: CollectionQuery; onChange: (part: Partial<CollectionQuery>) => void }> = ({
  entries,
  query,
  onChange,
}) => {
  const [from, setFrom] = React.useState(query.from ?? '');
  const [to, setTo] = React.useState(query.to ?? '');
  return (
    <View style={styles.panel}>
      {FILTER_KEYS.map((key) => {
        const values = [...new Set(entries.flatMap(FILTERS[key].of))].sort((a, b) => a.localeCompare(b));
        if (values.length < 2 && query[key] === undefined) return null;
        return (
          <View key={key}>
            <Text style={styles.label}>{FILTERS[key].label}</Text>
            <View style={styles.row}>
              {values.map((v) => (
                <Chip key={v} label={v} selected={query[key] === v} onPress={() => onChange({ [key]: query[key] === v ? undefined : v })} />
              ))}
            </View>
          </View>
        );
      })}
      <View style={styles.dates}>
        {(
          [
            ['From day', from, setFrom, 'from'],
            ['To day', to, setTo, 'to'],
          ] as const
        ).map(([label, value, set, key]) => (
          <View key={key} style={styles.date}>
            <Field
              label={label}
              value={value}
              placeholder="2026-12-04"
              maxLength={10}
              onChangeText={(t) => {
                set(t);
                // A half-typed day filters nothing yet.
                onChange({ [key]: DAY.test(t) ? t : null });
              }}
            />
          </View>
        ))}
      </View>
      <Button
        label="Clear filters"
        onPress={() => {
          setFrom('');
          setTo('');
          onChange(NO_FILTERS);
        }}
      />
    </View>
  );
};

const C = COASTAL_THEME.colors;
const styles = StyleSheet.create({
  panel: { gap: 12, padding: 14, borderRadius: 14, backgroundColor: C.slate, borderWidth: 1, borderColor: C.border },
  label: { color: C.sand, fontSize: 14, fontWeight: '700', marginBottom: 6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dates: { flexDirection: 'row', gap: 10 },
  date: { flex: 1 },
});
