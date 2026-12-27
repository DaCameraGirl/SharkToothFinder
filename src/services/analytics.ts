import { findDay } from '@/services/collectionQuery';
import { clusterFinds } from '@/services/mapClusters';
import { categoryName, COMPLETENESS_LABELS, NO_CATEGORY, NOT_IDENTIFIED, typeName } from '@/services/specimen';
import { CollectionEntry, Completeness } from '@/types/domain';

/** Every figure here is counted from saved finds. Nothing is estimated or filled in. */

export interface Count {
  label: string;
  count: number;
}

export interface Trip {
  day: string;
  finds: number;
  /** Finds of the same day more than this far apart count as separate trips. */
  hasPlace: boolean;
  longestMm: number | null;
  types: string[];
  ids: string[];
}

export interface Insights {
  total: number;
  identified: number;
  measured: number;
  withPlace: number;
  spots: number;
  byMonth: Count[];
  bySize: Count[];
  byType: Count[];
  byCategory: Count[];
  byCompleteness: Count[];
  /** How many finds have each part of a full record. */
  records: Count[];
  trips: Trip[];
}

const SPOT_M = 500;
const TRIP_M = 5000;
export const SIZE_STEPS = [10, 20, 30, 40, 50, 75, 100];

export function tally(labels: string[], last?: string): Count[] {
  const counts = new Map<string, number>();
  for (const l of labels) counts.set(l, (counts.get(l) ?? 0) + 1);
  return [...counts]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => Number(a.label === last) - Number(b.label === last) || b.count - a.count || a.label.localeCompare(b.label));
}

/** Months without finds are shown as zero, so a gap looks like a gap. At most the last 24 months of the collection. */
export function months(entries: CollectionEntry[]): Count[] {
  const used = entries.map((e) => findDay(e).slice(0, 7)).filter((m) => /^\d{4}-\d{2}$/.test(m)).sort();
  const [first, last] = [used[0], used.at(-1)];
  if (!first || !last) return [];
  const index = (m: string) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5)) - 1;
  const from = Math.max(index(first), index(last) - 23);
  return Array.from({ length: index(last) - from + 1 }, (_, i) => {
    const m = from + i;
    const label = `${Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, '0')}`;
    return { label, count: used.filter((u) => u === label).length };
  });
}

export function sizes(entries: CollectionEntry[]): Count[] {
  const mm = entries.flatMap((e) => (e.estimatedLengthMm === null ? [] : [e.estimatedLengthMm]));
  if (!mm.length) return [];
  return [0, ...SIZE_STEPS].map((from, i) => {
    const to = SIZE_STEPS[i];
    return { label: to ? `${from} to ${to}` : `${from} or more`, count: mm.filter((v) => v >= from && (to === undefined || v < to)).length };
  });
}

export function trips(entries: CollectionEntry[]): Trip[] {
  const days = new Map<string, CollectionEntry[]>();
  for (const e of entries) {
    const day = findDay(e);
    if (day) days.set(day, [...(days.get(day) ?? []), e]);
  }
  return [...days]
    .sort(([a], [b]) => b.localeCompare(a))
    .flatMap(([day, finds]) => {
      const groups = clusterFinds(finds, TRIP_M).map((c) => ({ finds: c.entries, hasPlace: true }));
      const loose = finds.filter((e) => !e.location);
      // Finds without a place most likely belong to that day's only trip. With several trips they stay apart.
      if (loose.length && groups.length === 1) groups[0]!.finds.push(...loose);
      else if (loose.length) groups.push({ finds: loose, hasPlace: false });
      return groups.map((g) => {
        const mm = g.finds.flatMap((e) => e.estimatedLengthMm ?? []);
        return {
          day,
          finds: g.finds.length,
          hasPlace: g.hasPlace,
          longestMm: mm.length ? Math.max(...mm) : null,
          types: [...new Set(g.finds.map(typeName))].filter((t) => t !== NOT_IDENTIFIED).sort(),
          ids: g.finds.map((e) => e.id),
        };
      });
    });
}

export function insights(entries: CollectionEntry[]): Insights {
  const has = (label: string, test: (e: CollectionEntry) => unknown): Count => ({ label, count: entries.filter((e) => Boolean(test(e))).length });
  const recorded = (e: CollectionEntry) => (e.specimen?.completeness ? COMPLETENESS_LABELS[e.specimen.completeness] : 'Not recorded');
  const order = [...(Object.keys(COMPLETENESS_LABELS) as Completeness[]).map((k) => COMPLETENESS_LABELS[k]), 'Not recorded'];
  return {
    total: entries.length,
    identified: entries.filter((e) => typeName(e) !== NOT_IDENTIFIED).length,
    measured: entries.filter((e) => e.estimatedLengthMm !== null).length,
    withPlace: entries.filter((e) => e.location).length,
    spots: clusterFinds(entries, SPOT_M).length,
    byMonth: months(entries),
    bySize: sizes(entries),
    byType: tally(entries.map(typeName), NOT_IDENTIFIED),
    byCategory: tally(entries.map(categoryName), NO_CATEGORY),
    byCompleteness: tally(entries.map(recorded)).sort((a, b) => order.indexOf(a.label) - order.indexOf(b.label)),
    records: [
      has('Photo', (e) => e.photoUri),
      has('Size', (e) => e.estimatedLengthMm !== null),
      has('Identification', (e) => typeName(e) !== NOT_IDENTIFIED),
      has('Place', (e) => e.location),
      has('Collection number', (e) => e.specimen?.catalogNumber),
      has('Condition', (e) => e.specimen?.condition),
      has('Geology', (e) => e.specimen?.formation || e.specimen?.geologicAge || e.specimen?.geologyNotes),
    ],
    trips: trips(entries),
  };
}
