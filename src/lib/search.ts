/** Minúsculas y sin acentos: "José" ≈ "jose". */
export const foldText = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

export interface Searchable { name: string; phone: string }

/**
 * Busca por nombre (cualquier palabra, sin acentos, en cualquier orden) o por teléfono (dígitos).
 * Orden: nombre que empieza igual > palabra que empieza igual > contiene > teléfono.
 * A igualdad de relevancia conserva el orden de entrada (p. ej. recientes primero).
 */
export function searchCustomers<T extends Searchable>(list: readonly T[], query: string, limit = 8): T[] {
  const q = foldText(query);
  if (!q) return list.slice(0, limit);
  const digits = q.replace(/\D/g, '');
  const terms = q.split(/\s+/).filter(Boolean);
  const isPhoneQuery = digits.length >= 3 && digits.length >= q.replace(/[\s\-()+]/g, '').length;

  const scored: { item: T; score: number; index: number }[] = [];
  list.forEach((item, index) => {
    let score = 0;
    if (isPhoneQuery) {
      if (item.phone.includes(digits)) score = item.phone.startsWith(digits) ? 3 : 2;
    } else {
      const name = foldText(item.name);
      const words = name.split(/\s+/);
      if (terms.every((t) => name.includes(t))) {
        score = name.startsWith(q) ? 4 : terms.every((t) => words.some((w) => w.startsWith(t))) ? 3 : 1;
      }
    }
    if (score) scored.push({ item, score, index });
  });
  return scored.sort((a, b) => b.score - a.score || a.index - b.index).slice(0, limit).map((s) => s.item);
}
