import { Fragment, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router';
import type { SearchContext } from '../app/StaffLayout';
import { useAuth } from '../auth/AuthProvider';
import { CashButton, CashReminder } from '../components/CashCard';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { Icon } from '../components/icons';
import { Mascot } from '../components/Mascot';
import { PageHeader } from '../components/Section';
import { OrderDetailSheet } from '../components/OrderDetailSheet';
import { PaymentSheet } from '../components/PaymentSheet';
import { PngSheet } from '../components/PngSheet';
import { Sheet, SheetHeader } from '../components/Sheet';
import { useToast } from '../components/Toast';
import { DEFAULT_PUBLIC_SETTINGS, useCancelOrder, useOrders, usePublicSettings, useSetOrderStatus } from '../data/api';
import { NEXT_ACTION, NEXT_SHORT, PAYMENT_SHORT, SERVICE_TYPE_LABEL, STAGES, STATUS_LABEL, daysWaiting, orderBalance, readyForPickup, uncollected, upcomingOrders, withBalance, workForToday, type Order, type OrderStatus, type ReceiptOrder, isAdminRole } from '../lib/domain';
import { fmtDateLabel, fmtMoney, fmtQty, fmtUpcomingDay, todayISO } from '../lib/format';
import { errorMessage } from '../lib/supabase';
import { readyWhatsAppUrl } from '../lib/whatsapp';

type Filter = 'hoy' | 'todas' | 'proximas' | 'saldo' | OrderStatus;
const FILTERS: Filter[] = ['hoy', 'todas', 'proximas', 'saldo', ...STAGES];
const FILTER_LABEL: Record<Filter, string> = { hoy: 'Hoy', todas: 'Todas', proximas: 'Próximas', saldo: 'Con saldo', ...STATUS_LABEL };
interface Group { key: string; title?: string; count?: string | number; tone?: string; orders: Order[] }

/** Todas las órdenes. Abre en «Hoy»: lo atrasado, lo de hoy y lo listo que espera al cliente. */

export function OrdersPage() {
  const toast = useToast();
  const { role } = useAuth();
  const { data: s = DEFAULT_PUBLIC_SETTINGS } = usePublicSettings();
  const { data: orders = [], isLoading, error } = useOrders();
  const setStatus = useSetOrderStatus();
  const cancelOrder = useCancelOrder();

  const { searching, setSearching } = useOutletContext<SearchContext>();
  useEffect(() => () => setSearching(false), [setSearching]); // al salir de Órdenes se cierra
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('hoy');
  const [detail, setDetail] = useState<Order | null>(null);
  const [payment, setPayment] = useState<Order | null>(null);
  const [toCancel, setToCancel] = useState<Order | null>(null);
  const [reason, setReason] = useState('');
  const [png, setPng] = useState<ReceiptOrder | null>(null);
  const [stageFor, setStageFor] = useState<Order | null>(null);
  const [deliverFor, setDeliverFor] = useState<Order | null>(null);

  const q = search.trim().toLowerCase();
  const today = todayISO(0);
  const owed = withBalance(orders);
  const { late, today: dueToday } = workForToday(orders, today);
  const toFinish = late.length + dueToday.length;

  const groups = ((): Group[] => {
    // Al buscar se revisan todas, sin importar que esté puesto «Hoy».
    const match = (o: Order) => !q || o.customer_name.toLowerCase().includes(q) || String(o.folio).includes(q.replace('#', '')) || o.code.toLowerCase().includes(q);
    if (filter === 'hoy' && !q) {
      const pickup = readyForPickup(orders, today);
      // Lo que lleva 7 días o más esperando va aparte, para que no se pierda entre lo recién terminado.
      const forgotten = uncollected(pickup, today).map((x) => x.order);
      return [
        { key: 'late', title: 'Atrasadas', tone: 'today-late', orders: late },
        { key: 'today', title: 'Para hoy', orders: dueToday },
        { key: 'forgotten', title: 'Sin recoger', tone: 'today-forgotten', orders: forgotten },
        { key: 'ready', title: 'Listas para entregar', tone: 'today-ready', orders: pickup.filter((o) => !forgotten.includes(o)) },
      ].filter((g) => g.orders.length > 0);
    }
    if (filter === 'proximas') {
      // Lo que se entrega después de hoy, agrupado por día.
      const next = upcomingOrders(orders, today).filter(match);
      return [...new Set(next.map((o) => o.delivery_date!))].map((d) => ({ key: d, title: fmtUpcomingDay(d, today), orders: next.filter((o) => o.delivery_date === d) }));
    }
    const base = filter === 'saldo' ? owed.orders : filter === 'hoy' || filter === 'todas' ? orders : orders.filter((o) => o.status === filter);
    const list = base.filter(match);
    if (!list.length) return [];
    // El total por cobrar es del negocio: solo lo ven los administradores, igual que en Resumen.
    return [filter === 'saldo' && !q
      ? { key: filter, title: 'Por cobrar', count: isAdminRole(role) ? `${list.length} · ${fmtMoney(owed.total)}` : list.length, orders: list }
      : { key: filter, orders: list }];
  })();
  const active = orders.filter((o) => o.status !== 'entregado').length;

  const changeStage = (o: Order, st: OrderStatus) => {
    if (o.status === st) return;
    // Con saldo no se entrega: primero se cobra (la base de datos también lo exige).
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

  const renderCard = (o: Order) => {
    const next = STAGES[STAGES.indexOf(o.status) + 1];
    const bal = orderBalance(o);
    const isLate = late.includes(o);
    const working = filter === 'hoy' && !q && (isLate || dueToday.includes(o));
    const days = daysWaiting(o, today) ?? 0;
    const stale = days >= 7;
    // Lista: el botón verde le avisa al cliente. En las demás etapas envía la nota.
    const wa = o.status === 'listo' ? readyWhatsAppUrl(o, stale ? days : undefined) : null;
    const notify = stale ? 'Recordar al cliente' : 'Avisar al cliente';
    return (
      <article key={o.id} className={'card glass-card order-compact' + (isLate ? ' today-card-late' : '')}>
        <div className="row-between" style={{ alignItems: 'flex-start' }}>
          <div className="row-wrap order-name">
            <strong className="order-customer">{o.customer_name}</strong>
            <span className="mono folio-tag">#{o.folio}</span>
            {!!o.photo_count && (
              <button type="button" className="photo-tag" aria-label={`Ver ${o.photo_count === 1 ? '1 foto' : `${o.photo_count} fotos`}`} onClick={() => setDetail(o)}>
                <Icon.camera /> {o.photo_count}
              </button>
            )}
          </div>
          <div className="mono order-amount">{fmtMoney(o.total)}</div>
        </div>
        <div className="row-between">
          <div className={'order-meta' + (isLate ? ' order-late' : '')}>
            {isLate ? 'Era para el' : 'Entrega'} {fmtDateLabel(o.delivery_date, o.delivery_time)} · {SERVICE_TYPE_LABEL[o.service_type]}
          </div>
          <button type="button" className={`pill pill-${o.payment_status}`} style={{ flexShrink: 0 }} onClick={() => setPayment(o)}>
            {o.payment_status === 'anticipo' ? `Saldo ${fmtMoney(bal)}` : PAYMENT_SHORT[o.payment_status]}
          </button>
        </div>

        {/* En «Hoy» se ve completo lo que hay que lavar; en las demás listas, un renglón. */}
        <div className={'order-items' + (working ? ' order-items-full' : '')}>
          {o.items.map((i) => `${fmtQty(i)} ${i.name}`).join(' · ')}
        </div>

        {stale && <div className="order-meta" style={{ color: days >= 30 ? 'var(--danger)' : 'var(--warn)', fontWeight: 700 }}>Lleva {days} días sin recoger</div>}
        {o.status === 'listo' && !wa && <div className="order-meta">Sin teléfono para avisar</div>}

        <div className="order-bar">
          <button type="button" className={`pill stage-current pill-${o.status}`} aria-label={`Etapa: ${STATUS_LABEL[o.status]}. Cambiar etapa`} onClick={() => setStageFor(o)}>
            <span className="stage-dot" aria-hidden="true" />{STATUS_LABEL[o.status]}<Icon.chevR />
          </button>
          <span className="order-bar-end">
            {wa
              ? <a className="btn-icon btn-wa" href={wa} target="_blank" rel="noopener noreferrer" aria-label={notify} title={notify}><Icon.wa /></a>
              : <button type="button" className="btn-icon btn-wa" aria-label="Enviar nota" title="Enviar nota" onClick={() => setPng(o)}><Icon.wa /></button>}
            <button type="button" className="btn-icon" aria-label="Ver detalle" title="Ver detalle" onClick={() => setDetail(o)}><Icon.eye /></button>
            {next && (
              <button type="button" className="btn btn-primary btn-sm" aria-label={`${NEXT_SHORT[next]}: ${NEXT_ACTION[next]}`} disabled={setStatus.isPending} onClick={() => changeStage(o, next)}>
                {NEXT_SHORT[next]}
              </button>
            )}
          </span>
        </div>
      </article>
    );
  };

  return (
    <>
      <PageHeader
        title="Órdenes"
        hint={isLoading ? 'Cargando…'
          : filter !== 'hoy' ? (active === 1 ? '1 orden en proceso' : `${active} órdenes en proceso`)
            : toFinish === 0 ? 'Nada por terminar hoy' : `${toFinish} por terminar hoy`}
        action={<CashButton />}
      />
      <CashReminder />

      {searching && (
        <div className="stack-sm filter-bar glass" role="search">
          <div className="combo">
            <span className="combo-icon" aria-hidden="true"><Icon.search /></span>
            <input type="search" className="input combo-input search-elevated" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar cliente, folio o clave" aria-label="Buscar órdenes" />
          </div>
          <div className="filter-chips" role="group" aria-label="Filtrar órdenes">
            {FILTERS.map((st) => (
              <button key={st} type="button" className={'chip' + (filter === st ? ' active' : '')} aria-pressed={filter === st} onClick={() => { setFilter(st); setSearching(false); window.scrollTo({ top: 0 }); }}>
                {FILTER_LABEL[st]}
              </button>
            ))}
          </div>
        </div>
      )}
      {/* Con el buscador cerrado se ve qué se está filtrando y se quita con un toque. */}
      {!searching && (filter !== 'hoy' || q) && (
        <button type="button" className="chip active filter-tag" aria-label="Quitar filtro y volver a Hoy" onClick={() => { setFilter('hoy'); setSearch(''); }}>
          {[filter !== 'hoy' && FILTER_LABEL[filter], q && `«${search.trim()}»`].filter(Boolean).join(' · ')} <Icon.x />
        </button>
      )}

      <div className="stack-sm">
        {isLoading && [0, 1].map((i) => <div key={i} className="card"><div className="skeleton" style={{ height: 150 }} /></div>)}
        {error && <div className="card empty-state">{errorMessage(error, 'No se pudieron cargar las órdenes.')}</div>}
        {!isLoading && !error && !groups.length && (filter === 'hoy' && !q ? (
          <div className="card today-empty">
            <Mascot mood="happy" />
            <strong>¡Todo al día!</strong>
            <span>No hay nada pendiente para hoy ni atrasado.</span>
          </div>
        ) : (
          <div className="card empty-state">
            {q ? 'Ninguna orden coincide con tu búsqueda.'
              : filter === 'proximas' ? 'No hay entregas programadas para los próximos días.'
                : filter === 'saldo' ? 'No hay órdenes con saldo por cobrar.'
                  : filter === 'todas' ? 'Aún no hay órdenes. Crea la primera desde «Nueva orden».' : 'No hay órdenes en esta etapa.'}
          </div>
        ))}
        {groups.map((g) => (
          <Fragment key={g.key}>
            {g.title && <div className={`section-title ${g.tone ?? ''}`}><span>{g.title}</span><span>{g.count ?? g.orders.length}</span></div>}
            {g.orders.map(renderCard)}
          </Fragment>
        ))}
      </div>

      <OrderDetailSheet order={detail} settings={s} onClose={() => setDetail(null)} onOpenPng={(o) => setPng(o)}
        onCancel={isAdminRole(role) ? (o) => { setDetail(null); askCancel(o); } : undefined} />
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
