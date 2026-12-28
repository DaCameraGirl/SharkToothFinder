import { describe, expect, it } from 'vitest';
import { DEFAULT_QUERY, queryCollection } from '@/services/collectionQuery';
import { clusterFinds } from '@/services/mapClusters';
import { mapColors } from '@/services/mapColors';
import { layoutSpots } from '@/services/mapView';
import { categoryName, NO_CATEGORY } from '@/services/specimen';
import { CollectionEntry } from '@/types/domain';

const now = '2027-03-01T12:00:00.000Z';
const find = (id: string, latitude: number | null, category?: string, more: Partial<CollectionEntry> = {}): CollectionEntry => ({
  id, createdAtIso: now, updatedAtIso: now, title: id, speciesId: null, speciesName: '', confidence: 0, uncertainty: 1, exposureState: 'surface',
  morphometrics: null, notes: '', photoUri: null, beachZone: null, estimatedLengthMm: null, verifiedByUser: false, discoveredOn: '2027-03-01',
  location: latitude === null ? null : { latitude, longitude: -82.4, accuracyMeters: 5, capturedAtIso: now },
  ...(category ? { specimen: { category } } : {}), ...more,
});

describe('map view', () => {
  it('groups marks that would overlap and loses none', () => {
    const list = [find('a', 27), find('b', 27.0001), find('c', 27.2), find('d', null)];
    const grouped = layoutSpots(list, null, 340, 300, clusterFinds)!;
    expect(grouped.spots.map((s) => s.entries.length)).toEqual([2, 1]);
    expect(layoutSpots(list, null, 340, 300, null)!.spots).toHaveLength(3);
    // Zooming in to the pair pulls it apart.
    expect(layoutSpots(list.slice(0, 2), null, 340, 300, clusterFinds)!.spots).toHaveLength(2);
    expect(layoutSpots([find('d', null)], null, 340, 300, clusterFinds)).toBeNull();
    expect(layoutSpots([], { latitude: 1, longitude: 1 }, 340, 300, clusterFinds)!.here).not.toBeNull();
  });

  it('keeps a color with its group and leaves the unnamed out', () => {
    const list = [find('a', 1), find('b', 1), find('c', 1, 'Pier'), find('d', 1, 'Creek'), find('e', 1, 'Creek'), find('f', 1, 'X'), find('g', 1, 'Y'), find('h', null, 'Far')];
    const c = mapColors(list, categoryName, NO_CATEGORY);
    expect(c.names).toEqual(['Creek', 'Pier', 'X']);
    expect(list.slice(0, 7).map(c.indexOf)).toEqual([3, 3, 1, 0, 0, 2, 3]);
  });
});

describe('filters', () => {
  it('match records, days and every searchable note together', () => {
    const list = [
      find('a', 1, 'Pier', { tags: ['black'], specimen: { category: 'Pier', condition: 'good', catalogNumber: 'STF-0009', geologyNotes: 'Loose gravel' } }),
      find('b', 1, 'Pier', { discoveredOn: '2027-01-01', specimen: { category: 'Pier', identifications: [{ id: 'i', atIso: now, method: 'expert', outcome: 'possible', types: ['Lemon by Dr. Reef'], reasons: [], note: '' }] } }),
      find('c', 1),
    ];
    const ids = (q: object) => queryCollection(list, { ...DEFAULT_QUERY, ...q }).map((e) => e.id);
    expect(ids({ category: 'Pier' })).toEqual(['a', 'b']);
    expect(ids({ category: 'Pier', condition: 'Good' })).toEqual(['a']);
    expect(ids({ category: 'No category' })).toEqual(['c']);
    expect(ids({ tag: 'black', to: '2027-02-01' })).toEqual([]);
    expect(ids({ text: 'stf-0009 gravel' })).toEqual(['a']);
    expect(ids({ text: 'reef' })).toEqual(['b']);
  });
});
