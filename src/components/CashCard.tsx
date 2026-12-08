import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import {
  useAddCashMovement, useCashStatus, useCloseCash, useOpenCash, useVoidCashMovement,
  type CashMovement, type CashStatus,
} from '../data/api';
import { isAdminRole, round2 } from '../lib/domain';
import { fmtDayLabel, fmtMoney, fmtTimestamp, moneyInput } from '../lib/format';
import { errorMessage } from '../lib/supabase';
import { Icon } from './icons';
import { Sheet, SheetHeader } from './Sheet';
import { useToast } from './Toast';

const KIND_LABEL: Record<CashMovement['kind'], string> = { gasto: 'Gasto', retiro: 'Retiro' };

/**
 * Caja del local en la pantalla Hoy. Sin abrir ocupa espacio porque es tarea pendiente;
 * abierta o cortada se reduce a una línea y el detalle se abre al tocarla.
 * Corte a ciegas: con la caja abierta el empleado no recibe el esperado (expected = null).
 */
export function CashCard() {
  const { data, isLoading, error } = useCashStatus();
  const [sheet, setSheet] = useState<'out' | 'close' | null>(null);

  if (isLoading) return <div className="card"><div className="skeleton" style={{ height: 56 }} /></div>;
  if (error || !data) return <div className="card empty-state">{errorMessage(error, 'No se pudo cargar la caja.')}</div>;

  return (
    <>
      {data.state === 'none' && <OpenCash />}
      {data.state === 'open' && <OpenSession cash={data} onOut={() => setSheet('out')} onClose={() => setSheet('close')} />}
      {data.state === 'closed' && <ClosedSession cash={data} />}

      <Sheet open={sheet === 'out'} onClose={() => setSheet(null)} label="Salida de caja">
        {sheet === 'out' && <OutPanel onClose={() => setSheet(null)} />}
      </Sheet>
      <Sheet open={sheet === 'close'} onClose={() => setSheet(null)} label="Corte de caja">
        {sheet === 'close' && <ClosePanel cash={data} onClose={() => setSheet(null)} />}
      </Sheet>
    </>
  );
}

function CashTitle({ hint }: { hint: string }) {
  return (
    <div className="row-between">
      <div className="cash-title"><Icon.wallet /> <strong>Caja</strong></div>
      <span className="field-help">{hint}</span>
    </div>
  );
}

/** Línea compacta que despliega el detalle. */
function CashSummary({ title, hint, children, actions }: { title: React.ReactNode; hint: string; children: React.ReactNode; actions?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="card cash-compact">
      <div className="cash-compact-row">
        <button type="button" className="cash-compact-toggle" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          <span className="cash-title"><Icon.wallet /></span>
          <span className="cash-compact-text">
            <strong>{title}</strong>
            <span className="field-help">{hint}</span>
          </span>
          <span className={'cash-chev' + (open ? ' open' : '')} aria-hidden="true"><Icon.chevR /></span>
        </button>
        {actions}
      </div>
      {open && <div className="stack-sm cash-compact-body">{children}</div>}
    </div>
  );
}

function OpenCash() {
  const toast = useToast();
  const open = useOpenCash();
  const [amount, setAmount] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (amount === '') return toast('Escribe cuánto dejas en la caja', true);
    const value = round2(Number(amount) || 0);
    open.mutate(value, {
      onSuccess: () => toast(`Caja abierta con ${fmtMoney(value)}`),
      onError: (err) => toast(errorMessage(err), true),
    });
  };

  return (
    <form className="card stack-sm" onSubmit={submit}>
      <CashTitle hint="Sin abrir" />
      <label className="label" htmlFor="cash-open">¿Cuánto dejas en la caja para empezar?</label>
      <div className="row-wrap" style={{ flexWrap: 'nowrap' }}>
        <div className="input-affix" style={{ flex: 1 }}>
          <span aria-hidden="true">$</span>
          <input id="cash-open" type="text" inputMode="decimal" autoComplete="off" className="input mono" value={amount}
            onChange={(e) => setAmount(moneyInput(e.target.value))} placeholder="0.00" />
        </div>
        <button type="submit" className="btn btn-primary" disabled={open.isPending}>{open.isPending ? 'Abriendo…' : 'Abrir caja'}</button>
      </div>
    </form>
  );
}

