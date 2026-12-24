import { useState } from 'react';
import { CashButton, CashReminder } from '../components/CashCard';
import { Icon } from '../components/icons';
import { Mascot } from '../components/Mascot';
import { PaymentSheet } from '../components/PaymentSheet';
import { PageHeader } from '../components/Section';
import { useToast } from '../components/Toast';
import { useOrders, useSetOrderStatus } from '../data/api';
import { NEXT_ACTION, STAGES, STATUS_LABEL, daysWaiting, orderBalance, readyForPickup, uncollected, workForToday, type Order } from '../lib/domain';
import { fmtDateLabel, fmtMoney, fmtQty, todayISO } from '../lib/format';
import { readyWhatsAppUrl } from '../lib/whatsapp';
import { errorMessage } from '../lib/supabase';

/** Lo que hay que lavar hoy (entrega hoy o atrasada) y lo que ya está listo esperando al cliente. */
export function TodayPage() {
  const { data: orders = [], isLoading, error } = useOrders();
  const { late, today } = workForToday(orders, todayISO(0));
  const pickup = readyForPickup(orders, todayISO(0));
  // Lo que lleva 7 días o más esperando va aparte, para que no se pierda entre lo recién terminado.
  const forgotten = uncollected(pickup, todayISO(0)).map((x) => x.order);
  const ready = pickup.filter((o) => !forgotten.includes(o));
  const total = late.length + today.length;
  const [payment, setPayment] = useState<Order | null>(null);

  return (
    <>
      <PageHeader title="Hoy" hint={isLoading ? 'Cargando…' : total === 0 ? 'Todo al día' : `${total} ${total === 1 ? 'orden' : 'órdenes'} por terminar`} action={<CashButton />} />
      <CashReminder />

      {isLoading && [0, 1].map((i) => <div key={i} className="card"><div className="skeleton" style={{ height: 110 }} /></div>)}
      {error && <div className="card empty-state">{errorMessage(error, 'No se pudieron cargar las órdenes.')}</div>}
      {!isLoading && !error && total === 0 && pickup.length === 0 && (
        <div className="card today-empty">
          <Mascot mood="happy" />
          <strong>¡Todo al día!</strong>
          <span>No hay nada pendiente para hoy ni atrasado.</span>
        </div>
      )}

      {late.length > 0 && <TodayGroup title="Atrasadas" tone="late" orders={late} />}
      {today.length > 0 && <TodayGroup title="Para hoy" tone="today" orders={today} />}
      {forgotten.length > 0 && (
        <section className="stack-sm">
          <div className="section-title today-forgotten"><span>Sin recoger</span><span>{forgotten.length}</span></div>
          {forgotten.map((o) => <ReadyCard key={o.id} order={o} onCharge={() => setPayment(o)} />)}
        </section>
      )}
      {ready.length > 0 && (
        <section className="stack-sm">
          <div className="section-title today-ready"><span>Listas para entregar</span><span>{ready.length}</span></div>
          {ready.map((o) => <ReadyCard key={o.id} order={o} onCharge={() => setPayment(o)} />)}
        </section>
      )}

      <PaymentSheet order={payment} onClose={() => setPayment(null)} />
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
    // mutateAsync: la tarjeta se va en cuanto cambia la etapa y los callbacks de mutate() ya no correrían.
    setStatus.mutateAsync({ id: o.id, status: next }).then(
      () => toast(`Orden #${o.folio} · ${STATUS_LABEL[next]}`),
      (err: unknown) => toast(errorMessage(err), true),
    );
  };

  return (
    <article className={'card glass-card stack-sm' + (late ? ' today-card-late' : '')}>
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
        <span className={`pill pill-${o.status}`}>{STATUS_LABEL[o.status]}</span>
      </div>

      <ul className="today-items">
        {o.items.map((i, idx) => (
          <li key={idx}><span className="mono">{fmtQty(i)}</span>{i.name}</li>
        ))}
      </ul>

      {next && (
        <button type="button" className="btn btn-primary btn-sm" style={{ alignSelf: 'flex-end' }} disabled={setStatus.isPending} onClick={advance}>
          {NEXT_ACTION[next]} <Icon.arrowR />
        </button>
      )}
    </article>
  );
}

/** Orden lista: avisar por WhatsApp, cobrar lo pendiente y entregar. */
function ReadyCard({ order: o, onCharge }: { order: Order; onCharge: () => void }) {
  const toast = useToast();
  const setStatus = useSetOrderStatus();
  const balance = orderBalance(o);
  const days = daysWaiting(o, todayISO(0)) ?? 0;
  const stale = days >= 7;
  const wa = readyWhatsAppUrl(o, stale ? days : undefined);

  const deliver = () => setStatus.mutateAsync({ id: o.id, status: 'entregado' }).then(
    () => toast(`#${o.folio} entregada`),
    (err: unknown) => toast(errorMessage(err), true),
  );

  return (
    <article className="card glass-card stack-sm">
      <div className="row-between" style={{ alignItems: 'flex-start' }}>
        <div style={{ minWidth: 0 }}>
          <div className="row-wrap">
            <strong className="order-customer">{o.customer_name}</strong>
            <span className="mono folio-tag">#{o.folio}</span>
          </div>
          <div className="order-meta">{o.delivery_date ? `Entrega ${fmtDateLabel(o.delivery_date, o.delivery_time)}` : 'Sin fecha de entrega'}</div>
          {stale && <div className="order-meta" style={{ color: days >= 30 ? 'var(--danger)' : 'var(--warn)', fontWeight: 700 }}>Lleva {days} días sin recoger</div>}
        </div>
        {balance > 0
          ? <span className="pill pill-pendiente">Debe {fmtMoney(balance)}</span>
          : <span className="pill pill-pagado">Pagada</span>}
      </div>

      <div className="row-wrap" style={{ justifyContent: 'flex-end' }}>
        {!wa && <span className="order-meta" style={{ marginRight: 'auto' }}>Sin teléfono para avisar</span>}
        {wa && <a className="btn btn-wa btn-sm" href={wa} target="_blank" rel="noopener noreferrer"><Icon.wa /> {stale ? 'Recordar' : 'Avisar'}</a>}
        {balance > 0
          ? <button type="button" className="btn btn-primary btn-sm" onClick={onCharge}>Cobrar {fmtMoney(balance)}</button>
          : <button type="button" className="btn btn-primary btn-sm" disabled={setStatus.isPending} onClick={deliver}><Icon.check /> Entregar</button>}
      </div>
    </article>
  );
}
