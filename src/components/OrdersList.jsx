import { useState } from 'react';
import { supabase } from '../lib/supabase';
import { Icon } from './icons';
import { money, PAYMENT_LABELS, STAGES, STATUS_LABELS } from '../utils/constants';

const FILTERS = ['todos', ...STAGES, 'cancelado'];
const PAY_CYCLE = { pendiente: 'anticipo', anticipo: 'pagado', pagado: 'pendiente' };

export default function OrdersList({ pin, orders = [], loading, onRefresh, onSelectPng, onNew }) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('todos');
  const [updatingId, setUpdatingId] = useState(null);

  const q = search.trim().toLowerCase();
  const filtered = orders.filter((o) => {
    const matchesStatus = statusFilter === 'todos' || o.status === statusFilter;
    const matchesQuery = !q || String(o.folio).includes(q) || (o.tracking_code || '').toLowerCase().includes(q) || (o.customer_name || '').toLowerCase().includes(q) || (o.customer_phone || '').includes(q);
    return matchesStatus && matchesQuery;
  });
  const activeCount = orders.filter((o) => o.status !== 'entregado' && o.status !== 'cancelado').length;

  const handleUpdate = async (order, nextStatus, nextPayment, nextAdvance) => {
    setUpdatingId(order.id);
    try {
      const { error } = await supabase.rpc('update_order_status_with_pin', { p_pin: pin, p_order_id: order.id, p_status: nextStatus, p_payment_status: nextPayment, p_advance_paid: nextAdvance });
      if (error) throw error;
      if (onRefresh) onRefresh();
    } catch (err) {
      alert(err.message || 'No se pudo actualizar la orden');
    } finally {
      setUpdatingId(null);
    }
  };

  const waLink = (o) => {
    const clean = String(o.customer_phone || '').replace(/\D/g, '');
    if (!clean) return null;
    const phone = clean.length === 10 ? '52' + clean : clean;
    const text = o.status === 'listo'
      ? `Hola ${o.customer_name}, tu pedido *#${o.folio}* en Burbuclean ya está *LISTO*. Código de rastreo: ${o.tracking_code}.`
      : `Hola ${o.customer_name}, te compartimos tu nota de Burbuclean (Folio #${o.folio}, Código de rastreo: ${o.tracking_code}). Total: ${money(o.total)} MXN.`;
    return 'https://wa.me/' + phone + '?text=' + encodeURIComponent(text);
  };

  return (
    <>
      <div className="row-between">
        <div>
          <h1 className="h1">Pedidos</h1>
          <p className="subtext">{activeCount} activos en operación</p>
        </div>
        <div className="row-wrap">
          <button type="button" className="btn btn-outline btn-xs" onClick={onRefresh}>Actualizar</button>
          {onNew && <button type="button" className="btn btn-primary btn-xs" onClick={onNew}><Icon.plus /> Nueva</button>}
        </div>
      </div>

      <div className="card stack-sm" style={{ padding: 12 }}>
        <input type="text" className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por cliente, folio, código o teléfono..." />
        <div className="row-wrap">
          {FILTERS.map((st) => (
            <button key={st} type="button" className={'chip' + (statusFilter === st ? ' active' : '')} onClick={() => setStatusFilter(st)}>
              {st === 'todos' ? 'Todos' : STATUS_LABELS[st]}
            </button>
          ))}
        </div>
      </div>

      <div className="stack-sm">
        {loading ? (
          <div className="card" style={{ textAlign: 'center', padding: '28px 16px', color: 'var(--text-muted)', fontSize: 13.5 }}>Cargando notas...</div>
        ) : filtered.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: '28px 16px', color: 'var(--text-muted)', fontSize: 13.5 }}>No se encontraron pedidos.</div>
        ) : filtered.map((o) => {
          const currIdx = STAGES.indexOf(o.status);
          const busy = updatingId === o.id;
          const total = Number(o.total || 0);
          const balance = Math.max(0, total - Number(o.advance_paid || 0));
          const items = Array.isArray(o.items) ? o.items : [];
          const wa = waLink(o);
          const nextPay = PAY_CYCLE[o.payment_status] || 'pendiente';
          return (
            <article key={o.id} className="card stack-sm" style={busy ? { opacity: 0.6 } : undefined}>
              <div className="row-between" style={{ alignItems: 'flex-start' }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="row-wrap">
                    <span className="mono" style={{ fontSize: 12, fontWeight: 800, padding: '3px 7px', borderRadius: 7, background: 'var(--brand-ice)', color: 'var(--brand-blue)' }}>#{o.folio} · {o.tracking_code}</span>
                    <strong style={{ fontSize: 15 }}>{o.customer_name}</strong>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                    {o.customer_phone}{o.promised_date ? ' · Entrega: ' + o.promised_date : ''}
                  </div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div className="mono" style={{ fontSize: 15.5, fontWeight: 800 }}>{money(total)}</div>
                  <button
                    type="button"
                    disabled={busy}
                    title={'Cambiar a ' + PAYMENT_LABELS[nextPay]}
                    className={'pill pill-' + o.payment_status}
                    style={{ marginTop: 4 }}
                    onClick={() => handleUpdate(o, o.status, nextPay, nextPay === 'pagado' ? total : nextPay === 'pendiente' ? 0 : Number(o.advance_paid))}
                  >
                    {PAYMENT_LABELS[o.payment_status] || o.payment_status}{o.payment_status === 'anticipo' ? ' (-' + money(balance) + ')' : ''}
                  </button>
                </div>
              </div>

              {items.length > 0 && (
                <div style={{ fontSize: 12.5, color: 'var(--text-2)', background: 'var(--bg)', padding: '9px 11px', borderRadius: 10 }}>
                  {items.map((i) => i.concept).join(' · ')}
                </div>
              )}

              {o.status === 'cancelado' ? (
                <div className="row-between">
                  <span className="pill pill-cancelado">Cancelado</span>
                  <button type="button" className="btn btn-outline btn-xs" disabled={busy} onClick={() => handleUpdate(o, 'recibido', o.payment_status, o.advance_paid)}>Reactivar</button>
                </div>
              ) : (
                <div className="stage-grid cols-4">
                  {STAGES.map((st, idx) => {
                    let cls = 'stage-btn';
                    if (idx === currIdx) cls += ' curr-' + st;
                    else if (idx < currIdx) cls += ' done';
                    return (
                      <button key={st} type="button" className={cls} disabled={busy} onClick={() => st !== o.status && handleUpdate(o, st, o.payment_status, o.advance_paid)}>
                        {STATUS_LABELS[st]}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="row-wrap" style={{ paddingTop: 8, borderTop: '1px solid var(--border)', justifyContent: 'space-between' }}>
                <div className="row-wrap">
                  <button type="button" className="btn btn-primary btn-xs" onClick={() => onSelectPng && onSelectPng(o)}><Icon.image /> Imagen PNG</button>
                  {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-wa btn-xs"><Icon.wa /> WhatsApp</a>}
                </div>
                {o.status !== 'cancelado' && o.status !== 'entregado' && (
                  <button type="button" className="btn btn-ghost btn-xs" style={{ color: 'var(--danger)' }} disabled={busy} onClick={() => confirm('¿Cancelar el pedido #' + o.folio + '?') && handleUpdate(o, 'cancelado', o.payment_status, o.advance_paid)}>Cancelar</button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