/** Desglose. Sin esperado (empleado con caja abierta) solo muestra fondo y salidas. */
function Breakdown({ cash }: { cash: CashStatus }) {
  const blind = cash.expected === null;
  return (
    <div className="cash-breakdown">
      <div className="row-between"><span>Fondo inicial</span><span className="mono">{fmtMoney(cash.session?.opening_amount)}</span></div>
      {!blind && <div className="row-between"><span>Cobros en efectivo</span><span className="mono cash-in">+{fmtMoney(cash.cash_sales)}</span></div>}
      <div className="row-between"><span>Gastos y retiros</span><span className="mono cash-out">−{fmtMoney(cash.cash_out)}</span></div>
      {!blind && <div className="row-between cash-total"><strong>Debe haber</strong><strong className="mono">{fmtMoney(cash.expected)}</strong></div>}
    </div>
  );
}

function OpenSession({ cash, onOut, onClose }: { cash: CashStatus; onOut: () => void; onClose: () => void }) {
  const s = cash.session!;
  const stale = s.business_date !== cash.today;
  return (
    <>
      {stale && <div className="cash-alert">La caja del {fmtDayLabel(`${s.business_date}T12:00:00`)} no tiene corte. Haz el corte para abrir la de hoy.</div>}
      <CashSummary
        title="Caja abierta"
        hint={`${s.opened_by_name || '—'} · ${fmtTimestamp(s.opened_at)}`}
        actions={
          <div className="cash-compact-actions">
            <button type="button" className="btn btn-outline btn-xs" onClick={onOut} aria-label="Anotar gasto o retiro"><Icon.upload /> <span>Salida</span></button>
            <button type="button" className={'btn btn-xs ' + (stale ? 'btn-primary' : 'btn-outline')} onClick={onClose}><Icon.check /> <span>Corte</span></button>
          </div>
        }
      >
        <Breakdown cash={cash} />
        <Movements movements={cash.movements} />
      </CashSummary>
    </>
  );
}

