import { describe, expect, it } from 'vitest';
import { isBoxVisible, mapNormalizedBoxToView } from '@/cv/viewportMapping';

const full = { x: 0, y: 0, width: 1, height: 1 };

describe('mapNormalizedBoxToView', () => {
  it('letterboxes a landscape photo in a portrait view', () => {
    const r = mapNormalizedBoxToView(full, { width: 400, height: 200 }, { width: 200, height: 400 }, 'contain');
    expect(r).toEqual({ x: 0, y: 150, width: 200, height: 100 });
  });

  it('crops a camera frame that is wider than the view', () => {
    const r = mapNormalizedBoxToView(full, { width: 400, height: 200 }, { width: 200, height: 400 }, 'cover');
    expect(r).toEqual({ x: -300, y: 0, width: 800, height: 400 });
  });

  it('keeps the image centre at the view centre in both modes', () => {
    const centre = { x: 0.5, y: 0.5, width: 0, height: 0 };
    for (const fit of ['cover', 'contain'] as const) {
      const r = mapNormalizedBoxToView(centre, { width: 1200, height: 1600 }, { width: 390, height: 500 }, fit);
      expect(r.x).toBeCloseTo(195);
      expect(r.y).toBeCloseTo(250);
    }
  });

  it('flips boxes for a mirrored preview', () => {
    const size = { width: 100, height: 100 };
    const box = { x: 0.1, y: 0.2, width: 0.3, height: 0.1 };
    expect(mapNormalizedBoxToView(box, size, size, 'cover', true).x).toBeCloseTo(60);
    expect(mapNormalizedBoxToView(box, size, size, 'cover').x).toBeCloseTo(10);
  });

  it('reports boxes cropped out of the preview as not visible', () => {
    const view = { width: 200, height: 400 };
    const edge = mapNormalizedBoxToView({ x: 0, y: 0.5, width: 0.05, height: 0.05 }, { width: 400, height: 200 }, view, 'cover');
    expect(isBoxVisible(edge, view)).toBe(false);
  });

  it('returns an empty box before layout is known', () => {
    expect(mapNormalizedBoxToView(full, { width: 0, height: 0 }, { width: 10, height: 10 }, 'cover').width).toBe(0);
  });
});
