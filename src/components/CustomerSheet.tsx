import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { useCustomerOrders } from '../data/api';
import { isAdminRole, orderBalance, STATUS_LABEL, type Customer, type Order } from '../lib/domain';
import { fmtDayLabel, fmtMoney } from '../lib/format';
import { pendingDraftOf, startDraftFor } from '../lib/orderDraft';
import { formatPhone } from '../lib/phone';
import { errorMessage } from '../lib/supabase';
import { saveContacts } from '../lib/vcard';
import { chatUrl } from '../lib/whatsapp';
import { ConfirmSheet } from './ConfirmSheet';
import { Icon } from './icons';
import { Sheet, SheetHeader } from './Sheet';

const PAGE = 10;

interface Props {
  customer: Customer | null;
  balance: number;
  onClose: () => void;
  onOpenOrder: (o: Order) => void;
  onEdit: (c: Customer) => void;
  onDelete: (c: Customer) => void;
}

/** Ficha del cliente: saldo, contacto e historial. Editar y eliminar son solo para administradores. */
export function CustomerSheet({ customer, ...props }: Props) {
  return (
    <Sheet open={!!customer} onClose={props.onClose} label="Cliente">
      {customer && <CustomerDetail key={customer.id} customer={customer} {...props} />}
    </Sheet>
  );
}

function CustomerDetail({ customer: c, balance, onClose, onOpenOrder, onEdit, onDelete }: Props & { customer: Customer }) {
  const navigate = useNavigate();
  const { role } = useAuth();
  const { data: orders = [], isLoading, error } = useCustomerOrders(c.id);
  const [limit, setLimit] = useState(PAGE);
  const [discard, setDiscard] = useState<string | null>(null);
  const chat = chatUrl(c.phone);

  const newOrder = () => {
    startDraftFor(c);
    navigate('/app/nueva');
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="stack-sm">
      <SheetHeader title={c.name} subtitle={formatPhone(c.phone)} onClose={onClose} />
      <div className="grid-2">
        <div className="myday-tile"><span>Saldo por cobrar</span><strong className={'mono' + (balance > 0 ? ' warn' : ' ok')}>{fmtMoney(balance)}</strong></div>
        <div className="myday-tile"><span>Órdenes</span><strong className="mono">{isLoading ? '…' : error ? '—' : orders.length}</strong></div>
      </div>
      {c.notes && <div className="customer-note" style={{ margin: 0 }}>{c.notes}</div>}

      <button type="button" className="btn btn-primary btn-full" onClick={() => { const other = pendingDraftOf(c.id); if (other) setDiscard(other); else newOrder(); }}>
        <Icon.plus /> <span>Nueva orden</span>
      </button>
      {chat && (
        <div className="grid-2">
          <a className="btn btn-outline" href={`tel:${c.phone}`}><Icon.call /> <span>Llamar</span></a>
          <a className="btn btn-wa" href={chat} target="_blank" rel="noopener noreferrer"><Icon.wa /> <span>WhatsApp</span></a>
        </div>
      )}

      <section className="customer-orders" aria-label="Historial de órdenes">
        <div className="section-title"><span>Historial</span></div>
        {isLoading && <div className="skeleton" style={{ height: 90 }} />}
        {error && <p className="field-help">{errorMessage(error, 'No se pudo cargar el historial.')}</p>}
        {!isLoading && !error && !orders.length && <p className="field-help">Todavía no tiene órdenes.</p>}
        {orders.slice(0, limit).map((o) => {
          const due = orderBalance(o);
          return (
            <button key={o.id} type="button" className="customer-row" onClick={() => onOpenOrder(o)}>
              <span className="customer-row-text">
                <strong>#{o.folio} · {STATUS_LABEL[o.status]}</strong>
                <span>{fmtDayLabel(o.created_at)} · {o.items.map((i) => i.name).join(', ')}</span>
              </span>
              <span className="customer-row-end">
                <strong className="mono">{fmtMoney(o.total)}</strong>
                {due > 0 && <span className="today-forgotten">Debe {fmtMoney(due)}</span>}
              </span>
            </button>
          );
        })}
        {orders.length > limit && (
          <button type="button" className="btn btn-outline btn-sm btn-full" onClick={() => setLimit((l) => l + PAGE)}>Mostrar más ({orders.length - limit} restantes)</button>
        )}
      </section>

      {isAdminRole(role) && (
        <div className="stack-xs">
          <div className="grid-2">
            <button type="button" className="btn btn-outline btn-sm" onClick={() => onEdit(c)}><Icon.edit /> <span>Editar</span></button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => void saveContacts([c], `${c.name}.vcf`)}><Icon.userPlus /> <span>Guardar contacto</span></button>
          </div>
          <button type="button" className="btn btn-ghost btn-sm btn-full" style={{ color: 'var(--danger)' }} onClick={() => onDelete(c)}><Icon.trash /> <span>Eliminar cliente</span></button>
        </div>
      )}

      <ConfirmSheet open={!!discard} title="¿Descartar la orden sin terminar?" confirmLabel="Descartar" onConfirm={newOrder} onClose={() => setDiscard(null)}>
        Hay una orden sin terminar de <strong>{discard}</strong>. Si continúas, se borrará para empezar la de {c.name}.
      </ConfirmSheet>
    </div>
  );
}
