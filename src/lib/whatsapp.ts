import { DISCOUNTS, PAYMENT_LABEL, orderBalance, type PublicSettings, type ReceiptOrder } from './domain';
import { fmtDateLabel, fmtMoney } from './format';

/** Liga pública de seguimiento: <app>/#/seguimiento/<folio>/<clave> */
export function trackUrl(o: Pick<ReceiptOrder, 'folio' | 'code'>): string {
  const base = window.location.origin + window.location.pathname;
  return `${base}#/seguimiento/${o.folio}/${o.code}`;
}

export function waUrl(phone: string | null | undefined, text: string): string {
  const d = String(phone ?? '').replace(/\D/g, '');
  const full = d.length === 10 ? '521' + d : d.length >= 11 ? d : '';
  const q = `?text=${encodeURIComponent(text)}`;
  return full ? `https://wa.me/${full}${q}` : `https://wa.me/${q}`;
}

export function buildWaText(o: ReceiptOrder, s: PublicSettings): string {
  const bal = orderBalance(o);
  const link = trackUrl(o);
  const folio = `#${o.folio}`;

  if (o.status === 'listo') {
    let m = `Hola ${o.customer_name}, tu pedido *${folio}* en *${s.business_name}* ya está *LISTO*.\n\n`;
    m += bal <= 0 ? `*Pago:* Liquidado\n` : `*Saldo pendiente:* ${fmtMoney(bal)}\n`;
    if (bal > 0 && s.bank_clabe) m += `Transferencia (${s.bank_name || 'Banco'}): CLABE ${s.bank_clabe}\n`;
    m += o.service_type === 'domicilio'
      ? `\nConfírmanos horario para realizar tu entrega a domicilio.`
      : `\nYa puedes pasar por tus prendas (${s.hours}).`;
    m += `\n\nConsulta en vivo (Folio *${o.folio}* · Clave *${o.code}*):\n${link}`;
    return m;
  }

  const lines = o.items.map((i) => `• ${i.qty} ${i.unit} ${i.name}: ${fmtMoney(i.subtotal)}`).join('\n');
  let m = `Hola ${o.customer_name}, te compartimos tu nota de *${s.business_name}*.\n\n*Folio:* ${folio} | *Clave:* ${o.code}\n${lines}\n`;
  if (o.discount_amount > 0) m += `Descuento (${DISCOUNTS[o.discount_key].label}): -${fmtMoney(o.discount_amount)}\n`;
  if (o.delivery_fee > 0) m += `Envío / Recolección: ${fmtMoney(o.delivery_fee)}\n`;
  m += `\n*Total:* ${fmtMoney(o.total)} (${PAYMENT_LABEL[o.payment_status]})`;
  if (o.payment_status === 'anticipo') m += `\nAnticipo: ${fmtMoney(o.advance_paid)} · Saldo: ${fmtMoney(bal)}`;
  m += `\n*Entrega estimada:* ${fmtDateLabel(o.delivery_date, o.delivery_time)}`;
  if (bal > 0 && s.bank_clabe) m += `\n\nTransferencia (${s.bank_name || 'Banco'}): CLABE ${s.bank_clabe}`;
  m += `\n\nSigue el estatus de tu ropa en vivo:\n${link}`;
  return m;
}
