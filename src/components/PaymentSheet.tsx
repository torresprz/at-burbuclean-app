import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { useAddPayment, useOrderPayments, useSetDiscount, useVoidPayment } from '../data/api';
import { PAYMENT_METHODS, PAYMENT_METHOD_LABEL, isAdminRole, orderBalance, round2, type DiscountType, type Order, type PaymentMethod } from '../lib/domain';
import { fmtMoney, fmtTimestamp, moneyInput } from '../lib/format';
import { computeTotals } from '../lib/pricing';
import { errorMessage } from '../lib/supabase';
import { DiscountField } from './DiscountField';
import { Sheet, SheetHeader } from './Sheet';
import { useToast } from './Toast';

/** Con `onDeliver`, la hoja es el paso previo a entregar: cobrar el saldo (y entregar) o entregar sin cobrar, confirmándolo. */
export function PaymentSheet({ order, onClose, onDeliver }: { order: Order | null; onClose: () => void; onDeliver?: () => void }) {
  return (
    <Sheet open={!!order} onClose={onClose} label="Pagos de la orden">
      {order && <PaymentPanel key={order.id} order={order} onClose={onClose} onDeliver={onDeliver} />}
    </Sheet>
  );
}

function PaymentPanel({ order: initial, onClose, onDeliver }: { order: Order; onClose: () => void; onDeliver?: () => void }) {
  const toast = useToast();
  const { role } = useAuth();
  // La orden llega como copia al abrir la hoja: aquí se le suman los importes tras cambiar el descuento.
  const [changes, setChanges] = useState<Partial<Order>>({});
  const order = { ...initial, ...changes };
  const { data: payments = [], isLoading } = useOrderPayments(order.id);
  const add = useAddPayment();
  const [editDiscount, setEditDiscount] = useState(false);
  const voidPay = useVoidPayment();
  const balance = orderBalance(order);
  const [amount, setAmount] = useState(balance > 0 ? String(balance) : '');
  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const [confirmVoid, setConfirmVoid] = useState<string | null>(null);
  const [confirmOwe, setConfirmOwe] = useState(false);
  const paysAll = round2(Number(amount) || 0) === balance;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const value = round2(Number(amount) || 0);
    if (value <= 0) return toast('Escribe el monto del pago', true);
    if (value > balance) return toast(`El pago es mayor al saldo (${fmtMoney(balance)})`, true);
    if (!method) return toast('Elige el método de pago', true);
    add.mutate({ orderId: order.id, amount: value, method }, {
      onSuccess: () => {
        toast(`Pago de ${fmtMoney(value)} registrado · #${order.folio}`);
        if (onDeliver && value === balance) onDeliver();
        onClose();
      },
      onError: (err) => toast(errorMessage(err), true),
    });
  };

  const doVoid = (id: string) => {
    voidPay.mutate(id, {
      onSuccess: () => { toast('Pago anulado'); setConfirmVoid(null); },
      onError: (err) => toast(errorMessage(err), true),
    });
  };

  return (
    <div className="stack-sm">
      <SheetHeader title={onDeliver ? `Cobrar y entregar · #${order.folio}` : `Pagos · Orden #${order.folio}`} subtitle={order.customer_name} onClose={onClose} />

      <div className="stack-xs" style={{ padding: 12, borderRadius: 12, background: 'var(--bg)', border: '1px solid var(--border)' }}>
        {order.discount_amount > 0 && (
          <div className="row-between subtext">
            <span>Descuento{order.discount_pct > 0 ? ` (${order.discount_pct}%)` : ''}</span><span className="mono">-{fmtMoney(order.discount_amount)}</span>
          </div>
        )}
        <div className="row-between subtext"><span>Total</span><span className="mono">{fmtMoney(order.total)}</span></div>
        <div className="row-between subtext"><span>Pagado</span><span className="mono">{fmtMoney(round2(order.total - balance))}</span></div>
        <div className="row-between" style={{ paddingTop: 6, borderTop: '1px solid var(--border)' }}>
          <strong>Saldo</strong>
          <strong className="mono" style={{ color: balance > 0 ? 'var(--warn)' : 'var(--ok)' }}>{fmtMoney(balance)}</strong>
        </div>
      </div>

      {editDiscount ? (
        <DiscountForm order={order} onCancel={() => setEditDiscount(false)} onSaved={(next) => {
          const left = orderBalance({ ...order, ...next });
          setChanges(next);
          setAmount(left > 0 ? String(left) : '');
          setConfirmOwe(false);
          setEditDiscount(false);
        }} />
      ) : (balance > 0 || order.discount_amount > 0) && (
        <button type="button" className="chip" style={{ alignSelf: 'flex-start' }} onClick={() => setEditDiscount(true)}>
          {order.discount_amount > 0 ? 'Cambiar descuento' : 'Agregar descuento'}
        </button>
      )}

      {(isLoading || payments.length > 0) && (
        <div className="stack-xs">
          <span className="label">Pagos registrados</span>
          {isLoading && <div className="skeleton" style={{ height: 44 }} />}
          {payments.map((p) => {
            const voided = !!p.voided_at;
            return (
              <div key={p.id} className="row-between" style={{ padding: '8px 0', borderBottom: '1px solid var(--divider)', gap: 8, opacity: voided ? 0.55 : 1 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                    <span className="mono" style={{ textDecoration: voided ? 'line-through' : undefined }}>{fmtMoney(p.amount)}</span>
                    {' · '}{p.method ? PAYMENT_METHOD_LABEL[p.method] : 'Sin especificar'}
                  </div>
                  <div className="field-help">
                    {fmtTimestamp(p.received_at)}{p.received_by_name ? ` · cobró ${p.received_by_name}` : ''}
                    {voided && ` · Anulado${p.voided_by_name ? ` por ${p.voided_by_name}` : ''}`}
                  </div>
                </div>
                {!voided && isAdminRole(role) && (
                  confirmVoid === p.id ? (
                    <button type="button" className="btn btn-danger btn-xs" disabled={voidPay.isPending} onClick={() => doVoid(p.id)}>¿Anular?</button>
                  ) : (
                    <button type="button" className="btn btn-ghost btn-xs" onClick={() => setConfirmVoid(p.id)}>Anular</button>
                  )
                )}
              </div>
            );
          })}
        </div>
      )}

      {editDiscount ? null : balance > 0 ? (
        <form onSubmit={submit} className="stack-sm">
          <div className="field">
            <label className="label" htmlFor="pm-amount">Monto recibido</label>
            <div className="input-affix">
              <span aria-hidden="true">$</span>
              <input id="pm-amount" type="text" inputMode="decimal" autoComplete="off" className="input mono" value={amount}
                onChange={(e) => setAmount(moneyInput(e.target.value))} placeholder="0.00" />
            </div>
            {Number(amount) !== balance && (
              <button type="button" className="chip" style={{ alignSelf: 'flex-start' }} onClick={() => setAmount(String(balance))}>
                Saldo completo · {fmtMoney(balance)}
              </button>
            )}
          </div>
          <div className="field">
            <span className="label">Método de pago</span>
            <div className="seg seg-3" role="group" aria-label="Método de pago">
              {PAYMENT_METHODS.map((m) => (
                <button key={m} type="button" className={'seg-btn' + (method === m ? ' active' : '')} aria-pressed={method === m} onClick={() => setMethod(m)}>
                  {PAYMENT_METHOD_LABEL[m]}
                </button>
              ))}
            </div>
          </div>
          <button type="submit" className="btn btn-primary btn-full" disabled={add.isPending}>
            {add.isPending ? 'Guardando…' : `${onDeliver && paysAll ? 'Cobrar y entregar' : 'Registrar pago'}${Number(amount) > 0 ? ` · ${fmtMoney(round2(Number(amount)))}` : ''}`}
          </button>
          {onDeliver && (confirmOwe ? (
            <button type="button" className="btn btn-danger btn-full" onClick={() => { onDeliver(); onClose(); }}>
              Sí, entregar con saldo de {fmtMoney(balance)}
            </button>
          ) : (
            <button type="button" className="btn btn-ghost btn-full" onClick={() => setConfirmOwe(true)}>Entregar sin cobrar (fiado)</button>
          ))}
        </form>
      ) : (
        <>
          <p className="subtext" style={{ textAlign: 'center', color: 'var(--ok)', fontWeight: 700 }}>Orden pagada por completo</p>
          {onDeliver && <button type="button" className="btn btn-primary btn-full" onClick={() => { onDeliver(); onClose(); }}>Marcar como entregada</button>}
        </>
      )}
    </div>
  );
}

function DiscountForm({ order, onCancel, onSaved }: { order: Order; onCancel: () => void; onSaved: (next: Partial<Order>) => void }) {
  const toast = useToast();
  const save = useSetDiscount();
  const had = order.discount_amount > 0;
  const [type, setType] = useState<DiscountType>(order.discount_pct > 0 ? 'porcentaje' : 'pesos');
  const [text, setText] = useState(had ? String(order.discount_pct || order.discount_amount) : '');
  const value = Number(text) || 0;
  const { total } = computeTotals({
    lineSubtotals: [order.subtotal], discountType: type, discountValue: value,
    serviceType: order.service_type, deliveryFee: order.delivery_fee, paymentStatus: 'pendiente', advancePaid: 0,
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (value <= 0 && !had) return toast('Escribe el descuento', true);
    if (type === 'porcentaje' ? value > 100 : value > order.subtotal) {
      return toast(type === 'porcentaje' ? 'El descuento no puede pasar de 100%' : 'El descuento no puede ser mayor al costo de los servicios', true);
    }
    save.mutate({ orderId: order.id, type, value }, {
      onSuccess: (next) => { toast(value > 0 ? 'Descuento guardado' : 'Descuento quitado'); onSaved(next); },
      onError: (err) => toast(errorMessage(err), true),
    });
  };

  return (
    <form className="stack-sm" onSubmit={submit}>
      <DiscountField label="Descuento" type={type} value={text} onChange={(t, v) => { setType(t); setText(v); }} />
      <div className="row-between subtext"><span>Total con descuento</span><strong className="mono">{fmtMoney(total)}</strong></div>
      <div className="grid-2">
        <button type="button" className="btn btn-outline" onClick={onCancel}>Volver</button>
        <button type="submit" className="btn btn-primary" disabled={save.isPending}>{save.isPending ? 'Guardando…' : had && value <= 0 ? 'Quitar descuento' : 'Guardar descuento'}</button>
      </div>
    </form>
  );
}
