import type { OrderItem } from './domain';
import { formatPhone } from './phone';
import { isChristmasDay } from './season';

export function fmtMoney(n: number | null | undefined): string {
  const v = Number(n) || 0;
  return (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Unidad para mostrar: «kg», «pieza» o «piezas». Vacía en docenas y juegos, porque parecerían prendas sueltas. */
export function unitLabel(it: Pick<OrderItem, 'name' | 'unit'>, qty = 1): string {
  if (it.unit === 'kg') return 'kg';
  return /docena|juego/i.test(it.name) ? '' : qty === 1 ? 'pieza' : 'piezas';
}

/** Cantidad con su unidad: «2 piezas», «3.5 kg», «1» (docena). */
export const fmtQty = (it: Pick<OrderItem, 'name' | 'unit' | 'qty'>): string => `${it.qty} ${unitLabel(it, it.qty)}`.trim();

/**
 * Cantidad y precio de un servicio en la nota: «2 piezas × $145.00», «3.5 kg × $26.00».
 * El importe no se repite (va a la derecha).
 */
export function fmtItemDetail(it: Pick<OrderItem, 'name' | 'unit' | 'qty' | 'unit_price' | 'breakdown'>): string {
  if (it.unit === 'kg') {
    return it.breakdown.replace(/ = \$[\d.,]+$/, '').replace(/×100g/g, ' × 100 g') || `${fmtQty(it)} × ${fmtMoney(it.unit_price)}`;
  }
  return `${fmtQty(it)} × ${fmtMoney(it.unit_price)}`;
}

/** @see formatPhone — se mantiene el nombre por compatibilidad. */
export const fmtPhone = formatPhone;

export function fmtDateLabel(dateStr: string | null | undefined, timeStr?: string | null): string {
  if (!dateStr) return 'Por confirmar';
  const p = dateStr.split('-').map(Number);
  if (p.length !== 3 || p.some(Number.isNaN)) return dateStr;
  const d = new Date(p[0]!, p[1]! - 1, p[2]!);
  const txt = d.toLocaleDateString('es-MX', { weekday: 'short', day: '2-digit', month: 'short' });
  const time = timeStr ? timeStr.slice(0, 5) : '';
  return time ? `${txt} · ${time}` : txt;
}

/** Día completo, sin abreviar: «Sábado 26 de diciembre». */
export function fmtLongDay(d: Date): string {
  const s = d.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Entrega en la nota: { day: «Sábado 26 de diciembre», time: «5:00 p.m.» }. */
export function fmtDelivery(dateStr: string | null | undefined, timeStr?: string | null): { day: string; time: string } {
  const d = new Date(`${dateStr}T${timeStr ? timeStr.slice(0, 5) : '12:00'}:00`);
  if (!dateStr || Number.isNaN(d.getTime())) return { day: 'Por confirmar', time: '' };
  const time = timeStr ? d.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit', hour12: true }) : '';
  return { day: fmtLongDay(d), time };
}

/** Fecha (sin hora) de un timestamp ISO en hora local: "vie 04 dic". */
export function fmtDayLabel(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('es-MX', { weekday: 'short', day: '2-digit', month: 'short' });
}

/** Encabezado de día para planear: «Mañana» o «Miércoles 9 de diciembre». */
export function fmtUpcomingDay(dateISO: string, todayISOStr: string): string {
  const d = new Date(`${dateISO}T12:00:00`);
  const t = new Date(`${todayISOStr}T12:00:00`);
  if (Math.round((d.getTime() - t.getTime()) / 86_400_000) === 1) return 'Mañana';
  return fmtLongDay(d);
}

export function fmtTimestamp(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const t = d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: true });
  if (d.toDateString() === new Date().toDateString()) return `Hoy ${t}`;
  return `${d.toLocaleDateString('es-MX', { day: '2-digit', month: 'short' })} ${t}`;
}

/** Fecha local en formato YYYY-MM-DD desplazada N días. */
export function todayISO(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Días del año en que no se abre (MM-DD). */
const HOLIDAYS: Record<string, string> = { '12-25': 'el 25 de diciembre', '01-01': 'el 1 de enero' };

/** Por qué no hay entregas en esa fecha YYYY-MM-DD («en domingo», «el 25 de diciembre») o null si sí hay. */
export function closedOn(iso: string): string | null {
  return HOLIDAYS[iso.slice(5)] ?? (new Date(`${iso}T12:00:00`).getDay() === 0 ? 'en domingo' : null);
}

/** Siguiente día con entregas a partir de hoy + N días (salta domingos y días festivos). */
export function nextDeliveryISO(offsetDays = 1): string {
  let days = offsetDays;
  while (closedOn(todayISO(days))) days++;
  return todayISO(days);
}

/** "hoy", "ayer", "hace 3 días", "hace 2 meses". */
export function fmtRelative(iso: string | null | undefined): string {
  if (!iso) return '';
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return 'hoy';
  if (days === 1) return 'ayer';
  if (days < 30) return `hace ${days} días`;
  const months = Math.floor(days / 30);
  if (months < 12) return months === 1 ? 'hace 1 mes' : `hace ${months} meses`;
  const years = Math.floor(months / 12);
  return years === 1 ? 'hace 1 año' : `hace ${years} años`;
}

/** Iniciales para avatares: «Abraham Torres» → «AT». */
export const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?';

/** Para campos de dinero: solo dígitos y un punto con hasta 2 decimales. */
export const moneyInput = (v: string) => {
  const [int, ...rest] = v.replace(/[^\d.]/g, '').split('.');
  return rest.length ? `${int}.${rest.join('').slice(0, 2)}` : int ?? '';
};

/** Saludo según la hora del celular; «Feliz Navidad» el 24 y 25 de diciembre. */
export function greeting(now = new Date()): string {
  if (isChristmasDay(now)) return 'Feliz Navidad';
  const h = now.getHours();
  return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
}

export const firstName = (full: string) => full.trim().split(/\s+/)[0] || full;

/** Solo dígitos (y un punto decimal si se permite). */
export const onlyNumber = (v: string, decimals: boolean) => {
  const clean = v.replace(decimals ? /[^\d.]/g : /\D/g, '');
  if (!decimals) return clean;
  const [int, ...rest] = clean.split('.');
  return rest.length ? `${int}.${rest.join('').slice(0, 2)}` : int!;
};
