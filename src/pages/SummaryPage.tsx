import { useMemo, useState } from 'react';
import { fetchCashCuts, fetchOrdersForExport, fetchPaymentsForExport, useAudit, useCashCuts, useClientErrors, useSalesSummary, type CashCut } from '../data/api';
import { PAYMENT_METHODS, PAYMENT_METHOD_LABEL, PAYMENT_SHORT, ROLE_LABEL, SERVICE_TYPE_LABEL, STAGE_COLOR, STAGES, STATUS_LABEL } from '../lib/domain';
import { PageHeader } from '../components/Section';
import { useToast } from '../components/Toast';
import { Icon } from '../components/icons';
import { saveCsv, toCsv } from '../lib/csv';
import { fmtDayLabel, fmtMoney, fmtTimestamp } from '../lib/format';
import { errorMessage } from '../lib/supabase';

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
  const fromDate = from ? new Date(from).toLocaleDateString('sv') : null;
  const { data: cuts = [] } = useCashCuts(fromDate);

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

      <CashCuts cuts={cuts} />
      <ExportCard period={period} from={from} fromDate={fromDate} />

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

const diffTone = (d: number) => (d === 0 ? 'ok' : d > 0 ? 'over' : 'short');
const diffText = (d: number) => (d === 0 ? 'Cuadra' : d > 0 ? `Sobran ${fmtMoney(d)}` : `Faltan ${fmtMoney(-d)}`);

/** Cortes del periodo con su diferencia; los faltantes saltan a la vista. */
function CashCuts({ cuts }: { cuts: CashCut[] }) {
  const [all, setAll] = useState(false);
  const net = cuts.reduce((s, c) => s + (c.difference ?? 0), 0);
  const shown = all ? cuts : cuts.slice(0, 7);
  return (
    <div className="card stack-sm">
      <div className="section-title"><span>Cortes de caja</span><span>{cuts.length ? `${cuts.length} · neto ${net === 0 ? '$0.00' : diffText(Math.round(net * 100) / 100).toLowerCase()}` : 'Sin cortes'}</span></div>
      {!cuts.length && <div className="empty-state">No hay cortes en este periodo.</div>}
      <div className="stack-xs">
        {shown.map((c) => {
          const d = c.difference ?? 0;
          return (
            <div key={c.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--divider)', fontSize: 12.5 }}>
              <div className="row-between">
                <strong>{fmtDayLabel(`${c.business_date}T12:00:00`)}</strong>
                <span className={`cash-diff-inline ${diffTone(d)}`}>{diffText(d)}</span>
              </div>
              <div style={{ color: 'var(--text-muted)', fontSize: 11.5, marginTop: 2 }}>
                Fondo {fmtMoney(c.opening_amount)} · Esperado {fmtMoney(c.expected_amount)} · Contado {fmtMoney(c.counted_amount)} · {c.closed_by_name || '—'}
                {c.notes ? ` · ${c.notes}` : ''}
              </div>
            </div>
          );
        })}
      </div>
      {cuts.length > 7 && (
        <button type="button" className="btn btn-ghost btn-xs" style={{ alignSelf: 'center' }} onClick={() => setAll((v) => !v)}>
          {all ? 'Ver menos' : `Ver los ${cuts.length}`}
        </button>
      )}
    </div>
  );
}

const PERIOD_FILE: Record<Period, string> = { hoy: 'hoy', semana: 'semana', mes: 'mes', todo: 'todo' };
const dt = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString('sv').slice(0, 16) : '');

/** Descarga órdenes, cobros o cortes del periodo como CSV para Excel o el contador. */
function ExportCard({ period, from, fromDate }: { period: Period; from: string | null; fromDate: string | null }) {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const stamp = new Date().toLocaleDateString('sv');

  const run = async (kind: string, build: () => Promise<string>) => {
    setBusy(kind);
    try {
      await saveCsv(`burbuclean-${kind}-${PERIOD_FILE[period]}-${stamp}.csv`, await build());
    } catch (err) {
      toast(errorMessage(err, 'No se pudo exportar'), true);
    } finally {
      setBusy(null);
    }
  };

  const orders = () => run('ordenes', async () => toCsv(await fetchOrdersForExport(from), [
    ['Folio', (o) => o.folio], ['Fecha', (o) => dt(o.created_at)], ['Cliente', (o) => o.customer_name], ['Teléfono', (o) => o.customer_phone],
    ['Servicio', (o) => SERVICE_TYPE_LABEL[o.service_type]], ['Descuento', (o) => o.discount_amount], ['Envío', (o) => o.delivery_fee],
    ['Total', (o) => o.total], ['Pago', (o) => PAYMENT_SHORT[o.payment_status]], ['Anticipo', (o) => o.advance_paid],
    ['Etapa', (o) => STATUS_LABEL[o.status]], ['Entrega', (o) => o.delivery_date], ['Atendió', (o) => o.created_by_name],
    ['Cancelada', (o) => dt(o.cancelled_at)], ['Motivo cancelación', (o) => o.cancel_reason],
  ]));
  const payments = () => run('cobros', async () => toCsv(await fetchPaymentsForExport(from), [
    ['Fecha', (p) => dt(p.received_at)], ['Folio', (p) => p.orders?.folio], ['Cliente', (p) => p.orders?.customer_name],
    ['Monto', (p) => p.amount], ['Método', (p) => (p.method ? PAYMENT_METHOD_LABEL[p.method] : 'Sin especificar')],
    ['Cobró', (p) => p.received_by_name], ['Anulado', (p) => dt(p.voided_at)], ['Anuló', (p) => p.voided_by_name],
  ]));
  const cuts = () => run('cortes', async () => toCsv(await fetchCashCuts(fromDate), [
    ['Día', (c) => c.business_date], ['Fondo', (c) => c.opening_amount], ['Cobros efectivo', (c) => c.cash_sales], ['Gastos y retiros', (c) => c.cash_out],
    ['Esperado', (c) => c.expected_amount], ['Contado', (c) => c.counted_amount], ['Diferencia', (c) => c.difference],
    ['Abrió', (c) => c.opened_by_name], ['Cortó', (c) => c.closed_by_name], ['Hora del corte', (c) => dt(c.closed_at)], ['Nota', (c) => c.notes],
  ]));

  const btn = (kind: string, label: string, onClick: () => void) => (
    <button type="button" className="btn btn-outline btn-sm" disabled={busy !== null} onClick={onClick}>
      <Icon.download /> <span>{busy === kind ? 'Preparando…' : label}</span>
    </button>
  );

  return (
    <div className="card stack-sm">
      <div className="section-title"><span>Exportar a Excel</span><span>{PERIODS.find((p) => p.value === period)?.label}</span></div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
        {btn('ordenes', 'Órdenes', orders)}
        {btn('cobros', 'Cobros', payments)}
        {btn('cortes', 'Cortes', cuts)}
      </div>
    </div>
  );
}
