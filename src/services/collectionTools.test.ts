import { describe, expect, it } from 'vitest';
import { BackupError, BackupReader, headerLine, recordLine } from '@/services/backupFormat';
import { collectionStats, DEFAULT_QUERY, isValidDay, parseTags, queryCollection } from '@/services/collectionQuery';
import { measureWithScale } from '@/services/measure';
import { CollectionEntry } from '@/types/domain';

const entry = (id: string, more: Partial<CollectionEntry> = {}): CollectionEntry => ({
  id,
  createdAtIso: '2026-12-04T15:00:00.000Z',
  updatedAtIso: '2026-12-04T15:00:00.000Z',
  title: `Find ${id}`,
  speciesId: null,
  speciesName: 'Not identified',
  confidence: 0.7,
  uncertainty: 0.3,
  exposureState: 'surface',
  morphometrics: null,
  notes: '',
  photoUri: `photo:${id}.jpg`,
  location: { latitude: 30.1, longitude: -81.3, accuracyMeters: 5, capturedAtIso: '2026-12-04T15:00:00.000Z' },
  beachZone: null,
  estimatedLengthMm: null,
  verifiedByUser: false,
  ...more,
});

describe('collection search and statistics', () => {
  const all = [
    entry('a', { discoveredOn: '2026-11-01', notes: 'near the pier', estimatedLengthMm: 12 }),
    entry('b', { discoveredOn: '2026-12-01', tags: ['Pier'], favorite: true, estimatedLengthMm: 31 }),
    entry('c', { discoveredOn: '2026-12-02', verifiedByUser: true }),
  ];

  it('searches every text field and filters by day and favorite', () => {
    expect(queryCollection(all, { ...DEFAULT_QUERY, text: 'PIER' }).map((e) => e.id)).toEqual(['b', 'a']);
    expect(queryCollection(all, { ...DEFAULT_QUERY, text: 'pier near' }).map((e) => e.id)).toEqual(['a']);
    expect(queryCollection(all, { ...DEFAULT_QUERY, favoritesOnly: true }).map((e) => e.id)).toEqual(['b']);
    expect(queryCollection(all, { ...DEFAULT_QUERY, from: '2026-12-01', to: '2026-12-01' }).map((e) => e.id)).toEqual(['b']);
  });

  it('sorts, with unmeasured finds last by length', () => {
    expect(queryCollection(all, { ...DEFAULT_QUERY, sort: 'longest' }).map((e) => e.id)).toEqual(['b', 'a', 'c']);
    expect(queryCollection(all, { ...DEFAULT_QUERY, sort: 'oldest' }).map((e) => e.id)).toEqual(['a', 'b', 'c']);
  });

  it('counts without inventing a length', () => {
    expect(collectionStats(all)).toEqual({ total: 3, confirmed: 1, days: 3, longestMm: 31 });
    expect(collectionStats([]).longestMm).toBeNull();
  });

  it('accepts only real past days and unique tags', () => {
    expect(isValidDay('2026-02-30', '2026-12-26')).toBe(false);
    expect(isValidDay('2026-12-27', '2026-12-26')).toBe(false);
    expect(isValidDay('2026-12-26', '2026-12-26')).toBe(true);
    expect(parseTags(' pier, Pier,, black ')).toEqual(['pier', 'black']);
  });
});

describe('measureWithScale', () => {
  it('scales from a coin and states its error', () => {
    const m = measureWithScale([{ x: 0, y: 0 }, { x: 200, y: 0 }], 20, [{ x: 0, y: 50 }, { x: 0, y: 350 }], 3)!;
    expect(m.mm).toBe(30);
    expect(m.plusMinusMm).toBeGreaterThan(1);
    expect(m.plusMinusMm).toBeLessThan(3);
  });

  it('refuses a reference that is too small to trust', () => {
    expect(measureWithScale([{ x: 0, y: 0 }, { x: 10, y: 0 }], 20, [{ x: 0, y: 0 }, { x: 0, y: 90 }], 3)).toBeNull();
  });
});

describe('backup', () => {
  const read = (text: string, size: number) => {
    const reader = new BackupReader();
    const out = [];
    for (let i = 0; i < text.length; i += size) out.push(...reader.push(text.slice(i, i + size)));
    return { out, missing: reader.finish(), skipped: reader.skipped };
  };

  it('restores everything from pieces of any size, in plain ASCII', () => {
    const a = entry('a', { notes: 'Größe 3 🦈\nsecond line', tags: ['été'], favorite: true, beachZone: 'dune_scarp' });
    const file = headerLine(2, '2026-12-26T00:00:00Z') + recordLine(a, '/9j/AAAA', true) + recordLine(entry('b'), null, true);
    expect(/^[\x00-\x7e]*$/.test(file)).toBe(true);
    for (const size of [1, 7, 10000]) {
      const { out, missing } = read(file, size);
      expect(missing).toBe(0);
      expect(out[0]).toEqual({ entry: { ...a, photoUri: null }, photo: '/9j/AAAA' });
    }
  });

  it('leaves locations out unless asked', () => {
    const file = headerLine(1, 'now') + recordLine(entry('a'), null, false);
    expect(file).not.toContain('30.1');
    expect(read(file, 50).out[0]).toMatchObject({ entry: { location: null } });
  });

  it('rejects ids that could escape the photo folder and photos that are not JPEG', () => {
    const file =
      headerLine(3, 'now') +
      recordLine(entry('../../evil'), null, true) +
      recordLine(entry('ok'), 'PHNjcmlwdD4=', true) +
      '{"broken\n';
    const { out, skipped } = read(file, 64);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ entry: { id: 'ok' }, photo: null });
    expect(skipped).toBe(2);
  });

  it('reports a cut-off file and refuses other files', () => {
    expect(read(headerLine(3, 'now') + recordLine(entry('a'), null, true), 99).missing).toBe(2);
    expect(() => read('hello', 99)).toThrow(BackupError);
    expect(() => read('x'.repeat(5000), 500)).toThrow(BackupError);
  });
});
