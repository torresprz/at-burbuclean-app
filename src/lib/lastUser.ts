// Nombre de la última persona que entró en este celular, para saludarla en la pantalla de entrada.
// Solo es un saludo: quién entra lo decide la passkey, no este dato.
const KEY = 'burbuclean-last-user';

export function getLastUser(): string | null {
  try { return localStorage.getItem(KEY); } catch { return null; }
}

export function setLastUser(name: string): void {
  try { if (name.trim()) localStorage.setItem(KEY, name.trim()); } catch { /* modo privado */ }
}

export function clearLastUser(): void {
  try { localStorage.removeItem(KEY); } catch { /* modo privado */ }
}

/** Ícono de desbloqueo que corresponde al dispositivo. */
export function unlockKind(ua = navigator.userAgent, touch = navigator.maxTouchPoints > 1): 'faceId' | 'fingerprint' | 'key' {
  if (/iPhone|iPad/.test(ua) || (/Macintosh/.test(ua) && touch)) return 'faceId';
  if (/Android|Macintosh/.test(ua)) return 'fingerprint';
  return 'key';
}
