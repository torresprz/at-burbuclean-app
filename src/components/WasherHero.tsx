import { isChristmas } from '../lib/season';

/** Lavadora de la marca (versión grande del logo) con agua y ropa girando. Decorativa. */
const WAVE = 'M0 0q10-7 20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0V80H0Z';

export function WasherHero() {
  const xmas = isChristmas();
  return (
    <div className="washer-hero" aria-hidden="true">
      <span className="washer-bubble b1" />
      <span className="washer-bubble b2" />
      <span className="washer-bubble b3" />
      <span className="washer-bubble b4" />
      <svg className="washer-svg" viewBox="0 0 200 220" fill="none">
        <defs>
          <clipPath id="washer-glass"><circle cx="100" cy="128" r="45" /></clipPath>
          <linearGradient id="washer-body" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#3AA6F0" />
            <stop offset="1" stopColor="#1C86DA" />
          </linearGradient>
        </defs>
        <ellipse className="washer-shadow" cx="100" cy="212" rx="66" ry="6" fill="#0B4FA8" opacity=".14" />
        <g className="washer-body">
          <rect x="22" y="8" width="156" height="194" rx="30" fill="url(#washer-body)" stroke="#0B4FA8" strokeWidth="6" />
          {xmas && <path d="M20 22C16 4 34 -4 50 1C64 -9 84 -7 96 0C112 -9 134 -7 146 1C164 -5 184 4 180 22C180 32 168 32 167 23C164 16 154 17 152 22C150 30 138 30 136 21C126 15 112 16 106 20C104 27 94 27 92 20C80 15 66 16 62 21C61 34 48 34 47 23C44 17 36 17 33 23C32 31 21 31 20 22Z" fill="#FFFFFF" stroke="#0B4FA8" strokeWidth="4" strokeLinejoin="round" />}
          <path d="M25 58H175" stroke="#0B4FA8" strokeWidth="4" opacity=".35" />
          <rect x="44" y="27" width="46" height="11" rx="5.5" fill="#0B4FA8" />
          <circle cx="148" cy="32" r="8.5" fill="#0B4FA8" />
          <circle className="washer-led" cx="124" cy="32" r="3.5" fill="#7DD3FC" />
          <circle cx="100" cy="128" r="57" fill="#FFFFFF" stroke="#0B4FA8" strokeWidth="6" />
          <circle cx="100" cy="128" r="45" fill="#EAF5FF" />
          <g clipPath="url(#washer-glass)">
            <g className="washer-drum">
              <rect x="72" y="104" width="22" height="16" rx="6" fill={xmas ? '#DC2626' : '#F59E0B'} opacity=".85" />
              <rect x="106" y="138" width="20" height="14" rx="6" fill={xmas ? '#16A34A' : '#F472B6'} opacity=".8" />
              <circle cx="118" cy="110" r="6" fill="#FFFFFF" stroke="#7DD3FC" strokeWidth="2" />
            </g>
            <g transform="translate(0 124)"><path className="washer-wave back" d={WAVE} fill="#7DD3FC" opacity=".75" /></g>
            <g transform="translate(0 132)"><path className="washer-wave front" d={WAVE} fill="#1C92E8" opacity=".9" /></g>
          </g>
          <path d="M70 104a38 38 0 0 1 24-17" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="round" opacity=".85" />
          <circle cx="100" cy="128" r="45" stroke="#0B4FA8" strokeWidth="2" opacity=".25" />
        </g>
      </svg>
    </div>
  );
}
