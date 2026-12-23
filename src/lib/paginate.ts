/** Filas por consulta. No debe pasar de `max_rows` (supabase/config.jsonc): el servidor recorta ahí sin avisar. */
export const PAGE_SIZE = 1000;

/**
 * Lee todas las páginas de una consulta. `page` debe armar una consulta nueva cada vez y
 * ordenarla con un desempate único (p. ej. `id`), para que ninguna fila cambie de página.
 */
export async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE_SIZE) return rows;
  }
}
