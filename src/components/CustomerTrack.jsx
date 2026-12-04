import { useState } from 'react';
import { supabase } from '../lib/supabase';
import { Icon } from './icons';
import { BUSINESS, money, PAYMENT_LABELS, STAGES, STATUS_LABELS } from '../utils/constants';

const STAGE_DESC = {
  recibido: 'Tus prendas fueron registradas y etiquetadas en sucursal.',
  en_proceso: 'Tu ropa está en proceso de lavado / planchado.',
  listo: 'Tu pedido está terminado y listo para entrega.',
  entregado: 'Pedido entregado. ¡Gracias por tu preferencia!',
  cancelado: 'Este pedido fue cancelado. Escríbenos si tienes dudas.',
};

export default function CustomerTrack() {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [order, setOrder] = useState(null);
  const [searched, setSearched] = useState(false);

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!code.trim()) return;
    setLoading(true);
    setError('');
    setSearched(true);
    setOrder(null);
    try {
      const { data, error: rpcError } = await supabase.rpc('track_order', { p_tracking_code: code.trim() });
      if (rpcError) throw rpcError;
      setOrder(Array.isArray(data) && data.length > 0 ? data[0] : null);
    } catch (err) {
      setError(err.message || 'No se pudo consultar el código');
    } finally {
      setLoading(false);
    }
  };

  const currIdx = order ? STAGES.indexOf(order.status) : -1;
  const total = Number(order?.total || 0);
  const balance = Math.max(0, total - Number(order?.advance_paid || 0));
  const waConsult = order && `https://wa.me/52${BUSINESS.whatsapp}?text=${encodeURIComponent(`Hola Burbuclean, consulto sobre mi pedido #${order.folio} (Código ${order.tracking_code}).`)}`;

  return (
    <>
      <div className="card stack-md">
        <div>
          <h2 className="h2">Rastrear mi pedido</h2>
          <p className="subtext">Ingresa el código de rastreo de tu nota de Burbuclean.</p>
        </div>
        <form onSubmit={handleSearch} className="stack-sm">
          <div className="field">
            <label className="label" htmlFor="cl-code">Código de rastreo</label>
            <input id="cl-code" type="text" className="input mono" style={{ textTransform: 'uppercase', letterSpacing: '0.08em' }} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Ej. A1B2C3" maxLength={12} required />
          </div>
          <button type="submit" className="btn btn-primary btn-full" disabled={loading}>{loading ? 'Buscando...' : 'Ver mi pedido'}</button>
        </form>
        {error && <p className="msg-err">{error}</p>}
        {searched && !loading && !order && !error && (
          <div className="png-hint"><Icon.info /><span>No encontramos ninguna nota con ese código. Verifica tu nota o escríbenos por WhatsApp al {BUSINESS.whatsappLabel}.</span></div>
        )}
      </div>

      {order && (
        <>
          <div className="card">
            <div className="row-between">
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--brand-sky)', textTransform: 'uppercase' }}>Seguimiento en vivo</div>
                <h2 className="h2" style={{ marginTop: 2 }}>{STATUS_LABELS[order.status] || order.status}</h2>
              </div>
              <span className={'pill pill-' + order.status}>#{order.folio}</span>
            </div>
            <p className="subtext">{STAGE_DESC[order.status] || ''}</p>
            {order.status !== 'cancelado' && (
              <div className="timeline">
                {STAGES.map((st, idx) => {
                  const done = idx < currIdx || order.status === 'entregado';
                  const curr = idx === currIdx && order.status !== 'entregado';
                  return (
                    <div key={st} className="tl-row">
                      <div className={'tl-dot' + (done ? ' done' : curr ? ' curr' : '')}>{done ? <Icon.check /> : idx + 1}</div>
                      <div style={{ flex: 1, minWidth: 0, paddingTop: 2 }}>
                        <div className="row-between">
                          <span style={{ fontSize: 13.5, fontWeight: done || curr ? 700 : 500, color: done || curr ? 'var(--text)' : 'var(--text-light)' }}>{STATUS_LABELS[st]}</span>
                          {curr && <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>En curso</span>}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="receipt">
            <div className="receipt-accent" />
            <div className="receipt-body stack-sm">
              <div className="grid-2" style={{ fontSize: 12.5 }}>
                <div>
                  <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-light)', textTransform: 'uppercase' }}>Cliente</div>
                  <div style={{ fontWeight: 700 }}>{order.customer_name}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-light)', textTransform: 'uppercase' }}>Entrega</div>
                  <div style={{ fontWeight: 700, color: 'var(--brand-blue)' }}>{order.promised_date || 'Por confirmar'}</div>
                </div>
              </div>
              <div className="stack-xs" style={{ padding: 12, borderRadius: 12, background: 'var(--bg)', border: '1px solid var(--border)' }}>
                <div className="row-between">
                  <span style={{ fontWeight: 800, fontSize: 13.5 }}>TOTAL</span>
                  <span className="mono" style={{ fontSize: 19, fontWeight: 800, color: 'var(--brand-blue)' }}>{money(total)}</span>
                </div>
                {balance > 0 && (
                  <div className="row-between" style={{ fontSize: 12 }}>
                    <span>Pagado: <strong className="mono">{money(order.advance_paid)}</strong></span>
                    <span style={{ color: 'var(--warn)', fontWeight: 700 }}>Resta: <span className="mono">{money(balance)}</span></span>
                  </div>
                )}
                <div className="row-between" style={{ paddingTop: 5 }}>
                  <span className={'pill pill-' + order.status}>{STATUS_LABELS[order.status] || order.status}</span>
                  <span className={'pill pill-' + order.payment_status}>{PAYMENT_LABELS[order.payment_status] || order.payment_status}</span>
                </div>
              </div>
              <div className="mono" style={{ textAlign: 'center', fontSize: 11, color: 'var(--text-muted)' }}>Código: {order.tracking_code}</div>
            </div>
          </div>

          <div className="card stack-xs">
            <a href={waConsult} target="_blank" rel="noopener noreferrer" className="btn btn-wa btn-full"><Icon.wa /> <span>Escribir por WhatsApp</span></a>
          </div>
        </>
      )}
    </>
  );
}
