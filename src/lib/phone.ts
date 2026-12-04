/**
 * Normaliza un teléfono con la misma regla que la BD (private.normalize_phone):
 * México se guarda a 10 dígitos (sin +52 ni el 1 de WhatsApp); los internacionales, con lada.
 */
export function normalizePhone(raw: string | null | undefined): string {
  const d = String(raw ?? '').replace(/\D/g, '');
  if (/^521\d{10}$/.test(d) || /^52\d{10}$/.test(d)) return d.slice(-10);
  return d;
}

/** Válido para el directorio: 10 dígitos MX o 11–15 con lada internacional. */
export const isValidPhone = (normalized: string): boolean => /^\d{10,15}$/.test(normalized);

/** 55 1234 5678 · internacionales como +1 2125551234. */
export function formatPhone(raw: string | null | undefined): string {
  const d = normalizePhone(raw);
  if (d.length === 10) return `${d.slice(0, 2)} ${d.slice(2, 6)} ${d.slice(6)}`;
  if (d.length > 10) return `+${d}`;
  return String(raw ?? '');
}
