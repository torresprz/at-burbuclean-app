import { afterEach, describe, expect, it, vi } from 'vitest';
import { closedOn, fmtUpcomingDay, nextDeliveryISO } from './format';

describe('días sin entregas', () => {
  afterEach(() => vi.useRealTimers());

  it('detecta domingos y días festivos', () => {
    expect(closedOn('2026-12-06')).toBe('en domingo');
    expect(closedOn('2026-12-07')).toBeNull();
    expect(closedOn('2026-12-25')).toBe('el 25 de diciembre');
    expect(closedOn('2027-01-01')).toBe('el 1 de enero');
  });

  it.each([
    ['2026-12-24T10:00:00', '2026-12-26'], // jueves → sábado
    ['2026-12-31T10:00:00', '2027-01-02'],
    ['2027-12-24T10:00:00', '2027-12-27'], // el 25 cae en sábado: salta también el domingo
  ])('desde %s, la entrega por defecto es %s', (now, expected) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(now));
    expect(nextDeliveryISO(1)).toBe(expected);
  });

  it('si mañana es domingo, la entrega por defecto pasa al lunes', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-05T10:00:00')); // sábado
    expect(nextDeliveryISO(1)).toBe('2026-12-07');
  });

  it('entre semana, la entrega por defecto es mañana', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-08T10:00:00')); // martes
    expect(nextDeliveryISO(1)).toBe('2026-12-09');
  });
});

describe('fmtUpcomingDay', () => {
  it('mañana y luego el día con nombre', () => {
    expect(fmtUpcomingDay('2026-12-09', '2026-12-08')).toBe('Mañana');
    expect(fmtUpcomingDay('2026-12-10', '2026-12-08')).toBe('Jueves 10 de diciembre');
  });
});
