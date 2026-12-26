/** Ya casi es hora de cerrar: 15 minutos antes (lunes a viernes 18:30, sábado 14:00). */
export function isClosingTime(now = new Date()): boolean {
  const minutes = now.getHours() * 60 + now.getMinutes();
  return minutes >= (now.getDay() === 6 ? 13 * 60 + 45 : 18 * 60 + 15);
}
