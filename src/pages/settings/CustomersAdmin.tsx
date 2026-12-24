import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { Icon } from '../../components/icons';
import { Sheet, SheetHeader } from '../../components/Sheet';
import { useToast } from '../../components/Toast';
import { useCustomers, useDeleteCustomer, useImportCustomers, useSaveCustomer } from '../../data/api';
import type { Customer } from '../../lib/domain';
import { fmtRelative } from '../../lib/format';
import { formatPhone, isValidPhone, normalizePhone } from '../../lib/phone';
import { tidyName } from '../../lib/names';
import { searchCustomers } from '../../lib/search';
import { errorMessage } from '../../lib/supabase';
import { parseVCards, saveContacts, type VCardParseResult } from '../../lib/vcard';

const PAGE = 60;
const MAX_FILE_BYTES = 5 * 1024 * 1024;

export function CustomersAdmin() {
  const toast = useToast();
  const { data: customers = [], isLoading, error } = useCustomers();
  const del = useDeleteCustomer();
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [editing, setEditing] = useState<Customer | 'new' | null>(null);
  const [toDelete, setToDelete] = useState<Customer | null>(null);
  const [preview, setPreview] = useState<{ file: string; result: VCardParseResult } | null>(null);

  const filtered = useMemo(
    () => (q.trim() ? searchCustomers(customers, q, customers.length) : customers),
    [customers, q],
  );

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // permite volver a elegir el mismo archivo
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) return toast('El archivo es demasiado grande (máx. 5 MB)', true);
    const result = parseVCards(await file.text());
    if (!result.contacts.length) return toast('No se encontraron contactos con nombre y teléfono en el archivo', true);
    setPreview({ file: file.name, result });
  };

  const confirmDelete = () => {
    if (!toDelete) return;
    del.mutate(toDelete.id, {
      onSuccess: () => { toast('Cliente eliminado'); setToDelete(null); },
      onError: (err) => toast(errorMessage(err), true),
    });
  };

  return (
    <>
      <div className="card stack-sm">
        <div className="row-between">
          <div className="section-title" style={{ margin: 0 }}><span>Clientes ({customers.length})</span></div>
          <button type="button" className="btn btn-primary btn-xs" onClick={() => setEditing('new')}><Icon.plus /> Agregar</button>
        </div>

        <label className="file-drop">
          <input type="file" accept=".vcf,text/vcard,text/x-vcard" onChange={(e) => void onFile(e)} />
          <Icon.upload />
          <span>Importar contactos</span>
          <span style={{ fontSize: 11.5, fontWeight: 500, color: 'var(--text-muted)' }}>
            Exporta tus contactos desde WhatsApp o el iPhone. Verás un resumen antes de guardar.
          </span>
        </label>

        <input type="search" className="input" value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }}
          placeholder="Buscar por nombre o teléfono…" aria-label="Buscar clientes" />

        {isLoading && <div className="skeleton" style={{ height: 120 }} />}
        {error && <div className="empty-state">{errorMessage(error, 'No se pudieron cargar los clientes.')}</div>}
        {!isLoading && !error && !filtered.length && (
          <div className="empty-state">{customers.length ? 'Sin coincidencias.' : 'Aún no hay clientes. Importa tus contactos o crea una orden con el teléfono del cliente.'}</div>
        )}

        <div>
          {filtered.slice(0, limit).map((c) => (
            <div key={c.id} className="device-row" style={{ gap: 12 }}>
              <span className="avatar small" aria-hidden="true">{initials(c.name)}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 13.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.name}</div>
                <div style={{ color: 'var(--text-muted)', fontSize: 11.5 }}>
                  <span className="mono">{formatPhone(c.phone)}</span>
                  {c.orders_count > 0 && <> · {c.orders_count} {c.orders_count === 1 ? 'orden' : 'órdenes'} · {fmtRelative(c.last_order_at)}</>}
                </div>
              </div>
              <button type="button" className="btn-icon" aria-label={`Guardar a ${c.name} en contactos`} title="Guardar en contactos" onClick={() => void saveContacts([c], `${c.name}.vcf`)}><Icon.userPlus /></button>
              <button type="button" className="btn-icon" aria-label={`Editar ${c.name}`} onClick={() => setEditing(c)}><Icon.edit /></button>
              <button type="button" className="btn-icon danger" aria-label={`Eliminar ${c.name}`} onClick={() => setToDelete(c)}><Icon.trash /></button>
            </div>
          ))}
        </div>
        {filtered.length > limit && (
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setLimit((l) => l + PAGE)}>
            Mostrar más ({filtered.length - limit} restantes)
          </button>
        )}
      </div>

      <Sheet open={!!editing} onClose={() => setEditing(null)} label={editing === 'new' ? 'Agregar cliente' : 'Editar cliente'}>
        {editing && <CustomerForm key={editing === 'new' ? 'new' : editing.id} customer={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      </Sheet>

      <ImportSheet preview={preview} existing={customers} onClose={() => setPreview(null)} />

      <ConfirmSheet open={!!toDelete} title="¿Eliminar cliente?" confirmLabel="Eliminar" busy={del.isPending} onConfirm={confirmDelete} onClose={() => setToDelete(null)}>
        Se quitará <strong>{toDelete?.name}</strong> de tus clientes. Sus órdenes anteriores se conservan.
      </ConfirmSheet>
    </>
  );
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?';
}

