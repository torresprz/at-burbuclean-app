import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { useOrders } from '../data/api';
import { uncollected, workForToday } from '../lib/domain';
import { fmtDateLabel, todayISO } from '../lib/format';
import { disablePush, enablePush, getPushState, type PushState } from '../lib/push';
import { errorMessage } from '../lib/supabase';
import { readyWhatsAppUrl } from '../lib/whatsapp';
import { Icon } from './icons';
import { Sheet, SheetHeader } from './Sheet';
import { useToast } from './Toast';

/** Campanita del encabezado: órdenes atrasadas y ropa que lleva 7+ días sin recoger. */
export function AlertsButton() {
  const [open, setOpen] = useState(false);
  const { data: orders = [] } = useOrders();
  const today = todayISO(0);
  const late = workForToday(orders, today).late;
  const waiting = uncollected(orders, today);
  const count = late.length + waiting.length;
  const navigate = useNavigate();
  const go = () => { setOpen(false); navigate('/app/hoy'); };

  return (
    <>
      <button type="button" className="alerts-btn" onClick={() => setOpen(true)} aria-label={count ? `Avisos, ${count}` : 'Avisos'}>
        <Icon.bell />
        {count > 0 && <span className="alerts-badge" aria-hidden="true">{count > 99 ? '99+' : count}</span>}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} label="Avisos">
        <div className="stack">
          <SheetHeader title="Avisos" subtitle={count ? `${count} por atender` : 'Todo en orden'} onClose={() => setOpen(false)} />
          <PushToggle />

          {count === 0 && <div className="empty-state">No hay órdenes atrasadas ni ropa sin recoger.</div>}

          {late.length > 0 && (
            <section className="stack-sm">
              <div className="section-title today-late"><span>Atrasadas</span><span>{late.length}</span></div>
              {late.map((o) => (
                <button key={o.id} type="button" className="alert-row" onClick={go}>
                  <span className="alert-main"><strong>{o.customer_name}</strong> <span className="mono folio-tag">#{o.folio}</span></span>
                  <span className="alert-sub alert-danger">Debía entregarse {fmtDateLabel(o.delivery_date, o.delivery_time)}</span>
                </button>
              ))}
            </section>
          )}

          {waiting.length > 0 && (
            <section className="stack-sm">
              <div className="section-title today-ready"><span>Sin recoger</span><span>{waiting.length}</span></div>
              {waiting.map(({ order: o, days }) => {
                const wa = readyWhatsAppUrl(o, days);
                return (
                  <div key={o.id} className="alert-row">
                    <span className="alert-main"><strong>{o.customer_name}</strong> <span className="mono folio-tag">#{o.folio}</span></span>
                    <span className="row-between">
                      <span className={'alert-sub' + (days >= 30 ? ' alert-danger' : '')}>Lista hace {days} días</span>
                      {wa && <a className="btn btn-wa btn-xs" href={wa} target="_blank" rel="noopener noreferrer"><Icon.wa /> Recordar</a>}
                    </span>
                  </div>
                );
              })}
            </section>
          )}
        </div>
      </Sheet>
    </>
  );
}

/** Activa o desactiva el resumen push de cada mañana en este celular. */
function PushToggle() {
  const toast = useToast();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { getPushState().then(setState, () => setState('unsupported')); }, []);

  const run = (fn: () => Promise<PushState>, ok: string) => {
    setBusy(true);
    fn().then((s) => { setState(s); if (s === 'on' || s === 'off') toast(ok); if (s === 'denied') toast('Bloqueaste las notificaciones; actívalas en los ajustes del celular.', true); })
      .catch((err: unknown) => toast(errorMessage(err, 'No se pudieron activar las notificaciones.'), true))
      .finally(() => setBusy(false));
  };

  if (state === null || state === 'unsupported') return null;
  if (state === 'needs-install') return <p className="push-note">Para recibir avisos en el iPhone, agrega la app a tu pantalla de inicio (Compartir → Agregar a inicio) y ábrela desde ahí.</p>;
  if (state === 'denied') return <p className="push-note">Las notificaciones están bloqueadas. Actívalas en los ajustes del celular para recibir el resumen de cada mañana.</p>;
  if (state === 'on') {
    return (
      <div className="push-card row-between">
        <span><Icon.check /> Recibes el resumen cada mañana</span>
        <button type="button" className="btn btn-ghost btn-xs" disabled={busy} onClick={() => run(disablePush, 'Notificaciones desactivadas')}>Desactivar</button>
      </div>
    );
  }
  return (
    <div className="push-card row-between">
      <span>Recibe un resumen cada mañana en este celular</span>
      <button type="button" className="btn btn-primary btn-xs" disabled={busy} onClick={() => run(enablePush, 'Listo: te avisaremos cada mañana')}>Activar</button>
    </div>
  );
}
