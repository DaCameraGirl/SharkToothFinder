import React from 'react';
import Svg, { Path } from 'react-native-svg';
import { ToothOutline } from '@/data/toothTypes';
import { COASTAL_THEME } from '@/theme/coastal';

type P = [number, number];
const W = 120;
const BASE = 92;
const path = (points: P[], close = true) => `M${points.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')}${close ? 'Z' : ''}`;

/** One cutting edge from the base to the tip, with its saw teeth. */
function edge(from: P, tip: P, pinch: number, kind: ToothOutline['edge'], side: -1 | 1): P[] {
  const [steps, size] = { smooth: [24, 0], shoulder: [30, 0.9], fine: [44, 0.9], coarse: [22, 2] }[kind] as [number, number];
  const out: P[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const bend = Math.sin(Math.PI * t) * pinch * Math.abs(from[0] - tip[0]);
    const rough = i % 2 === 1 && t < 0.94 && (kind !== 'shoulder' || t < 0.22) ? size : 0;
    out.push([from[0] + (tip[0] - from[0]) * t + side * (rough - bend), from[1] + (tip[1] - from[1]) * t]);
  }
  return out;
}

/** An original, simplified diagram of the back of a tooth, drawn from the library's description. */
export const ToothDrawing: React.FC<{ outline: ToothOutline; size: number; label: string }> = ({ outline: o, size, label }) => {
  const mid = W / 2;
  const [left, right] = [mid - o.crownWidth / 2, mid + o.crownWidth / 2];
  const tip: P = [mid + o.lean, BASE - o.crownHeight];
  const crowns: P[][] = [];

  if (o.cusplets === 'comb') {
    const widths = [0.27, 0.22, 0.18, 0.14, 0.11, 0.08];
    let x = left;
    widths.forEach((w, i) => {
      const width = w * o.crownWidth;
      const h = o.crownHeight * (1 - i * 0.14);
      const top: P = [x + width * 0.95, BASE - h];
      crowns.push([...edge([x, BASE], top, 0.1, i === 0 ? 'fine' : 'smooth', -1), [x + width, BASE]]);
      x += width;
    });
  } else if (o.cusplets === 'fan') {
    for (const i of [-3, 3, -2, 2, -1, 1, 0]) {
      const x = mid + i * o.crownWidth * 0.14;
      const h = o.crownHeight * (1 - Math.abs(i) * 0.2);
      crowns.push([[x - o.crownWidth * 0.1, BASE], [x, BASE - h], [x + o.crownWidth * 0.1, BASE]]);
    }
  } else {
    const rightEdge: P[] = o.notch
      ? // The outer edge drops from the tip into a corner, and a low rough shoulder leads out to the root.
        [...edge([right - o.crownWidth * 0.26, BASE - o.crownHeight * 0.26], tip, o.pinch, o.edge, 1).reverse(), ...edge([right, BASE], [right - o.crownWidth * 0.26, BASE - o.crownHeight * 0.26], -0.12, o.edge === 'smooth' ? 'smooth' : 'coarse', 1).reverse()]
      : edge([right, BASE], tip, o.pinch, o.edge, 1).reverse();
    crowns.push([...edge([left, BASE], tip, o.pinch, o.edge, -1), ...rightEdge]);
    if (o.cusplets === 'side') {
      for (const s of [-1, 1]) {
        const x = mid + s * (o.crownWidth / 2 + 5);
        crowns.push([[x - 3.5, BASE], [x + s * 1.5, BASE - 13], [x + 3.5, BASE]]);
      }
    }
  }

  const spread = o.crownWidth / 2 + o.rootSpread;
  const bottom = BASE + o.rootHeight;
  const lobe = Math.min(14, spread * 0.4);
  const root =
    `M${mid - spread} ${BASE - 1}Q${mid - spread - 3} ${bottom - 2} ${mid - spread + lobe * 0.7} ${bottom}` +
    `Q${mid - spread + lobe * 1.5} ${bottom} ${mid - lobe * 0.5} ${bottom - o.rootArch}Q${mid} ${bottom - o.rootArch - 2} ${mid + lobe * 0.5} ${bottom - o.rootArch}` +
    `Q${mid + spread - lobe * 1.5} ${bottom} ${mid + spread - lobe * 0.7} ${bottom}Q${mid + spread + 3} ${bottom - 2} ${mid + spread} ${BASE - 1}Z`;
  const [enamel, dentine, line] = ['#3B4A54', '#A78F6D', COASTAL_THEME.colors.sand];

  return (
    <Svg width={size} height={(size * 140) / W} viewBox={`0 0 ${W} 140`} accessibilityLabel={label}>
      <Path d={root} fill={dentine} stroke={line} strokeWidth={1.2} />
      {o.groove ? <Path d={`M${mid} ${BASE + 5}L${mid} ${bottom - o.rootArch - 2}`} stroke="#5B4A33" strokeWidth={2.6} strokeLinecap="round" /> : null}
      {crowns.map((c, i) => (
        <Path key={i} d={path(c)} fill={enamel} stroke={line} strokeWidth={1.2} strokeLinejoin="round" />
      ))}
      {o.band ? <Path d={path([[left, BASE], [mid, BASE - 5], [right, BASE], [mid, BASE + 9]])} fill="#6B5637" stroke={line} strokeWidth={0.8} /> : null}
    </Svg>
  );
};
