import { categoryName, COMPLETENESS_LABELS, CONDITION_LABELS, typeName } from '@/services/specimen';
import { CollectionEntry } from '@/types/domain';

export type SortKey = 'newest' | 'oldest' | 'longest' | 'name';

export interface CollectionQuery {
  text: string;
  favoritesOnly: boolean;
  /** Inclusive days as YYYY-MM-DD, or null for no limit. */
  from: string | null;
  to: string | null;
  sort: SortKey;
  /** Finds must match every one of these that is set. */
  type?: string;
  category?: string;
  tag?: string;
  condition?: string;
  completeness?: string;
}

/** Values of each filter that occur in the collection. */
export const FILTERS = {
  type: { label: 'Type', of: (e: CollectionEntry) => [typeName(e)] },
  category: { label: 'Category', of: (e: CollectionEntry) => [categoryName(e)] },
  tag: { label: 'Tag', of: (e: CollectionEntry) => e.tags ?? [] },
  condition: { label: 'Condition', of: (e: CollectionEntry) => (e.specimen?.condition ? [CONDITION_LABELS[e.specimen.condition]] : []) },
  completeness: { label: 'Completeness', of: (e: CollectionEntry) => (e.specimen?.completeness ? [COMPLETENESS_LABELS[e.specimen.completeness]] : []) },
} as const;
export type FilterKey = keyof typeof FILTERS;
export const FILTER_KEYS = Object.keys(FILTERS) as FilterKey[];

export const DEFAULT_QUERY: CollectionQuery = { text: '', favoritesOnly: false, from: null, to: null, sort: 'newest' };

export function localDay(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Day of the find in the user's own time zone. */
export function findDay(entry: CollectionEntry): string {
  return entry.discoveredOn ?? localDay(entry.createdAtIso);
}

/** Accepts only real calendar days that are not in the future. */
export function isValidDay(text: string, today = localDay(new Date().toISOString())): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const d = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === text && text <= today;
}

export function queryCollection(entries: CollectionEntry[], q: CollectionQuery): CollectionEntry[] {
  const words = q.text.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = entries.filter((e) => {
    if (q.favoritesOnly && !e.favorite) return false;
    const day = findDay(e);
    if ((q.from && day < q.from) || (q.to && day > q.to)) return false;
    if (FILTER_KEYS.some((k) => q[k] !== undefined && !FILTERS[k].of(e).includes(q[k]))) return false;
    const s = e.specimen;
    const haystack = [
      e.title, e.speciesName, e.notes, ...(e.tags ?? []), s?.catalogNumber, s?.category, s?.formation, s?.geologicAge, s?.geologyNotes,
      ...(s?.photos ?? []).map((p) => p.caption), ...(s?.identifications ?? []).flatMap((i) => [...i.types, i.note]),
    ].join(' ').toLowerCase();
    return words.every((w) => haystack.includes(w));
  });
  const newest = (a: CollectionEntry, b: CollectionEntry) =>
    findDay(b).localeCompare(findDay(a)) || b.createdAtIso.localeCompare(a.createdAtIso);
  const order: Record<SortKey, typeof newest> = {
    newest,
    oldest: (a, b) => newest(b, a),
    longest: (a, b) => (b.estimatedLengthMm ?? -1) - (a.estimatedLengthMm ?? -1) || newest(a, b),
    name: (a, b) => a.title.localeCompare(b.title) || newest(a, b),
  };
  return matches.sort(order[q.sort]);
}

export interface CollectionStats {
  total: number;
  confirmed: number;
  days: number;
  longestMm: number | null;
}

export function collectionStats(entries: CollectionEntry[]): CollectionStats {
  const lengths = entries.map((e) => e.estimatedLengthMm).filter((v): v is number => v !== null);
  return {
    total: entries.length,
    confirmed: entries.filter((e) => e.verifiedByUser).length,
    days: new Set(entries.map(findDay)).size,
    longestMm: lengths.length > 0 ? Math.max(...lengths) : null,
  };
}

export function parseTags(text: string): string[] {
  const seen = new Map<string, string>();
  for (const raw of text.split(',')) {
    const tag = raw.trim().slice(0, 40);
    if (tag && !seen.has(tag.toLowerCase())) seen.set(tag.toLowerCase(), tag);
  }
  return [...seen.values()].slice(0, 20);
}
