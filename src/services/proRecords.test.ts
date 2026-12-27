import { describe, expect, it } from 'vitest';
import { insights, months, sizes, trips } from '@/services/analytics';
import { BackupError, BackupReader, headerLine, photoLine, recordLine, versionFor } from '@/services/backupFormat';
import { sharedPlace, toCsv, toJson } from '@/services/exportData';
import { clusterFinds, metersBetween } from '@/services/mapClusters';
import { buildReport, MOST_PHOTOS_IN_PDF, reportPhotos } from '@/services/report';
import { cleanSpecimen, measuredPhoto, nextCatalogNumber, sameCatalogNumber } from '@/services/specimen';
import { CollectionEntry, SpecimenRecord } from '@/types/domain';

const now = '2027-03-01T12:00:00.000Z';
const place = (latitude: number, longitude: number) => ({ latitude, longitude, accuracyMeters: 5, capturedAtIso: now });
const find = (id: string, more: Partial<CollectionEntry> = {}): CollectionEntry => ({
  id, createdAtIso: now, updatedAtIso: now, title: `Find ${id}`, speciesId: null, speciesName: 'Not identified', confidence: 0.5, uncertainty: 0.5,
  exposureState: 'surface', morphometrics: null, notes: '', photoUri: null, location: null, beachZone: null, estimatedLengthMm: null, verifiedByUser: false,
  discoveredOn: '2027-03-01', ...more,
});
const full: SpecimenRecord = {
  catalogNumber: 'STF-0007', category: 'Venice', condition: 'good', completeness: 'nearly', formation: 'Peace River', geologicAge: 'Miocene', geologyNotes: 'Loose',
  photos: [{ id: 'p1', uri: 'photo:x.jpg', caption: 'Back' }],
  identifications: [{ id: 'i1', atIso: now, method: 'assistant', outcome: 'possible', types: ['Lemon shark'], reasons: ['smooth edges'], note: 'hm' }],
  measurements: [{
    id: 'm1', atIso: now, photoId: null, aspect: 2, scaleLabel: 'US quarter', scaleMm: 25, missing: ['tip'], correctedLengthMm: 52,
    points: { scaleA: { x: 0.05, y: 0.2 }, scaleB: { x: 0.15, y: 0.2 }, tip: { x: 0.5, y: 0.2 }, crownA: { x: 0.44, y: 0.44 }, crownB: { x: 0.56, y: 0.44 }, rootA: { x: 0.43, y: 0.6 }, rootB: { x: 0.57, y: 0.6 } },
  }],
};
const EXACT = ['27.07', '-82.45', '27.0712', '-82.4512'];
const secret = find('s', { location: place(27.0712, -82.4512), specimen: { ...full, placeProtected: true } });

describe('protected places', () => {
  it('never leave in any export or report, whatever is chosen', () => {
    for (const choice of ['none', 'rough', 'exact'] as const) {
      const report = buildReport([secret], new Map(), { title: 'R', collector: '', places: choice, includeNotes: true, nowIso: now });
      for (const out of [toCsv([secret], choice), toJson([secret], choice, now), report]) for (const digits of EXACT) expect(out).not.toContain(digits);
    }
    expect(toJson([secret], 'exact', now)).toContain('"placeWithheld": true');
  });

  it('are only given for other finds as far as the collector chose', () => {
    const open = find('o', { location: place(27.0712, -82.4512) });
    expect(sharedPlace(open, 'none')).toBeNull();
    expect(sharedPlace(open, 'rough')).toEqual({ latitude: 27.07, longitude: -82.45, rough: true });
    expect(toCsv([open], 'rough')).not.toContain('27.0712');
    expect(toCsv([open], 'exact')).toContain('27.0712');
  });
});

describe('exports', () => {
  it('cannot run as a formula, and survive commas, quotes and line breaks', () => {
    const nasty = find('n', { title: '=HYPERLINK("http://x","y")', notes: 'a,"b"\nc', tags: ['+1'] });
    const csv = toCsv([nasty], 'none');
    expect(csv).toContain(`"'=HYPERLINK(""http://x"",""y"")"`);
    expect(csv).toContain('"a,""b""\nc"');
    expect(csv).toContain(",'+1,");
    expect(toCsv([find('w', { location: place(27.1, -82.4) })], 'exact')).toContain(',-82.4,'); // a number stays a number
  });

  it('carry measurements, history and the creator, and work for an empty collection', () => {
    const data = JSON.parse(toJson([find('a', { specimen: full })], 'none', now));
    expect(data.finds[0]).toMatchObject({ 'Collection number': 'STF-0007', 'Height mm': 50, Photos: 1 });
    expect(data.finds[0].identificationHistory[0]).toMatchObject({ method: 'Comparison in the app', types: ['Lemon shark'] });
    expect(data.finds[0].measurements[0].values.Height).toBe('at least 50 mm');
    expect(data.madeWith).toContain('Angela Hudson Nelson, Founder & Creator, DaCameraGirl Studios');
    expect(toCsv([], 'none').split('\r\n')).toHaveLength(2);
  });
});

