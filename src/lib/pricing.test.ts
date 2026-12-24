import { describe, expect, it } from 'vitest';
import { calculateServiceLine, computeTotals } from './pricing';

const kg = { price: 26, unit: 'kg' as const, extra_100g: null };
const kgExpress = { price: 35, unit: 'kg' as const, extra_100g: 3.8 };
const pza = { price: 145, unit: 'pza' as const, extra_100g: null };

describe('calculateServiceLine', () => {
  it('cobra kilos con decimales a precio por kg', () => {
    expect(calculateServiceLine(kg, 3.5)).toEqual({ qty: 3.5, subtotal: 91, breakdown: '3.5 kg × $26.00 = $91.00' });
  });

  it('aplica tarifa por 100 g cuando el servicio la tiene', () => {
    expect(calculateServiceLine(kgExpress, 4.5)).toEqual({
      qty: 4.5,
      subtotal: 159,
      breakdown: '4 kg × $35.00 + 5×100g × $3.80 = $159.00',
    });
  });

  it('menos de 1 kg con tarifa 100 g', () => {
    expect(calculateServiceLine(kgExpress, 0.3)).toEqual({ qty: 0.3, subtotal: 11.4, breakdown: '3×100g × $3.80 = $11.40' });
  });

  it('kilos exactos no usan tarifa 100 g', () => {
    expect(calculateServiceLine(kgExpress, 3).breakdown).toBe('3 kg × $35.00 = $105.00');
  });

  it('redondea a décimas para evitar errores de punto flotante', () => {
    expect(calculateServiceLine(kg, 0.1 + 0.2).qty).toBe(0.3);
  });

  it('piezas: mínimo 1 y enteras', () => {
    expect(calculateServiceLine(pza, 0)).toMatchObject({ qty: 1, subtotal: 145, breakdown: '1 pza × $145.00 = $145.00' });
    expect(calculateServiceLine(pza, 2.6)).toMatchObject({ qty: 3, subtotal: 435, breakdown: '3 pzas × $145.00 = $435.00' });
  });
});

describe('computeTotals', () => {
  const base = { discountType: 'pesos' as const, discountValue: '', serviceType: 'mostrador' as const, deliveryFee: 0, paymentStatus: 'pendiente' as const, advancePaid: 0 };

  it('sin capturar descuento no descuenta nada', () => {
    expect(computeTotals({ ...base, lineSubtotals: [181] })).toMatchObject({ discountAmount: 0, total: 181 });
  });

  it.each([
    ['porcentaje', '15', 27.15, 183.85],
    ['pesos', '30.5', 30.5, 180.5],
    ['pesos', '999', 181, 30], // nunca descuenta el envío
    ['porcentaje', '100', 181, 30],
  ] as const)('descuento en %s de %s', (discountType, discountValue, discountAmount, total) => {
    const t = computeTotals({ ...base, serviceType: 'domicilio', deliveryFee: 30, lineSubtotals: [91, 90], discountType, discountValue });
    expect(t).toMatchObject({ subtotal: 181, discountAmount, total });
  });

  it('suma envío solo en servicio a domicilio', () => {
    expect(computeTotals({ ...base, lineSubtotals: [100], deliveryFee: 30 }).total).toBe(100);
    expect(computeTotals({ ...base, serviceType: 'domicilio', lineSubtotals: [100], deliveryFee: 30 }).total).toBe(130);
  });

  it('el anticipo nunca excede el total', () => {
    const t = computeTotals({ ...base, lineSubtotals: [100], paymentStatus: 'anticipo', advancePaid: 500 });
    expect(t).toMatchObject({ advancePaid: 100, balance: 0 });
  });

  it('pagado liquida todo', () => {
    const t = computeTotals({ ...base, lineSubtotals: [304], paymentStatus: 'pagado' });
    expect(t).toMatchObject({ advancePaid: 304, balance: 0 });
  });
});
