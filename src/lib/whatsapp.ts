import type { ReceiptOrder } from './domain';

/** Liga pública de seguimiento: <app>/#/seguimiento/<folio>/<clave> */
export function trackUrl(o: Pick<ReceiptOrder, 'folio' | 'code'>): string {
  const base = window.location.origin + window.location.pathname;
  return `${base}#/seguimiento/${o.folio}/${o.code}`;
}
