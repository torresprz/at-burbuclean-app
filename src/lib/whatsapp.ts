import type { ReceiptOrder } from './domain';
import { isValidPhone, normalizePhone } from './phone';

/** Liga pública de seguimiento: <app>/#/seguimiento/<folio>/<clave> */
export function trackUrl(o: Pick<ReceiptOrder, 'folio' | 'code'>): string {
  const base = window.location.origin + window.location.pathname;
  return `${base}#/seguimiento/${o.folio}/${o.code}`;
}

/** Liga para abrir el chat de WhatsApp. null si no hay teléfono válido. */
export function chatUrl(phone: string | undefined): string | null {
  const n = normalizePhone(phone);
  return isValidPhone(n) ? `https://wa.me/${n.length === 10 ? `52${n}` : n}` : null;
}

/** Liga de WhatsApp para avisar al cliente que su orden está lista. null si no hay teléfono válido. */
export function readyWhatsAppUrl(o: Pick<ReceiptOrder, 'folio' | 'customer_name' | 'customer_phone'>, daysWaiting?: number): string | null {
  const chat = chatUrl(o.customer_phone);
  if (!chat) return null;
  const first = o.customer_name.trim().split(/\s+/)[0] ?? '';
  const hi = `Hola${first ? ` ${first}` : ''}`;
  const text = daysWaiting
    ? `${hi}, te recordamos que tu orden #${o.folio} está lista para recoger desde hace ${daysWaiting} días.`
    : `${hi}, tu orden #${o.folio} ya está lista para recoger.`;
  return `${chat}?text=${encodeURIComponent(text)}`;
}
