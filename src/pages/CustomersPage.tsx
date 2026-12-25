import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { CustomerSheet } from '../components/CustomerSheet';
import { Icon } from '../components/icons';
import { OrderDetailSheet } from '../components/OrderDetailSheet';
import { PngSheet } from '../components/PngSheet';
import { PageHeader } from '../components/Section';
import { Sheet, SheetHeader } from '../components/Sheet';
import { useToast } from '../components/Toast';
import { DEFAULT_PUBLIC_SETTINGS, useCustomers, useDeleteCustomer, useImportCustomers, useOrders, usePublicSettings, useSaveCustomer } from '../data/api';
import { balanceByCustomer, isAdminRole, type Customer, type Order, type ReceiptOrder } from '../lib/domain';
import { fmtMoney, fmtRelative, initials } from '../lib/format';
import { formatPhone, isValidPhone, normalizePhone } from '../lib/phone';
import { tidyName } from '../lib/names';
import { searchCustomers } from '../lib/search';
import { errorMessage } from '../lib/supabase';
import { parseVCards, type VCardParseResult } from '../lib/vcard';

const PAGE = 60;
const MAX_FILE_BYTES = 5 * 1024 * 1024;

/** Directorio de clientes. Todo el personal consulta; agregar, importar, editar y eliminar es de administradores (lo exige la BD). */
export function CustomersPage() {
  const toast = useToast();
  const { role } = useAuth();
  const isAdmin = isAdminRole(role);
  const { data: s = DEFAULT_PUBLIC_SETTINGS } = usePublicSettings();
  const { data: customers = [], isLoading, error } = useCustomers();
  const { data: orders } = useOrders();
  const del = useDeleteCustomer();
  const file = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState('');
  const [onlyDue, setOnlyDue] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [openId, setOpenId] = useState<string | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [png, setPng] = useState<ReceiptOrder | null>(null);
  const [editing, setEditing] = useState<Customer | 'new' | null>(null);
  const [toDelete, setToDelete] = useState<Customer | null>(null);
  const [preview, setPreview] = useState<{ file: string; result: VCardParseResult } | null>(null);

  const due = useMemo(() => balanceByCustomer(orders ?? []), [orders]);
  const withDue = customers.filter((c) => due.has(c.id));
  const filtered = useMemo(() => {
    const base = onlyDue ? customers.filter((c) => due.has(c.id)) : customers;
    return q.trim() ? searchCustomers(base, q, base.length) : base;
  }, [customers, due, onlyDue, q]);
  const open = customers.find((c) => c.id === openId) ?? null;

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = ''; // permite volver a elegir el mismo archivo
    if (!picked) return;
    if (picked.size > MAX_FILE_BYTES) return toast('El archivo es demasiado grande (máx. 5 MB)', true);
    const result = parseVCards(await picked.text());
    if (!result.contacts.length) return toast('No se encontraron contactos con nombre y teléfono en el archivo', true);
    setPreview({ file: picked.name, result });
  };

  const confirmDelete = () => {
    if (!toDelete) return;
    del.mutate(toDelete.id, {
      onSuccess: () => { toast('Cliente eliminado'); setToDelete(null); setOpenId(null); },
      onError: (err) => toast(errorMessage(err), true),
    });
  };

  return (
    <>
      <PageHeader title="Clientes" hint={isLoading ? 'Cargando…' : `${customers.length} en el directorio`}
        action={isAdmin && <button type="button" className="btn btn-primary btn-sm" onClick={() => setEditing('new')}><Icon.plus /> <span>Agregar</span></button>} />

      <div className="combo">
        <span className="combo-icon" aria-hidden="true"><Icon.search /></span>
        <input type="search" className="input combo-input search-elevated" value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }}
          placeholder="Buscar por nombre o teléfono" aria-label="Buscar clientes" />
      </div>
      {(withDue.length > 0 || onlyDue) && (
        <div className="filter-chips" role="group" aria-label="Filtrar clientes">
          <button type="button" className={'chip' + (onlyDue ? '' : ' active')} aria-pressed={!onlyDue} onClick={() => setOnlyDue(false)}>Todos</button>
          <button type="button" className={'chip' + (onlyDue ? ' active' : '')} aria-pressed={onlyDue} onClick={() => { setOnlyDue(true); setLimit(PAGE); }}>Con saldo · {withDue.length}</button>
        </div>
      )}

      {isLoading && <div className="skeleton" style={{ height: 120 }} />}
      {error && <div className="card empty-state">{errorMessage(error, 'No se pudieron cargar los clientes.')}</div>}
      {!isLoading && !error && !filtered.length && (
        <div className="card empty-state">{q.trim() ? 'Ningún cliente coincide con tu búsqueda.' : onlyDue ? 'Ningún cliente debe.' : 'Aún no hay clientes. Se agregan solos al crear una orden con teléfono.'}</div>
      )}
      {filtered.length > 0 && (
        <div className="card customer-list">
          {filtered.slice(0, limit).map((c) => (
            <button key={c.id} type="button" className="customer-row" onClick={() => setOpenId(c.id)}>
              <span className="avatar small" aria-hidden="true">{initials(c.name)}</span>
              <span className="customer-row-text">
                <strong>{c.name}</strong>
                <span>{formatPhone(c.phone)}{c.orders_count > 0 && ` · ${c.orders_count} ${c.orders_count === 1 ? 'orden' : 'órdenes'} · ${fmtRelative(c.last_order_at)}`}</span>
              </span>
              {due.has(c.id) && <span className="customer-row-end"><strong className="today-forgotten">Debe {fmtMoney(due.get(c.id))}</strong></span>}
            </button>
          ))}
        </div>
      )}
      {filtered.length > limit && (
        <button type="button" className="btn btn-outline btn-sm" onClick={() => setLimit((l) => l + PAGE)}>
          Mostrar más ({filtered.length - limit} restantes)
        </button>
      )}
      {isAdmin && (
        <>
          <input ref={file} type="file" hidden accept=".vcf,text/vcard,text/x-vcard" aria-label="Archivo de contactos" onChange={(e) => void onFile(e)} />
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => file.current?.click()}><Icon.upload /> <span>Importar contactos</span></button>
        </>
      )}

      {/* Una hoja a la vez: al cerrar la orden o la edición se vuelve a la ficha del cliente. */}
      <CustomerSheet customer={order || editing || toDelete ? null : open} balance={due.get(openId ?? '') ?? 0} onClose={() => setOpenId(null)}
        onOpenOrder={setOrder} onEdit={setEditing} onDelete={setToDelete} />
      <OrderDetailSheet order={order} settings={s} onClose={() => setOrder(null)} onOpenPng={setPng} />
      <PngSheet order={png} settings={s} onClose={() => setPng(null)} />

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
      <SheetHeader title={customer ? 'Editar cliente' : 'Agregar cliente'} onClose={onClose} />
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
