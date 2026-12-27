import { clusterFinds } from '@/services/mapClusters';
import { layoutMap } from '@/services/mapProjection';
import { CollectionEntry } from '@/types/domain';

export interface Spot {
  id: string;
  x: number;
  y: number;
  entries: CollectionEntry[];
}

/** Groups finds whose marks would cover each other on a map of this size. */
export function layoutSpots(entries: CollectionEntry[], here: { latitude: number; longitude: number } | null, width: number, height: number, group: boolean) {
  const HERE = 'here';
  const placed = entries.filter((e) => e.location);
  const layout = layoutMap([...placed.map((e) => ({ id: e.id, ...e.location! })), ...(here ? [{ id: HERE, ...here }] : [])], width, height);
  if (!layout) return null;
  const at = new Map(layout.points.map((p) => [p.id, p]));
  const metersPerUnit = layout.scale.meters / layout.scale.length;
  const groups = group ? clusterFinds(placed, 26 * metersPerUnit).map((c) => c.entries) : placed.map((e) => [e]);
  const spots = groups.map((list): Spot => {
    const mean = (axis: 'x' | 'y') => list.reduce((s, e) => s + at.get(e.id)![axis], 0) / list.length;
    return { id: list.map((e) => e.id).sort().join('+'), x: mean('x'), y: mean('y'), entries: list };
  });
  return { spots, here: at.get(HERE) ?? null, scale: layout.scale };
}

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
