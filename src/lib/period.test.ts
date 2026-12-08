import { describe, expect, it } from 'vitest';
import { periodLabel, periodRange } from './period';

const now = new Date(2026, 11, 9, 15, 30); // miércoles 9 de diciembre de 2026, 3:30 p. m.
const c = { desde: '2026-12-01', hasta: '2026-12-03' };

describe('periodRange', () => {
  it('hoy, ayer, semana (desde el lunes) y mes', () => {
    expect(periodRange('hoy', c, now)).toMatchObject({ fromDate: '2026-12-09', toDate: null, to: null });
    expect(periodRange('ayer', c, now)).toMatchObject({ fromDate: '2026-12-08', toDate: '2026-12-08' });
    expect(periodRange('semana', c, now)).toMatchObject({ fromDate: '2026-12-07', toDate: null });
    expect(periodRange('mes', c, now)).toMatchObject({ fromDate: '2026-12-01', toDate: null });
  });

  it('fechas incluye el último día completo y acepta el rango al revés', () => {
    const r = periodRange('fechas', c, now);
    expect(r).toMatchObject({ fromDate: '2026-12-01', toDate: '2026-12-03' });
    expect(new Date(r.to!).getTime()).toBe(new Date(2026, 11, 4).getTime());
    expect(periodRange('fechas', { desde: '2026-12-03', hasta: '2026-12-01' }, now)).toMatchObject({ fromDate: '2026-12-01', toDate: '2026-12-03' });
  });

  it('todo sin límites', () => {
    expect(periodRange('todo', c, now)).toEqual({ from: null, to: null, fromDate: null, toDate: null });
  });
});

describe('periodLabel', () => {
  it('atajos por nombre y rangos cortos', () => {
    expect(periodLabel('mes', c)).toBe('Este mes');
    expect(periodLabel('fechas', { desde: '2026-12-05', hasta: '2026-12-05' })).toBe('5 dic');
    expect(periodLabel('fechas', { desde: '2026-12-03', hasta: '2026-12-01' })).toBe('1 dic – 3 dic');
  });
});
