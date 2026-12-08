export type Period = 'hoy' | 'ayer' | 'semana' | 'mes' | 'fechas' | 'todo';

/** Atajos del filtro de fechas (el rango a mano va aparte). */
export const QUICK_PERIODS: { value: Exclude<Period, 'fechas'>; label: string }[] = [
  { value: 'hoy', label: 'Hoy' },
  { value: 'ayer', label: 'Ayer' },
  { value: 'semana', label: 'Esta semana' },
  { value: 'mes', label: 'Este mes' },
  { value: 'todo', label: 'Todo' },
];

const short = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }).replace('.', '');

/** Texto del filtro: «Hoy», «Este mes», «5 dic» o «1 dic – 3 dic». */
export function periodLabel(p: Period, custom: { desde: string; hasta: string }): string {
  if (p !== 'fechas') return QUICK_PERIODS.find((q) => q.value === p)!.label;
  const [a, b] = custom.desde <= custom.hasta ? [custom.desde, custom.hasta] : [custom.hasta, custom.desde];
  return a === b ? short(a) : `${short(a)} – ${short(b)}`;
}

/** Rango de un periodo: momentos [from, to) en ISO y días [fromDate, toDate] inclusive. null = sin límite. */
export interface Range { from: string | null; to: string | null; fromDate: string | null; toDate: string | null }

const day = (d: Date) => d.toLocaleDateString('sv');
const midnight = (iso: string) => new Date(`${iso}T00:00:00`);
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** Calcula el rango en la hora local del celular (la semana empieza el lunes). */
export function periodRange(p: Period, custom: { desde: string; hasta: string }, now = new Date()): Range {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let start: Date | null;
  let endExcl: Date | null = null;
  switch (p) {
    case 'todo': return { from: null, to: null, fromDate: null, toDate: null };
    case 'hoy': start = today; break;
    case 'ayer': start = addDays(today, -1); endExcl = today; break;
    case 'semana': start = addDays(today, -((today.getDay() + 6) % 7)); break;
    case 'mes': start = new Date(today.getFullYear(), today.getMonth(), 1); break;
    case 'fechas': {
      const [a, b] = custom.desde <= custom.hasta ? [custom.desde, custom.hasta] : [custom.hasta, custom.desde];
      start = midnight(a);
      endExcl = addDays(midnight(b), 1);
      break;
    }
  }
  return {
    from: start.toISOString(),
    to: endExcl ? endExcl.toISOString() : null,
    fromDate: day(start),
    toDate: endExcl ? day(addDays(endExcl, -1)) : null,
  };
}
