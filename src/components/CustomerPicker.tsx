import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useCustomers } from '../data/api';
import type { Customer } from '../lib/domain';
import { fmtRelative } from '../lib/format';
import { formatPhone, isValidPhone, normalizePhone } from '../lib/phone';
import { foldText, searchCustomers } from '../lib/search';
import { Icon } from './icons';

export interface CustomerValue {
  name: string;
  phone: string;
  customerId: string | null;
}

interface Props {
  value: CustomerValue;
  onChange: (next: CustomerValue) => void;
}

const MAX_RESULTS = 6;

/**
 * Selector de cliente (patrón combobox WAI-ARIA 1.2):
 * escribe nombre o teléfono → elige de tu directorio, o continúa como cliente nuevo.
 * Los clientes nuevos con teléfono se guardan solos al crear la nota (trigger en la BD).
 */
export function CustomerPicker({ value, onChange }: Props) {
  const { data: customers = [], isLoading } = useCustomers();
  const listId = useId();
  const phoneRef = useRef<HTMLInputElement>(null);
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
  // Sin texto: solo clientes con pedidos (la lista ya viene ordenada por última visita).
  const results = useMemo(
    () => (query.trim() ? searchCustomers(customers, query, MAX_RESULTS) : customers.filter((c) => c.last_order_at).slice(0, MAX_RESULTS)),
    [customers, query],
  );
  const exact = results.some((c) => foldText(c.name) === foldText(query));
  const showNew = query.trim().length > 0 && !exact;
  const optionCount = results.length + (showNew ? 1 : 0);

  // ¿El teléfono que escribieron ya es de alguien del directorio?
  const typedPhone = normalizePhone(value.phone);
  const phoneOwner = !value.customerId && isValidPhone(typedPhone) ? customers.find((c) => c.phone === typedPhone) : undefined;

  const pick = (c: Customer) => {
    window.clearTimeout(closeTimer.current);
    onChange({ name: c.name, phone: c.phone, customerId: c.id });
    setOpen(false);
  };
  const pickNew = () => {
    onChange({ ...value, customerId: null });
    setOpen(false);
    phoneRef.current?.focus();
  };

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
        <span className="label">Cliente</span>
        <div className="customer-card">
          <Avatar name={selected.name} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="row-wrap" style={{ gap: 6 }}>
              <strong className="customer-name">{selected.name}</strong>
              {selected.orders_count > 0 && <span className="role-tag">{selected.orders_count === 1 ? '1 pedido' : `${selected.orders_count} pedidos`}</span>}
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

  const activeId = open && optionCount ? `${listId}-${active}` : undefined;

  return (
    <>
      <div className="field">
        <label className="label" htmlFor={`${listId}-input`}>Nombre</label>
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
            placeholder={isLoading ? 'Cargando clientes…' : `Buscar entre ${customers.length} clientes`}
            onFocus={() => { openList(); setActive(0); }}
            onBlur={closeSoon}
            onKeyDown={onKeyDown}
            onChange={(e) => { onChange({ ...value, name: e.target.value, customerId: null }); openList(); setActive(0); }}
          />
          {query && (
            <button type="button" className="combo-clear" aria-label="Borrar búsqueda" onPointerDown={keepFocus} onMouseDown={keepFocus}
              onClick={() => onChange({ name: '', phone: value.phone, customerId: null })}>×</button>
          )}
        </div>

        {open && optionCount > 0 && (
          // onPointerDown evita que el input pierda el foco antes del clic (móvil y escritorio).
          <ul id={listId} role="listbox" className="combo-list" onPointerDown={keepFocus} onMouseDown={keepFocus}>
            {!query.trim() && <li className="combo-caption" role="presentation">Recientes</li>}
            {results.map((c, i) => (
              <li key={c.id} id={`${listId}-${i}`} role="option" aria-selected={i === active}
                className={'combo-opt' + (i === active ? ' active' : '')} onMouseEnter={() => setActive(i)} onClick={() => pick(c)}>
                <Avatar name={c.name} small />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="combo-name">{highlight(c.name, query)}</div>
                  <div className="combo-meta">
                    <span className="mono">{formatPhone(c.phone)}</span>
                    {c.orders_count > 0 && <span> · {c.orders_count === 1 ? '1 pedido' : `${c.orders_count} pedidos`}</span>}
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
                  <div className="combo-name">Cliente nuevo: «{query.trim()}»</div>
                  <div className="combo-meta">Se guardará en tus clientes al crear el pedido</div>
                </div>
              </li>
            )}
          </ul>
        )}
      </div>

      <div className="field">
        <label className="label" htmlFor={`${listId}-phone`}>Teléfono (WhatsApp)</label>
        <input
          ref={phoneRef} id={`${listId}-phone`} type="tel" inputMode="tel" autoComplete="off" className="input mono" maxLength={20}
          value={value.phone} placeholder="55 1234 5678" onChange={(e) => onChange({ ...value, phone: e.target.value, customerId: null })}
        />
        {phoneOwner ? (
          <div className="combo-hint" role="status">
            <span>Este número es de <strong>{phoneOwner.name}</strong></span>
            <button type="button" className="btn btn-sky btn-xs" onClick={() => pick(phoneOwner)}>Usar</button>
          </div>
        ) : query.trim() && isValidPhone(typedPhone) ? (
          <div className="combo-meta" style={{ marginTop: 6 }}><Icon.check /> Se agregará a tus clientes</div>
        ) : null}
      </div>
    </>
  );
}

function Avatar({ name, small }: { name: string; small?: boolean }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?';
  return <span className={'avatar' + (small ? ' small' : '')} aria-hidden="true">{initials}</span>;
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
