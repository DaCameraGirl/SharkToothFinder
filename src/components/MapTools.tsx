import React from 'react';
import { FilterBar } from '@/components/FilterBar';
import { pageText } from '@/components/Page';
import { Chip, Field } from '@/components/ui';
import { CollectionQuery } from '@/services/collectionQuery';
import { CollectionEntry } from '@/types/domain';
import { View } from 'react-native';

export type MapColorBy = 'none' | 'type' | 'category';

interface Props {
  entries: CollectionEntry[];
  query: CollectionQuery;
  onQuery: (next: CollectionQuery) => void;
  grouped: boolean;
  onGrouped: (on: boolean) => void;
  colorBy: MapColorBy;
  onColorBy: (by: MapColorBy) => void;
}

/** Search, groups, colors and filters for the map. */
export const MapTools: React.FC<Props> = ({ entries, query, onQuery, grouped, onGrouped, colorBy, onColorBy }) => (
  <>
    <Field label="Search the map" placeholder="Name, notes, tag or number" value={query.text} onChangeText={(text) => onQuery({ ...query, text })} autoCorrect={false} />
    <View style={pageText.row}>
      <Chip label="Group nearby finds" selected={grouped} onPress={() => onGrouped(!grouped)} />
      <Chip label="Color by type" selected={colorBy === 'type'} onPress={() => onColorBy(colorBy === 'type' ? 'none' : 'type')} />
      <Chip label="Color by category" selected={colorBy === 'category'} onPress={() => onColorBy(colorBy === 'category' ? 'none' : 'category')} />
    </View>
    <FilterBar entries={entries} query={query} onChange={(part) => onQuery({ ...query, ...part })} />
  </>
);
