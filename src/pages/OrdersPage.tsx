import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { Icon } from '../components/icons';
import { PageHeader } from '../components/Section';
import { OrderDetailSheet } from '../components/OrderDetailSheet';
import { PaymentSheet } from '../components/PaymentSheet';
import { PngSheet } from '../components/PngSheet';
import { useToast } from '../components/Toast';
import { DEFAULT_PUBLIC_SETTINGS, useDeleteOrder, useOrders, usePublicSettings, useSetOrderStatus } from '../data/api';
import { PAYMENT_LABEL, SERVICE_TYPE_LABEL, STAGES, STATUS_LABEL, STATUS_SHORT, orderBalance, type Order, type OrderStatus, type ReceiptOrder, isAdminRole } from '../lib/domain';
import { fmtDateLabel, fmtMoney } from '../lib/format';
import { errorMessage } from '../lib/supabase';
import { buildWaText, waUrl } from '../lib/whatsapp';

type Filter = 'todos' | OrderStatus;

export function OrdersPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { role } = useAuth();
  const { data: s = DEFAULT_PUBLIC_SETTINGS } = usePublicSettings();
  const { data: orders = [], isLoading, error } = useOrders();
  const setStatus = useSetOrderStatus();
  const deleteOrder = useDeleteOrder();

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('todos');
  const [detail, setDetail] = useState<Order | null>(null);
  const [payment, setPayment] = useState<Order | null>(null);
  const [toDelete, setToDelete] = useState<Order | null>(null);
  const [png, setPng] = useState<ReceiptOrder | null>(null);

  const q = search.trim().toLowerCase();
  const list = orders.filter((o) => {
    const okStatus = filter === 'todos' || o.status === filter;
    const okQuery = !q || o.customer_name.toLowerCase().includes(q) || String(o.folio).includes(q.replace('#', '')) || o.code.toLowerCase().includes(q);
    return okStatus && okQuery;
  });
  const active = orders.filter((o) => o.status !== 'entregado').length;

  const changeStage = (o: Order, st: OrderStatus) => {
    if (o.status === st) return;
    setStatus.mutate(
      { id: o.id, status: st },
      {
        onSuccess: () => toast(`#${o.folio} ahora está en ${STATUS_LABEL[st]}`),
        onError: (err) => toast(errorMessage(err), true),
      },
    );
  };

  const confirmDelete = () => {
    if (!toDelete) return;
    deleteOrder.mutate(toDelete.id, {
      onSuccess: () => {
        toast('Pedido eliminado');
        setToDelete(null);
      },
      onError: (err) => toast(errorMessage(err), true),
    });
  };

  return (
    <>
      <PageHeader
        title="Pedidos"
        hint={active === 1 ? '1 pedido en proceso' : `${active} pedidos en proceso`}
        action={<button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('/app/nueva')}><Icon.plus /> <span>Nuevo</span></button>}
      />

      <div className="stack-sm">
        <div className="combo">
          <span className="combo-icon" aria-hidden="true"><Icon.search /></span>
          <input type="search" className="input combo-input search-elevated" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar cliente, folio o clave" aria-label="Buscar pedidos" />
        </div>
        <div className="chip-scroll" role="group" aria-label="Filtrar por etapa">
          {(['todos', ...STAGES] as Filter[]).map((st) => (
            <button key={st} type="button" className={'chip' + (filter === st ? ' active' : '')} aria-pressed={filter === st} onClick={() => setFilter(st)}>
              {st === 'todos' ? 'Todos' : STATUS_LABEL[st]}
            </button>
          ))}
        </div>
      </div>

      <div className="stack-sm">
        {isLoading && [0, 1].map((i) => <div key={i} className="card"><div className="skeleton" style={{ height: 150 }} /></div>)}
        {error && <div className="card empty-state">{errorMessage(error, 'No se pudieron cargar los pedidos.')}</div>}
        {!isLoading && !error && !list.length && <div className="card empty-state">{search || filter !== 'todos' ? 'Ningún pedido coincide con tu búsqueda.' : 'Aún no hay pedidos. Crea el primero desde «Nuevo».'}</div>}
        {list.map((o) => {
          const currIdx = STAGES.indexOf(o.status);
          const bal = orderBalance(o);
          return (
            <article key={o.id} className="card stack-sm">
              <div className="row-between" style={{ alignItems: 'flex-start' }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="row-wrap">
                    <strong className="order-customer">{o.customer_name}</strong>
                    <span className="mono folio-tag">#{o.folio}</span>
                  </div>
                  <div className="order-meta">
                    Entrega {fmtDateLabel(o.delivery_date, o.delivery_time)} · {SERVICE_TYPE_LABEL[o.service_type]}
                  </div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div className="mono" style={{ fontSize: 15.5, fontWeight: 800 }}>{fmtMoney(o.total)}</div>
                  <button type="button" className={`pill pill-${PAYMENT_LABEL[o.payment_status]}`} style={{ marginTop: 4 }} onClick={() => setPayment(o)}>
                    {o.payment_status === 'pendiente' ? 'Por cobrar' : o.payment_status === 'anticipo' ? `Saldo ${fmtMoney(bal)}` : 'Pagado'}
                  </button>
                </div>
              </div>

              <div className="order-items">
                {o.items.map((i) => `${i.qty} ${i.unit} ${i.name}`).join(' · ')}
              </div>

              <div className="stage-grid" role="group" aria-label="Etapa del pedido">
                {STAGES.map((st, idx) => {
                  let cls = 'stage-btn';
                  if (idx === currIdx) cls += ` curr-${STATUS_LABEL[st]}`;
                  else if (idx < currIdx) cls += ' done';
                  return (
                    <button key={st} type="button" className={cls} aria-pressed={idx === currIdx} onClick={() => changeStage(o, st)}>
                      {STATUS_SHORT[st]}
                    </button>
                  );
                })}
              </div>

              <div className="row-wrap order-actions">
                <div className="row-wrap">
                  <a href={waUrl(o.customer_phone, buildWaText(o, s))} target="_blank" rel="noopener noreferrer" className="btn btn-wa btn-xs"><Icon.wa /> WhatsApp</a>
                  <button type="button" className="btn btn-ghost btn-xs" onClick={() => setPng(o)}><Icon.image /> Nota</button>
                  <button type="button" className="btn btn-ghost btn-xs" onClick={() => setDetail(o)}><Icon.eye /> Ver detalle</button>
                </div>
                {isAdminRole(role) && (
                  <button type="button" className="btn-icon danger" aria-label={`Eliminar pedido #${o.folio}`} onClick={() => setToDelete(o)}><Icon.trash /></button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      <OrderDetailSheet order={detail} settings={s} onClose={() => setDetail(null)} onOpenPng={(o) => setPng(o)} />
      <PaymentSheet order={payment} onClose={() => setPayment(null)} />
      <PngSheet order={png} settings={s} onClose={() => setPng(null)} />
      <ConfirmSheet
        open={!!toDelete}
        title={`¿Eliminar pedido #${toDelete?.folio ?? ''}?`}
        confirmLabel="Eliminar"
        busy={deleteOrder.isPending}
        onConfirm={confirmDelete}
        onClose={() => setToDelete(null)}
      >
        Se borrará la nota de <strong>{toDelete?.customer_name}</strong>. Esta acción no se puede deshacer.
      </ConfirmSheet>
    </>
  );
}
