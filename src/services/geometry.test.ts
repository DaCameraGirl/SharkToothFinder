import { describe, expect, it } from 'vitest';
import { describeValue, guessLandmarks, Landmarks, measureTooth, touchedPoint } from '@/services/geometry';

/** A photo 1000 by 500 units. The coin is 100 units wide, so with a 25 mm coin one unit is 0.25 mm. */
const at = (x: number, y: number) => ({ x: x / 1000, y: y / 500 });
const marks: Landmarks = {
  scaleA: at(50, 100), scaleB: at(150, 100),
  tip: at(500, 100), crownA: at(440, 220), crownB: at(560, 220), rootA: at(430, 300), rootB: at(570, 300), notch: at(500, 280),
};
const E = 0.004;

describe('touching the photo', () => {
  const near = at(432, 302); // 2 units from rootA
  it('places the active point even right beside another one', () => {
    const { crownA, ...open } = marks;
    expect(crownA).toBeDefined();
    expect(touchedPoint(open, 'crownA', near, 1000, 500)).toBeNull();
  });
  it('takes hold of the nearest point once the active one is placed', () => {
    expect(touchedPoint(marks, 'tip', near, 1000, 500)).toBe('rootA');
    expect(touchedPoint(marks, 'tip', at(800, 400), 1000, 500)).toBeNull();
  });
});

describe('measuring from marked points', () => {
  it('gets every size right for a known drawing', () => {
    const m = measureTooth(marks, 2, 25, E)!;
    expect(m.height.value).toBe(50);
    expect(m.length.value).toBeCloseTo(Math.hypot(200, 70) / 4, 0);
    expect([m.crownWidth.value, m.crownHeight.value, m.rootWidth.value, m.notchDepth!.value]).toEqual([30, 30, 35, 5]);
    expect(m.tipAngle.value).toBeCloseTo(53.1, 1);
    expect(m.leanPercent.value).toBe(0);
    expect(m.tiltPercent).toBeNull();
  });

  it('gives the same sizes when the tooth is turned', () => {
    const turn = (p: { x: number; y: number }) => {
      const [x, y] = [p.x * 1000 - 500, p.y * 500 - 200];
      const a = 0.7;
      return at(500 + x * Math.cos(a) - y * Math.sin(a), 200 + x * Math.sin(a) + y * Math.cos(a));
    };
    const turned = Object.fromEntries(Object.entries(marks).map(([k, p]) => [k, turn(p)])) as Landmarks;
    const [a, b] = [measureTooth(marks, 2, 25, E)!, measureTooth(turned, 2, 25, E)!];
    for (const k of ['length', 'height', 'crownWidth', 'rootWidth', 'tipAngle'] as const) expect(b[k].value).toBeCloseTo(a[k].value, 0);
  });

  it('sees a tilted phone in the coin, corrects the scale and widens the error', () => {
    const tilted = measureTooth({ ...marks, scaleC: at(100, 60), scaleD: at(100, 140) }, 2, 25, E)!;
    expect(tilted.tiltPercent).toBe(20);
    expect(tilted.height.value).toBe(50);
    expect(tilted.height.plusMinus).toBeGreaterThan(measureTooth(marks, 2, 25, E)!.height.plusMinus * 2);
  });

  it('calls a broken tooth a minimum, only where it matters', () => {
    const m = measureTooth(marks, 2, 25, E, ['tip'])!;
    expect([m.length.atLeast, m.crownHeight.atLeast, m.crownWidth.atLeast]).toEqual([true, true, false]);
    expect(describeValue(m.height)).toBe('at least 50 mm');
    expect(describeValue(m.crownWidth)).toMatch(/^30 mm, give or take [\d.]+ mm$/);
  });

  it('refuses a coin too small to measure from, and unfinished points', () => {
    expect(measureTooth({ ...marks, scaleB: at(55, 100) }, 2, 25, E)).toBeNull();
    expect(measureTooth({ ...marks, tip: undefined }, 2, 25, E)).toBeNull();
    expect(measureTooth(marks, 2, 0, E)).toBeNull();
  });

  it('stays inside its own error when every point is a little off', () => {
    let seed = 1;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    let outside = 0;
    for (let i = 0; i < 400; i++) {
      const shaky = Object.fromEntries(Object.entries(marks).map(([k, p]) => [k, { x: p.x + (random() * E) / 2, y: p.y + random() * E }])) as Landmarks;
      const m = measureTooth(shaky, 2, 25, E)!;
      if (Math.abs(m.height.value - 50) > m.height.plusMinus) outside++;
    }
    expect(outside / 400).toBeLessThan(0.05);
  });
});

describe('first guess from an outline', () => {
  /** Triangle crown with a two-lobed root, drawn at any angle. */
  const draw = (angle: number) => {
    const size = 200;
    const mask = new Uint8Array(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const [dx, dy] = [x - 100, y - 100];
      const u = dx * Math.cos(angle) + dy * Math.sin(angle);
      const v = -dx * Math.sin(angle) + dy * Math.cos(angle);
      const crown = v >= -70 && v <= 20 && Math.abs(u) <= ((v + 70) / 90) * 35;
      const root = v > 20 && v <= 55 && Math.abs(u) <= 38 && !(v > 35 && Math.abs(u) < 12);
      if (crown || root) mask[y * size + x] = 1;
    }
    const tip = { x: (100 + 70 * Math.sin(angle)) / size, y: (100 - 70 * Math.cos(angle)) / size };
    return { g: guessLandmarks(mask, size, size)!, tip };
  };

  it('finds the tip whichever way the tooth lies', () => {
    for (const angle of [0, 0.6, 1.57, 2.5, 3.14, 4.4]) {
      const { g, tip } = draw(angle);
      expect(Math.hypot(g.tip!.x - tip.x, g.tip!.y - tip.y)).toBeLessThan(0.06);
      expect(Math.hypot(g.rootA!.x - g.rootB!.x, g.rootA!.y - g.rootB!.y)).toBeGreaterThan(0.25);
    }
  });

  it('gives up on a speck', () => expect(guessLandmarks(new Uint8Array(100), 10, 10)).toBeNull());
});
