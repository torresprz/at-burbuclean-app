// Vista previa de importes en el navegador. La fuente de verdad es el servidor
// (private.calc_line / public.create_order); esta función replica la misma regla
// para mostrar el cálculo en vivo mientras se captura la nota.
import { round2, type DiscountType, type PaymentStatus, type ServiceType, type ServiceUnit } from './domain';
import { fmtMoney } from './format';

export interface PricedService {
  price: number;
  unit: ServiceUnit;
  extra_100g: number | null;
}

export interface LineCalc {
  qty: number;
  subtotal: number;
  breakdown: string;
}

const money = (n: number) => fmtMoney(n);

export function calculateServiceLine(svc: PricedService, qtyRaw: number | string): LineCalc {
  const qty = Math.max(0, Number(qtyRaw) || 0);
  const price = Number(svc.price) || 0;

  if (svc.unit === 'kg') {
    // Décimas enteras para evitar errores de punto flotante.
    const tenths = Math.round(qty * 10);
    const cleanKg = tenths / 10;
    const wholeKg = Math.floor(tenths / 10);
    const extraTenths = tenths % 10;
    const extra = svc.extra_100g;

    if (extra !== null && extra !== undefined && extraTenths > 0) {
      const subtotal = round2(round2(wholeKg * price) + round2(extraTenths * extra));
      const breakdown = wholeKg > 0
        ? `${wholeKg} kg × ${money(price)} + ${extraTenths}×100g × ${money(extra)} = ${money(subtotal)}`
        : `${extraTenths}×100g × ${money(extra)} = ${money(subtotal)}`;
      return { qty: cleanKg, subtotal, breakdown };
    }

    const subtotal = round2(cleanKg * price);
    return { qty: cleanKg, subtotal, breakdown: `${cleanKg} kg × ${money(price)} = ${money(subtotal)}` };
  }

  const intQty = Math.max(1, Math.round(qty));
  const subtotal = round2(intQty * price);
  return { qty: intQty, subtotal, breakdown: `${intQty} ${intQty === 1 ? 'pza' : 'pzas'} × ${money(price)} = ${money(subtotal)}` };
}

export interface DraftTotalsInput {
  lineSubtotals: number[];
  discountType: DiscountType;
  discountValue: number | string;
  serviceType: ServiceType;
  deliveryFee: number | string;
  paymentStatus: PaymentStatus;
  advancePaid: number | string;
}

export interface DraftTotals {
  subtotal: number;
  discountAmount: number;
  deliveryFee: number;
  total: number;
  advancePaid: number;
  balance: number;
}

export function computeTotals(input: DraftTotalsInput): DraftTotals {
  const subtotal = round2(input.lineSubtotals.reduce((a, b) => a + b, 0));
  // Sobre los servicios, no sobre el envío, y nunca más que su costo.
  const value = Math.max(0, Number(input.discountValue) || 0);
  const discountAmount = Math.min(subtotal, round2(input.discountType === 'porcentaje' ? subtotal * value / 100 : value));
  const deliveryFee = input.serviceType === 'domicilio' ? round2(Math.max(0, Number(input.deliveryFee) || 0)) : 0;
  const total = Math.max(0, round2(subtotal - discountAmount + deliveryFee));
  const advancePaid = input.paymentStatus === 'pagado'
    ? total
    : input.paymentStatus === 'anticipo'
      ? Math.min(total, Math.max(0, round2(Number(input.advancePaid) || 0)))
      : 0;
  return {
    subtotal,
    discountAmount,
    deliveryFee,
    total,
    advancePaid,
    balance: Math.max(0, round2(total - advancePaid)),
  };
}
