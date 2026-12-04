import { DISCOUNTS, PAYMENT_LABEL, STATUS_LABEL, orderBalance, type PublicSettings, type ReceiptOrder } from '../lib/domain';
import { fmtDateLabel, fmtMoney } from '../lib/format';
import { Logo } from './Logo';

const caption = { fontSize: 10, fontWeight: 700, color: 'var(--text-light)', textTransform: 'uppercase' } as const;

export function ReceiptCard({ order, settings, showInternal }: { order: ReceiptOrder; settings: PublicSettings; showInternal: boolean }) {
  const bal = orderBalance(order);
  return (
    <div className="receipt">
      <div className="receipt-accent" />
      <div className="receipt-body stack-sm">
        <div className="row-between" style={{ alignItems: 'flex-start', paddingBottom: 10, borderBottom: '1px solid var(--border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
            <Logo size={34} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 14.5, fontWeight: 800, color: 'var(--brand-blue)' }}>{settings.short_name}</div>
              <div style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Lavandería &amp; Planchaduría</div>
            </div>
          </div>
          <div style={{ textAlign: 'right', flexShrink: 0 }}>
            <div className="mono" style={{ fontSize: 15, fontWeight: 800, color: 'var(--brand-blue)' }}>#{order.folio}</div>
            <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>Clave: {order.code}</div>
          </div>
        </div>

        <div className="grid-2" style={{ fontSize: 12.5 }}>
          <div>
            <div style={caption}>Cliente</div>
            <div style={{ fontWeight: 700 }}>{order.customer_name}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={caption}>Entrega</div>
            <div style={{ fontWeight: 700, color: 'var(--brand-blue)' }}>{fmtDateLabel(order.delivery_date, order.delivery_time)}</div>
          </div>
        </div>

        <table className="receipt-table">
          <thead>
            <tr>
              <th style={{ textAlign: 'left', width: '58%' }}>Servicio</th>
              <th style={{ textAlign: 'center', width: '18%' }}>Cant.</th>
              <th style={{ textAlign: 'right', width: '24%' }}>Importe</th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((it, i) => (
              <tr key={i}>
                <td style={{ paddingRight: 6 }}>
                  <div style={{ fontWeight: 600 }}>{it.name}</div>
                  <div className="tabular" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{it.breakdown}</div>
                </td>
                <td className="mono" style={{ textAlign: 'center' }}>{it.qty} {it.unit}</td>
                <td className="mono" style={{ textAlign: 'right', fontWeight: 700 }}>{fmtMoney(it.subtotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {order.customer_notes && (
          <div style={{ padding: '9px 11px', borderRadius: 10, background: 'var(--bg)', fontSize: 12, color: 'var(--text-2)' }}>
            <strong>Instrucciones:</strong> {order.customer_notes}
          </div>
        )}
        {showInternal && order.internal_notes && (
          <div style={{ padding: '9px 11px', borderRadius: 10, background: 'var(--warn-bg)', border: '1px solid var(--warn-border)', fontSize: 12, color: 'var(--warn-text)' }}>
            <strong>Nota interna (oculta al cliente):</strong> {order.internal_notes}
          </div>
        )}

        <div className="stack-xs" style={{ padding: 12, borderRadius: 12, background: 'var(--bg)', border: '1px solid var(--border)' }}>
          <div className="row-between" style={{ fontSize: 12.5, color: 'var(--text-2)' }}>
            <span>Subtotal</span><span className="mono">{fmtMoney(order.subtotal)}</span>
          </div>
          {order.discount_amount > 0 && (
            <div className="row-between" style={{ fontSize: 12.5, color: 'var(--brand-blue)', fontWeight: 600 }}>
              <span>{DISCOUNTS[order.discount_key].label}</span><span className="mono">-{fmtMoney(order.discount_amount)}</span>
            </div>
          )}
          {order.delivery_fee > 0 && (
            <div className="row-between" style={{ fontSize: 12.5, color: 'var(--text-2)' }}>
              <span>Envío / Recolección</span><span className="mono">{fmtMoney(order.delivery_fee)}</span>
            </div>
          )}
          <div className="row-between" style={{ paddingTop: 8, borderTop: '1px solid var(--border)' }}>
            <span style={{ fontWeight: 800, fontSize: 13.5 }}>TOTAL</span>
            <span className="mono" style={{ fontSize: 19, fontWeight: 800, color: 'var(--brand-blue)' }}>{fmtMoney(order.total)}</span>
          </div>
          {order.payment_status === 'anticipo' && (
            <div className="row-between" style={{ fontSize: 12 }}>
              <span>Anticipo: <strong className="mono">{fmtMoney(order.advance_paid)}</strong></span>
              <span style={{ color: 'var(--warn)', fontWeight: 700 }}>Resta: <span className="mono">{fmtMoney(bal)}</span></span>
            </div>
          )}
          <div className="row-between" style={{ paddingTop: 5 }}>
            <span className={`pill pill-${STATUS_LABEL[order.status]}`}>{STATUS_LABEL[order.status]}</span>
            <span className={`pill pill-${PAYMENT_LABEL[order.payment_status]}`}>{PAYMENT_LABEL[order.payment_status]}</span>
          </div>
        </div>

        <div style={{ textAlign: 'center', fontSize: 10.5, color: 'var(--text-muted)', lineHeight: 1.45 }}>
          <div style={{ fontWeight: 600, color: 'var(--text-2)' }}>{settings.address}</div>
          <div>{settings.hours}</div>
          {settings.loyalty_policy && <div style={{ marginTop: 4, color: 'var(--brand-blue)', fontWeight: 600 }}>{settings.loyalty_policy}</div>}
        </div>
      </div>
    </div>
  );
}
