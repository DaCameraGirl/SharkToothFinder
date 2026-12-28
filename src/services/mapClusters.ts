import { CollectionEntry } from '@/types/domain';

const EARTH_M = 6_371_000;
const rad = (d: number) => (d * Math.PI) / 180;

export function metersBetween(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
  const h =
    Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface Cluster {
  /** Stays the same while the members do. */
  id: string;
  latitude: number;
  longitude: number;
  entries: CollectionEntry[];
}

const center = (entries: CollectionEntry[]) => {
  const first = entries[0]!.location!.longitude;
  const n = entries.length;
  // Shortest way around, so a spot on the date line does not end up on the other side of the world.
  const lon = first + entries.reduce((s, e) => s + ((((e.location!.longitude - first) % 360) + 540) % 360) - 180, 0) / n;
  return { latitude: entries.reduce((s, e) => s + e.location!.latitude, 0) / n, longitude: ((lon + 540) % 360) - 180 };
};

/** Groups finds that lie within `meters` of a group's middle. Finds without a place are left out. */
export function clusterFinds(entries: CollectionEntry[], meters: number): Cluster[] {
  const groups: Array<{ latitude: number; longitude: number; entries: CollectionEntry[] }> = [];
  for (const e of entries) {
    if (!e.location) continue;
    let home: (typeof groups)[number] | null = null;
    let nearest = meters;
    for (const g of groups) {
      const d = metersBetween(g, e.location);
      if (d <= nearest) [home, nearest] = [g, d];
    }
    if (home) {
      home.entries.push(e);
      Object.assign(home, center(home.entries));
    } else groups.push({ ...center([e]), entries: [e] });
  }
  return groups.map((g) => ({ ...g, id: g.entries.map((e) => e.id).sort().join('+') })).sort((a, b) => b.entries.length - a.entries.length);
}
