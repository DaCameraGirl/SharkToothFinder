import { TOOTH_TYPES } from '@/data/toothTypes';
import { describeValue, LandmarkKey, LANDMARKS, measureTooth, MissingPart, ToothMeasurement } from '@/services/geometry';
import { BeachZone, CollectionEntry, Completeness, Condition, IdentificationRecord, MeasurementRecord, SpecimenPhoto, SpecimenRecord } from '@/types/domain';

export const ZONE_LABELS: Record<BeachZone, string> = {
  swash_line: 'Water line',
  shell_hash: 'Shell bed',
  high_tide_wrack: 'High tide line',
  dune_scarp: 'Dune edge',
  creek_gravel: 'Creek gravel',
};
export const CONDITION_LABELS: Record<Condition, string> = { excellent: 'Excellent', good: 'Good', worn: 'Worn', damaged: 'Damaged' };
export const COMPLETENESS_LABELS: Record<Completeness, string> = {
  complete: 'Complete',
  nearly: 'Small chips',
  partial: 'Part missing',
  fragment: 'Fragment',
};
export const METHOD_LABELS: Record<IdentificationRecord['method'], string> = {
  assistant: 'Comparison in the app',
  own: 'Own opinion',
  expert: 'Expert opinion',
};
export const MISSING_LABELS: Record<MissingPart, string> = { tip: 'Tip', root: 'Root', side: 'A side' };

/** How far off a placed point may be, as a fraction of the photo's height. */
export const POINT_ERROR = 0.006;

export const NO_CATEGORY = 'No category';
export const NOT_IDENTIFIED = 'Not identified';

/** The name a find is sorted under. Guesses from older versions do not count as an identification. */
export const typeName = (e: CollectionEntry): string =>
  e.verifiedByUser && e.speciesId ? (TOOTH_TYPES.find((t) => t.id === e.speciesId)?.name ?? e.speciesName) : NOT_IDENTIFIED;
export const categoryName = (e: CollectionEntry): string => e.specimen?.category || NO_CATEGORY;

const distinct = (values: string[]) => [...new Set(values)].sort((a, b) => a.localeCompare(b));
export const categoriesOf = (entries: CollectionEntry[]) => distinct(entries.flatMap((e) => (e.specimen?.category ? [e.specimen.category] : [])));
export const tagsOf = (entries: CollectionEntry[]) => distinct(entries.flatMap((e) => e.tags ?? []));

/** Every stored photo of a find, the first one first. */
export function photosOf(e: CollectionEntry): SpecimenPhoto[] {
  return [...(e.photoUri ? [{ id: '', uri: e.photoUri, caption: '' }] : []), ...(e.specimen?.photos ?? [])];
}

/** Continues the numbers already in use, so one is never given twice. */
export function nextCatalogNumber(entries: CollectionEntry[]): string {
  const used = entries.map((e) => Number(/^STF-(\d{1,9})$/.exec(e.specimen?.catalogNumber ?? '')?.[1] ?? 0));
  return `STF-${String(Math.max(0, ...used) + 1).padStart(4, '0')}`;
}

export const sameCatalogNumber = (entries: CollectionEntry[], id: string, number: string) =>
  entries.find((e) => e.id !== id && number.trim() !== '' && e.specimen?.catalogNumber?.toLowerCase() === number.trim().toLowerCase()) ?? null;

export function computeRecord(r: MeasurementRecord): ToothMeasurement | null {
  return measureTooth(r.points as Partial<Record<LandmarkKey, { x: number; y: number }>>, r.aspect, r.scaleMm, POINT_ERROR, r.missing as MissingPart[]);
}

/** Label and value for each size, for screens, reports and exports alike. */
export function measurementLines(r: MeasurementRecord): Array<{ label: string; text: string; mm: number | null }> {
  const m = computeRecord(r);
  if (!m) return [];
  const mm = (label: string, v: ToothMeasurement['length']) => ({ label, text: describeValue(v), mm: v.value });
  return [
    ...(r.correctedLengthMm === null ? [] : [{ label: 'Length, checked by hand', text: `${r.correctedLengthMm} mm`, mm: r.correctedLengthMm }]),
    mm('Length, tip to farther root end', m.length),
    mm('Height', m.height),
    mm('Crown height', m.crownHeight),
    mm('Crown width', m.crownWidth),
    mm('Root width', m.rootWidth),
    ...(m.notchDepth ? [mm('Root notch depth', m.notchDepth)] : []),
    { label: 'Angle at the tip', text: describeValue(m.tipAngle, '°'), mm: null },
    { label: 'Lean of the tip', text: leanText(m.leanPercent.value), mm: null },
  ];
}

export const leanText = (percent: number) => (percent <= 12 ? 'about even on both sides' : percent < 25 ? 'leans slightly' : 'leans clearly to one side');

