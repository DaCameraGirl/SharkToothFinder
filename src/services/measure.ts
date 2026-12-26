export interface Point {
  x: number;
  y: number;
}

/** Flat objects people carry, with their official diameters. */
export const SCALE_OBJECTS = [
  { key: 'quarter', label: 'US quarter', mm: 24.26 },
  { key: 'penny', label: 'US penny', mm: 19.05 },
  { key: 'dime', label: 'US dime', mm: 17.91 },
  { key: 'nickel', label: 'US nickel', mm: 21.21 },
] as const;

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export interface Measurement {
  mm: number;
  /** Likely error from placing the points and from a slightly tilted camera. */
  plusMinusMm: number;
}

/**
 * Length of the tooth from an object of known size in the same photo. Points
 * share one coordinate system. `touchError` is how far off one tap may be.
 * Returns null when the reference is too short to give a useful answer.
 */
export function measureWithScale(
  reference: [Point, Point],
  referenceMm: number,
  tooth: [Point, Point],
  touchError: number
): Measurement | null {
  const ref = distance(...reference);
  const len = distance(...tooth);
  if (!(referenceMm > 0) || !(ref >= touchError * 6) || !(len > 0)) return null;
  const mm = (len / ref) * referenceMm;
  const tap = touchError * Math.SQRT2;
  const relative = Math.hypot(tap / ref, tap / len, 0.04);
  return { mm: Math.round(mm * 10) / 10, plusMinusMm: Math.max(0.5, Math.round(mm * relative * 10) / 10) };
}
