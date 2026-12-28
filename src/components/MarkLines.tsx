import React from 'react';
import Svg, { Circle, Line } from 'react-native-svg';
import { LandmarkKey, Landmarks, LANDMARKS } from '@/services/geometry';
import { COASTAL_THEME } from '@/theme/coastal';

const C = COASTAL_THEME.colors;
const PAIRS: ReadonlyArray<[LandmarkKey, LandmarkKey, string]> = [
  ['scaleA', 'scaleB', C.amber],
  ['scaleC', 'scaleD', C.amber],
  ['crownA', 'crownB', C.seafoam],
  ['rootA', 'rootB', C.seafoam],
  ['tip', 'rootA', C.coral],
  ['tip', 'rootB', C.coral],
];

/** The marked points over a photo of the given size on screen. */
export const MarkLines: React.FC<{ points: Landmarks; width: number; height: number; active?: LandmarkKey }> = ({ points, width, height, active }) => (
  <Svg width={width} height={height} pointerEvents="none">
    {PAIRS.map(([a, b, color]) => {
      const [p, q] = [points[a], points[b]];
      return p && q ? (
        <Line key={a + b} x1={p.x * width} y1={p.y * height} x2={q.x * width} y2={q.y * height} stroke={color} strokeWidth={1.5} />
      ) : null;
    })}
    {LANDMARKS.map(({ key, group }) => {
      const p = points[key];
      return p ? (
        <Circle
          key={key}
          cx={p.x * width}
          cy={p.y * height}
          r={key === active ? 9 : 5}
          fill="none"
          stroke={group === 'scale' ? C.amber : key === 'tip' ? C.coral : C.seafoam}
          strokeWidth={key === active ? 3 : 2}
        />
      ) : null;
    })}
  </Svg>
);
