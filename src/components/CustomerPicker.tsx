import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { useCustomers } from '../data/api';
import type { Customer } from '../lib/domain';
import { fmtRelative, initials } from '../lib/format';
import { formatPhone, isValidPhone, normalizePhone } from '../lib/phone';
import { tidyName } from '../lib/names';
import { foldText, searchCustomers } from '../lib/search';
import { saveContacts } from '../lib/vcard';
import { Icon } from './icons';
import { Sheet, SheetHeader } from './Sheet';

export interface CustomerValue {
  name: string;
  phone: string;
  customerId: string | null;
}

interface Props {
  value: CustomerValue;
  onChange: (next: CustomerValue) => void;
  label?: string;
  placeholder?: string;
}

const MAX_RESULTS = 6;

/**
 * Selector de cliente (patrón combobox WAI-ARIA 1.2):
 * escribe nombre o teléfono → elige de tu directorio, o registra un cliente nuevo con el botón "Nuevo".
 * El cliente nuevo se guarda solo al crear la orden (trigger en la BD), así que también funciona para empleados.
 */
export function CustomerPicker({ value, onChange, label = 'Nombre', placeholder }: Props) {
  const { data: customers = [], isLoading } = useCustomers();
  const listId = useId();
  const [registering, setRegistering] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  // iOS Safari quita el foco del campo ANTES de entregar el toque a la opción:
  // si cerramos la lista en el blur, el toque cae en el vacío. Cerramos con retraso.
  const closeTimer = useRef<number | undefined>(undefined);
  const openList = () => { window.clearTimeout(closeTimer.current); setOpen(true); };
  const closeSoon = () => { window.clearTimeout(closeTimer.current); closeTimer.current = window.setTimeout(() => setOpen(false), 250); };
  useEffect(() => () => window.clearTimeout(closeTimer.current), []);
  const keepFocus = (e: { preventDefault: () => void }) => e.preventDefault();

  const selected = value.customerId ? customers.find((c) => c.id === value.customerId) : undefined;
  const query = value.name;
  // Sin texto no se sugiere nada: la lista aparece solo al escribir.
  const results = useMemo(() => (query.trim() ? searchCustomers(customers, query, MAX_RESULTS) : []), [customers, query]);
  const exact = results.some((c) => foldText(c.name) === foldText(query));
  const showNew = query.trim().length > 0 && !exact;
  const optionCount = results.length + (showNew ? 1 : 0);

  const pick = (c: Customer) => {
    window.clearTimeout(closeTimer.current);
    onChange({ name: c.name, phone: c.phone, customerId: c.id });
    setOpen(false);
  };
  const pickNew = () => {
    window.clearTimeout(closeTimer.current);
    setOpen(false);
    setRegistering(query.trim());
  };
  const sheet = (
    <NewCustomerSheet initialName={registering} customers={customers} onClose={() => setRegistering(null)}
      onPick={(c) => { pick(c); setRegistering(null); }}
      onCreate={(name, phone) => { onChange({ name, phone, customerId: null }); setRegistering(null); }} />
  );

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((i) => (i + 1) % Math.max(optionCount, 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setOpen(true); setActive((i) => (i - 1 + optionCount) % Math.max(optionCount, 1)); }
    else if (e.key === 'Enter' && open && optionCount) {
      e.preventDefault();
      const c = results[active];
      if (c) pick(c); else pickNew();
    } else if (e.key === 'Escape') setOpen(false);
  };

  if (selected) {
    return (
      <div className="field">
        <span className="label">{label}</span>
        <div className="customer-card">
          <Avatar name={selected.name} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="row-wrap" style={{ gap: 6 }}>
              <strong className="customer-name">{selected.name}</strong>
              {selected.orders_count > 0 && <span className="role-tag">{selected.orders_count === 1 ? '1 orden' : `${selected.orders_count} órdenes`}</span>}
            </div>
            <div className="mono" style={{ fontSize: 12.5, color: 'var(--text-2)' }}>{formatPhone(selected.phone)}</div>
            {selected.last_order_at && <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Última visita: {fmtRelative(selected.last_order_at)}</div>}
            {selected.notes && <div className="customer-note">{selected.notes}</div>}
          </div>
          <button type="button" className="btn btn-outline btn-xs" onClick={() => onChange({ name: '', phone: '', customerId: null })}>Cambiar</button>
        </div>
      </div>
    );
  }

  if (value.phone && value.name.trim()) {
    return (
      <div className="field">
        <span className="label">{label}</span>
        <div className="customer-card">
          <Avatar name={value.name} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="row-wrap" style={{ gap: 6 }}>
              <strong className="customer-name">{value.name}</strong>
              <span className="role-tag owner">Nuevo</span>
            </div>
            <div className="mono" style={{ fontSize: 12.5, color: 'var(--text-2)' }}>{formatPhone(value.phone)}</div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Se guardará en tus clientes al crear la orden</div>
          </div>
          <button type="button" className="btn btn-outline btn-xs" onClick={() => onChange({ name: '', phone: '', customerId: null })}>Cambiar</button>
        </div>
      </div>
    );
  }

  const activeId = open && optionCount ? `${listId}-${active}` : undefined;

  return (
    <>
      <div className="field">
        <label className="label" htmlFor={`${listId}-input`}>{label}</label>
        <div className="combo-row">
        <div className="combo">
          <span className="combo-icon" aria-hidden="true"><SearchIcon /></span>
          <input
            id={`${listId}-input`}
            type="text"
            className="input combo-input"
            role="combobox"
            aria-expanded={open && optionCount > 0}
            aria-controls={listId}
            aria-activedescendant={activeId}
            aria-autocomplete="list"
            autoComplete="off"
            enterKeyHint="next"
            maxLength={120}
            value={query}
            placeholder={isLoading ? 'Cargando clientes…' : placeholder ?? `Buscar entre ${customers.length} clientes`}
            onFocus={() => { openList(); setActive(0); }}
            onBlur={closeSoon}
            onKeyDown={onKeyDown}
            onChange={(e) => { onChange({ name: e.target.value, phone: '', customerId: null }); openList(); setActive(0); }}
          />
          {query && (
            <button type="button" className="combo-clear" aria-label="Borrar búsqueda" onPointerDown={keepFocus} onMouseDown={keepFocus}
              onClick={() => onChange({ name: '', phone: '', customerId: null })}>×</button>
          )}
        </div>
          <button type="button" className="btn btn-sky combo-new-btn" onClick={() => { setOpen(false); setRegistering(query.trim()); }}>
            <Icon.userPlus /> <span>Nuevo</span>
          </button>
        </div>

        {open && optionCount > 0 && (
          // onPointerDown evita que el input pierda el foco antes del clic (móvil y escritorio).
          <ul id={listId} role="listbox" className="combo-list" onPointerDown={keepFocus} onMouseDown={keepFocus}>
            {results.map((c, i) => (
              <li key={c.id} id={`${listId}-${i}`} role="option" aria-selected={i === active}
                className={'combo-opt' + (i === active ? ' active' : '')} onMouseEnter={() => setActive(i)} onClick={() => pick(c)}>
                <Avatar name={c.name} small />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="combo-name">{highlight(c.name, query)}</div>
                  <div className="combo-meta">
                    <span className="mono">{formatPhone(c.phone)}</span>
                    {c.orders_count > 0 && <span> · {c.orders_count === 1 ? '1 orden' : `${c.orders_count} órdenes`}</span>}
                  </div>
                </div>
              </li>
            ))}
            {showNew && (
              <li id={`${listId}-${results.length}`} role="option" aria-selected={active === results.length}
                className={'combo-opt combo-new' + (active === results.length ? ' active' : '')}
                onMouseEnter={() => setActive(results.length)} onClick={pickNew}>
                <span className="avatar small new"><Icon.plus /></span>
                <div style={{ minWidth: 0 }}>
                  <div className="combo-name">Registrar «{query.trim()}»</div>
                  <div className="combo-meta">Cliente nuevo</div>
                </div>
              </li>
            )}
          </ul>
        )}
      </div>

      {sheet}
    </>
  );
}

