import { describe, expect, it } from 'vitest';
import { readyForPickup, upcomingOrders, workForToday, type Order } from './domain';

const o = (id: string, status: Order['status'], delivery_date: string | null, delivery_time: string | null = null) =>
  ({ id, status, delivery_date, delivery_time }) as Order;

describe('workForToday', () => {
  const orders = [
    o('hoy-tarde', 'lavando', '2026-12-05', '18:00'),
    o('hoy-temprano', 'recibido', '2026-12-05', '10:00'),
    o('atrasada', 'planchando', '2026-12-03'),
    o('lista', 'listo', '2026-12-04'),
    o('entregada', 'entregado', '2026-12-05'),
    o('manana', 'recibido', '2026-12-07'),
    o('sin-fecha', 'recibido', null),
  ];
  const r = workForToday(orders, '2026-12-05');

  it('separa atrasadas y de hoy, solo las que faltan por lavar o planchar', () => {
    expect(r.late.map((x) => x.id)).toEqual(['atrasada']);
    expect(r.today.map((x) => x.id)).toEqual(['hoy-temprano', 'hoy-tarde']);
  });
});

describe('readyForPickup', () => {
  it('solo las listas de hoy o antes, la más vieja primero y sin fecha al final', () => {
    const r = readyForPickup([
      o('sin-fecha', 'listo', null),
      o('hoy', 'listo', '2026-12-06'),
      o('vieja', 'listo', '2026-12-01'),
      o('futura', 'listo', '2026-12-09'),
      o('lavando', 'lavando', '2026-12-01'),
      o('entregada', 'entregado', '2026-12-01'),
    ], '2026-12-06');
    expect(r.map((x) => x.id)).toEqual(['vieja', 'hoy', 'sin-fecha']);
  });
});

describe('upcomingOrders', () => {
  it('sin entregar con entrega después de hoy, en orden de entrega', () => {
    const r = upcomingOrders([
      o('pasado-tarde', 'lavando', '2026-12-08', '18:00'),
      o('manana', 'recibido', '2026-12-07'),
      o('pasado-temprano', 'listo', '2026-12-08', '09:00'),
      o('hoy', 'recibido', '2026-12-06'),
      o('entregada', 'entregado', '2026-12-08'),
      o('sin-fecha', 'recibido', null),
    ], '2026-12-06');
    expect(r.map((x) => x.id)).toEqual(['manana', 'pasado-temprano', 'pasado-tarde']);
  });
});
