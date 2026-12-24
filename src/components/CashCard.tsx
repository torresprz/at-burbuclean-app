import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import {
  useAddCashMovement, useCashStatus, useCloseCash, useOpenCash, useVoidCashMovement,
  type CashMovement, type CashStatus,
} from '../data/api';
import { CASH_REASON_FROM, isClosingTime } from '../lib/cash';
import { isAdminRole, round2 } from '../lib/domain';
import { fmtDayLabel, fmtMoney, fmtTimestamp, moneyInput } from '../lib/format';
import { errorMessage } from '../lib/supabase';
import { Icon } from './icons';
import { Sheet, SheetHeader } from './Sheet';
import { useToast } from './Toast';

const KIND_LABEL: Record<CashMovement['kind'], string> = { gasto: 'Gasto', retiro: 'Retiro' };

/**
 * Caja del local: un solo botón en el encabezado de Órdenes. Todo lo demás vive en una hoja.
 * Se destaca solo cuando hay algo que hacer: abrir la caja del día o hacer el corte (al cerrar, o si quedó de otro día).
 * Corte a ciegas: con la caja abierta el empleado no recibe el esperado (expected = null).
 */
/** Revisa cada minuto si ya casi es hora de cerrar. */
function useClosingTime() {
  const [closing, setClosing] = useState(() => isClosingTime());
  useEffect(() => {
    const id = window.setInterval(() => setClosing(isClosingTime()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return closing;
}

/** Recordatorio en Órdenes para que la caja no se quede sin corte. */
export function CashReminder() {
  const { data } = useCashStatus();
  const closing = useClosingTime();
  if (data?.state !== 'open') return null;
  if (data.session!.business_date !== data.today) return <div className="cash-alert" role="status">La caja de otro día se quedó sin corte. Haz el corte para abrir la de hoy.</div>;
  return closing ? <div className="cash-alert" role="status">Ya casi es hora de cerrar. Cuenta el efectivo y haz el corte de caja.</div> : null;
}

export function CashButton() {
  const { data, isLoading, error } = useCashStatus();
  const [view, setView] = useState<'main' | 'out' | 'close' | null>(null);
  const close = () => setView(null);

  const stale = data?.state === 'open' && data.session!.business_date !== data.today;
  const cutDue = useClosingTime() && data?.state === 'open';
  const todo = data?.state === 'none' || stale || cutDue;
  const label = isLoading ? 'Caja' : error || !data ? 'Caja' : data.state === 'none' ? 'Abrir caja' : stale || cutDue ? 'Hacer corte' : 'Caja';
  const hint = !data ? '' : data.state === 'none' ? 'sin abrir' : data.state === 'closed' ? 'con corte' : stale ? 'de otro día sin corte' : 'abierta';

  return (
    <>
      <button type="button" className={'btn btn-sm cash-btn ' + (todo ? 'btn-primary' : 'btn-outline')} aria-label={`Caja ${hint}`.trim()}
        disabled={isLoading} onClick={() => setView('main')}>
        <Icon.wallet /> <span>{label}</span>
        {data?.state === 'closed' && <span className="cash-btn-ok" aria-hidden="true"><Icon.check /></span>}
      </button>

      <Sheet open={view !== null} onClose={close} label={view === 'out' ? 'Salida de caja' : view === 'close' ? 'Corte de caja' : 'Caja'}>
        {view === 'main' && (
          error || !data
            ? <div className="stack-sm"><SheetHeader title="Caja" onClose={close} /><div className="empty-state">{errorMessage(error, 'No se pudo cargar la caja.')}</div></div>
            : <CashPanel cash={data} onClose={close} onOut={() => setView('out')} onCut={() => setView('close')} />
        )}
        {view === 'out' && <OutPanel onClose={() => setView('main')} />}
        {view === 'close' && data && <ClosePanel cash={data} onClose={close} />}
      </Sheet>
    </>
  );
}

function CashPanel({ cash, onClose, onOut, onCut }: { cash: CashStatus; onClose: () => void; onOut: () => void; onCut: () => void }) {
  if (cash.state === 'none') return <OpenCash onDone={onClose} />;
  const s = cash.session!;
  if (cash.state === 'closed') {
    const diff = s.difference ?? 0;
    return (
      <div className="stack-sm">
        <SheetHeader title="Caja" subtitle={`Corte de ${s.closed_by_name || '—'} · ${fmtTimestamp(s.closed_at)}`} onClose={onClose} />
        <Breakdown cash={cash} />
        <div className="row-between"><span>Contado</span><strong className="mono">{fmtMoney(s.counted_amount)}</strong></div>
        <DiffBadge diff={diff} />
        <Movements movements={cash.movements} />
        {s.notes && <p className="field-help" style={{ margin: 0 }}>Nota: {s.notes}</p>}
      </div>
    );
  }
  const stale = s.business_date !== cash.today;
  return (
    <div className="stack-sm">
      <SheetHeader title="Caja abierta" subtitle={`Abrió ${s.opened_by_name || '—'} · ${fmtTimestamp(s.opened_at)}`} onClose={onClose} />
      {stale && <div className="cash-alert">La caja del {fmtDayLabel(`${s.business_date}T12:00:00`)} no tiene corte. Haz el corte para abrir la de hoy.</div>}
      <Breakdown cash={cash} />
      <Movements movements={cash.movements} />
      <div className="grid-2">
        <button type="button" className="btn btn-outline" onClick={onOut}><Icon.upload /> <span>Gasto o retiro</span></button>
        <button type="button" className="btn btn-primary" onClick={onCut}><Icon.check /> <span>Hacer corte</span></button>
      </div>
    </div>
  );
}

function OpenCash({ onDone }: { onDone: () => void }) {
  const toast = useToast();
  const open = useOpenCash();
  const [amount, setAmount] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (amount === '') return toast('Escribe cuánto dejas en la caja', true);
    const value = round2(Number(amount) || 0);
    open.mutateAsync(value).then(
      () => { toast(`Caja abierta con ${fmtMoney(value)}`); onDone(); },
      (err: unknown) => toast(errorMessage(err), true),
    );
  };

  return (
    <form className="stack-sm" onSubmit={submit}>
      <SheetHeader title="Abrir caja" subtitle="Al iniciar el día" onClose={onDone} />
      <label className="label" htmlFor="cash-open">¿Cuánto dejas en la caja para empezar?</label>
      <div className="input-affix">
        <span aria-hidden="true">$</span>
        <input id="cash-open" type="text" inputMode="decimal" autoComplete="off" className="input mono" value={amount}
          onChange={(e) => setAmount(moneyInput(e.target.value))} placeholder="0.00" />
      </div>
      <button type="submit" className="btn btn-primary btn-full" disabled={open.isPending}>{open.isPending ? 'Abriendo…' : 'Abrir caja'}</button>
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

const diffTone = (diff: number) => (diff === 0 ? 'ok' : diff > 0 ? 'over' : 'short');
const diffText = (diff: number) => (diff === 0 ? 'Cuadra' : diff > 0 ? `Sobran ${fmtMoney(diff)}` : `Faltan ${fmtMoney(-diff)}`);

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
      onSuccess: () => { toast(`${KIND_LABEL[kind]} de ${fmtMoney(value)} registrado`); onClose(); },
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
      <button type="submit" className="btn btn-primary btn-full" disabled={add.isPending}>{add.isPending ? 'Guardando…' : `Registrar ${KIND_LABEL[kind].toLowerCase()}`}</button>
    </form>
  );
}

function ClosePanel({ cash, onClose }: { cash: CashStatus; onClose: () => void }) {
  const toast = useToast();
  const close = useCloseCash();
  const [counted, setCounted] = useState('');
  const [notes, setNotes] = useState('');
  const [missing, setMissing] = useState(false); // el servidor avisó que no cuadra (corte a ciegas)
  const blind = cash.expected === null;
  const diff = blind || counted === '' ? null : round2((Number(counted) || 0) - (cash.expected ?? 0));

  const needsReason = missing || (diff !== null && Math.abs(diff) >= CASH_REASON_FROM);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (counted === '') return toast('Escribe cuánto hay en la caja', true);
    if (!blind && needsReason && !notes.trim()) return toast('La caja no cuadra. Cuenta otra vez o escribe el motivo.', true);
    close.mutate({ counted: round2(Number(counted) || 0), notes }, {
      onSuccess: (r) => {
        toast(r.difference === 0 ? 'Corte registrado · la caja cuadra' : `Corte registrado · ${r.difference > 0 ? 'sobran' : 'faltan'} ${fmtMoney(Math.abs(r.difference))}`);
        onClose();
      },
      onError: (err) => {
        const message = errorMessage(err);
        if (message.startsWith('La caja no cuadra')) setMissing(true);
        toast(message, true);
      },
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
            onChange={(e) => { setCounted(moneyInput(e.target.value)); setMissing(false); }} placeholder="0.00" />
        </div>
      </div>
      {diff !== null && <DiffBadge diff={diff} />}
      <div className="field">
        <label className="label" htmlFor="cash-notes">{needsReason ? '¿Por qué no cuadra?' : 'Nota (opcional)'}</label>
        <input id="cash-notes" type="text" className="input" maxLength={300} value={notes} onChange={(e) => setNotes(e.target.value)}
          placeholder="Ej. faltó cambio, se pagó al proveedor" />
      </div>
      <button type="submit" className="btn btn-primary btn-full" disabled={close.isPending}>{close.isPending ? 'Guardando…' : 'Confirmar corte'}</button>
    </form>
  );
}
