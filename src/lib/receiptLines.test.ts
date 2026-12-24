import { describe, expect, it } from 'vitest';
import { receiptLines, receiptTerms, round2, type ReceiptOrder } from './domain';
import { fmtDelivery, fmtItemDetail } from './format';

const base: ReceiptOrder = {
  folio: 1048, code: 'B8K4QX', customer_name: 'Ana', service_type: 'domicilio', delivery_fee: 40, delivery_date: null, delivery_time: null,
  items: [], subtotal: 361, discount_pct: 15, discount_amount: 54.15, total: 346.85, payment_status: 'anticipo', advance_paid: 200,
  customer_notes: '', status: 'recibido',
};
const sum = (o: ReceiptOrder) => round2(receiptLines(o).before.reduce((a, l) => a + l.amount, 0));

describe('receiptLines', () => {
  it('con descuento, los renglones suman el total', () => {
    expect(receiptLines(base).before.map((l) => l.label)).toEqual(['Subtotal', 'Descuento (15%)', 'Envío / Recolección']);
    expect(sum(base)).toBe(base.total);
  });
  it('el descuento en pesos no lleva porcentaje', () => {
    expect(receiptLines({ ...base, discount_pct: 0 }).before[1]).toEqual({ label: 'Descuento', amount: -54.15 });
  });
  it('sin descuento, subtotal y envío suman el total', () => {
    const o = { ...base, discount_pct: 0, discount_amount: 0, total: 401 };
    expect(sum(o)).toBe(o.total);
  });
  it('sin descuento ni envío solo muestra el subtotal', () => {
    expect(receiptLines({ ...base, delivery_fee: 0, discount_pct: 0, discount_amount: 0, total: 361 }).before).toEqual([{ label: 'Subtotal', amount: 361 }]);
  });
  it.each([
    ['pagado', [['Pagado', 346.85]]],
    ['anticipo', [['Anticipo', 200], ['Saldo pendiente', 146.85]]],
    ['pendiente', [['Pendiente de pago', 346.85]]],
  ] as const)('siempre dice el estado del pago: %s', (payment_status, expected) => {
    expect(receiptLines({ ...base, payment_status }).after.map((l) => [l.label, l.amount])).toEqual(expected);
  });
});

it('el resguardo solo sale en órdenes que se recogen en sucursal', () => {
  expect(receiptTerms('mostrador').map((t) => t.title)).toEqual(['Resguardo de prendas', 'Cuidado de las prendas']);
  expect(receiptTerms('domicilio').map((t) => t.title)).toEqual(['Cuidado de las prendas']);
});

it.each([
  ['Edredón', 'pza', 2, 145, '2 pzas × $145.00 = $290.00', '2 piezas × $145.00'],
  ['Edredón', 'pza', 1, 1145, '1 pza × $1,145.00 = $1,145.00', '1 pieza × $1,145.00'],
  ['Planchado estándar – media docena', 'pza', 2, 75, '2 pzas × $75.00 = $150.00', '2 × $75.00'],
  ['Juego de sábanas individual', 'pza', 1, 60, '1 pza × $60.00 = $60.00', '1 × $60.00'],
  ['Lavado por kilo', 'kg', 3.5, 26, '3.5 kg × $26.00 = $91.00', '3.5 kg × $26.00'],
  ['Exprés', 'kg', 40.5, 35, '40 kg × $35.00 + 5×100g × $3.80 = $1,419.00', '40 kg × $35.00 + 5 × 100 g × $3.80'],
  ['Exprés', 'kg', 0.3, 35, '3×100g × $3.80 = $11.40', '3 × 100 g × $3.80'],
  ['Lavado por kilo', 'kg', 2, 26, '', '2 kg × $26.00'],
] as const)('fmtItemDetail: %s %s %s', (name, unit, qty, unit_price, breakdown, expected) => {
  expect(fmtItemDetail({ name, unit, qty, unit_price, breakdown })).toBe(expected);
});

it('fmtDelivery escribe el día completo y acepta entregas sin fecha u hora', () => {
  expect(fmtDelivery('2026-12-26', '17:00:00')).toMatchObject({ day: 'Sábado 26 de diciembre', time: expect.stringMatching(/^5:00/) as string });
  expect(fmtDelivery('2026-12-26', null).time).toBe('');
  expect(fmtDelivery(null, null)).toEqual({ day: 'Por confirmar', time: '' });
});
