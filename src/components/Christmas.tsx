import type { CSSProperties } from 'react';
import { isChristmas } from '../lib/season';

// Posición (%), tamaño (px), duración (s) y desfase (s) de cada copo.
const FLAKES = [
  [4, 12, 13, -2], [12, 7, 10, -7], [20, 16, 16, -11], [29, 8, 11, -4], [37, 11, 14, -9], [46, 7, 9, -1], [54, 15, 17, -13],
  [62, 8, 12, -6], [70, 12, 15, -3], [78, 7, 10, -8], [86, 16, 18, -15], [94, 9, 12, -5], [33, 6, 8, -6], [67, 6, 9, -4],
] as const;

/** Nieve cayendo detrás del contenido. Solo en temporada; no recibe toques. */
export function Snow() {
  if (!isChristmas()) return null;
  return (
    <div className="snow" aria-hidden="true">
      {FLAKES.map(([x, size, time, delay], i) => (
        <span key={i} style={{ left: `${x}%`, width: size, height: size, animationDuration: `${time}s`, animationDelay: `${delay}s` } as CSSProperties}>
          {size > 9 && <svg viewBox="0 0 24 24"><path d="M12 2v20M3.3 7l17.4 10M20.7 7L3.3 17M9 3.5l3 3 3-3M9 20.5l3-3 3 3" /></svg>}
        </span>
      ))}
    </div>
  );
}

const BULBS = ['#DC2626', '#F59E0B', '#16A34A', '#1C92E8'];

/** Serie de luces navideñas a lo ancho. Solo en temporada. */
export function Lights() {
  if (!isChristmas()) return null;
  return (
    <svg className="xmas-lights" viewBox="0 0 400 34" aria-hidden="true">
      <path d="M0 4Q50 28 100 4Q150 28 200 4Q250 28 300 4Q350 28 400 4" fill="none" stroke="#15803D" strokeWidth="2" />
      {Array.from({ length: 12 }, (_, i) => {
        const t = [0.2, 0.5, 0.8][i % 3]!;
        const x = Math.floor(i / 3) * 100 + t * 100;
        const y = 4 + 48 * t * (1 - t);
        return (
          <g key={i} transform={`translate(${x} ${y})`}>
            <rect x="-2.5" y="-1" width="5" height="4" rx="1" fill="#15803D" />
            <ellipse className="xmas-bulb" cx="0" cy="8" rx="4" ry="5.5" fill={BULBS[i % BULBS.length]} style={{ animationDelay: `${(i % 4) * 0.45}s` }} />
          </g>
        );
      })}
    </svg>
  );
}
