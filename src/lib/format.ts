export function fmtMoney(n: number | null | undefined): string {
  return '$' + (Number(n) || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function fmtPhone(raw: string | null | undefined): string {
  const d = String(raw ?? '').replace(/\D/g, '');
  if (d.length === 10) return `${d.slice(0, 2)} ${d.slice(2, 6)} ${d.slice(6)}`;
  return raw ?? '';
}

export function fmtDateLabel(dateStr: string | null | undefined, timeStr?: string | null): string {
  if (!dateStr) return 'Por confirmar';
  const p = dateStr.split('-').map(Number);
  if (p.length !== 3 || p.some(Number.isNaN)) return dateStr;
  const d = new Date(p[0]!, p[1]! - 1, p[2]!);
  const txt = d.toLocaleDateString('es-MX', { weekday: 'short', day: '2-digit', month: 'short' });
  const time = timeStr ? timeStr.slice(0, 5) : '';
  return time ? `${txt} · ${time}` : txt;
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
