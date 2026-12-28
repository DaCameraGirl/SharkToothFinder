import { layoutMap } from '@/services/mapProjection';
import { CollectionEntry } from '@/types/domain';

export interface Spot {
  id: string;
  x: number;
  y: number;
  entries: CollectionEntry[];
}

/** Puts finds into groups that lie within some meters. A paid tool, so it is handed in. */
export type Grouper = (entries: CollectionEntry[], meters: number) => Array<{ entries: CollectionEntry[] }>;

/** Places finds on a map of this size. With a grouper, finds whose marks would cover each other share one. */
export function layoutSpots(entries: CollectionEntry[], here: { latitude: number; longitude: number } | null, width: number, height: number, group: Grouper | null) {
  const HERE = 'here';
  const placed = entries.filter((e) => e.location);
  const layout = layoutMap([...placed.map((e) => ({ id: e.id, ...e.location! })), ...(here ? [{ id: HERE, ...here }] : [])], width, height);
  if (!layout) return null;
  const at = new Map(layout.points.map((p) => [p.id, p]));
  const metersPerUnit = layout.scale.meters / layout.scale.length;
  const groups = group ? group(placed, 26 * metersPerUnit).map((c) => c.entries) : placed.map((e) => [e]);
  const spots = groups.map((list): Spot => {
    const mean = (axis: 'x' | 'y') => list.reduce((s, e) => s + at.get(e.id)![axis], 0) / list.length;
    return { id: list.map((e) => e.id).sort().join('+'), x: mean('x'), y: mean('y'), entries: list };
  });
  return { spots, here: at.get(HERE) ?? null, scale: layout.scale };
}
