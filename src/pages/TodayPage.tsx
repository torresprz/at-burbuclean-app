import { CashCard } from '../components/CashCard';
import { Icon } from '../components/icons';
import { Mascot } from '../components/Mascot';
import { PageHeader } from '../components/Section';
import { useToast } from '../components/Toast';
import { useOrders, useSetOrderStatus } from '../data/api';
import { STAGES, STATUS_LABEL, workForToday, type Order } from '../lib/domain';
import { fmtDateLabel, todayISO } from '../lib/format';
import { errorMessage } from '../lib/supabase';

/** Lo que hay que lavar hoy: órdenes sin terminar con entrega hoy o ya atrasadas. */
export function TodayPage() {
  const { data: orders = [], isLoading, error } = useOrders();
  const { late, today } = workForToday(orders, todayISO(0));
  const total = late.length + today.length;

  return (
    <>
      <PageHeader title="Hoy" hint={isLoading ? 'Cargando…' : total === 0 ? 'Todo al día' : `${total} ${total === 1 ? 'orden' : 'órdenes'} por terminar`} />

      <CashCard />

      {isLoading && [0, 1].map((i) => <div key={i} className="card"><div className="skeleton" style={{ height: 110 }} /></div>)}
      {error && <div className="card empty-state">{errorMessage(error, 'No se pudieron cargar las órdenes.')}</div>}
      {!isLoading && !error && total === 0 && (
        <div className="card today-empty">
          <Mascot mood="happy" />
          <strong>¡Todo al día!</strong>
          <span>No hay nada pendiente para hoy ni atrasado.</span>
        </div>
      )}

      {late.length > 0 && <TodayGroup title="Atrasadas" tone="late" orders={late} />}
      {today.length > 0 && <TodayGroup title="Para hoy" tone="today" orders={today} />}
    </>
  );
}

function TodayGroup({ title, tone, orders }: { title: string; tone: 'late' | 'today'; orders: Order[] }) {
  return (
    <section className="stack-sm">
      <div className={`section-title today-${tone}`}><span>{title}</span><span>{orders.length}</span></div>
      {orders.map((o) => <TodayCard key={o.id} order={o} late={tone === 'late'} />)}
    </section>
  );
}

function TodayCard({ order: o, late }: { order: Order; late: boolean }) {
  const toast = useToast();
  const setStatus = useSetOrderStatus();
  const next = STAGES[STAGES.indexOf(o.status) + 1];

  const advance = () => {
    if (!next) return;
    setStatus.mutate({ id: o.id, status: next }, {
      onSuccess: () => toast(`#${o.folio} ahora está en ${STATUS_LABEL[next]}`),
      onError: (err) => toast(errorMessage(err), true),
    });
  };

  return (
    <article className={'card stack-sm' + (late ? ' today-card-late' : '')}>
      <div className="row-between" style={{ alignItems: 'flex-start' }}>
        <div style={{ minWidth: 0 }}>
          <div className="row-wrap">
            <strong className="order-customer">{o.customer_name}</strong>
            <span className="mono folio-tag">#{o.folio}</span>
          </div>
          <div className="order-meta" style={late ? { color: 'var(--danger)', fontWeight: 700 } : undefined}>
            {late ? 'Debía entregarse ' : 'Entrega '}{fmtDateLabel(o.delivery_date, o.delivery_time)}
          </div>
        </div>
        <span className={`pill pill-${STATUS_LABEL[o.status]}`}>{STATUS_LABEL[o.status]}</span>
      </div>

      <ul className="today-items">
        {o.items.map((i, idx) => (
          <li key={idx}><span className="mono">{i.qty} {i.unit}</span>{i.name}</li>
        ))}
      </ul>

      {next && (
        <button type="button" className="btn btn-primary btn-sm" style={{ alignSelf: 'flex-end' }} disabled={setStatus.isPending} onClick={advance}>
          Pasar a {STATUS_LABEL[next]} <Icon.arrowR />
        </button>
      )}
    </article>
  );
}
