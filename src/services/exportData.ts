import { findDay } from '@/services/collectionQuery';
import { categoryName, COMPLETENESS_LABELS, CONDITION_LABELS, latestMeasurement, measurementCautions, measurementLines, METHOD_LABELS, NO_CATEGORY, typeName, ZONE_LABELS } from '@/services/specimen';
import { CollectionEntry } from '@/types/domain';

export type PlaceChoice = 'none' | 'rough' | 'exact';

export const CREATOR = 'Created by Angela Hudson Nelson, Founder & Creator, DaCameraGirl Studios';

/** The place as it may be shared. A protected place is never shared, whatever was chosen. */
export function sharedPlace(e: CollectionEntry, choice: PlaceChoice): { latitude: number; longitude: number; rough: boolean } | null {
  if (!e.location || choice === 'none' || e.specimen?.placeProtected) return null;
  const { latitude, longitude } = e.location;
  // Two decimals is about 1 km.
  return choice === 'exact' ? { latitude, longitude, rough: false } : { latitude: Number(latitude.toFixed(2)), longitude: Number(longitude.toFixed(2)), rough: true };
}

const lengthSource = (e: CollectionEntry) =>
  e.estimatedLengthMm === null ? '' : e.lengthSource === 'photo_scale' ? 'Estimated from a coin in the photo' : 'Entered by the collector';

/** One flat row per find. The same rows feed the table file and its tests. */
export function rowOf(e: CollectionEntry, choice: PlaceChoice): Record<string, string | number> {
  const s = e.specimen ?? {};
  const place = sharedPlace(e, choice);
  const m = latestMeasurement(e);
  const lines = m ? measurementLines(m) : [];
  const mm = (label: string) => lines.find((l) => l.label === label)?.mm ?? '';
  return {
    'Collection number': s.catalogNumber ?? '',
    Name: e.title,
    'Date found': findDay(e),
    Identification: typeName(e),
    'Identification basis': e.verifiedByUser ? 'Confirmed by the collector' : 'Not confirmed',
    'Length mm': e.estimatedLengthMm ?? '',
    'Length source': lengthSource(e),
    'Height mm': mm('Height'),
    'Crown height mm': mm('Crown height'),
    'Crown width mm': mm('Crown width'),
    'Root width mm': mm('Root width'),
    Category: categoryName(e) === NO_CATEGORY ? '' : categoryName(e),
    Condition: s.condition ? CONDITION_LABELS[s.condition] : '',
    Completeness: s.completeness ? COMPLETENESS_LABELS[s.completeness] : '',
    Formation: s.formation ?? '',
    'Geologic age': s.geologicAge ?? '',
    'Geology notes': s.geologyNotes ?? '',
    'Beach zone': e.beachZone ? ZONE_LABELS[e.beachZone] : '',
    Tags: (e.tags ?? []).join(', '),
    Notes: e.notes,
    Latitude: place?.latitude ?? '',
    Longitude: place?.longitude ?? '',
    'Place accuracy': place ? (place.rough ? 'Rounded to about 1 km' : 'As recorded') : '',
    Photos: (e.photoUri ? 1 : 0) + (s.photos?.length ?? 0),
  };
}

/** Spreadsheets run text that starts like a formula, so such text gets a leading apostrophe. */
function cell(v: string | number): string {
  const text = typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(entries: CollectionEntry[], choice: PlaceChoice): string {
  const rows = entries.map((e) => rowOf(e, choice));
  const head = Object.keys(rows[0] ?? rowOf(EMPTY, 'none'));
  // The mark at the start tells Excel that the text is UTF-8.
  return `\ufeff${[head, ...rows.map((r) => Object.values(r))].map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
}
const EMPTY: CollectionEntry = {
  id: '', createdAtIso: '', updatedAtIso: '', title: '', speciesId: null, speciesName: '', confidence: 0, uncertainty: 1, exposureState: 'surface',
  morphometrics: null, notes: '', photoUri: null, location: null, beachZone: null, estimatedLengthMm: null, verifiedByUser: false,
};

/** Everything a collector recorded, for other programs. Photos are in backups, not here. */
export function toJson(entries: CollectionEntry[], choice: PlaceChoice, nowIso: string): string {
  return `${JSON.stringify(
    {
      format: 'shark-tooth-finder-collection',
      version: 1,
      createdAtIso: nowIso,
      madeWith: `Shark Tooth Finder. ${CREATOR}`,
      ownership: 'These records belong to the collector.',
      places: { none: 'Left out', rough: 'Rounded to about 1 km', exact: 'As recorded' }[choice],
      finds: entries.map((e) => ({
        id: e.id,
        ...rowOf(e, choice),
        placeWithheld: Boolean(e.location && !sharedPlace(e, choice)),
        photoCaptions: e.specimen?.photos?.map((p) => p.caption) ?? [],
        identificationHistory: (e.specimen?.identifications ?? []).map((i) => ({
          at: i.atIso, method: METHOD_LABELS[i.method], outcome: i.outcome, types: i.types, reasons: i.reasons, note: i.note,
        })),
        measurements: (e.specimen?.measurements ?? []).map((m) => ({
          at: m.atIso, scale: m.scaleLabel, scaleMm: m.scaleMm, missing: m.missing, points: m.points,
          values: Object.fromEntries(measurementLines(m).map((l) => [l.label, l.text])), cautions: measurementCautions(m),
        })),
      })),
    },
    null,
    2
  )}\n`;
}
