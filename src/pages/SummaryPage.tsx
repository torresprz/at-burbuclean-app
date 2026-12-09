import { useMemo, useState } from 'react';
import { QUICK_PERIODS, periodLabel, periodRange, type Period } from '../lib/period';
import { Sheet, SheetHeader } from '../components/Sheet';
import { fetchCashCuts, fetchOrdersForExport, fetchPaymentsForExport, useAudit, useCashCuts, useClientErrors, usePaymentsInRange, useSalesSummary, type CashCut, type PaymentRow } from '../data/api';
import { PAYMENT_METHODS, PAYMENT_METHOD_LABEL, PAYMENT_SHORT, ROLE_LABEL, SERVICE_TYPE_LABEL, STAGE_COLOR, STAGES, STATUS_LABEL } from '../lib/domain';
import { PageHeader } from '../components/Section';
import { useToast } from '../components/Toast';
import { Icon } from '../components/icons';
import { saveCsv, toCsv } from '../lib/csv';
import { fmtDayLabel, fmtMoney, fmtTimestamp, todayISO } from '../lib/format';
import type { PaymentMethod } from '../lib/domain';
import { errorMessage } from '../lib/supabase';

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
  const [custom, setCustom] = useState({ desde: todayISO(0), hasta: todayISO(0) });
  const [picking, setPicking] = useState(false);
  const range = useMemo(() => periodRange(period, custom), [period, custom]);
  const { from, to, fromDate, toDate } = range;
  const { data: sum, isLoading, error } = useSalesSummary(from, to);
  const { data: audit = [] } = useAudit(true);
  const { data: appErrors = [] } = useClientErrors(true);
  const { data: cuts = [] } = useCashCuts(fromDate, toDate);

  const counts = STAGES.map((st) => sum?.stages[st] ?? 0);
  const max = Math.max(1, ...counts);
  const methods = [
    ...PAYMENT_METHODS.map((m) => ({ key: m, label: PAYMENT_METHOD_LABEL[m], value: sum?.by_method[m] ?? 0 })),
    ...(sum?.by_method.sin_metodo ? [{ key: 'sin_metodo', label: 'Sin especificar', value: sum.by_method.sin_metodo }] : []),
  ];
  const show = (n: number | undefined) => (isLoading ? '—' : fmtMoney(n ?? 0));

  return (
    <>
      <PageHeader
        title="Resumen"
        hint="Ventas y cobros del negocio"
        action={
          <button type="button" className="btn btn-outline btn-sm date-filter" aria-label={`Filtrar por fechas: ${periodLabel(period, custom)}`} onClick={() => setPicking(true)}>
            <Icon.calendar /> <span>{periodLabel(period, custom)}</span>
          </button>
        }
      />
      <Sheet open={picking} onClose={() => setPicking(false)} label="Fechas">
        {picking && (
          <DateFilterPanel period={period} custom={custom} onClose={() => setPicking(false)}
            onPick={(p, c) => { setPeriod(p); if (c) setCustom(c); setPicking(false); }} />
        )}
      </Sheet>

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

      <PaymentsList from={from} to={to} />
      <CashCuts cuts={cuts} />
      <ExportCard period={period} range={{ ...range, custom }} />

      {appErrors.length > 0 && (
        <div className="card stack-sm">
          <div className="section-title today-late"><span>Errores de la app</span><span>{appErrors.length} en los últimos 7 días</span></div>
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


const dt = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString('sv').slice(0, 16) : '');

/** Descarga órdenes, cobros o cortes del periodo como CSV para Excel o el contador. */
function ExportCard({ period, range }: { period: Period; range: { from: string | null; to: string | null; fromDate: string | null; toDate: string | null; custom: { desde: string; hasta: string } } }) {
  const { from, to, fromDate, toDate } = range;
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const stamp = new Date().toLocaleDateString('sv');

  const run = async (kind: string, build: () => Promise<string>) => {
    setBusy(kind);
    try {
      const label = period === 'fechas' ? `${fromDate}_a_${toDate}` : period;
      await saveCsv(`burbuclean-${kind}-${label}-${stamp}.csv`, await build());
    } catch (err) {
      toast(errorMessage(err, 'No se pudo exportar'), true);
    } finally {
      setBusy(null);
    }
  };

  const orders = () => run('ordenes', async () => toCsv(await fetchOrdersForExport(from, to), [
    ['Folio', (o) => o.folio], ['Fecha', (o) => dt(o.created_at)], ['Cliente', (o) => o.customer_name], ['Teléfono', (o) => o.customer_phone],
    ['Servicio', (o) => SERVICE_TYPE_LABEL[o.service_type]], ['Descuento', (o) => o.discount_amount], ['Envío', (o) => o.delivery_fee],
    ['Total', (o) => o.total], ['Pago', (o) => PAYMENT_SHORT[o.payment_status]], ['Anticipo', (o) => o.advance_paid],
    ['Etapa', (o) => STATUS_LABEL[o.status]], ['Entrega', (o) => o.delivery_date], ['Atendió', (o) => o.created_by_name],
    ['Cancelada', (o) => dt(o.cancelled_at)], ['Motivo de cancelación', (o) => o.cancel_reason],
  ]));
  const payments = () => run('cobros', async () => toCsv(await fetchPaymentsForExport(from, to), [
    ['Fecha', (p) => dt(p.received_at)], ['Folio', (p) => p.orders?.folio], ['Cliente', (p) => p.orders?.customer_name],
    ['Monto', (p) => p.amount], ['Método', (p) => (p.method ? PAYMENT_METHOD_LABEL[p.method] : 'Sin especificar')],
    ['Cobró', (p) => p.received_by_name], ['Anulado', (p) => dt(p.voided_at)], ['Anuló', (p) => p.voided_by_name],
  ]));
  const cuts = () => run('cortes', async () => toCsv(await fetchCashCuts(fromDate, toDate), [
    ['Día', (c) => c.business_date], ['Fondo', (c) => c.opening_amount], ['Cobros en efectivo', (c) => c.cash_sales], ['Gastos y retiros', (c) => c.cash_out],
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
      <div className="section-title"><span>Exportar a Excel</span><span>{periodLabel(period, range.custom)}</span></div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
        {btn('ordenes', 'Órdenes', orders)}
        {btn('cobros', 'Cobros', payments)}
        {btn('cortes', 'Cortes', cuts)}
      </div>
    </div>
  );
}

type MethodFilter = 'todos' | PaymentMethod | 'sin_metodo';
const METHOD_CHIPS: { value: MethodFilter; label: string }[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'efectivo', label: 'Efectivo' },
  { value: 'tarjeta', label: 'Tarjeta' },
  { value: 'transferencia', label: 'Transferencia' },
];

/** Cada cobro del periodo, filtrable por método. Los anulados se ven tachados y no suman. */
function PaymentsList({ from, to }: { from: string | null; to: string | null }) {
  const { data: payments = [], isLoading } = usePaymentsInRange(from, to);
  const [method, setMethod] = useState<MethodFilter>('todos');
  const [all, setAll] = useState(false);
  const hasNoMethod = payments.some((p) => !p.method);
  const chips = hasNoMethod ? [...METHOD_CHIPS, { value: 'sin_metodo' as const, label: 'Sin especificar' }] : METHOD_CHIPS;
  const list = payments
    .filter((p: PaymentRow) => method === 'todos' || (method === 'sin_metodo' ? !p.method : p.method === method))
    .slice()
    .reverse();
  const valid = list.filter((p) => !p.voided_at);
  const total = valid.reduce((s, p) => s + Number(p.amount), 0);
  const shown = all ? list : list.slice(0, 20);

  return (
    <div className="card stack-sm">
      <div className="section-title"><span>Cobros</span><span>{isLoading ? '—' : `${valid.length} · ${fmtMoney(total)}`}</span></div>
      <div className="chip-scroll" role="group" aria-label="Filtrar por método de pago">
        {chips.map((c) => (
          <button key={c.value} type="button" className={'chip' + (method === c.value ? ' active' : '')} aria-pressed={method === c.value} onClick={() => setMethod(c.value)}>
            {c.label}
          </button>
        ))}
      </div>
      {!isLoading && !list.length && <div className="empty-state">No hay cobros con este filtro.</div>}
      <div className="stack-xs">
        {shown.map((p, i) => {
          const voided = !!p.voided_at;
          return (
            <div key={`${p.received_at}-${i}`} className="row-between" style={{ padding: '8px 0', borderBottom: '1px solid var(--divider)', gap: 8, opacity: voided ? 0.55 : 1 }}>
              <div style={{ minWidth: 0, fontSize: 12.5 }}>
                <strong>{p.orders ? `#${p.orders.folio} · ${p.orders.customer_name}` : '—'}</strong>
                <div style={{ color: 'var(--text-muted)', fontSize: 11.5, marginTop: 2 }}>
                  {fmtTimestamp(p.received_at)} · {p.method ? PAYMENT_METHOD_LABEL[p.method] : 'Sin especificar'}{p.received_by_name ? ` · ${p.received_by_name}` : ''}{voided ? ' · Anulado' : ''}
                </div>
              </div>
              <span className="mono" style={{ fontWeight: 800, flexShrink: 0, textDecoration: voided ? 'line-through' : undefined }}>{fmtMoney(Number(p.amount))}</span>
            </div>
          );
        })}
      </div>
      {list.length > 20 && (
        <button type="button" className="btn btn-ghost btn-xs" style={{ alignSelf: 'center' }} onClick={() => setAll((v) => !v)}>
          {all ? 'Ver menos' : `Ver los ${list.length}`}
        </button>
      )}
    </div>
  );
}

/** Un solo filtro de fechas: atajos y, si hace falta, un rango a mano. */
function DateFilterPanel({ period, custom, onPick, onClose }: {
  period: Period;
  custom: { desde: string; hasta: string };
  onPick: (p: Period, custom?: { desde: string; hasta: string }) => void;
  onClose: () => void;
}) {
  const [desde, setDesde] = useState(custom.desde);
  const [hasta, setHasta] = useState(custom.hasta);
  const today = todayISO(0);
  return (
    <div className="stack-sm">
      <SheetHeader title="Fechas" subtitle="¿Qué periodo quieres ver?" onClose={onClose} />
      <div className="stack-xs" role="group" aria-label="Periodos rápidos">
        {QUICK_PERIODS.map((q) => (
          <button key={q.value} type="button" className={'date-option' + (period === q.value ? ' active' : '')} aria-pressed={period === q.value} onClick={() => onPick(q.value)}>
            <span>{q.label}</span>{period === q.value && <Icon.check />}
          </button>
        ))}
      </div>
      <span className="label">Elegir fechas</span>
      <div className="grid-2">
        <div className="field">
          <label className="label" htmlFor="sum-desde">Desde</label>
          <input id="sum-desde" type="date" className="input" value={desde} max={today} onChange={(e) => e.target.value && setDesde(e.target.value)} />
        </div>
        <div className="field">
          <label className="label" htmlFor="sum-hasta">Hasta</label>
          <input id="sum-hasta" type="date" className="input" value={hasta} max={today} onChange={(e) => e.target.value && setHasta(e.target.value)} />
        </div>
      </div>
      <button type="button" className="btn btn-primary btn-full" onClick={() => onPick('fechas', { desde, hasta })}>Ver estas fechas</button>
    </div>
  );
}
