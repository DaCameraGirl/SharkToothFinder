import { cleanSpecimen } from '@/services/specimen';
import { CollectionEntry } from '@/types/domain';

/**
 * A backup is a text file with one JSON object per line: a header, then one
 * find per line with its photo. Phones can write and read it one photo at a
 * time. Only ASCII is used, so a chunk of bytes never splits a character.
 */
const FORMAT = 'shark-tooth-finder-backup';
/** Version 2 adds specimen records and more photos per find. Version 1.0 of the app reads only version 1. */
const VERSIONS = [1, 2];

export interface ExtraPhoto {
  id: string;
  data: string;
}

export interface BackupRecord {
  entry: CollectionEntry;
  /** JPEG as base64, or null when the find has no photo. */
  photo: string | null;
  /** The other photos of the find, if it has any. */
  extra?: ExtraPhoto[];
}

export class BackupError extends Error {}

function asciiJson(value: unknown): string {
  return `${JSON.stringify(value).replace(
    /[\u007f-\uffff]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`
  )}\n`;
}

/** The older format is used whenever nothing would be lost, so the older app can read the file. */
export const versionFor = (entries: CollectionEntry[]) => (entries.some((e) => e.specimen) ? 2 : 1);

export function headerLine(count: number, nowIso: string, version = 1): string {
  return asciiJson({ format: FORMAT, version, count, createdAtIso: nowIso });
}

export function recordLine(entry: CollectionEntry, photo: string | null, includeLocation: boolean, extra: ExtraPhoto[] = []): string {
  const { specimen } = entry;
  return asciiJson({
    entry: {
      ...entry,
      photoUri: null,
      location: includeLocation ? entry.location : null,
      ...(specimen?.photos ? { specimen: { ...specimen, photos: specimen.photos.map((p) => ({ ...p, uri: '' })) } } : {}),
    },
    photo,
    ...(extra.length ? { extra } : {}),
  });
}

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const number = (v: unknown, low: number, high: number) =>
  typeof v === 'number' && Number.isFinite(v) && v >= low && v <= high ? v : null;
const isDate = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));
const ZONES = ['swash_line', 'shell_hash', 'high_tide_wrack', 'dune_scarp', 'creek_gravel'];

const isJpeg = (v: unknown): v is string => typeof v === 'string' && /^\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(v);

/** Rebuilds a find from known fields only. A backup file is not trusted. */
function cleanEntry(raw: unknown): CollectionEntry | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  // The id becomes a file name, so nothing that could be a path is accepted.
  if (typeof r.id !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(r.id) || !isDate(r.createdAtIso)) return null;
  const l = (r.location ?? {}) as Record<string, unknown>;
  const latitude = number(l.latitude, -90, 90);
  const longitude = number(l.longitude, -180, 180);
  const m = r.morphometrics;
  const specimen = cleanSpecimen(r.specimen);
  return {
    id: r.id,
    createdAtIso: r.createdAtIso,
    updatedAtIso: isDate(r.updatedAtIso) ? r.updatedAtIso : r.createdAtIso,
    title: text(r.title, 200) || 'Restored find',
    speciesId: typeof r.speciesId === 'string' ? text(r.speciesId, 80) : null,
    speciesName: text(r.speciesName, 200) || 'Not identified',
    confidence: number(r.confidence, 0, 1) ?? 0,
    uncertainty: number(r.uncertainty, 0, 1) ?? 1,
    exposureState: r.exposureState === 'partial_sand' ? 'partial_sand' : 'surface',
    morphometrics:
      typeof m === 'object' && m !== null && Object.values(m).every((v) => typeof v === 'number')
        ? (m as CollectionEntry['morphometrics'])
        : null,
    notes: text(r.notes, 10000),
    photoUri: null,
    location:
      latitude !== null && longitude !== null
        ? {
            latitude,
            longitude,
            accuracyMeters: number(l.accuracyMeters, 0, 1e7),
            capturedAtIso: isDate(l.capturedAtIso) ? l.capturedAtIso : r.createdAtIso,
          }
        : null,
    beachZone: ZONES.includes(r.beachZone as string) ? (r.beachZone as CollectionEntry['beachZone']) : null,
    estimatedLengthMm: number(r.estimatedLengthMm, 0.1, 1000),
    verifiedByUser: r.verifiedByUser === true,
    ...(typeof r.discoveredOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.discoveredOn)
      ? { discoveredOn: r.discoveredOn }
      : {}),
    ...(r.lengthSource === 'photo_scale' || r.lengthSource === 'entered' ? { lengthSource: r.lengthSource } : {}),
    ...(Array.isArray(r.tags)
      ? { tags: r.tags.filter((t): t is string => typeof t === 'string').map((t) => t.slice(0, 40)).slice(0, 20) }
      : {}),
    ...(r.favorite === true ? { favorite: true } : {}),
    ...(specimen ? { specimen } : {}),
  };
}

/** Reads a backup from pieces of any size. */
export class BackupReader {
  private rest = '';
  private expected: number | null = null;
  private seen = 0;
  skipped = 0;

  push(chunk: string): BackupRecord[] {
    const lines = (this.rest + chunk).split('\n');
    this.rest = lines.pop() ?? '';
    if (this.expected === null && lines.length === 0 && this.rest.length > 1000) this.header('');
    return lines.flatMap((line) => this.line(line));
  }

  /** Call after the last piece. Returns how many finds the file should have had but did not. */
  finish(): number {
    if (this.expected === null) this.header(this.rest);
    return Math.max(0, this.expected! - this.seen);
  }

  private header(line: string): void {
    let h: { format?: unknown; version?: unknown; count?: unknown };
    try {
      h = Object(JSON.parse(line)) as typeof h;
    } catch {
      h = {}; // Reported below.
    }
    if (h.format !== FORMAT) throw new BackupError('This is not a Shark Tooth Finder backup.');
    if (!VERSIONS.includes(h.version as number)) throw new BackupError('This backup needs a newer version of the app.');
    this.expected = typeof h.count === 'number' ? h.count : 0;
  }

  private line(line: string): BackupRecord[] {
    if (!line.trim()) return [];
    if (this.expected === null) {
      this.header(line);
      return [];
    }
    this.seen++;
    try {
      const raw = JSON.parse(line) as { entry?: unknown; photo?: unknown; extra?: unknown };
      const entry = cleanEntry(raw.entry);
      if (entry) {
        const known = new Set(entry.specimen?.photos?.map((p) => p.id));
        const extra = (Array.isArray(raw.extra) ? raw.extra : []).filter(
          (p): p is ExtraPhoto => known.has((p as ExtraPhoto | null)?.id ?? '') && isJpeg((p as ExtraPhoto).data)
        );
        return [{ entry, photo: isJpeg(raw.photo) ? raw.photo : null, ...(extra.length ? { extra } : {}) }];
      }
    } catch {
      // Counted below. One damaged find must not block the others.
    }
    this.skipped++;
    return [];
  }
}
