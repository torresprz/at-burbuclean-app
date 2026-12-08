import { afterEach, describe, expect, it, vi } from 'vitest';
import { fmtUpcomingDay, isSunday, nextDeliveryISO } from './format';

describe('entregas sin domingo', () => {
  afterEach(() => vi.useRealTimers());

  it('detecta domingos', () => {
    expect(isSunday('2026-12-06')).toBe(true);
    expect(isSunday('2026-12-07')).toBe(false);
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
