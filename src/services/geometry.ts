import { Point2D } from '@/types/domain';

/** Points a collector places on a photo. Positions are fractions of the photo's width and height. */
export const LANDMARKS = [
  { key: 'scaleA', label: 'Coin, one edge', group: 'scale', optional: false },
  { key: 'scaleB', label: 'Coin, opposite edge', group: 'scale', optional: false },
  { key: 'scaleC', label: 'Coin, crosswise edge', group: 'scale', optional: true },
  { key: 'scaleD', label: 'Coin, edge across from that', group: 'scale', optional: true },
  { key: 'tip', label: 'Tip', group: 'tooth', optional: false },
  { key: 'crownA', label: 'Crown corner, left', group: 'tooth', optional: false },
  { key: 'crownB', label: 'Crown corner, right', group: 'tooth', optional: false },
  { key: 'rootA', label: 'Root end, left', group: 'tooth', optional: false },
  { key: 'rootB', label: 'Root end, right', group: 'tooth', optional: false },
  { key: 'notch', label: 'Middle of the root notch', group: 'tooth', optional: true },
] as const;
export type LandmarkKey = (typeof LANDMARKS)[number]['key'];
export type Landmarks = Partial<Record<LandmarkKey, Point2D>>;

/** The point a touch takes hold of, or null to place the active one. A point that is still to be placed always comes first. */
export function touchedPoint(points: Landmarks, active: LandmarkKey, touch: Point2D, width: number, height: number, reach = 22): LandmarkKey | null {
  if (!points[active]) return null;
  let best: LandmarkKey | null = null;
  let least = reach;
  for (const { key } of LANDMARKS) {
    const q = points[key];
    const d = q ? Math.hypot((q.x - touch.x) * width, (q.y - touch.y) * height) : Infinity;
    if (d < least) [best, least] = [key, d];
  }
  return best;
}

export type MissingPart = 'tip' | 'root' | 'side';

interface Raw {
  length: number;
  height: number;
  crownHeight: number;
  crownWidth: number;
  rootWidth: number;
  notchDepth: number | null;
  tipAngle: number;
  lean: number;
}

export interface Value {
  value: number;
  /** Likely error from placing the points and from tilt. */
  plusMinus: number;
  /** A part this depends on is missing, so the real size was larger. */
  atLeast: boolean;
}

export interface ToothMeasurement {
  length: Value;
  height: Value;
  crownHeight: Value;
  crownWidth: Value;
  rootWidth: Value;
  notchDepth: Value | null;
  /** Degrees between the two edges at the tip. */
  tipAngle: Value;
  /** 0 when the tip is above the middle of the crown, 50 when it is above a corner. */
  leanPercent: Value;
  /** How much narrower the coin looks one way than the other. Null without the crosswise points. */
  tiltPercent: number | null;
}

type P = [number, number];
const dist = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Distance from a point to the straight line through two others. */
const offLine = (p: P, a: P, b: P) => Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / (dist(a, b) || 1e-9);

