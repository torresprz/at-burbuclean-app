/** Temporada navideña: del 1 de diciembre al 6 de enero (Día de Reyes), con la fecha del dispositivo. */
export function isChristmas(now = new Date()): boolean {
  const month = now.getMonth();
  return month === 11 || (month === 0 && now.getDate() <= 6);
}
