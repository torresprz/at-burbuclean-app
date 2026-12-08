import type { ReceiptOrder } from './domain';

/** Liga pública de seguimiento: <app>/#/seguimiento/<folio>/<clave> */
export function trackUrl(o: Pick<ReceiptOrder, 'folio' | 'code'>): string {
  const base = window.location.origin + window.location.pathname;
  return `${base}#/seguimiento/${o.folio}/${o.code}`;
}

/** Liga de WhatsApp para avisar al cliente que su orden está lista. null si no hay teléfono válido. */
export function readyWhatsAppUrl(o: Pick<ReceiptOrder, 'folio' | 'code' | 'customer_name' | 'customer_phone'>): string | null {
  const digits = (o.customer_phone ?? '').replace(/\D/g, '');
  if (digits.length < 10) return null;
  const phone = digits.length === 10 ? `52${digits}` : digits;
  const first = o.customer_name.trim().split(/\s+/)[0] ?? '';
  const text = `Hola${first ? ` ${first}` : ''}, tu orden #${o.folio} ya está lista para recoger. Puedes verla aquí: ${trackUrl(o)}`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}
