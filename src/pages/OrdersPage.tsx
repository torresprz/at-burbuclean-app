import { Fragment, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { Icon } from '../components/icons';
import { PageHeader } from '../components/Section';
import { OrderDetailSheet } from '../components/OrderDetailSheet';
import { PaymentSheet } from '../components/PaymentSheet';
import { PngSheet } from '../components/PngSheet';
import { Sheet, SheetHeader } from '../components/Sheet';
import { useToast } from '../components/Toast';
import { DEFAULT_PUBLIC_SETTINGS, useCancelOrder, useOrders, usePublicSettings, useSetOrderStatus } from '../data/api';
import { NEXT_ACTION, PAYMENT_SHORT, SERVICE_TYPE_LABEL, STAGES, STATUS_LABEL, orderBalance, upcomingOrders, withBalance, type Order, type OrderStatus, type ReceiptOrder, isAdminRole } from '../lib/domain';
import { fmtDateLabel, fmtMoney, fmtQty, fmtUpcomingDay, todayISO } from '../lib/format';
import { errorMessage } from '../lib/supabase';

type Filter = 'todos' | 'proximos' | 'saldo' | OrderStatus;

export function OrdersPage() {
  const toast = useToast();
  const { role } = useAuth();
  const { data: s = DEFAULT_PUBLIC_SETTINGS } = usePublicSettings();
  const { data: orders = [], isLoading, error } = useOrders();
  const setStatus = useSetOrderStatus();
  const cancelOrder = useCancelOrder();

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('todos');
  const [detail, setDetail] = useState<Order | null>(null);
  const [payment, setPayment] = useState<Order | null>(null);
  const [toCancel, setToCancel] = useState<Order | null>(null);
  const [reason, setReason] = useState('');
  const [png, setPng] = useState<ReceiptOrder | null>(null);
  const [stageFor, setStageFor] = useState<Order | null>(null);
  const [deliverFor, setDeliverFor] = useState<Order | null>(null);

  const q = search.trim().toLowerCase();
  const today = todayISO(0);
  // «Próximos»: lo que se entrega después de hoy, en orden de entrega y agrupado por día.
  const owed = withBalance(orders);
  const base = filter === 'proximos' ? upcomingOrders(orders, today) : filter === 'saldo' ? owed.orders : orders;
  const list = base.filter((o) => {
    const okStatus = filter === 'todos' || filter === 'proximos' || filter === 'saldo' || o.status === filter;
    const okQuery = !q || o.customer_name.toLowerCase().includes(q) || String(o.folio).includes(q.replace('#', '')) || o.code.toLowerCase().includes(q);
    return okStatus && okQuery;
  });
  const active = orders.filter((o) => o.status !== 'entregado').length;

  const changeStage = (o: Order, st: OrderStatus) => {
    if (o.status === st) return;
    // No se entrega con saldo sin pasar por el cobro (ahí se puede fiar, confirmándolo).
    if (st === 'entregado' && orderBalance(o) > 0) return setDeliverFor(o);
    applyStage(o, st);
  };
  const applyStage = (o: Order, st: OrderStatus) => {
    setStatus.mutate(
      { id: o.id, status: st },
      {
        onSuccess: () => toast(`Orden #${o.folio} · ${STATUS_LABEL[st]}`),
        onError: (err) => toast(errorMessage(err), true),
      },
    );
  };

  const askCancel = (o: Order) => {
    setReason('');
    setToCancel(o);
  };

  const confirmCancel = () => {
    if (!toCancel) return;
    cancelOrder.mutate({ id: toCancel.id, reason }, {
      onSuccess: () => {
        toast(`Orden #${toCancel.folio} cancelada`);
        setToCancel(null);
      },
      onError: (err) => toast(errorMessage(err), true),
    });
  };

  return (
    <>
      <PageHeader
        title="Órdenes"
        hint={active === 1 ? '1 orden en proceso' : `${active} órdenes en proceso`}
      />

      <div className="stack-sm filter-bar glass">
        <div className="combo">
          <span className="combo-icon" aria-hidden="true"><Icon.search /></span>
          <input type="search" className="input combo-input search-elevated" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar cliente, folio o clave" aria-label="Buscar órdenes" />
        </div>
        <div className="chip-scroll" role="group" aria-label="Filtrar órdenes">
          {(['todos', 'proximos', 'saldo', ...STAGES] as Filter[]).map((st) => (
            <button key={st} type="button" className={'chip' + (filter === st ? ' active' : '')} aria-pressed={filter === st} onClick={() => setFilter(st)}>
              {st === 'todos' ? 'Todos' : st === 'proximos' ? 'Próximos' : st === 'saldo' ? 'Con saldo' : STATUS_LABEL[st]}
            </button>
          ))}
        </div>
      </div>

      <div className="stack-sm">
        {isLoading && [0, 1].map((i) => <div key={i} className="card"><div className="skeleton" style={{ height: 150 }} /></div>)}
        {error && <div className="card empty-state">{errorMessage(error, 'No se pudieron cargar las órdenes.')}</div>}
        {!isLoading && !error && !list.length && <div className="card empty-state">{filter === 'proximos' && !search ? 'No hay entregas programadas para los próximos días.' : filter === 'saldo' && !search ? 'No hay órdenes con saldo por cobrar.' : search || filter !== 'todos' ? 'Ninguna orden coincide con tu búsqueda.' : 'Aún no hay órdenes. Crea la primera desde «Nueva orden».'}</div>}
        {filter === 'saldo' && !search && list.length > 0 && (
          <div className="section-title">
            <span>Por cobrar</span>
            {/* El total es del negocio: solo lo ven los administradores, igual que en Resumen. */}
            <span>{isAdminRole(role) ? `${list.length} · ${fmtMoney(owed.total)}` : list.length}</span>
          </div>
        )}
        {list.map((o, i) => {
          const next = STAGES[STAGES.indexOf(o.status) + 1];
          const bal = orderBalance(o);
          const dayHeader = filter === 'proximos' && o.delivery_date && o.delivery_date !== list[i - 1]?.delivery_date;
          return (
            <Fragment key={o.id}>
            {dayHeader && (
              <div className="section-title">
                <span>{fmtUpcomingDay(o.delivery_date!, today)}</span>
                <span>{list.filter((x) => x.delivery_date === o.delivery_date).length}</span>
              </div>
            )}
            <article className="card glass-card stack-sm">
              <div className="row-between" style={{ alignItems: 'flex-start' }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="row-wrap">
                    <strong className="order-customer">{o.customer_name}</strong>
                    <span className="mono folio-tag">#{o.folio}</span>
                    {!!o.photo_count && (
                      <button type="button" className="photo-tag" aria-label={`Ver ${o.photo_count === 1 ? '1 foto' : `${o.photo_count} fotos`}`} onClick={() => setDetail(o)}>
                        <Icon.camera /> {o.photo_count}
                      </button>
                    )}
                  </div>
                  <div className="order-meta">
                    Entrega {fmtDateLabel(o.delivery_date, o.delivery_time)} · {SERVICE_TYPE_LABEL[o.service_type]}
                  </div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div className="mono" style={{ fontSize: 15.5, fontWeight: 700 }}>{fmtMoney(o.total)}</div>
                  <button type="button" className={`pill pill-${o.payment_status}`} style={{ marginTop: 4 }} onClick={() => setPayment(o)}>
                    {o.payment_status === 'anticipo' ? `Anticipo · Saldo ${fmtMoney(bal)}` : PAYMENT_SHORT[o.payment_status]}
                  </button>
                </div>
              </div>

              <div className="order-items">
                {o.items.map((i) => `${fmtQty(i)} ${i.name}`).join(' · ')}
              </div>

              <div className="stage-row">
                <button type="button" className={`pill stage-current pill-${o.status}`} aria-label={`Etapa: ${STATUS_LABEL[o.status]}. Cambiar etapa`} onClick={() => setStageFor(o)}>
                  <span className="stage-dot" aria-hidden="true" />{STATUS_LABEL[o.status]}<Icon.chevR />
                </button>
                {next && (
                  <button type="button" className="btn btn-primary btn-sm" disabled={setStatus.isPending} onClick={() => changeStage(o, next)}>
                    {NEXT_ACTION[next]} <Icon.arrowR />
                  </button>
                )}
              </div>

              <div className="row-wrap order-actions">
                <div className="row-wrap">
                  <button type="button" className="btn btn-wa btn-xs" onClick={() => setPng(o)}><Icon.wa /> Enviar nota</button>
                  <button type="button" className="btn btn-ghost btn-xs" onClick={() => setDetail(o)}><Icon.eye /> Ver detalle</button>
                </div>
                {isAdminRole(role) && (
                  <button type="button" className="btn-icon danger" aria-label={`Cancelar orden #${o.folio}`} onClick={() => askCancel(o)}><Icon.trash /></button>
                )}
              </div>
            </article>
            </Fragment>
          );
        })}
      </div>

      <OrderDetailSheet order={detail} settings={s} onClose={() => setDetail(null)} onOpenPng={(o) => setPng(o)} />
      <PaymentSheet order={payment} onClose={() => setPayment(null)} />
      <PaymentSheet order={deliverFor} onClose={() => setDeliverFor(null)} onDeliver={() => deliverFor && applyStage(deliverFor, 'entregado')} />
      <PngSheet order={png} settings={s} onClose={() => setPng(null)} />
      <Sheet open={!!stageFor} onClose={() => setStageFor(null)} label="Cambiar etapa">
        {stageFor && (
          <div className="stack-sm">
            <SheetHeader title={`Etapa · Orden #${stageFor.folio}`} subtitle={stageFor.customer_name} onClose={() => setStageFor(null)} />
            <div className="stack-xs" role="group" aria-label="Etapa de la orden">
              {STAGES.map((st, idx) => {
                const curr = st === stageFor.status;
                return (
                  <button key={st} type="button" className={'stage-option' + (curr ? ' active' : '')} aria-pressed={curr}
                    onClick={() => { changeStage(stageFor, st); setStageFor(null); }}>
                    <span className="mono">{idx + 1}</span>{STATUS_LABEL[st]}{curr && <small>Actual</small>}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </Sheet>
      <ConfirmSheet
        open={!!toCancel}
        title={`¿Cancelar orden #${toCancel?.folio ?? ''}?`}
        confirmLabel="Cancelar orden"
        cancelLabel="Volver"
        busy={cancelOrder.isPending}
        onConfirm={confirmCancel}
        onClose={() => setToCancel(null)}
      >
        <p>La orden de <strong>{toCancel?.customer_name}</strong> saldrá de la lista y del resumen. Se conserva su folio y queda en la bitácora.</p>
        <label className="label" htmlFor="cancel-reason" style={{ marginTop: 10 }}>Motivo (opcional)</label>
        <input id="cancel-reason" type="text" className="input" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ej. Error de captura" />
      </ConfirmSheet>
    </>
  );
}
