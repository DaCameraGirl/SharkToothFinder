import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { billingMode } from '@/data/billing';
import { TOOTH_NAMES } from '@/data/toothNames';
import { TOOTH_TYPES } from '@/data/toothTypes';
import { allows, Feature, Tier } from '@/services/entitlement';
import { refusal, toolsUsed } from '@/services/saveRules';
import { CollectionEntry } from '@/types/domain';

const now = '2026-12-01T12:00:00.000Z';
const find: CollectionEntry = {
  id: 'a', createdAtIso: now, updatedAtIso: now, title: 'Tooth', speciesId: null, speciesName: '', confidence: 0, uncertainty: 1, exposureState: 'surface',
  morphometrics: null, notes: '', photoUri: null, beachZone: null, estimatedLengthMm: 20, lengthSource: 'photo_scale', verifiedByUser: false, location: null,
  specimen: { catalogNumber: 'STF-0001', formation: 'Peace River' },
};
const as = (tier: Tier) => (f: Feature) => allows(tier, f);

describe('which builds are open', () => {
  it('locks every build that does not ask for a test mode by its exact name', () => {
    for (const asked of [undefined, '', 'preview', 'Private', 'private ', 'TEST', 'true', 'production', 'live', 'open']) expect(billingMode(asked)).toBe('closed');
    expect(billingMode('test')).toBe('test');
    expect(billingMode('private')).toBe('private');
  });

  it('leaves the paid tools out of a closed build, by the same rule as the app', () => {
    const { buildMode, moduleFor, WEB_FOLDERS } = createRequire(import.meta.url)('../../scripts/build-mode.js');
    for (const asked of [undefined, '', 'preview', 'Private', 'TEST', 'production', 'test', 'private']) expect(buildMode(asked)).toBe(billingMode(asked));
    expect(['closed', 'test', 'private'].map((m) => moduleFor(m, '@/paid'))).toEqual(['@/paid/closed', '@/paid', '@/paid']);
    expect(['closed', 'test', 'private'].map((m) => moduleFor(m, '@/services/store'))).toEqual(['@/services/storeClosed', '@/services/store', '@/services/store']);
    expect(moduleFor('closed', '@/services/specimen')).toBe('@/services/specimen');
    expect(new Set(Object.values(WEB_FOLDERS)).size).toBe(3);
  });

  it('cannot reach a paid tool from the start of a closed app', () => {
    const { moduleFor } = createRequire(import.meta.url)('../../scripts/build-mode.js');
    const reach = (mode: string) => {
      const seen = new Set<string>();
      const visit = (name: string) => {
        // Phones and browsers have their own files, and neither may reach a paid tool.
        for (const file of ['.ts', '.tsx', '.native.ts'].map((end) => name.replace('@/', 'src/') + end).concat(`${name.replace('@/', 'src/')}/index.ts`)) {
          if (seen.has(file) || !existsSync(file)) continue;
          seen.add(file);
          for (const m of readFileSync(file, 'utf8').matchAll(/(?:from |import |require\()'(@\/[^']+)'/g)) visit(moduleFor(mode, m[1]!));
        }
      };
      visit('@/App');
      return seen;
    };
    const paid = ['screens/ScannerScreen.tsx', 'components/LibraryModal.tsx', 'components/AnalyzeModal.tsx', 'components/IdentifyModal.tsx', 'components/MeasureModal.tsx',
      'components/CompareModal.tsx', 'components/InsightsModal.tsx', 'components/SpecimenEditor.tsx', 'components/MapTools.tsx', 'services/mapClusters.ts', 'services/mapColors.ts',
      'services/analytics.ts', 'services/identify.ts', 'services/report.ts', 'services/store.ts', 'services/store.native.ts', 'services/makeReport.ts', 'services/savePdf.ts', 'services/savePdf.native.ts', 'services/similarPhotos.ts', 'data/toothTypes.ts', 'cv/neuralDetector.ts',
      'services/toothModel.ts', 'services/toothModel.native.ts'].map((f) => `src/${f}`);
    const [closed, open] = [reach('closed'), reach('private')];
    expect(paid.filter((f) => !open.has(f))).toEqual([]); // the list names real files that an open build does use
    expect(paid.filter((f) => closed.has(f))).toEqual([]);
    for (const f of ['services/backupService.ts', 'services/exportData.ts', 'components/FindEditor.tsx', 'components/SpecimenSummary.tsx']) expect(closed).toContain(`src/${f}`);
  });

  it('keeps published builds free of a setting that opens them', () => {
    const release = readFileSync('.github/workflows/release-candidate.yml', 'utf8');
    expect(release).not.toMatch(/EXPO_PUBLIC_BILLING:?\s*[=:]?\s*(private|test)/);
    const { build } = JSON.parse(readFileSync('eas.json', 'utf8'));
    for (const profile of Object.values<{ env?: Record<string, string> }>(build)) expect(profile.env?.EXPO_PUBLIC_BILLING).not.toBe('private');
    expect(billingMode(build.production.env?.EXPO_PUBLIC_BILLING)).toBe('closed');
    expect(build.sandbox.distribution).toBeUndefined(); // TestFlight and Play testing accept only store builds
  });
});

describe('saving without a membership', () => {
  it('keeps every free change open', () => {
    const changes: Array<Partial<CollectionEntry>> = [
      { title: 'New name', notes: 'x', tags: ['pier'], favorite: true, discoveredOn: '2026-11-30' },
      { speciesId: 'galeocerdo_cuvier', speciesName: 'Tiger shark', verifiedByUser: true },
      { estimatedLengthMm: 25, lengthSource: 'entered' },
      { estimatedLengthMm: null, lengthSource: undefined },
      { location: null },
      { specimen: { ...find.specimen, placeProtected: true } },
    ];
    for (const change of changes) expect(refusal(find, { ...find, ...change }, as('none'))).toBeNull();
    expect(refusal({ ...find, specimen: undefined }, { ...find, specimen: { placeProtected: true } }, as('none'))).toBeNull();
    // A restored find whose extra photos were damaged has an empty record, and the editor drops it.
    expect(refusal({ ...find, specimen: { photos: [] } }, { ...find, title: 'New name', specimen: undefined }, as('none'))).toBeNull();
  });

  it('refuses the result of a paid tool, whatever the screen allowed', () => {
    const record = { ...find, specimen: { ...find.specimen, category: 'Pier' } };
    const measured = { ...find, estimatedLengthMm: 31 };
    expect(toolsUsed({ ...find, specimen: { photos: [] } }, record)).toEqual(['records']);
    expect(toolsUsed(null, find)).toEqual(['saveNew']);
    expect(toolsUsed(find, record)).toEqual(['records']);
    expect(toolsUsed(find, measured)).toEqual(['measure']);
    for (const [before, after] of [[null, find], [find, record], [find, measured]] as const) {
      expect(refusal(before, after, as('none'))?.message).toContain('not been changed');
      expect(refusal(before, after, as('pro'))).toBeNull();
    }
    expect(refusal(find, measured, as('plus'))).toBeNull();
    expect(refusal(find, record, as('plus'))).not.toBeNull();
  });
});

it('names every type of the library, in the same words', () => {
  expect(TOOTH_NAMES).toEqual(TOOTH_TYPES.map(({ id, name }) => ({ id, name })));
});