function Movements({ movements }: { movements: CashMovement[] }) {
  const toast = useToast();
  const { role } = useAuth();
  const voidMov = useVoidCashMovement();
  const [confirm, setConfirm] = useState<string | null>(null);
  if (!movements.length) return null;

  const doVoid = (id: string) => voidMov.mutate(id, {
    onSuccess: () => { toast('Movimiento anulado'); setConfirm(null); },
    onError: (err) => toast(errorMessage(err), true),
  });

  return (
    <div className="stack-xs">
      <span className="label">Salidas del día</span>
      {movements.map((m) => {
        const voided = !!m.voided_at;
        return (
          <div key={m.id} className="row-between cash-mov" style={{ opacity: voided ? 0.55 : 1 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                <span className="mono" style={{ textDecoration: voided ? 'line-through' : undefined }}>{fmtMoney(m.amount)}</span>
                {' · '}{KIND_LABEL[m.kind]} · {m.reason}
              </div>
              <div className="field-help">{fmtTimestamp(m.created_at)}{m.created_by_name ? ` · ${m.created_by_name}` : ''}{voided && ' · Anulado'}</div>
            </div>
            {!voided && isAdminRole(role) && (
              confirm === m.id
                ? <button type="button" className="btn btn-danger btn-xs" disabled={voidMov.isPending} onClick={() => doVoid(m.id)}>¿Anular?</button>
                : <button type="button" className="btn btn-ghost btn-xs" onClick={() => setConfirm(m.id)}>Anular</button>
            )}
          </div>
        );
      })}
    </div>
  );
}

function ClosedSession({ cash }: { cash: CashStatus }) {
  const s = cash.session!;
  const diff = s.difference ?? 0;
  return (
    <CashSummary
      title={<>Corte hecho <span className={`cash-diff-inline ${diffTone(diff)}`}>{diffText(diff)}</span></>}
      hint={`${s.closed_by_name || '—'} · ${fmtTimestamp(s.closed_at)}`}
    >
      <Breakdown cash={cash} />
      <div className="row-between"><span>Contado</span><strong className="mono">{fmtMoney(s.counted_amount)}</strong></div>
      <Movements movements={cash.movements} />
      {s.notes && <p className="field-help" style={{ margin: 0 }}>Nota: {s.notes}</p>}
    </CashSummary>
  );
}

const diffTone = (diff: number) => (diff === 0 ? 'ok' : diff > 0 ? 'over' : 'short');
const diffText = (diff: number) => (diff === 0 ? 'Cuadra exacto' : diff > 0 ? `Sobran ${fmtMoney(diff)}` : `Faltan ${fmtMoney(-diff)}`);

function DiffBadge({ diff }: { diff: number }) {
  return <div className={`cash-diff ${diffTone(diff)}`}>{diffText(diff)}</div>;
}

function OutPanel({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const add = useAddCashMovement();
  const [kind, setKind] = useState<CashMovement['kind']>('gasto');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const value = round2(Number(amount) || 0);
    if (value <= 0) return toast('Escribe el monto', true);
    if (!reason.trim()) return toast('Escribe el motivo', true);
    add.mutate({ kind, amount: value, reason: reason.trim() }, {
      onSuccess: () => { toast(`${KIND_LABEL[kind]} de ${fmtMoney(value)} anotado`); onClose(); },
      onError: (err) => toast(errorMessage(err), true),
    });
  };

  return (
    <form className="stack-sm" onSubmit={submit}>
      <SheetHeader title="Salida de caja" subtitle="Se resta de lo que debe haber" onClose={onClose} />
      <div className="seg seg-2" role="group" aria-label="Tipo de salida">
        {(['gasto', 'retiro'] as const).map((k) => (
          <button key={k} type="button" className={'seg-btn' + (kind === k ? ' active' : '')} aria-pressed={kind === k} onClick={() => setKind(k)}>{KIND_LABEL[k]}</button>
        ))}
      </div>
      <div className="field">
        <label className="label" htmlFor="cash-out-amount">Monto</label>
        <div className="input-affix">
          <span aria-hidden="true">$</span>
          <input id="cash-out-amount" type="text" inputMode="decimal" autoComplete="off" className="input mono" value={amount}
            onChange={(e) => setAmount(moneyInput(e.target.value))} placeholder="0.00" />
        </div>
      </div>
      <div className="field">
        <label className="label" htmlFor="cash-out-reason">Motivo</label>
        <input id="cash-out-reason" type="text" className="input" maxLength={120} value={reason} onChange={(e) => setReason(e.target.value)}
          placeholder={kind === 'gasto' ? 'Ej. jabón, gas, garrafón' : 'Ej. depósito al banco'} />
      </div>
      <button type="submit" className="btn btn-primary btn-full" disabled={add.isPending}>{add.isPending ? 'Guardando…' : `Anotar ${KIND_LABEL[kind].toLowerCase()}`}</button>
    </form>
  );
}

function ClosePanel({ cash, onClose }: { cash: CashStatus; onClose: () => void }) {
  const toast = useToast();
  const close = useCloseCash();
  const [counted, setCounted] = useState('');
  const [notes, setNotes] = useState('');
  const blind = cash.expected === null;
  const diff = blind || counted === '' ? null : round2((Number(counted) || 0) - (cash.expected ?? 0));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (counted === '') return toast('Escribe cuánto hay en la caja', true);
    close.mutate({ counted: round2(Number(counted) || 0), notes }, {
      onSuccess: (r) => {
        toast(r.difference === 0 ? 'Corte hecho · cuadra exacto' : `Corte hecho · ${r.difference > 0 ? 'sobran' : 'faltan'} ${fmtMoney(Math.abs(r.difference))}`);
        onClose();
      },
      onError: (err) => toast(errorMessage(err), true),
    });
  };

  return (
    <form className="stack-sm" onSubmit={submit}>
      <SheetHeader title="Corte de caja" subtitle="Cuenta el efectivo y escribe el total" onClose={onClose} />
      {!blind && <Breakdown cash={cash} />}
      <div className="field">
        <label className="label" htmlFor="cash-counted">¿Cuánto hay en la caja?</label>
        <div className="input-affix">
          <span aria-hidden="true">$</span>
          <input id="cash-counted" type="text" inputMode="decimal" autoComplete="off" className="input mono" value={counted}
            onChange={(e) => setCounted(moneyInput(e.target.value))} placeholder="0.00" />
        </div>
      </div>
      {diff !== null && <DiffBadge diff={diff} />}
      <div className="field">
        <label className="label" htmlFor="cash-notes">Nota (opcional)</label>
        <input id="cash-notes" type="text" className="input" maxLength={300} value={notes} onChange={(e) => setNotes(e.target.value)}
          placeholder="Ej. faltó cambio, se pagó al proveedor" />
      </div>
      <button type="submit" className="btn btn-primary btn-full" disabled={close.isPending}>{close.isPending ? 'Guardando…' : 'Confirmar corte'}</button>
    </form>
  );
}
