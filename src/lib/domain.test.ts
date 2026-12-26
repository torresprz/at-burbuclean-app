import { describe, expect, it } from 'vitest';
import { balanceByCustomer, buildAlerts, pickupMilestone, readyForPickup, uncollected, upcomingOrders, withBalance, workForToday, type Order } from './domain';

const o = (id: string, status: Order['status'], delivery_date: string | null, delivery_time: string | null = null) =>
  ({ id, status, delivery_date, delivery_time }) as Order;

describe('workForToday', () => {
  const orders = [
    o('hoy-tarde', 'en_proceso', '2026-12-05', '18:00'),
    o('hoy-temprano', 'recibido', '2026-12-05', '10:00'),
    o('atrasada', 'en_proceso', '2026-12-03'),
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
  it('todas las listas, también las de otro día, por fecha de entrega y sin fecha al final', () => {
    const r = readyForPickup([
      o('sin-fecha', 'listo', null),
      o('hoy', 'listo', '2026-12-06'),
      o('vieja', 'listo', '2026-12-01'),
      o('futura', 'listo', '2026-12-09'),
      o('en-proceso', 'en_proceso', '2026-12-01'),
      o('entregada', 'entregado', '2026-12-01'),
    ]);
    expect(r.map((x) => x.id)).toEqual(['vieja', 'hoy', 'futura', 'sin-fecha']);
  });
});

describe('upcomingOrders', () => {
  it('sin entregar con entrega después de hoy, en orden de entrega', () => {
    const r = upcomingOrders([
      o('pasado-tarde', 'en_proceso', '2026-12-08', '18:00'),
      o('manana', 'recibido', '2026-12-07'),
      o('pasado-temprano', 'listo', '2026-12-08', '09:00'),
      o('hoy', 'recibido', '2026-12-06'),
      o('entregada', 'entregado', '2026-12-08'),
      o('sin-fecha', 'recibido', null),
    ], '2026-12-06');
    expect(r.map((x) => x.id)).toEqual(['manana', 'pasado-temprano', 'pasado-tarde']);
  });
});

describe('ropa sin recoger', () => {
  // 18:00 UTC = mediodía en CDMX: el día de «lista» no depende de la zona del celular.
  const ready = (id: string, readyDay: string, status: Order['status'] = 'listo') =>
    ({ id, status, delivery_date: null, delivery_time: null, events: { listo: `${readyDay}T18:00:00Z` } }) as unknown as Order;

  it('avisos a los 7, 15, 30, 45 y 60 días', () => {
    expect([0, 6, 7, 14, 15, 29, 30, 44, 45, 59, 60, 120].map(pickupMilestone)).toEqual([null, null, 7, 7, 15, 15, 30, 30, 45, 45, 60, 60]);
    expect(pickupMilestone(null)).toBeNull();
  });

  it('solo las listas con 7 días o más, la más vieja primero', () => {
    const r = uncollected([
      ready('seis', '2026-12-02'),
      ready('siete', '2026-12-01'),
      ready('veinte', '2026-11-18'),
      ready('entregada', '2026-11-01', 'entregado'),
    ], '2026-12-08');
    expect(r.map((x) => [x.order.id, x.days])).toEqual([['veinte', 20], ['siete', 7]]);
  });

  it('arma los avisos con su fecha, el más reciente primero', () => {
    const late = { id: 'tarde', status: 'en_proceso', delivery_date: '2026-12-05', delivery_time: null, events: {} } as unknown as Order;
    const r = buildAlerts([ready('veinte', '2026-11-18'), late, ready('tres', '2026-12-05')], '2026-12-08');
    expect(r.map((a) => [a.id, a.date])).toEqual([
      ['late-tarde', '2026-12-06'],
      ['pickup-veinte-15', '2026-12-03'],
    ]);
  });
});

it('withBalance: solo las que deben, la más vieja primero, con el saldo del anticipo', () => {
  const p = (id: string, payment_status: Order['payment_status'], total: number, advance_paid: number, created_at: string) =>
    ({ id, status: 'listo', payment_status, total, advance_paid, created_at }) as Order;
  const r = withBalance([
    p('nueva', 'pendiente', 100.1, 0, '2026-12-05'), p('pagada', 'pagado', 80, 80, '2026-12-04'), p('vieja', 'anticipo', 50.2, 20, '2026-12-01'),
  ]);
  expect(r.orders.map((x) => x.id)).toEqual(['vieja', 'nueva']);
  expect(r.total).toBe(130.3);
});

it('balanceByCustomer: suma lo que debe cada cliente y omite a quien no debe', () => {
  const p = (customer_id: string | null, payment_status: Order['payment_status'], total: number, advance_paid = 0) =>
    ({ id: `${customer_id}${total}`, status: 'listo', customer_id, payment_status, total, advance_paid, created_at: '2026-12-05' }) as Order;
  const r = balanceByCustomer([p('ana', 'pendiente', 100.1), p('ana', 'anticipo', 50.2, 20), p('luis', 'pagado', 80, 80), p(null, 'pendiente', 40)]);
  expect([...r]).toEqual([['ana', 130.3]]);
});
