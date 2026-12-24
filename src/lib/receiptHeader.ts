// Encabezado ilustrado de la nota (388×128). Lo comparten la nota en pantalla y la imagen PNG.
import burbu from '../assets/brand/burbu-mascota.svg?raw';
import { SANTA_HAT } from './season';

export const HEADER_W = 388;
export const HEADER_H = 128;

const FLAKE = '<path d="M12 2v20M3.3 7l17.4 10M20.7 7L3.3 17M9 3.5l3 3 3-3M9 20.5l3-3 3 3" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>';
const BULBS = ['#EF4444', '#FBBF24', '#22C55E', '#FFFFFF'];

// El borde inferior es transparente (no blanco) para que sirva igual en modo oscuro.
const WAVES = `<path d="M0 0V118Q48 106 97 117T194 117T291 117T388 115V0Z" fill="#6D9BD0"/>
<path d="M0 0V112Q48 98 97 110T194 110T291 110T388 108V0Z" fill="#0B4FA8"/>
<circle cx="236" cy="30" r="9" fill="none" stroke="#fff" stroke-width="2" opacity=".35"/>
<circle cx="256" cy="52" r="4.5" fill="#fff" opacity=".25"/><circle cx="290" cy="84" r="5" fill="none" stroke="#fff" stroke-width="1.6" opacity=".3"/>`;

function snowScene(): string {
  const flakes = [[236, 28, 13], [268, 78, 10], [212, 86, 9], [340, 88, 12], [14, 92, 10]]
    .map(([x, y, s]) => `<svg x="${x}" y="${y}" width="${s}" height="${s}" viewBox="0 0 24 24" opacity=".55">${FLAKE}</svg>`).join('');
  const dots = [[258, 58, 2.5], [300, 96, 2], [206, 34, 2], [100, 100, 2], [150, 98, 2.5]]
    .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity=".6"/>`).join('');
  const lights = Array.from({ length: 12 }, (_, i) => {
    const t = [0.2, 0.5, 0.8][i % 3]!;
    return `<g transform="translate(${(Math.floor(i / 3) + t) * 97} ${2 + 48 * t * (1 - t)})"><rect x="-2.5" y="-1" width="5" height="4" rx="1" fill="#0A3D22"/><ellipse cy="8" rx="4" ry="5.5" fill="${BULBS[i % 4]}"/></g>`;
  }).join('');
  return `<path d="M0 0H388V112C374 106 356 105 340 113C322 103 292 102 268 112C250 103 220 101 196 113C176 104 150 102 126 112C108 102 80 101 58 113C40 106 18 104 0 118Z" fill="#0B4FA8"/>${flakes}${dots}
<path d="M0 2Q48 26 97 2Q145 26 194 2Q242 26 291 2Q339 26 388 2" fill="none" stroke="#0A3D22" stroke-width="2"/>${lights}`;
}

/** SVG del encabezado como data URI. `mascot`: Burbu a la izquierda (sin él se deja el lugar al logotipo del negocio). */
export function receiptHeader(xmas: boolean, mascot: boolean): string {
  const figure = mascot
    ? burbu.replace(/<svg[^>]*>/, `<svg x="14" y="${xmas ? 34 : 26}" width="66" height="66" viewBox="0 0 400 400">`)
      .replace('</svg>', `${xmas ? SANTA_HAT : ''}</svg>`)
    : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${HEADER_W}" height="${HEADER_H}" viewBox="0 0 ${HEADER_W} ${HEADER_H}">${xmas ? snowScene() : WAVES}${figure}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
