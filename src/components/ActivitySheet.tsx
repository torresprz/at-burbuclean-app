import { useState } from 'react';
import { useAudit } from '../data/api';
import { ROLE_LABEL } from '../lib/domain';
import { fmtTimestamp } from '../lib/format';
import { errorMessage } from '../lib/supabase';
import { Sheet, SheetHeader } from './Sheet';

const PAGE = 50;

/** Quién hizo qué y cuándo. Abre en lo importante; «Todo» suma órdenes creadas, cambios de etapa e inicios de sesión. */
export function ActivitySheet({ onClose }: { onClose: () => void }) {
  const [all, setAll] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const { data, error, isPlaceholderData } = useAudit(all, limit);
  const pick = (v: boolean) => { setAll(v); setLimit(PAGE); };

  return (
    <Sheet open onClose={onClose} label="Actividad">
      <div className="stack-sm">
        <SheetHeader title="Actividad" subtitle="Quién hizo qué y cuándo" onClose={onClose} />
        <div className="filter-chips">
          <button type="button" className={'chip' + (all ? '' : ' active')} aria-pressed={!all} onClick={() => pick(false)}>Importante</button>
          <button type="button" className={'chip' + (all ? ' active' : '')} aria-pressed={all} onClick={() => pick(true)}>Todo</button>
        </div>

        {error && <div className="empty-state">{errorMessage(error, 'No se pudo cargar la actividad.')}</div>}
        {!data && !error && <div className="empty-state">Cargando…</div>}
        {data?.length === 0 && <div className="empty-state">Aún no hay actividad registrada.</div>}

        {!!data?.length && (
          <ul className="activity-list" aria-busy={isPlaceholderData}>
            {data.map((ev) => (
              <li key={ev.id}>
                <div className="row-between">
                  <strong>{ev.action}</strong>
                  <time className="mono" dateTime={ev.at}>{fmtTimestamp(ev.at)}</time>
                </div>
                <p>{[ev.actor_name || (ev.actor ? ROLE_LABEL[ev.actor] : 'Sistema'), ev.folio && `#${ev.folio}`, ev.detail].filter(Boolean).join(' · ')}</p>
              </li>
            ))}
          </ul>
        )}
        {data && data.length >= limit && (
          <button type="button" className="btn btn-outline btn-full" disabled={isPlaceholderData} onClick={() => setLimit(limit + PAGE)}>Ver más</button>
        )}
      </div>
    </Sheet>
  );
}