function Avatar({ name, small }: { name: string; small?: boolean }) {
  return <span className={'avatar' + (small ? ' small' : '')} aria-hidden="true">{initials(name)}</span>;
}

function SearchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><line x1="21" y1="21" x2="16.6" y2="16.6" /></svg>
  );
}

/** Resalta el primer término buscado, tolerando acentos ("jose" resalta "José"). */
function highlight(text: string, query: string): ReactNode {
  const term = foldText(query).split(/\s+/).find(Boolean);
  if (!term) return text;
  let folded = '';
  const map: number[] = [];
  [...text].forEach((ch, i) => {
    const f = ch.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    for (let k = 0; k < f.length; k++) { folded += f[k]; map.push(i); }
  });
  const at = folded.indexOf(term);
  if (at < 0) return text;
  const chars = [...text];
  const start = map[at] ?? 0;
  const end = (map[at + term.length - 1] ?? start) + 1;
  return <>{chars.slice(0, start).join('')}<mark>{chars.slice(start, end).join('')}</mark>{chars.slice(end).join('')}</>;
}

/** Registrar cliente nuevo: nombre + WhatsApp. Si el número ya existe, ofrece usar ese cliente. */
function NewCustomerSheet({ initialName, customers, onClose, onPick, onCreate }: {
  initialName: string | null;
  customers: Customer[];
  onClose: () => void;
  onPick: (c: Customer) => void;
  onCreate: (name: string, phone: string) => void;
}) {
  return (
    <Sheet open={initialName !== null} onClose={onClose} label="Nuevo cliente">
      {initialName !== null && <NewCustomerForm initialName={initialName} customers={customers} onClose={onClose} onPick={onPick} onCreate={onCreate} />}
    </Sheet>
  );
}

