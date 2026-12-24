import { describe, expect, it } from 'vitest';
import { receiptLines, round2, type ReceiptOrder } from './domain';
import { fmtDelivery } from './format';

const base: ReceiptOrder = {
  folio: 1048, code: 'B8K4QX', customer_name: 'Ana', service_type: 'domicilio', delivery_fee: 40, delivery_date: null, delivery_time: null,
  items: [], subtotal: 361, discount_key: 'loyalty3', discount_amount: 54.15, total: 346.85, payment_status: 'anticipo', advance_paid: 200,
  customer_notes: '', status: 'recibido',
};
const sum = (o: ReceiptOrder) => round2(receiptLines(o).before.reduce((a, l) => a + l.amount, 0));

describe('receiptLines', () => {
  it('con descuento no muestra el descuento ni un subtotal que no cuadra', () => {
    expect(receiptLines(base).before).toEqual([{ label: 'Envío / Recolección', amount: 40 }]);
  });
  it('sin descuento, subtotal y envío suman el total', () => {
    const o = { ...base, discount_key: 'none' as const, discount_amount: 0, total: 401 };
    expect(sum(o)).toBe(o.total);
  });
  it('sin descuento ni envío solo muestra el subtotal', () => {
    expect(receiptLines({ ...base, delivery_fee: 0, discount_key: 'none', discount_amount: 0, total: 361 }).before).toEqual([{ label: 'Subtotal', amount: 361 }]);
  });
  it.each([
    ['pagado', [['Pagado', 346.85]]],
    ['anticipo', [['Anticipo', 200], ['Saldo pendiente', 146.85]]],
    ['pendiente', [['Pendiente de pago', 346.85]]],
  ] as const)('siempre dice el estado del pago: %s', (payment_status, expected) => {
    expect(receiptLines({ ...base, payment_status }).after.map((l) => [l.label, l.amount])).toEqual(expected);
  });
});

it('fmtDelivery escribe el día completo y acepta entregas sin fecha u hora', () => {
  expect(fmtDelivery('2026-12-26', '17:00:00')).toMatchObject({ day: 'Sábado 26 de diciembre', time: expect.stringMatching(/^5:00/) as string });
  expect(fmtDelivery('2026-12-26', null).time).toBe('');
  expect(fmtDelivery(null, null)).toEqual({ day: 'Por confirmar', time: '' });
});
