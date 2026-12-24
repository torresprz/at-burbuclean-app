import { SERVICE_TYPE_LABEL, receiptLines, receiptTerms, type PublicSettings, type ReceiptLine, type ReceiptOrder } from '../lib/domain';
import { fmtDelivery, fmtItemDetail, fmtLongDay, fmtMoney } from '../lib/format';
import { formatPhone } from '../lib/phone';
import { receiptHeader } from '../lib/receiptHeader';
import { isChristmas } from '../lib/season';

/** La nota en pantalla. Mismo diseño que la imagen de src/lib/receiptPng.ts: si cambia una, cambia la otra. */
export function ReceiptCard({ order, settings, showInternal }: { order: ReceiptOrder; settings: PublicSettings; showInternal: boolean }) {
  const xmas = isChristmas();
  const hasLogo = settings.logo_data_url.startsWith('data:image/');
  const delivery = fmtDelivery(order.delivery_date, order.delivery_time);
  const { before, after } = receiptLines(order);
  return (
    <div className="receipt">
      <div className="receipt-header">
        <img className="receipt-art" src={receiptHeader(xmas, !hasLogo)} alt="" />
        {hasLogo && <img className="receipt-logo" src={settings.logo_data_url} alt="" />}
        <div className="receipt-brand">
          <strong>{settings.short_name}</strong>
          <span>Lavandería &amp; Planchaduría</span>
        </div>
        <div className="receipt-folio"><span>Orden</span><strong>#{order.folio}</strong></div>
      </div>
      <div className="receipt-body stack-sm">
        <div className="row-between" style={{ alignItems: 'flex-start' }}>
          <div style={{ minWidth: 0 }}>
            <div className="receipt-caption">Cliente</div>
            <div style={{ fontSize: 15, fontWeight: 700, overflowWrap: 'anywhere' }}>{order.customer_name}</div>
          </div>
          {order.created_at && (
            <div style={{ textAlign: 'right', flexShrink: 0 }}>
              <div className="receipt-caption">Recibida</div>
              <div style={{ fontSize: 13.5, fontWeight: 600 }}>{fmtLongDay(new Date(order.created_at))}</div>
            </div>
          )}
        </div>

        <div className="receipt-delivery">
          <div className="receipt-caption">Entrega estimada</div>
          <strong>{delivery.day}</strong>
          <div>{[delivery.time, SERVICE_TYPE_LABEL[order.service_type]].filter(Boolean).join(' · ')}</div>
        </div>

        <ul className="receipt-items">
          {order.items.map((it, i) => (
            <li key={i}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600 }}>{it.name}</div>
                <div className="receipt-qty">{fmtItemDetail(it)}</div>
              </div>
              <strong>{fmtMoney(it.subtotal)}</strong>
            </li>
          ))}
        </ul>

        {order.customer_notes && (
          <div style={{ padding: '9px 14px', borderRadius: 12, background: 'var(--bg)', fontSize: 12.5, color: 'var(--text-2)' }}>
            Instrucciones: {order.customer_notes}
          </div>
        )}
        {showInternal && order.internal_notes && (
          <div style={{ padding: '9px 14px', borderRadius: 12, background: 'var(--warn-bg)', border: '1px solid var(--warn-border)', fontSize: 12.5, color: 'var(--warn-text)' }}>
            <strong>Nota interna (oculta al cliente):</strong> {order.internal_notes}
          </div>
        )}

        <div className="receipt-totals">
          {before.map((l) => <TotalLine key={l.label} line={l} />)}
          <div className="receipt-total"><span>Total</span><span>{fmtMoney(order.total)}</span></div>
          {after.map((l) => <TotalLine key={l.label} line={l} />)}
        </div>

        <div className="receipt-policy">
          {receiptTerms(order.service_type).map((t) => <p key={t.title}><strong>{t.title}</strong>{t.text}</p>)}
        </div>
        <div className="receipt-foot">
          <strong className={xmas ? 'xmas' : undefined}>{xmas ? '¡Felices fiestas! ' : ''}Gracias por tu preferencia.</strong>
          <div>{settings.address}</div>
          <div>{[settings.hours, settings.whatsapp && `WhatsApp ${formatPhone(settings.whatsapp)}`].filter(Boolean).join(' · ')}</div>
          <small>Este documento no es un comprobante fiscal.</small>
        </div>
      </div>
    </div>
  );
}

function TotalLine({ line }: { line: ReceiptLine }) {
  return (
    <div className={line.tone}>
      <span>{line.label}</span>
      <span>{fmtMoney(line.amount)}</span>
    </div>
  );
}