export const latestMeasurement = (e: CollectionEntry): MeasurementRecord | null => e.specimen?.measurements?.at(-1) ?? null;

/** The photo to show for a find, and its measurement only if it was made on that photo. */
export function measuredPhoto(e: CollectionEntry): { uri: string | null; marks: MeasurementRecord | null } {
  const m = latestMeasurement(e);
  const photo = m && photosOf(e).find((p) => p.id === (m.photoId ?? ''));
  return { uri: photo ? photo.uri : (photosOf(e)[0]?.uri ?? null), marks: photo ? m : null };
}

/** The parts of a record that say how far to trust it. */
export function measurementCautions(r: MeasurementRecord): string[] {
  const m = computeRecord(r);
  if (!m) return ['The points do not give a usable measurement.'];
  const tilt = m.tiltPercent;
  return [
    ...(tilt === null ? ['Only one direction of the coin was marked, so a tilted phone would go unnoticed.'] : []),
    ...(tilt !== null && tilt >= 6 ? [`The coin looks ${tilt} percent narrower one way, so the phone was tilted. Take the photo again from straight above for a better result.`] : []),
    ...(r.missing.length ? ['A part is missing, so sizes marked "at least" were larger when the tooth was whole.'] : []),
  ];
}

const line = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const list = (v: unknown): Array<Record<string, unknown>> => (Array.isArray(v) ? v.filter((x) => typeof x === 'object' && x !== null).slice(0, 200) : []);
const strings = (v: unknown, max: number) => (Array.isArray(v) ? v.filter((t): t is string => typeof t === 'string').map((t) => t.slice(0, max)).slice(0, 20) : []);
const isId = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(v);
const isDate = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));
const has = <T extends string>(labels: Record<T, string>, v: unknown): v is T => typeof v === 'string' && Object.hasOwn(labels, v);

/** Rebuilds a record from known fields only. A backup file is not trusted. Photos come back without a place to read them from. */
export function cleanSpecimen(raw: unknown): SpecimenRecord | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const photos = list(r.photos).flatMap((p) => (isId(p.id) ? [{ id: p.id, uri: '', caption: line(p.caption, 200) }] : []));
  const identifications = list(r.identifications).flatMap((i): IdentificationRecord[] =>
    isId(i.id) && isDate(i.atIso) && has(METHOD_LABELS, i.method)
      ? [{
          id: i.id, atIso: i.atIso, method: i.method,
          outcome: i.outcome === 'possible' || i.outcome === 'not_a_tooth' ? i.outcome : 'inconclusive',
          types: strings(i.types, 200), reasons: strings(i.reasons, 300), note: line(i.note, 2000),
        }]
      : []
  );
  const measurements = list(r.measurements).flatMap((m): MeasurementRecord[] => {
    const given = (typeof m.points === 'object' && m.points !== null ? m.points : {}) as Record<string, { x?: unknown; y?: unknown }>;
    const points = Object.fromEntries(
      LANDMARKS.flatMap((l) => {
        const p = given[l.key];
        const inside = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v <= 1;
        return p && inside(p.x) && inside(p.y) ? [[l.key, { x: p.x, y: p.y }]] : [];
      })
    );
    const usable = isId(m.id) && isDate(m.atIso) && typeof m.aspect === 'number' && m.aspect > 0.05 && m.aspect < 20;
    if (!usable || typeof m.scaleMm !== 'number' || !(m.scaleMm > 0 && m.scaleMm <= 1000)) return [];
    const corrected = m.correctedLengthMm;
    return [{
      id: m.id as string, atIso: m.atIso as string, photoId: isId(m.photoId) ? m.photoId : null, aspect: m.aspect as number,
      scaleLabel: line(m.scaleLabel, 80), scaleMm: m.scaleMm, points, missing: strings(m.missing, 10).filter((k) => has(MISSING_LABELS, k)),
      correctedLengthMm: typeof corrected === 'number' && corrected > 0 && corrected <= 1000 ? corrected : null,
    }];
  });
  const text = (key: string, max: number) => (line(r[key], max) ? { [key]: line(r[key], max) } : {});
  const clean: SpecimenRecord = {
    ...text('catalogNumber', 60), ...text('category', 60), ...text('formation', 200), ...text('geologicAge', 200), ...text('geologyNotes', 10000),
    ...(has(CONDITION_LABELS, r.condition) ? { condition: r.condition } : {}),
    ...(has(COMPLETENESS_LABELS, r.completeness) ? { completeness: r.completeness } : {}),
    ...(photos.length ? { photos } : {}),
    ...(identifications.length ? { identifications } : {}),
    ...(measurements.length ? { measurements } : {}),
    ...(r.placeProtected === true ? { placeProtected: true } : {}),
  };
  return Object.keys(clean).length ? clean : null;
}
