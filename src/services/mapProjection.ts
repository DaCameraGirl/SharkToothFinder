export interface MapPoint {
  id: string;
  latitude: number;
  longitude: number;
}

export interface PlacedPoint {
  id: string;
  x: number;
  y: number;
}

export interface MapLayout {
  points: PlacedPoint[];
  /** A round distance and its length on screen. */
  scale: { meters: number; length: number };
}

const METERS_PER_DEGREE = 111_320;

/** Places points with true proportions, north up. Nearby finds never zoom in past `minMeters`. */
export function layoutMap(points: MapPoint[], width: number, height: number, minMeters = 60): MapLayout | null {
  const first = points[0];
  if (!first) return null;
  const midLat = points.reduce((s, p) => s + p.latitude, 0) / points.length;
  const eastPerDegree = METERS_PER_DEGREE * Math.max(0.01, Math.cos((midLat * Math.PI) / 180));
  const local = points.map((p) => {
    // Shortest way around, so finds on both sides of the date line stay together.
    const dLon = ((p.longitude - first.longitude + 540) % 360) - 180;
    return { id: p.id, east: dLon * eastPerDegree, north: p.latitude * METERS_PER_DEGREE };
  });
  const range = (values: number[]) => [Math.min(...values), Math.max(...values)] as const;
  const [west, east] = range(local.map((p) => p.east));
  const [south, north] = range(local.map((p) => p.north));
  const margin = 28;
  const perMeter = Math.min(
    (width - margin * 2) / Math.max(minMeters, east - west),
    (height - margin * 2) / Math.max(minMeters, north - south)
  );
  const target = (width * 0.3) / perMeter;
  const power = 10 ** Math.floor(Math.log10(target));
  const meters = [5, 2, 1].map((m) => m * power).find((m) => m <= target) ?? power;
  return {
    points: local.map((p) => ({
      id: p.id,
      x: width / 2 + (p.east - (west + east) / 2) * perMeter,
      y: height / 2 - (p.north - (south + north) / 2) * perMeter,
    })),
    scale: { meters, length: meters * perMeter },
  };
}

/** Rounded to about 1 km, so a glance or a screenshot does not give a spot away. */
export function roughPlace(latitude: number, longitude: number): string {
  return `near ${latitude.toFixed(2)}, ${longitude.toFixed(2)}`;
}