function CustomerForm({ customer, onClose }: { customer: Customer | null; onClose: () => void }) {
  const toast = useToast();
  const save = useSaveCustomer();
  const [name, setName] = useState(customer?.name ?? '');
  const [phone, setPhone] = useState(customer ? formatPhone(customer.phone) : '');
  const [notes, setNotes] = useState(customer?.notes ?? '');
  const phoneOk = isValidPhone(normalizePhone(phone));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return toast('Escribe el nombre', true);
    if (!phoneOk) return toast('El teléfono debe tener 10 dígitos', true);
    save.mutate({ id: customer?.id ?? null, name: tidyName(name), phone: normalizePhone(phone), notes: notes.trim() }, {
      onSuccess: () => { toast(customer ? 'Cliente actualizado' : 'Cliente agregado'); onClose(); },
      onError: (err) => toast(errorMessage(err), true),
    });
  };

  return (
    <form className="stack-sm" onSubmit={submit}>
      <SheetHeader title={customer ? 'Editar cliente' : 'Agregar cliente'} subtitle={customer ? `${customer.orders_count} órdenes` : undefined} onClose={onClose} />
      <div className="field">
        <label className="label" htmlFor="cf-name">Nombre *</label>
        <input id="cf-name" className="input" maxLength={120} autoCapitalize="words" value={name} onChange={(e) => setName(e.target.value)} autoFocus={!customer} />
      </div>
      <div className="field">
        <label className="label" htmlFor="cf-phone">Teléfono (WhatsApp) *</label>
        <input id="cf-phone" type="tel" inputMode="tel" className="input mono" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="55 1234 5678" aria-invalid={!!phone && !phoneOk} />
      </div>
      <div className="field">
        <label className="label" htmlFor="cf-notes">Preferencias</label>
        <input id="cf-notes" className="input" maxLength={300} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ej. Prefiere sin suavizante" />
      </div>
      <button type="submit" className="btn btn-primary btn-full" disabled={save.isPending}>{save.isPending ? 'Guardando…' : 'Guardar'}</button>
    </form>
  );
}

function ImportSheet({ preview, existing, onClose }: { preview: { file: string; result: VCardParseResult } | null; existing: Customer[]; onClose: () => void }) {
  const toast = useToast();
  const importer = useImportCustomers();
  const known = useMemo(() => new Set(existing.map((c) => c.phone)), [existing]);
  const contacts = preview?.result.contacts ?? [];
  const fresh = contacts.filter((c) => !known.has(c.phone));
  const ignored = (preview?.result.skipped ?? 0) + (preview?.result.duplicates ?? 0);

  const run = () => {
    importer.mutate(contacts, {
      onSuccess: (r) => {
        toast(`${r.inserted} clientes importados${r.existing ? ` · ${r.existing} ya existían` : ''}`);
        onClose();
      },
      onError: (err) => toast(errorMessage(err), true),
    });
  };

  return (
    <Sheet open={!!preview} onClose={onClose} label="Importar contactos">
      <SheetHeader title="Importar contactos" subtitle={preview?.file} onClose={onClose} />
      <div className="stack-sm">
        <div className="grid-2">
          <Stat label="Nuevos" value={fresh.length} color="var(--ok)" />
          <Stat label="Ya en tus clientes" value={contacts.length - fresh.length} />
        </div>
        {ignored > 0 && <p className="subtext" style={{ fontSize: 12 }}>{ignored} se omitirán (sin nombre/teléfono o repetidos en el archivo).</p>}
        {fresh.length > 0 && (
          <div style={{ maxHeight: 220, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 12, padding: '0 10px' }}>
            {fresh.slice(0, 50).map((c) => (
              <div key={c.phone} className="device-row" style={{ justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</span>
                <span className="mono" style={{ color: 'var(--text-muted)', flexShrink: 0 }}>{formatPhone(c.phone)}</span>
              </div>
            ))}
            {fresh.length > 50 && <div className="subtext" style={{ padding: '8px 0', fontSize: 11.5 }}>…y {fresh.length - 50} más</div>}
          </div>
        )}
        <p className="subtext" style={{ fontSize: 11.5 }}>Los clientes que ya existen no se modifican: se respetan los nombres que editaste en la app.</p>
        <button type="button" className="btn btn-primary btn-full" disabled={!fresh.length || importer.isPending} onClick={run}>
          {importer.isPending ? 'Importando…' : fresh.length ? `Importar ${fresh.length} clientes` : 'No hay contactos nuevos'}
        </button>
      </div>
    </Sheet>
  );
}

function Stat({ label, value, color }: { label: string; value: number; color?: string }) {
  return (
    <div className="card" style={{ padding: 12, boxShadow: 'none' }}>
      <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 600 }}>{label}</div>
      <div className="mono" style={{ fontSize: 22, fontWeight: 700, color }}>{value}</div>
    </div>
  );
}
