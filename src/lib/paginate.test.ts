import { describe, expect, it, vi } from 'vitest';
import { PAGE_SIZE, fetchAll } from './paginate';

const table = (n: number) => {
  const rows = Array.from({ length: n }, (_, i) => i);
  return { rows, page: vi.fn((from: number, to: number) => Promise.resolve({ data: rows.slice(from, to + 1), error: null })) };
};

describe('fetchAll', () => {
  it.each([[0, 1], [PAGE_SIZE - 1, 1], [PAGE_SIZE, 2], [PAGE_SIZE * 2 + 5, 3]])('trae las %i filas en %i consultas', async (n, calls) => {
    const { rows, page } = table(n);
    expect(await fetchAll(page)).toEqual(rows);
    expect(page).toHaveBeenCalledTimes(calls);
  });

  it('si falla una página, falla todo: nunca regresa una lista incompleta', async () => {
    const { page } = table(PAGE_SIZE + 1);
    const failing = (from: number, to: number) => (from ? Promise.resolve({ data: null, error: new Error('sin red') }) : page(from, to));
    await expect(fetchAll(failing)).rejects.toThrow('sin red');
  });
});
