import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { Service } from '../lib/domain';
import { fmtMoney, unitLabel } from '../lib/format';
import { foldText } from '../lib/search';
import { Icon } from './icons';

interface Props {
  services: Service[];
  loading: boolean;
  value: string;
  onChange: (id: string) => void;
}

/** "Tipo de servicio": desplegable con búsqueda sobre el catálogo (combobox WAI-ARIA). */
export function ServicePicker({ services, loading, value, onChange }: Props) {
  const listId = useId();
  const selected = services.find((s) => s.id === value);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  // iOS quita el foco antes de entregar el toque a la opción: se cierra con retraso.
  const closeTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(closeTimer.current), []);
  const keepFocus = (e: { preventDefault: () => void }) => e.preventDefault();

  const results = useMemo(() => {
    const q = foldText(query);
    return q ? services.filter((s) => foldText(`${s.name} ${s.category}`).includes(q)) : services;
  }, [services, query]);

  const pick = (s: Service) => {
    window.clearTimeout(closeTimer.current);
    onChange(s.id);
    setQuery('');
    setOpen(false);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((i) => Math.min(i + 1, results.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter' && open && results[active]) { e.preventDefault(); pick(results[active]); }
    else if (e.key === 'Escape') setOpen(false);
  };

  const shown = open ? query : selected ? selected.name : query;

  return (
    <div className="field">
      <label className="label" htmlFor={`${listId}-input`}>Tipo de servicio</label>
      <div className="combo">
        <span className="combo-icon" aria-hidden="true"><Icon.search /></span>
        <input
          id={`${listId}-input`}
          type="text"
          className="input combo-input picker-input"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={open && results.length ? `${listId}-${active}` : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          value={shown}
          placeholder={loading ? 'Cargando catálogo…' : 'Buscar en el catálogo'}
          onFocus={() => { window.clearTimeout(closeTimer.current); setQuery(''); setOpen(true); setActive(0); }}
          onBlur={() => { closeTimer.current = window.setTimeout(() => setOpen(false), 250); }}
          onKeyDown={onKeyDown}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); setActive(0); }}
        />
        <span className="picker-caret" aria-hidden="true"><Icon.chevR /></span>
      </div>
      {open && (
        <ul id={listId} role="listbox" className="combo-list" onPointerDown={keepFocus} onMouseDown={keepFocus}>
          {!results.length && <li className="combo-caption" role="presentation">{loading ? 'Cargando…' : 'Sin resultados'}</li>}
          {results.map((s, i) => (
            <li key={s.id} id={`${listId}-${i}`} role="option" aria-selected={s.id === value}
              className={'combo-opt' + (i === active ? ' active' : '')} onMouseEnter={() => setActive(i)} onClick={() => pick(s)}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="combo-name">{s.name}</div>
                <div className="combo-meta">{s.category}</div>
              </div>
              <span className="mono combo-price">{fmtMoney(s.price)}{unitLabel(s) && <small>/{unitLabel(s)}</small>}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