describe('report', () => {
  const options = { title: 'My <teeth>', collector: 'Sam & Co', places: 'none' as const, includeNotes: true, nowIso: now };

  it('shows typed text as text, never as part of the page', () => {
    const html = buildReport([find('x', { title: '<img src=x onerror=alert(1)>', notes: '</section><script>1</script>', tags: ['"><b>'] })], new Map(), options);
    expect(html).not.toMatch(/<script|<img src=x|"><b>/);
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('My &lt;teeth&gt;');
  });

  it('states uncertainty, limits, ownership and the creator', () => {
    const html = buildReport([find('a', { specimen: full, photoUri: 'x' })], new Map([['a/', 'data:image/jpeg;base64,/9j/'], ['a/p1', 'data:image/jpeg;base64,/9k/']]), options);
    for (const said of ['STF-0007', 'Not identified', 'Types to compare: Lemon shark', 'at least 50 mm', 'Length, checked by hand', 'cannot settle the species',
      'belong to the collector', 'Created by Angela Hudson Nelson, Founder &amp; Creator, DaCameraGirl Studios', '<svg', '/9k/', 'Back']) expect(html).toContain(said);
    expect(html).not.toMatch(/\d+ ?% (sure|likely|match)/);
    expect(buildReport([find('a', { notes: 'private', specimen: full })], new Map(), { ...options, includeNotes: false })).not.toMatch('private');
    const noted: SpecimenRecord = { identifications: [{ ...full.identifications![0]!, note: 'from J. Smith' }] };
    expect(buildReport([find('a', { specimen: noted })], new Map(), options)).toContain('from J. Smith');
    expect(buildReport([find('a', { specimen: noted })], new Map(), { ...options, includeNotes: false })).not.toContain('J. Smith');
  });

  it('gives the current length when it was changed after the analysis', () => {
    const report = (mm: number | null) => buildReport([find('a', { specimen: full, estimatedLengthMm: mm, lengthSource: 'entered' })], new Map(), options);
    expect(report(35)).toContain('35 mm, entered by the collector');
    expect(report(52)).not.toContain('entered by the collector');
    expect(report(null)).not.toContain('Not measured');
  });

  it('takes only first photos when there are too many for a phone', () => {
    const many = Array.from({ length: 100 }, (_, i) => find(`f${i}`, { photoUri: 'a', specimen: full }));
    expect(reportPhotos(many.slice(0, 75))).toMatchObject({ firstOnly: false, photos: { length: MOST_PHOTOS_IN_PDF } });
    expect(reportPhotos(many)).toMatchObject({ firstOnly: true, photos: { length: 100 } });
  });

  it('never puts marks on a photo they were not made on', () => {
    const on = (photoId: string | null) => find('a', { photoUri: 'first', specimen: { ...full, measurements: [{ ...full.measurements![0]!, photoId }] } });
    expect(measuredPhoto(on('p1'))).toMatchObject({ uri: 'photo:x.jpg', marks: { photoId: 'p1' } });
    expect(measuredPhoto(on(null))).toMatchObject({ uri: 'first', marks: { photoId: null } });
    expect(measuredPhoto(on('gone'))).toEqual({ uri: 'first', marks: null });
  });
});

describe('records', () => {
  it('survive a backup and restore completely, with their photos', () => {
    const entry = find('a', { specimen: full, photoUri: 'photo:a.jpg' });
    expect(versionFor([entry])).toBe(2);
    expect(versionFor([find('b')])).toBe(1);
    const file = headerLine(1, now, 2) + recordLine(entry, '/9j/AAAA', true) + photoLine({ photoOf: 'a', id: 'p1', data: '/9j/BBBB' });
    const reader = new BackupReader();
    const [back, more] = file.match(/[^]{1,7}/g)!.flatMap((piece) => reader.push(piece));
    expect(reader.finish()).toBe(0);
    expect(more).toEqual({ photoOf: 'a', id: 'p1', data: '/9j/BBBB' });
    expect(back).toMatchObject({ photo: '/9j/AAAA' });
    expect((back as { entry: CollectionEntry }).entry.specimen).toEqual({ ...full, photos: [{ id: 'p1', uri: '', caption: 'Back' }] });
    expect(() => new BackupReader().push(headerLine(1, now, 3))).toThrow(BackupError);
  });

  it('take nothing strange from a backup file', () => {
    expect(cleanSpecimen('x')).toBeNull();
    expect(cleanSpecimen({ condition: 'toString', evil: 1 })).toBeNull();
    const c = cleanSpecimen({
      photos: [{ id: '../../x', caption: 'a' }, { id: 'ok', uri: 'file:///etc/passwd', caption: 5 }], identifications: [{ id: 'i', atIso: 'never', method: 'own' }],
      measurements: [{ ...full.measurements![0], points: { tip: { x: 9, y: 0 }, other: { x: 0, y: 0 } }, missing: ['tip', 'brain'] }],
    })!;
    expect(c.photos).toEqual([{ id: 'ok', uri: '', caption: '' }]);
    expect(c.identifications).toBeUndefined();
    expect(c.measurements![0]).toMatchObject({ points: {}, missing: ['tip'] });
    // Not a JPEG, not a photo of this find, another find, and the same photo twice.
    const wrong = [{ photoOf: 'a', id: 'p1', data: 'PHNjcmlwdD4=' }, { photoOf: 'a', id: 'zz', data: '/9j/' }, { photoOf: '../b', id: 'p1', data: '/9j/' }, { photoOf: 'a', id: 'p1', data: '/9j/' }];
    const lines = headerLine(1, now, 2) + recordLine(find('a', { specimen: full }), null, true) + wrong.map(photoLine).join('');
    expect(new BackupReader().push(lines)).toHaveLength(1);
    expect(new BackupReader().push(headerLine(1, now, 2) + photoLine({ photoOf: 'a', id: 'p1', data: '/9j/' }))).toEqual([]);
  });

  it('never give a collection number twice', () => {
    const all = [find('a', { specimen: { catalogNumber: 'STF-0041' } }), find('b', { specimen: { catalogNumber: 'My own 7' } })];
    expect(nextCatalogNumber([])).toBe('STF-0001');
    expect(nextCatalogNumber(all)).toBe('STF-0042');
    expect(sameCatalogNumber(all, 'b', 'stf-0041 ')?.id).toBe('a');
    expect(sameCatalogNumber(all, 'a', 'STF-0041')).toBeNull();
    expect(sameCatalogNumber(all, 'x', '')).toBeNull();
  });
});

describe('map groups', () => {
  it('measures distance and groups what is close', () => {
    expect(metersBetween(place(27, -82), place(28, -82))).toBeCloseTo(111_195, -2);
    const list = [find('a', { location: place(27.1, -82.4) }), find('b', { location: place(27.1005, -82.4) }), find('c', { location: place(27.3, -82.4) }), find('d')];
    expect(clusterFinds(list, 200).map((c) => c.entries.map((e) => e.id))).toEqual([['a', 'b'], ['c']]);
    expect(clusterFinds(list, 50)).toHaveLength(3);
    expect(clusterFinds(list, 100_000)).toHaveLength(1);
  });

  it('keeps a spot on the date line together', () => {
    const [c] = clusterFinds([find('a', { location: place(-17, 179.9995) }), find('b', { location: place(-17, -179.9995) })], 500);
    expect(c!.entries).toHaveLength(2);
    expect(Math.abs(c!.longitude)).toBeGreaterThan(179.99);
  });
});

describe('insights', () => {
  it('count only what was saved', () => {
    const empty = insights([]);
    expect([empty.total, empty.spots, empty.byMonth, empty.bySize, empty.trips]).toEqual([0, 0, [], [], []]);
    const list = [
      find('a', { estimatedLengthMm: 10, verifiedByUser: true, speciesId: 'negaprion_brevirostris', location: place(27.1, -82.4) }),
      find('b', { estimatedLengthMm: 9.9, speciesId: 'negaprion_brevirostris', speciesName: 'Lemon shark' }), // an old guess, not confirmed
      find('c', { discoveredOn: '2026-12-30', estimatedLengthMm: 120, specimen: { category: 'Best' } }),
    ];
    const r = insights(list);
    expect(r).toMatchObject({ total: 3, identified: 1, measured: 3, withPlace: 1, spots: 1 });
    expect(r.byType).toEqual([{ label: 'Lemon shark', count: 1 }, { label: 'Not identified', count: 2 }]);
    expect(r.byMonth).toEqual([{ label: '2026-12', count: 1 }, { label: '2027-01', count: 0 }, { label: '2027-02', count: 0 }, { label: '2027-03', count: 2 }]);
    expect(sizes(list).filter((s) => s.count)).toEqual([{ label: '0 to 10', count: 1 }, { label: '10 to 20', count: 1 }, { label: '100 or more', count: 1 }]);
    expect(r.byCategory.at(-1)).toEqual({ label: 'No category', count: 2 });
    expect(months([find('x', { discoveredOn: '2001-01-01' }), find('y')])).toHaveLength(24);
  });

  it('split a day into trips by distance, and do not guess when it is unclear', () => {
    const near = find('a', { location: place(27.1, -82.4) });
    const far = find('b', { location: place(28.1, -82.4) });
    const loose = find('c', { estimatedLengthMm: 30 });
    expect(trips([near, loose]).map((t) => [t.finds, t.hasPlace, t.longestMm])).toEqual([[2, true, 30]]);
    expect(trips([near, far, loose]).map((t) => [t.finds, t.hasPlace])).toEqual([[1, true], [1, true], [1, false]]);
    expect(trips([near, find('d', { discoveredOn: '2027-02-01' })]).map((t) => t.day)).toEqual(['2027-03-01', '2027-02-01']);
  });
});
