export type Period = 'hoy' | 'ayer' | 'semana' | 'mes' | 'fechas' | 'todo';

export const PERIODS: { value: Period; label: string }[] = [
  { value: 'hoy', label: 'Hoy' },
  { value: 'ayer', label: 'Ayer' },
  { value: 'semana', label: 'Semana' },
  { value: 'mes', label: 'Mes' },
  { value: 'fechas', label: 'Fechas' },
  { value: 'todo', label: 'Todo' },
];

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