function compute(p: Record<string, P>, mm: number): Raw {
  const across = dist(p.scaleA!, p.scaleB!);
  const crosswise = p.scaleC && p.scaleD ? dist(p.scaleC, p.scaleD) : 0;
  // Tilt only ever makes a coin look narrower, so its widest direction is the true one.
  const unit = mm / Math.max(across, crosswise);
  const [tip, a, b, ra, rb] = [p.tip!, p.crownA!, p.crownB!, p.rootA!, p.rootB!];
  const width = dist(a, b);
  const along = ((tip[0] - a[0]) * (b[0] - a[0]) + (tip[1] - a[1]) * (b[1] - a[1])) / (width * width || 1e-9);
  const cos = ((a[0] - tip[0]) * (b[0] - tip[0]) + (a[1] - tip[1]) * (b[1] - tip[1])) / (dist(a, tip) * dist(b, tip) || 1e-9);
  return {
    length: Math.max(dist(tip, ra), dist(tip, rb)) * unit,
    height: offLine(tip, ra, rb) * unit,
    crownHeight: offLine(tip, a, b) * unit,
    crownWidth: width * unit,
    rootWidth: dist(ra, rb) * unit,
    notchDepth: p.notch ? offLine(p.notch, ra, rb) * unit : null,
    tipAngle: (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI,
    lean: Math.abs(along - 0.5) * 100,
  };
}

/** Which missing parts make a value a minimum. */
const DEPENDS: Record<keyof Raw, MissingPart[]> = {
  length: ['tip', 'root'],
  height: ['tip', 'root'],
  crownHeight: ['tip'],
  crownWidth: ['side'],
  rootWidth: ['root', 'side'],
  notchDepth: ['root'],
  tipAngle: [],
  lean: [],
};
/** Tilt that cannot be seen when only one direction of the coin was marked. */
const UNSEEN_TILT = 0.04;
/** Tilt this small cannot be told from an unsteady finger. */
const LEAST_TILT = 0.02;

/**
 * Sizes of a tooth from marked points and an object of known size in the same photo.
 * `pointError` is how far off a point may be, as a fraction of the photo's height.
 * Returns null while points are missing, or when the coin is too small to measure from.
 */
export function measureTooth(
  marks: Landmarks,
  aspect: number,
  scaleMm: number,
  pointError: number,
  missing: readonly MissingPart[] = []
): ToothMeasurement | null {
  if (LANDMARKS.some((l) => !l.optional && !marks[l.key]) || !(scaleMm > 0) || !(aspect > 0)) return null;
  // One unit is the photo's height in both directions, so shapes are not stretched.
  const p: Record<string, P> = {};
  for (const l of LANDMARKS) {
    const m = marks[l.key];
    if (m) p[l.key] = [m.x * aspect, m.y];
  }
  const across = dist(p.scaleA!, p.scaleB!);
  if (across < pointError * 6 || dist(p.crownA!, p.crownB!) < pointError * 2 || dist(p.rootA!, p.rootB!) < pointError * 2) return null;

  const base = compute(p, scaleMm);
  const keys = Object.keys(DEPENDS) as Array<keyof Raw>;
  const spread = Object.fromEntries(keys.map((k) => [k, 0])) as Record<keyof Raw, number>;
  // Moves each point a little and watches every result.
  for (const key of Object.keys(p)) {
    for (const axis of [0, 1] as const) {
      const moved = { ...p, [key]: [...p[key]!] as P };
      moved[key]![axis] += pointError;
      const result = compute(moved, scaleMm);
      for (const k of keys) spread[k] += ((result[k] ?? 0) - (base[k] ?? 0)) ** 2;
    }
  }
  const crosswise = p.scaleC && p.scaleD ? dist(p.scaleC, p.scaleD) : null;
  const tilt = crosswise === null ? null : 1 - Math.min(across, crosswise) / Math.max(across, crosswise);
  const relative = tilt === null ? UNSEEN_TILT : Math.max(LEAST_TILT, tilt);

  const value = (k: keyof Raw, isSize = true): Value => {
    const v = base[k] ?? 0;
    const error = Math.hypot(Math.sqrt(spread[k]), isSize ? v * relative : 0);
    return {
      value: Math.round(v * 10) / 10,
      plusMinus: Math.max(isSize ? 0.5 : 1, Math.round(error * 10) / 10),
      atLeast: DEPENDS[k].some((part) => missing.includes(part)),
    };
  };
  return {
    length: value('length'),
    height: value('height'),
    crownHeight: value('crownHeight'),
    crownWidth: value('crownWidth'),
    rootWidth: value('rootWidth'),
    notchDepth: base.notchDepth === null ? null : value('notchDepth'),
    tipAngle: value('tipAngle', false),
    leanPercent: value('lean', false),
    tiltPercent: tilt === null ? null : Math.round(tilt * 100),
  };
}

/** "about 32.1 mm, give or take 1.4 mm" or "at least 32.1 mm". */
export function describeValue(v: Value, unit = 'mm'): string {
  const joined = unit === 'mm' ? ' mm' : unit;
  return v.atLeast ? `at least ${v.value}${joined}` : `${v.value}${joined}, give or take ${v.plusMinus}${joined}`;
}

/**
 * First guess for the tooth points from its outline, to be corrected by hand. The tip is taken to be
 * the sharpest end. Points are in pixels of the mask. Returns null when the outline is too small.
 */
export function guessLandmarks(mask: Uint8Array, width: number, height: number): Landmarks | null {
  const px: P[] = [];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (mask[y * width + x]) px.push([x + 0.5, y + 0.5]);
  if (px.length < 60) return null;

  let best: { score: number; dir: P; top: number; extent: number } | null = null;
  for (let step = 0; step < 48; step++) {
    const angle = (step * Math.PI) / 24;
    const dir: P = [Math.cos(angle), Math.sin(angle)];
    let [top, bottom] = [-Infinity, Infinity];
    for (const q of px) {
      const d = q[0] * dir[0] + q[1] * dir[1];
      top = Math.max(top, d);
      bottom = Math.min(bottom, d);
    }
    const extent = top - bottom;
    // The outer fifth is small at a point and large at a flat side. All corners of a plain triangle hold the
    // same share, so length and an even shape on both sides of the point decide between them.
    let [cap, capAcross, allAcross] = [0, 0, 0];
    for (const q of px) {
      const across = q[1] * dir[0] - q[0] * dir[1];
      allAcross += across;
      if (q[0] * dir[0] + q[1] * dir[1] <= top - extent * 0.2) continue;
      cap++;
      capAcross += across;
    }
    const uneven = Math.abs(capAcross / cap - allAcross / px.length) / extent;
    const score = (cap / extent ** 2) * (1 + 4 * uneven);
    if (!best || score < best.score) best = { score, dir, top, extent };
  }
  const { dir, top, extent } = best!;
  const side: P = [-dir[1], dir[0]];
  const place = px.map((q) => ({ q, depth: (top - (q[0] * dir[0] + q[1] * dir[1])) / extent, across: q[0] * side[0] + q[1] * side[1] }));
  const pick = (from: number, to: number, value: (p: (typeof place)[number]) => number) =>
    place.filter((p) => p.depth >= from && p.depth <= to).reduce<(typeof place)[number] | null>((a, b) => (a && value(a) >= value(b) ? a : b), null);
  const tip = pick(0, 0.1, (p) => -p.depth);
  const left = pick(0.5, 0.75, (p) => -p.across);
  const right = pick(0.5, 0.75, (p) => p.across);
  if (!tip || !left || !right) return null;
  const middle = (left.across + right.across) / 2;
  const half = Math.max(1, (right.across - left.across) / 2);
  // A root lobe is far down and away from the middle.
  const lobe = (sign: 1 | -1) => pick(0.7, 1, (p) => ((p.across - middle) * sign <= 0 ? -1 : p.depth * 2 + ((p.across - middle) * sign) / half));
  const [rootA, rootB] = [lobe(-1), lobe(1)];
  if (!rootA || !rootB) return null;
  const at = (p: { q: P }): Point2D => ({ x: p.q[0] / width, y: p.q[1] / height });
  const pairs = [at(left), at(right), at(rootA), at(rootB)];
  // "Left" means left in the photo, whichever way the tooth points.
  const flip = pairs[0]!.x > pairs[1]!.x;
  return {
    tip: at(tip),
    crownA: pairs[flip ? 1 : 0],
    crownB: pairs[flip ? 0 : 1],
    rootA: pairs[flip ? 3 : 2],
    rootB: pairs[flip ? 2 : 3],
  };
}
