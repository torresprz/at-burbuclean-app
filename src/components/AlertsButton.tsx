import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { useOrders } from '../data/api';
import { addDaysISO, buildAlerts, type AlertItem } from '../lib/domain';
import { fmtDateLabel, todayISO } from '../lib/format';
import { disablePush, enablePush, getPushState, type PushState } from '../lib/push';
import { errorMessage } from '../lib/supabase';
import { readyWhatsAppUrl } from '../lib/whatsapp';
import { Icon } from './icons';
import { Sheet, SheetHeader } from './Sheet';
import { useToast } from './Toast';

const READ_KEY = 'burbuclean-alerts-read';
const loadRead = (): Set<string> => {
  try { return new Set(JSON.parse(localStorage.getItem(READ_KEY) ?? '[]') as string[]); } catch { return new Set(); }
};

/** «10/12/2026» a partir de «2026-12-10». */
const fmtShortDate = (iso: string) => iso.split('-').reverse().join('/');

/** Campanita del encabezado: lista única de avisos agrupada en Hoy, Ayer y Anteriores. */
export function AlertsButton() {
  const [open, setOpen] = useState(false);
  const [read, setRead] = useState(loadRead);
  const { data: orders = [] } = useOrders();
  const today = todayISO(0);
  const alerts = buildAlerts(orders, today);
  const unread = alerts.filter((a) => !read.has(a.id)).length;
  const navigate = useNavigate();

  const markRead = (ids: string[]) => {
    // Solo se guardan los avisos vigentes para que la lista no crezca sin fin.
    const next = new Set([...read, ...ids].filter((id) => alerts.some((a) => a.id === id)));
    setRead(next);
    localStorage.setItem(READ_KEY, JSON.stringify([...next]));
  };

  const yesterday = addDaysISO(today, -1);
  const groups = [
    { title: 'Hoy', items: alerts.filter((a) => a.date >= today) },
    { title: 'Ayer', items: alerts.filter((a) => a.date === yesterday) },
    { title: 'Anteriores', items: alerts.filter((a) => a.date < yesterday) },
  ].filter((g) => g.items.length > 0);

  return (
    <>
      <button type="button" className="alerts-btn" onClick={() => setOpen(true)} aria-label={unread ? `Avisos, ${unread} sin revisar` : 'Avisos'}>
        <Icon.bell />
        {unread > 0 && <span className="alerts-badge" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} label="Avisos">
        <div className="stack">
          <SheetHeader title="Avisos" subtitle={unread ? `${unread} sin revisar` : alerts.length ? 'Todo revisado' : 'Todo en orden'} onClose={() => setOpen(false)} />
          <PushToggle />

          {alerts.length === 0 && <div className="empty-state">No hay órdenes atrasadas ni ropa sin recoger.</div>}

          {alerts.length > 0 && (
            <div className="alert-list">
              {unread > 0 && (
                <button type="button" className="alert-mark-all" onClick={() => markRead(alerts.map((a) => a.id))}>Marcar todo como revisado</button>
              )}
              {groups.map((g) => (
                <section key={g.title}>
                  <h3 className="alert-group">{g.title}</h3>
                  {g.items.map((a) => (
                    <AlertRow key={a.id} alert={a} unread={!read.has(a.id)} onOpen={() => {
                      markRead([a.id]);
                      if (a.kind === 'late') { setOpen(false); navigate('/app/hoy'); }
                    }} />
                  ))}
                </section>
              ))}
            </div>
          )}
        </div>
      </Sheet>
    </>
  );
}

function AlertRow({ alert: a, unread, onOpen }: { alert: AlertItem; unread: boolean; onOpen: () => void }) {
  const o = a.order;
  const wa = a.kind === 'pickup' ? readyWhatsAppUrl(o, a.days) : null;
  return (
    <div className={'alert-item' + (unread ? ' unread' : '')}>
      <button type="button" className="alert-body" onClick={onOpen} aria-label={`${unread ? 'Sin revisar: ' : ''}${o.customer_name}, folio ${o.folio}`}>
        <span className="alert-dot" aria-hidden="true" />
        <span className="alert-text">
          <span className="alert-main"><strong>{o.customer_name}</strong> <span className="mono folio-tag">#{o.folio}</span></span>
          {a.kind === 'late'
            ? <span className="alert-sub alert-danger">Atrasada · debía entregarse {fmtDateLabel(o.delivery_date, o.delivery_time)}</span>
            : <span className={'alert-sub' + ((a.days ?? 0) >= 30 ? ' alert-danger' : '')}>Lleva {a.days} días sin recoger</span>}
          <time className="alert-date" dateTime={a.date}>{fmtShortDate(a.date)}</time>
        </span>
      </button>
      {wa && <a className="btn btn-wa btn-xs" href={wa} target="_blank" rel="noopener noreferrer" onClick={onOpen}><Icon.wa /> Recordar</a>}
    </div>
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
