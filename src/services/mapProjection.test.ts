import { describe, expect, it } from 'vitest';
import { layoutMap, roughPlace } from '@/services/mapProjection';

describe('layoutMap', () => {
  const at = (id: string, latitude: number, longitude: number) => ({ id, latitude, longitude });

  it('keeps north up and true proportions', () => {
    // 0.01 degrees north, and the same distance east at 60 degrees latitude
    const m = layoutMap([at('a', 60, 10), at('n', 60.01, 10), at('e', 60, 10.02)], 300, 300)!;
    const [a, n, e] = m.points as [(typeof m.points)[0], (typeof m.points)[0], (typeof m.points)[0]];
    expect(n.y).toBeLessThan(a.y);
    expect(e.x).toBeGreaterThan(a.x);
    expect((e.x - a.x) / (a.y - n.y)).toBeCloseTo(1, 1);
    expect(m.scale.length).toBeLessThanOrEqual(90);
  });

  it('centers a single find and handles the date line and no finds', () => {
    expect(layoutMap([at('a', 30, -81)], 300, 200)!.points[0]).toMatchObject({ x: 150, y: 100 });
    const m = layoutMap([at('a', 0, 179.999), at('b', 0, -179.999)], 300, 200)!;
    expect(m.scale.meters).toBeLessThan(1000);
    expect(layoutMap([], 300, 200)).toBeNull();
  });

  it('hides the exact place', () => {
    expect(roughPlace(30.123456, -81.345678)).toBe('near 30.12, -81.35');
  });
});
