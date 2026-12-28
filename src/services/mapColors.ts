import { CollectionEntry } from '@/types/domain';

export interface MapColors {
  /** Named groups in the order of their colors. Everything else is "Other". */
  names: string[];
  indexOf: (e: CollectionEntry) => number;
}

/** The colors come from the whole collection, so a filter never gives a group another color. */
export function mapColors(all: CollectionEntry[], nameOf: (e: CollectionEntry) => string, unnamed: string, most = 3): MapColors {
  const counts = new Map<string, number>();
  for (const e of all) if (e.location) counts.set(nameOf(e), (counts.get(nameOf(e)) ?? 0) + 1);
  counts.delete(unnamed);
  const names = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, most).map(([n]) => n);
  return { names, indexOf: (e) => (names.includes(nameOf(e)) ? names.indexOf(nameOf(e)) : most) };
}
