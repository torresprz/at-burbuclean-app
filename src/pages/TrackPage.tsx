import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { Shell } from '../app/Shell';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from '../components/icons';
import { PngSheet } from '../components/PngSheet';
import { ReceiptCard } from '../components/ReceiptCard';
import { useToast } from '../components/Toast';
import { usePublicSettings, useTrackOrder, DEFAULT_PUBLIC_SETTINGS } from '../data/api';
import { copyText } from '../lib/clipboard';
import { STAGE_DESC, STAGES, STATUS_LABEL, orderBalance, type TrackedOrder, isAdminRole } from '../lib/domain';
import { fmtMoney, fmtTimestamp } from '../lib/format';
import { errorMessage } from '../lib/supabase';

export function TrackPage() {
  const params = useParams();
  const folio = Number(params.folio);
  const code = (params.code ?? '').toUpperCase();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const { role } = useAuth();
  const toast = useToast();
  const adminPreview = search.get('vista') === 'admin' && isAdminRole(role);

  const { data: s = DEFAULT_PUBLIC_SETTINGS } = usePublicSettings();
  const { data: order, isLoading, error } = useTrackOrder(folio, code);
  const [pngOrder, setPngOrder] = useState<TrackedOrder | null>(null);

  const exit = () => navigate(adminPreview ? '/app/ordenes' : '/');

  let body;
  if (isLoading) {
    body = <div className="card"><div className="skeleton" style={{ height: 180 }} /></div>;
  } else if (error || !order) {
    body = (
      <div className="card" style={{ textAlign: 'center', padding: '28px 16px' }}>
        <h2 className="h2">{error ? 'No pudimos consultar tu orden' : 'Orden no encontrada'}</h2>
        <p className="subtext" style={{ marginBottom: 14 }}>
          {error ? errorMessage(error) : 'Revisa tu número de folio y clave.'}
        </p>
        <button type="button" className="btn btn-primary btn-full" onClick={() => navigate('/cliente')}>Volver</button>
      </div>
    );
  } else if (order.cancelled) {
    body = (
      <div className="card" style={{ textAlign: 'center', padding: '28px 16px' }}>
        <h2 className="h2">Esta orden fue cancelada</h2>
        <p className="subtext" style={{ marginBottom: 14 }}>La orden #{order.folio} ya no está activa. Si tienes dudas, escríbenos.</p>
        {s.whatsapp && (
          <a href={`https://wa.me/521${s.whatsapp}?text=${encodeURIComponent(`Hola ${s.short_name}, quisiera información sobre mi orden #${order.folio} (clave ${order.code}), que aparece como cancelada.`)}`} target="_blank" rel="noopener noreferrer" className="btn btn-wa btn-full"><Icon.wa /> <span>Escribir por WhatsApp</span></a>
        )}
      </div>
    );
  } else {
    const currIdx = STAGES.indexOf(order.status);
    const bal = orderBalance(order);
    const showBank = s.bank_clabe.trim().length > 0 && bal > 0;
    const waConsult = `https://wa.me/521${s.whatsapp}?text=${encodeURIComponent(`Hola ${s.short_name}, quisiera información sobre mi orden #${order.folio} (clave ${order.code}).`)}`;

    body = (
      <>
        <div className="card">
          <div className="row-between">
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--brand-sky)', textTransform: 'uppercase' }}>Seguimiento en vivo</div>
              <h2 className="h2" style={{ marginTop: 2 }}>{STATUS_LABEL[order.status]}</h2>
            </div>
            <span className={`pill pill-${order.status}`}>#{order.folio}</span>
          </div>
          <p className="subtext">{STAGE_DESC[order.status]}</p>
          <div className="timeline">
            {STAGES.map((st, idx) => {
              const done = idx < currIdx || order.status === 'entregado';
              const curr = idx === currIdx && order.status !== 'entregado';
              const ts = order.events[st] ? fmtTimestamp(order.events[st]) : '';
              return (
                <div key={st} className="tl-row">
                  <div className={'tl-dot' + (done ? ' done' : curr ? ' curr' : '')}>{done ? <Icon.check /> : idx + 1}</div>
                  <div style={{ flex: 1, minWidth: 0, paddingTop: 2 }}>
                    <div className="row-between">
                      <span style={{ fontSize: 13.5, fontWeight: done || curr ? 700 : 500, color: done || curr ? 'var(--text)' : 'var(--text-light)' }}>{STATUS_LABEL[st]}</span>
                      <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>{ts || (curr ? 'En curso' : '')}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {showBank && (
          <div className="card" style={{ borderColor: 'var(--brand-ice-border)' }}>
            <div className="row-between" style={{ marginBottom: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--brand-blue)', textTransform: 'uppercase' }}>Pago por transferencia</span>
              <span className="mono" style={{ fontSize: 13, fontWeight: 700 }}>Saldo: {fmtMoney(bal)}</span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-2)', marginBottom: 8 }}>{[s.bank_name, s.bank_holder].filter(Boolean).join(' · ')}</div>
            <div className="row-between" style={{ padding: '8px 10px', borderRadius: 10, background: 'var(--bg)', border: '1px solid var(--border)' }}>
              <span className="mono" style={{ fontSize: 12.5, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.bank_clabe}</span>
              <button type="button" className="btn btn-primary btn-xs" onClick={async () => toast((await copyText(s.bank_clabe)) ? 'CLABE copiada' : 'No se pudo copiar')}>
                <Icon.copy /> Copiar
              </button>
            </div>
          </div>
        )}

        <ReceiptCard order={order} settings={s} showInternal={false} />

        <div className="card stack-xs">
          <button type="button" className="btn btn-primary btn-full" onClick={() => setPngOrder(order)}>
            <Icon.image /> <span>Ver nota</span>
          </button>
          {s.whatsapp && (
            <a href={waConsult} target="_blank" rel="noopener noreferrer" className="btn btn-wa btn-full"><Icon.wa /> <span>Escribir por WhatsApp</span></a>
          )}
          {s.catalog_url && (
            <a href={s.catalog_url} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-full"><Icon.ext /> <span>Ver catálogo en WhatsApp</span></a>
          )}
        </div>
        <PngSheet order={pngOrder} settings={s} onClose={() => setPngOrder(null)} />
      </>
    );
  }

  return (
    <Shell roleLabel={adminPreview ? 'Administrador' : 'Cliente'} onSwitchRole={exit}>
      {adminPreview && (
        <div className="card" style={{ padding: '10px 12px', background: 'var(--brand-ice)', borderColor: 'var(--brand-ice-border)' }}>
          <div className="row-between">
            <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--brand-blue)' }}>Vista previa como cliente</span>
            <button type="button" className="btn btn-primary btn-xs" onClick={exit}>Volver al panel</button>
          </div>
        </div>
      )}
      {body}
      <Link to="/privacidad" className="legal-link">Aviso de privacidad</Link>
    </Shell>
  );
}
