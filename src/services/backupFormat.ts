import { cleanSpecimen } from '@/services/specimen';
import { CollectionEntry } from '@/types/domain';

/**
 * A backup is a text file with one JSON object per line: a header, then one
 * find per line with its photo, and after it one line for each further photo.
 * Phones can write and read it one photo at a time. Only ASCII is used, so a chunk of bytes never splits a character.
 */
const FORMAT = 'shark-tooth-finder-backup';
/** Version 2 adds specimen records and more photos per find. Version 1.0 of the app reads only version 1. */
const VERSIONS = [1, 2];

/** A further photo of the find that came just before it. */
export interface ExtraPhoto {
  photoOf: string;
  id: string;
  data: string;
}

export interface BackupRecord {
  entry: CollectionEntry;
  /** JPEG as base64, or null when the find has no photo. */
  photo: string | null;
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

export function recordLine(entry: CollectionEntry, photo: string | null, includeLocation: boolean): string {
  const { specimen } = entry;
  return asciiJson({
    entry: {
      ...entry,
      photoUri: null,
      location: includeLocation ? entry.location : null,
      ...(specimen?.photos ? { specimen: { ...specimen, photos: specimen.photos.map((p) => ({ ...p, uri: '' })) } } : {}),
    },
    photo,
  });
}

export const photoLine = (photo: ExtraPhoto): string => asciiJson(photo);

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
  /** Pieces of a line that is not complete yet. Joined once, because a photo comes in many pieces. */
  private rest: string[] = [];
  /** Photos the last find still expects. */
  private open: { entry: string; photos: Set<string> } | null = null;
  private expected: number | null = null;
  private seen = 0;
  skipped = 0;

  push(chunk: string): Array<BackupRecord | ExtraPhoto> {
    const lines = chunk.split('\n');
    const last = lines.pop()!;
    if (lines.length) {
      lines[0] = this.rest.join('') + lines[0]!;
      this.rest = [];
    }
    this.rest.push(last);
    if (this.expected === null && lines.length === 0 && this.rest.join('').length > 1000) this.header('');
    return lines.flatMap((line) => this.line(line));
  }

  /** Call after the last piece. Returns how many finds the file should have had but did not. */
  finish(): number {
    if (this.expected === null) this.header(this.rest.join(''));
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

  private line(line: string): Array<BackupRecord | ExtraPhoto> {
    if (!line.trim()) return [];
    if (this.expected === null) {
      this.header(line);
      return [];
    }
    let raw: { entry?: unknown; photo?: unknown; photoOf?: unknown; id?: unknown; data?: unknown } = {};
    try {
      raw = Object(JSON.parse(line)) as typeof raw;
    } catch {
      // Counted below. One damaged line must not block the others.
    }
    if (raw.photoOf !== undefined) {
      const { photoOf, id, data } = raw;
      const wanted = this.open?.entry === photoOf && typeof id === 'string' && this.open!.photos.delete(id);
      return wanted && isJpeg(data) ? [{ photoOf: photoOf as string, id: id as string, data }] : [];
    }
    this.seen++;
    this.open = null;
    try {
      const entry = cleanEntry(raw.entry);
      if (entry) {
        this.open = { entry: entry.id, photos: new Set(entry.specimen?.photos?.map((p) => p.id)) };
        return [{ entry, photo: isJpeg(raw.photo) ? raw.photo : null }];
      }
    } catch {
      // Counted below.
    }
    this.skipped++;
    return [];
  }
}
