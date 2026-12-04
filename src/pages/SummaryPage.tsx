import { useAudit, useOrders } from '../data/api';
import { ROLE_LABEL, STAGE_COLOR, STAGES, STATUS_LABEL, orderBalance, round2 } from '../lib/domain';
import { fmtMoney, fmtTimestamp } from '../lib/format';

function Kpi({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="card">
      <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>{label}</div>
      <div className="mono" style={{ fontSize: 19, fontWeight: 800, color, marginTop: 4 }}>{value}</div>
    </div>
  );
}

export function SummaryPage() {
  const { data: all = [] } = useOrders();
  const { data: audit = [] } = useAudit(true);

  const totalRev = all.reduce((a, o) => a + o.total, 0);
  const pendingRev = all.reduce((a, o) => a + orderBalance(o), 0);
  const collected = Math.max(0, round2(totalRev - pendingRev));
  const avg = all.length ? round2(totalRev / all.length) : 0;
  const counts = STAGES.map((st) => all.filter((o) => o.status === st).length);
  const max = Math.max(1, ...counts);

  return (
    <>
      <div>
        <h1 className="h1">Resumen</h1>
        <p className="subtext">Indicadores y auditoría exclusivos de Administrador</p>
      </div>

      <div className="grid-2">
        <Kpi label="Ingresos totales" value={fmtMoney(totalRev)} color="var(--brand-blue)" />
        <Kpi label="Cobrado" value={fmtMoney(collected)} color="var(--ok)" />
        <Kpi label="Por cobrar" value={fmtMoney(pendingRev)} color="var(--warn)" />
        <Kpi label="Ticket promedio" value={fmtMoney(avg)} />
      </div>

      <div className="card stack-sm">
        <div className="section-title"><span>Pedidos por etapa</span><span>{all.length} total</span></div>
        {STAGES.map((st, i) => (
          <div key={st} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ width: 76, fontSize: 12.5, fontWeight: 600, color: 'var(--text-2)' }}>{STATUS_LABEL[st]}</span>
            <div className="bar-track" role="img" aria-label={`${STATUS_LABEL[st]}: ${counts[i]}`}>
              <div className="bar-fill" style={{ width: `${Math.round(((counts[i] ?? 0) / max) * 100)}%`, background: STAGE_COLOR[st] }} />
            </div>
            <span className="mono" style={{ width: 22, textAlign: 'right', fontSize: 12.5, fontWeight: 700 }}>{counts[i]}</span>
          </div>
        ))}
      </div>

      <div className="card stack-sm">
        <div className="section-title"><span>Bitácora de auditoría</span><span>{audit.length} eventos</span></div>
        <div className="stack-xs">
          {!audit.length && <div className="empty-state">Sin eventos todavía.</div>}
          {audit.map((ev) => (
            <div key={ev.id} style={{ padding: '8px 0', borderBottom: '1px solid #F1F5F9', fontSize: 12 }}>
              <div className="row-between">
                <strong>{ev.action}</strong>
                <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{fmtTimestamp(ev.at)}</span>
              </div>
              <div style={{ color: 'var(--text-muted)', fontSize: 11.5, marginTop: 2 }}>
                {ev.actor_name || (ev.actor ? ROLE_LABEL[ev.actor] : 'Sistema')} · {ev.folio ? `#${ev.folio}` : '—'}{ev.detail ? ` · ${ev.detail}` : ''}
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
