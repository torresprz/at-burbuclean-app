/** Temporada navideña: del 1 de diciembre al 6 de enero (Día de Reyes), con la fecha del dispositivo. */
export function isChristmas(now = new Date()): boolean {
  const month = now.getMonth();
  return month === 11 || (month === 0 && now.getDate() <= 6);
}

/** 24 y 25 de diciembre, con la fecha del dispositivo. */
export function isChristmasDay(now = new Date()): boolean {
  return now.getMonth() === 11 && (now.getDate() === 24 || now.getDate() === 25);
}

/** Despedida de la nota, según la temporada. */
export function receiptThanks(now = new Date()): string {
  const wish = isChristmasDay(now) ? '¡Feliz Navidad! ' : isChristmas(now) ? '¡Felices fiestas! ' : '';
  return `${wish}Gracias por tu preferencia.`;
}

/** Gorro de Burbu (SVG sobre su lienzo de 400×400). Lo usan la mascota animada y la nota. */
export const SANTA_HAT = '<g transform="translate(410 0) scale(-1 1)" stroke-linejoin="round" stroke="#0B4FA8" stroke-width="9">'
  + '<path d="M136 92C146 36 190 4 238 14c34 7 58 30 62 62l-24 -8c-4 -8 -8 -12 -14 -14c8 14 12 26 14 40z" fill="#DC2626"/>'
  + '<circle cx="298" cy="82" r="17" fill="#FFFFFF"/><rect x="120" y="80" width="170" height="34" rx="17" fill="#FFFFFF"/></g>';
