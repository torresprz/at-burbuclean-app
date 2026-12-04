import { useState } from 'react';
import { useSetOrderPayment } from '../data/api';
import { PAYMENT_LABEL, type Order, type PaymentStatus } from '../lib/domain';
import { fmtMoney } from '../lib/format';
import { errorMessage } from '../lib/supabase';
import { Sheet, SheetHeader } from './Sheet';
import { useToast } from './Toast';

export function PaymentSheet({ order, onClose }: { order: Order | null; onClose: () => void }) {
  return (
    <Sheet open={!!order} onClose={onClose} label="Actualizar pago">
      {order && <PaymentForm key={order.id} order={order} onClose={onClose} />}
    </Sheet>
  );
}

function PaymentForm({ order, onClose }: { order: Order; onClose: () => void }) {
  const toast = useToast();
  const mutation = useSetOrderPayment();
  const [status, setStatus] = useState<PaymentStatus>(order.payment_status);
  const [advance, setAdvance] = useState(order.advance_paid ? String(order.advance_paid) : '');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    mutation.mutate(
      { id: order.id, status, advance: Number(advance) || 0 },
      {
        onSuccess: () => {
          toast(`Pago de #${order.folio}: ${PAYMENT_LABEL[status]}`);
          onClose();
        },
        onError: (err) => toast(errorMessage(err), true),
      },
    );
  };

  return (
    <form onSubmit={submit} className="stack-sm">
      <SheetHeader title={`Actualizar pago #${order.folio}`} onClose={onClose} />
      <p className="subtext">Total de la orden: <strong className="mono">{fmtMoney(order.total)}</strong></p>
      <div className="field">
        <label className="label" htmlFor="pm-status">Estado de pago</label>
        <select id="pm-status" className="select" value={status} onChange={(e) => setStatus(e.target.value as PaymentStatus)}>
          <option value="pendiente">Pendiente</option>
          <option value="anticipo">Anticipo</option>
          <option value="pagado">Pagado</option>
        </select>
      </div>
      {status === 'anticipo' && (
        <div className="field">
          <label className="label" htmlFor="pm-adv">Anticipo recibido ($ MXN)</label>
          <input id="pm-adv" type="number" inputMode="decimal" step="0.5" min="0" max={order.total} className="input mono" value={advance} onChange={(e) => setAdvance(e.target.value)} placeholder="Ej. 100" />
        </div>
      )}
      <button type="submit" className="btn btn-primary btn-full" disabled={mutation.isPending}>
        {mutation.isPending ? 'Guardando…' : 'Guardar estatus de pago'}
      </button>
    </form>
  );
}
