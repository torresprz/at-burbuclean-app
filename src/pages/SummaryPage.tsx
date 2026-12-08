import { useMemo, useState } from 'react';
import { useAudit, useClientErrors, useSalesSummary } from '../data/api';
import { PAYMENT_METHODS, PAYMENT_METHOD_LABEL, ROLE_LABEL, STAGE_COLOR, STAGES, STATUS_LABEL } from '../lib/domain';
import { PageHeader } from '../components/Section';
import { fmtMoney, fmtTimestamp } from '../lib/format';

type Period = 'hoy' | 'semana' | 'mes' | 'todo';
const PERIODS: { value: Period; label: string }[] = [
  { value: 'hoy', label: 'Hoy' },
  { value: 'semana', label: 'Semana' },
  { value: 'mes', label: 'Mes' },
  { value: 'todo', label: 'Todo' },
];

/** Inicio del periodo en la hora local del celular (semana desde el lunes). */
function periodStart(p: Period, now = new Date()): string | null {
  if (p === 'todo') return null;
  const d = new Date(now.getFullYear(), now.getMonth(), p === 'mes' ? 1 : now.getDate());
  if (p === 'semana') d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.toISOString();
}

function Kpi({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="card">
      <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>{label}</div>
      <div className="mono" style={{ fontSize: 19, fontWeight: 800, color, marginTop: 4 }}>{value}</div>
    </div>
  );
}

export function SummaryPage() {
  const [period, setPeriod] = useState<Period>('hoy');
  const from = useMemo(() => periodStart(period), [period]);
  const { data: sum, isLoading, error } = useSalesSummary(from, null);
  const { data: audit = [] } = useAudit(true);
  const { data: appErrors = [] } = useClientErrors(true);

  const counts = STAGES.map((st) => sum?.stages[st] ?? 0);
  const max = Math.max(1, ...counts);
  const methods = [
    ...PAYMENT_METHODS.map((m) => ({ key: m, label: PAYMENT_METHOD_LABEL[m], value: sum?.by_method[m] ?? 0 })),
    ...(sum?.by_method.sin_metodo ? [{ key: 'sin_metodo', label: 'Sin especificar', value: sum.by_method.sin_metodo }] : []),
  ];
  const show = (n: number | undefined) => (isLoading ? '—' : fmtMoney(n ?? 0));

  return (
    <>
      <PageHeader title="Resumen" hint="Ventas y cobros del negocio" />

      <div className="seg seg-4" role="group" aria-label="Periodo">
        {PERIODS.map((p) => (
          <button key={p.value} type="button" className={'seg-btn' + (period === p.value ? ' active' : '')} aria-pressed={period === p.value} onClick={() => setPeriod(p.value)}>
            {p.label}
          </button>
        ))}
      </div>

      {error && <div className="card empty-state">No se pudo cargar el resumen.</div>}

      <div className="grid-2">
        <Kpi label="Vendido" value={show(sum?.sold)} color="var(--brand-blue)" />
        <Kpi label="Cobrado" value={show(sum?.collected)} color="var(--ok)" />
        <Kpi label="Por cobrar (total)" value={show(sum?.pending)} color="var(--warn)" />
        <Kpi label="Ticket promedio" value={show(sum?.avg_ticket)} />
      </div>

      <div className="card stack-sm">
        <div className="section-title"><span>Cobrado por método</span><span>{show(sum?.collected)}</span></div>
        {methods.map((m) => (
          <div key={m.key} className="row-between" style={{ fontSize: 13.5 }}>
            <span style={{ fontWeight: 600, color: 'var(--text-2)' }}>{m.label}</span>
            <span className="mono" style={{ fontWeight: 700 }}>{show(m.value)}</span>
          </div>
        ))}
      </div>

      <div className="card stack-sm">
        <div className="section-title"><span>Órdenes por etapa</span><span>{sum?.orders ?? 0} en el periodo</span></div>
        {STAGES.map((st, i) => (
          <div key={st} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ width: 76, fontSize: 12.5, fontWeight: 600, color: 'var(--text-2)' }}>{STATUS_LABEL[st]}</span>
            <div className="bar-track" role="img" aria-label={`${STATUS_LABEL[st]}: ${counts[i]}`}>
              <div className="bar-fill" style={{ width: `${Math.round(((counts[i] ?? 0) / max) * 100)}%`, background: STAGE_COLOR[st] }} />
            </div>
            <span className="mono" style={{ width: 22, textAlign: 'right', fontSize: 12.5, fontWeight: 700 }}>{counts[i]}</span>
          </div>
        ))}
      </div>

      {appErrors.length > 0 && (
        <div className="card stack-sm">
          <div className="section-title today-late"><span>Errores de la app</span><span>{appErrors.length} en 7 días</span></div>
          <div className="stack-xs">
            {appErrors.map((e) => (
              <div key={e.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--divider)', fontSize: 12 }}>
                <div className="row-between" style={{ gap: 8 }}>
                  <strong style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{e.message}</strong>
                  <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)', flexShrink: 0 }}>{fmtTimestamp(e.at)}</span>
                </div>
                <div style={{ color: 'var(--text-muted)', fontSize: 11.5, marginTop: 2 }}>
                  {e.actor_name || '—'} · {e.url || '—'} · v{e.version || '?'}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card stack-sm">
        <div className="section-title"><span>Actividad reciente</span><span>{audit.length} eventos</span></div>
        <div className="stack-xs">
          {!audit.length && <div className="empty-state">Aún no hay actividad registrada.</div>}
          {audit.map((ev) => (
            <div key={ev.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--divider)', fontSize: 12 }}>
              <div className="row-between">
                <strong>{ev.action}</strong>
                <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{fmtTimestamp(ev.at)}</span>
              </div>
              <div style={{ color: 'var(--text-muted)', fontSize: 11.5, marginTop: 2 }}>
                {ev.actor_name || (ev.actor ? ROLE_LABEL[ev.actor] : 'Sistema')} · {ev.folio ? `#${ev.folio}` : '—'}{ev.detail ? ` · ${ev.detail}` : ''}
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
