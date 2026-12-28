import { describe, expect, it } from 'vitest';
import { FOSSIL_SPECIES_CATALOG } from '@/data/speciesCatalog';
import { Character, CHARACTERS, SOURCES, TOOTH_TYPES, toothType } from '@/data/toothTypes';
import { identify, Observations, observationsFromShape } from '@/services/identify';

const names = (seen: Observations, more = {}) => identify(seen, { crownAndRoot: 'yes' }, more).candidates.map((c) => c.type.id);

describe('reference library', () => {
  it('has a source for every fact and no dangling links', () => {
    for (const t of TOOTH_TYPES) {
      const facts = [...t.features, t.size, t.period, t.places].filter((f) => f !== null);
      for (const f of [...facts, ...t.confusedWith]) expect(SOURCES[f.source], t.name).toBeDefined();
      for (const c of t.confusedWith) expect(toothType(c.typeId), `${t.name} > ${c.typeId}`).not.toBeNull();
      for (const form of t.forms) for (const [key, values] of Object.entries(form.traits)) {
        for (const v of values) expect(Object.keys(CHARACTERS[key as Character].options)).toContain(v);
      }
    }
    expect(new Set(TOOTH_TYPES.map((t) => t.id)).size).toBe(TOOTH_TYPES.length);
  });

  it('knows every species that finds from version 1.0 can name', () => {
    for (const s of FOSSIL_SPECIES_CATALOG) expect(toothType(s.id), s.id).not.toBeNull();
  });
});

describe('identification', () => {
  it('never rules a type out by its own description, and names it unless several others fit too', () => {
    let named = 0;
    let forms = 0;
    for (const t of TOOTH_TYPES) for (const form of t.forms) {
      const seen = Object.fromEntries(Object.entries(form.traits).map(([k, v]) => [k, v[0]])) as Observations;
      if (Object.keys(seen).length < 4) continue;
      const result = identify(seen, { crownAndRoot: 'yes' });
      expect(result.stillPossible, `${t.name}, ${form.name}`).toContain(t.name);
      forms++;
      if (result.candidates.some((c) => c.type.id === t.id)) named++;
    }
    expect(forms - named).toBeLessThanOrEqual(2); // slim, smooth, upright teeth look alike in five types
  });

  it('separates the classic mix-ups', () => {
    const triangle = { points: 'none', shape: 'broad', notch: 'no' };
    expect(names({ ...triangle, edge: 'fine', band: 'yes', thickness: 'thick' })).toEqual(['carcharodon_megalodon']);
    expect(names({ ...triangle, edge: 'coarse', band: 'no', thickness: 'flat', groove: 'no' })).toContain('carcharodon_carcharias');
    expect(names({ ...triangle, edge: 'smooth', band: 'no', thickness: 'flat' })).toEqual(['isurus_hastalis']);
    expect(names({ edge: 'smooth', points: 'side', shape: 'narrow', lean: 'straight', groove: 'yes', thickness: 'flat' })).toEqual(['carcharias_taurus']);
    expect(names({ edge: 'coarse', points: 'none', shape: 'broad', lean: 'leaning', notch: 'yes', groove: 'no' })).toEqual(['galeocerdo_cuvier']);
  });

  it('says it cannot tell instead of guessing', () => {
    expect(identify({}, { crownAndRoot: 'yes' }).outcome).toBe('inconclusive');
    expect(identify({ edge: 'smooth', points: 'none', shape: 'narrow' }).headline).toMatch('Not enough');
    expect(identify({ edge: 'unsure', points: 'unsure', shape: 'unsure', lean: 'unsure', notch: 'unsure' }).candidates).toEqual([]);
    // Megalodon's band on a comb of points with a deep corner: no such tooth.
    const odd = identify({ points: 'comb', band: 'yes', edge: 'smooth', notch: 'yes', groove: 'yes', shape: 'twisted' });
    expect(odd).toMatchObject({ outcome: 'inconclusive', candidates: [] });
  });

  it('names no type for shell or for something without a crown and root', () => {
    const tooth = { edge: 'fine', points: 'none', shape: 'broad', band: 'yes' };
    expect(identify(tooth, { shellLike: 'yes', crownAndRoot: 'no' })).toMatchObject({ outcome: 'not_a_tooth', candidates: [] });
    expect(identify(tooth, { crownAndRoot: 'no' })).toMatchObject({ outcome: 'inconclusive', candidates: [] });
  });

  it('allows for wear: smooth edges do not rule out a worn great white', () => {
    const seen = { edge: 'smooth', points: 'none', shape: 'broad', thickness: 'flat', band: 'no', notch: 'no' };
    expect(names(seen)).toEqual(['isurus_hastalis']);
    expect(identify(seen, {}, {}).stillPossible).not.toContain('Great white');
    expect(identify(seen, {}, { worn: true }).stillPossible).toContain('Great white');
  });

  it('does not offer a type far above its largest known size', () => {
    const seen = { edge: 'smooth', points: 'none', shape: 'narrow', lean: 'straight', groove: 'no' };
    expect(names(seen, { heightMm: 20 })).toContain('negaprion_brevirostris');
    expect(names(seen, { heightMm: 60 })).not.toContain('negaprion_brevirostris');
  });

  it('explains itself and never shows a percentage', () => {
    let checked = 0;
    const options = (k: Character) => [undefined, ...Object.keys(CHARACTERS[k].options)];
    for (const edge of options('edge')) for (const points of options('points')) for (const shape of options('shape'))
      for (const lean of options('lean')) for (const groove of options('groove')) for (const notch of options('notch')) {
        const r = identify({ edge, points, shape, lean, groove, notch } as Observations, { crownAndRoot: 'yes' });
        expect(JSON.stringify([r.headline, r.explanation, r.candidates.map((c) => [c.agrees, c.disagrees])])).not.toMatch(/%|percent|certain/);
        if (r.outcome === 'possible') {
          expect(r.candidates.length).toBeGreaterThan(0);
          expect(r.candidates.length).toBeLessThanOrEqual(3);
          for (const c of r.candidates) expect(c.agrees.length).toBeGreaterThanOrEqual(2);
        } else expect(r.candidates).toEqual([]);
        checked++;
      }
    expect(checked).toBe(5 * 5 * 4 * 3 * 3 * 3);
  });

  it('reads shape and lean from measured points, and stays silent in between', () => {
    const shape = (height: number, width: number, lean: number) =>
      observationsFromShape({ height: { value: height }, crownWidth: { value: width }, rootWidth: { value: width }, leanPercent: { value: lean } });
    expect(shape(34.8, 15.2, 5)).toEqual({ shape: 'narrow', lean: 'straight' });
    expect(shape(36.8, 24.5, 30)).toEqual({ shape: 'broad', lean: 'leaning' });
    expect(shape(36, 20, 18)).toEqual({});
  });
});