function NewCustomerForm({ initialName, customers, onClose, onPick, onCreate }: {
  initialName: string;
  customers: Customer[];
  onClose: () => void;
  onPick: (c: Customer) => void;
  onCreate: (name: string, phone: string) => void;
}) {
  const [name, setName] = useState(initialName);
  const [phone, setPhone] = useState('');
  const digits = normalizePhone(phone);
  const phoneOk = isValidPhone(digits);
  const owner = phoneOk ? customers.find((c) => c.phone === digits) : undefined;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (owner) return onPick(owner);
    if (name.trim() && phoneOk) onCreate(tidyName(name), digits);
  };

  return (
    <form className="stack-sm" onSubmit={submit}>
      <SheetHeader title="Nuevo cliente" subtitle="Se guardará al crear la orden" onClose={onClose} />
      <div className="field">
        <label className="label" htmlFor="nc-name">Nombre</label>
        <input id="nc-name" className="input" maxLength={120} autoComplete="off" autoCapitalize="words" value={name} onChange={(e) => setName(e.target.value)} autoFocus={!initialName} />
      </div>
      <div className="field">
        <label className="label" htmlFor="nc-phone">Teléfono (WhatsApp)</label>
        <input id="nc-phone" type="tel" inputMode="tel" autoComplete="off" className="input mono" maxLength={20} placeholder="55 1234 5678"
          value={phone} onChange={(e) => setPhone(e.target.value)} autoFocus={!!initialName} aria-invalid={!!phone && !phoneOk} />
        {owner && (
          <div className="combo-hint" role="status">
            <span>Este número es de <strong>{owner.name}</strong></span>
          </div>
        )}
      </div>
      <button type="submit" className="btn btn-primary btn-full" disabled={!owner && (!name.trim() || !phoneOk)}>
        {owner ? `Usar a ${owner.name}` : 'Agregar cliente'}
      </button>
      {!owner && name.trim() && phoneOk && (
        <button type="button" className="btn btn-outline btn-sm btn-full"
          onClick={() => void saveContacts([{ name: name.trim(), phone: digits }], `${name.trim()}.vcf`)}>
          <Icon.userPlus /> <span>Guardar en contactos</span>
        </button>
      )}
    </form>
  );
}
