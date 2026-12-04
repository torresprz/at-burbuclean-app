import { useState } from 'react';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { Icon } from '../components/icons';
import { Logo } from '../components/Logo';
import { Sheet, SheetHeader } from '../components/Sheet';
import { useToast } from '../components/Toast';
import {
  useDeleteService,
  useRestoreCatalog,
  useSaveService,
  useSaveSettings,
  useSecurityStatus,
  useServices,
  useSettings,
  useSetPins,
  type ServiceInput,
} from '../data/api';
import { CATEGORIES, type Category, type Service, type ServiceUnit, type Settings } from '../lib/domain';
import { fmtMoney } from '../lib/format';
import { errorMessage } from '../lib/supabase';

type Sub = 'catalog' | 'business' | 'security';

export function SettingsPage() {
  const [sub, setSub] = useState<Sub>('catalog');
  return (
    <>
      <div>
        <h1 className="h1">Ajustes</h1>
        <p className="subtext">Catálogo de servicios, logotipo, banco y PINs</p>
      </div>
      <div className="seg seg-3" role="tablist">
        {([['catalog', 'Catálogo'], ['business', 'Negocio'], ['security', 'Seguridad']] as const).map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={sub === k} className={'seg-btn' + (sub === k ? ' active' : '')} onClick={() => setSub(k)}>{label}</button>
        ))}
      </div>
      {sub === 'catalog' && <CatalogAdmin />}
      {sub === 'business' && <BusinessAdmin />}
      {sub === 'security' && <SecurityAdmin />}
    </>
  );
}

// ---------------------------------------------------------------------------
// Catálogo
// ---------------------------------------------------------------------------
function CatalogAdmin() {
  const toast = useToast();
  const { data: services = [] } = useServices();
  const del = useDeleteService();
  const restore = useRestoreCatalog();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Service | 'new' | null>(null);
  const [toDelete, setToDelete] = useState<Service | null>(null);
  const [confirmRestore, setConfirmRestore] = useState(false);

  const q = search.trim().toLowerCase();
  const rows = services.filter((c) => !q || c.name.toLowerCase().includes(q) || c.category.toLowerCase().includes(q));

  return (
    <div className="card stack-sm">
      <div className="row-between">
        <strong style={{ fontSize: 14.5 }}>Catálogo ({services.length})</strong>
        <div className="row-wrap">
          <button type="button" className="btn btn-outline btn-xs" onClick={() => setConfirmRestore(true)}>Restaurar</button>
          <button type="button" className="btn btn-primary btn-xs" onClick={() => setEditing('new')}><Icon.plus /> Agregar</button>
        </div>
      </div>
      <input type="text" className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar en el catálogo..." aria-label="Buscar en el catálogo" />
      <div className="stack-xs">
        {rows.map((c) => (
          <div key={c.id} style={{ padding: '9px 0', borderBottom: '1px solid #F1F5F9', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 13.5, fontWeight: 600 }}>{c.name}</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                {c.category} · {c.unit}{c.extra_100g ? ` · 100g: ${fmtMoney(c.extra_100g)}` : ''}
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
              <span className="mono" style={{ fontSize: 13.5, fontWeight: 800, color: 'var(--brand-blue)', marginRight: 4 }}>{fmtMoney(c.price)}</span>
              <button type="button" className="btn-icon" aria-label={`Editar ${c.name}`} onClick={() => setEditing(c)}><Icon.edit /></button>
              <button type="button" className="btn-icon danger" aria-label={`Eliminar ${c.name}`} onClick={() => setToDelete(c)}><Icon.trash /></button>
            </div>
          </div>
        ))}
      </div>

      <ServiceEditor value={editing} onClose={() => setEditing(null)} />
      <ConfirmSheet
        open={!!toDelete}
        title="¿Eliminar servicio?"
        confirmLabel="Eliminar"
        busy={del.isPending}
        onClose={() => setToDelete(null)}
        onConfirm={() => toDelete && del.mutate(toDelete.id, {
          onSuccess: () => { toast('Servicio eliminado'); setToDelete(null); },
          onError: (e) => toast(errorMessage(e), true),
        })}
      >
        Se quitará <strong>{toDelete?.name}</strong> del catálogo. Las notas existentes no cambian.
      </ConfirmSheet>
      <ConfirmSheet
        open={confirmRestore}
        title="¿Restaurar catálogo original?"
        confirmLabel="Restaurar"
        busy={restore.isPending}
        onClose={() => setConfirmRestore(false)}
        onConfirm={() => restore.mutate(undefined, {
          onSuccess: () => { toast('Catálogo original de 59 servicios restaurado'); setConfirmRestore(false); },
          onError: (e) => toast(errorMessage(e), true),
        })}
      >
        Se reemplazarán todos los servicios por los 59 originales. Las notas existentes no cambian.
      </ConfirmSheet>
    </div>
  );
}

function ServiceEditor({ value, onClose }: { value: Service | 'new' | null; onClose: () => void }) {
  return (
    <Sheet open={value !== null} onClose={onClose} label="Editar servicio">
      {value !== null && <ServiceForm key={value === 'new' ? 'new' : value.id} svc={value === 'new' ? null : value} onClose={onClose} />}
    </Sheet>
  );
}

function ServiceForm({ svc, onClose }: { svc: Service | null; onClose: () => void }) {
  const toast = useToast();
  const save = useSaveService();
  const [name, setName] = useState(svc?.name ?? '');
  const [category, setCategory] = useState<Category>(svc?.category ?? CATEGORIES[0]);
  const [unit, setUnit] = useState<ServiceUnit>(svc?.unit ?? 'pza');
  const [price, setPrice] = useState(svc ? String(svc.price) : '');
  const [extra, setExtra] = useState(svc?.extra_100g ? String(svc.extra_100g) : '');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const p = parseFloat(price);
    if (!name.trim() || Number.isNaN(p) || p < 0) return;
    const input: ServiceInput = {
      id: svc?.id,
      name: name.trim(),
      category,
      unit,
      price: Math.round(p * 100) / 100,
      extra_100g: unit === 'kg' && extra.trim() !== '' ? Math.round(parseFloat(extra) * 100) / 100 : null,
    };
    save.mutate(input, {
      onSuccess: () => { toast('Catálogo actualizado'); onClose(); },
      onError: (err) => toast(errorMessage(err), true),
    });
  };

  return (
    <form onSubmit={submit} className="stack-sm">
      <SheetHeader title={svc ? 'Editar servicio' : 'Nuevo servicio'} onClose={onClose} />
      <div className="field">
        <label className="label" htmlFor="se-name">Nombre *</label>
        <input id="se-name" className="input" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} required />
      </div>
      <div className="grid-2">
        <div className="field">
          <label className="label" htmlFor="se-cat">Categoría</label>
          <select id="se-cat" className="select" value={category} onChange={(e) => setCategory(e.target.value as Category)}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div className="field">
          <label className="label" htmlFor="se-unit">Unidad</label>
          <select id="se-unit" className="select" value={unit} onChange={(e) => setUnit(e.target.value as ServiceUnit)}>
            <option value="pza">pza</option>
            <option value="kg">kg</option>
          </select>
        </div>
      </div>
      <div className="grid-2">
        <div className="field">
          <label className="label" htmlFor="se-price">Precio ($ MXN) *</label>
          <input id="se-price" type="number" step="0.1" min="0" className="input mono" value={price} onChange={(e) => setPrice(e.target.value)} required />
        </div>
        <div className="field">
          <label className="label" htmlFor="se-100g">Tarifa 100g (solo kg)</label>
          <input id="se-100g" type="number" step="0.1" min="0" className="input mono" disabled={unit !== 'kg'} value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="Opcional" />
        </div>
      </div>
      <button type="submit" className="btn btn-primary btn-full" disabled={save.isPending}>{save.isPending ? 'Guardando…' : 'Guardar servicio'}</button>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Negocio
// ---------------------------------------------------------------------------
async function resizeLogo(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Imagen inválida'));
      i.src = url;
    });
    const max = 360;
    const r = Math.min(1, max / img.width, max / img.height);
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * r);
    c.height = Math.round(img.height * r);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}

function BusinessAdmin() {
  const { data: settings } = useSettings();
  if (!settings) return <div className="card"><div className="skeleton" style={{ height: 240 }} /></div>;
  return <BusinessForm key={settings.next_folio + settings.business_name} settings={settings} />;
}

function BusinessForm({ settings }: { settings: Settings }) {
  const toast = useToast();
  const save = useSaveSettings();
  const [f, setF] = useState({
    business_name: settings.business_name,
    address: settings.address,
    whatsapp: settings.whatsapp,
    next_folio: String(settings.next_folio),
    hours: settings.hours,
    catalog_url: settings.catalog_url,
    bank_name: settings.bank_name,
    bank_holder: settings.bank_holder,
    bank_clabe: settings.bank_clabe,
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((p) => ({ ...p, [k]: e.target.value }));

  const onLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const logo = await resizeLogo(file);
      save.mutate({ logo_data_url: logo }, {
        onSuccess: () => toast('Logo guardado para app y notas PNG'),
        onError: (err) => toast(errorMessage(err), true),
      });
    } catch (err) {
      toast(errorMessage(err), true);
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const clabe = f.bank_clabe.replace(/\D/g, '');
    if (clabe && clabe.length !== 18) return toast('La CLABE debe tener 18 dígitos', true);
    const businessName = f.business_name.trim() || 'Burbuclean Lavandería & Planchaduría';
    const nextFolio = parseInt(f.next_folio, 10);
    save.mutate(
      {
        business_name: businessName,
        short_name: businessName.split(' ')[0] || 'Burbuclean',
        address: f.address.trim(),
        whatsapp: f.whatsapp.replace(/\D/g, ''),
        hours: f.hours.trim(),
        catalog_url: f.catalog_url.trim(),
        bank_name: f.bank_name.trim(),
        bank_holder: f.bank_holder.trim(),
        bank_clabe: clabe,
        ...(Number.isInteger(nextFolio) && nextFolio > 0 && nextFolio !== settings.next_folio ? { next_folio: nextFolio } : {}),
      },
      {
        onSuccess: () => toast('Datos del negocio guardados'),
        onError: (err) => toast(errorMessage(err), true),
      },
    );
  };

  return (
    <>
      <div className="card stack-sm">
        <div className="section-title"><span>Logotipo en app y notas PNG</span></div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <Logo size={54} />
          <div className="stack-xs" style={{ flex: 1 }}>
            <label className="btn btn-primary btn-sm" style={{ cursor: 'pointer' }}>
              <Icon.upload /> <span>Subir Logo PNG</span>
              <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={onLogo} />
            </label>
            {settings.logo_data_url && (
              <button type="button" className="btn btn-outline btn-xs" onClick={() => save.mutate({ logo_data_url: '' }, { onSuccess: () => toast('Isotipo SVG restaurado') })}>
                Restaurar isotipo SVG
              </button>
            )}
          </div>
        </div>
      </div>

      <form className="card stack-sm" onSubmit={submit}>
        <div className="section-title"><span>Datos del negocio y transferencia</span></div>
        <div className="field">
          <label className="label" htmlFor="sb-name">Nombre comercial</label>
          <input id="sb-name" className="input" maxLength={120} value={f.business_name} onChange={set('business_name')} required />
        </div>
        <div className="field">
          <label className="label" htmlFor="sb-addr">Dirección</label>
          <input id="sb-addr" className="input" maxLength={240} value={f.address} onChange={set('address')} />
        </div>
        <div className="grid-2">
          <div className="field">
            <label className="label" htmlFor="sb-wa">WhatsApp</label>
            <input id="sb-wa" inputMode="numeric" className="input mono" value={f.whatsapp} onChange={set('whatsapp')} />
          </div>
          <div className="field">
            <label className="label" htmlFor="sb-folio">Folio siguiente</label>
            <input id="sb-folio" type="number" min="1" className="input mono" value={f.next_folio} onChange={set('next_folio')} />
          </div>
        </div>
        <div className="field">
          <label className="label" htmlFor="sb-hours">Horario</label>
          <input id="sb-hours" className="input" maxLength={160} value={f.hours} onChange={set('hours')} />
        </div>
        <div className="field">
          <label className="label" htmlFor="sb-cat">Liga del catálogo de WhatsApp</label>
          <input id="sb-cat" type="url" className="input" value={f.catalog_url} onChange={set('catalog_url')} placeholder="https://wa.me/c/..." />
        </div>
        <div className="grid-2">
          <div className="field">
            <label className="label" htmlFor="sb-bank">Banco</label>
            <input id="sb-bank" className="input" maxLength={80} value={f.bank_name} onChange={set('bank_name')} placeholder="Ej. BBVA / Nu" />
          </div>
          <div className="field">
            <label className="label" htmlFor="sb-holder">Titular</label>
            <input id="sb-holder" className="input" maxLength={120} value={f.bank_holder} onChange={set('bank_holder')} placeholder="Nombre titular" />
          </div>
        </div>
        <div className="field">
          <label className="label" htmlFor="sb-clabe">CLABE Interbancaria (18 dígitos)</label>
          <input id="sb-clabe" inputMode="numeric" maxLength={18} className="input mono" value={f.bank_clabe} onChange={set('bank_clabe')} placeholder="000000000000000000" />
        </div>
        <button type="submit" className="btn btn-primary btn-full" disabled={save.isPending}>{save.isPending ? 'Guardando…' : 'Guardar datos'}</button>
      </form>
    </>
  );
}

// ---------------------------------------------------------------------------
// Seguridad
// ---------------------------------------------------------------------------
function SecurityAdmin() {
  const toast = useToast();
  const { data: status } = useSecurityStatus(true);
  const setPins = useSetPins();
  const [emp, setEmp] = useState('');
  const [adm, setAdm] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(emp) || !/^\d{4}$/.test(adm)) return toast('Cada PIN debe tener exactamente 4 dígitos', true);
    setPins.mutate({ employee: emp, admin: adm }, {
      onSuccess: () => { toast('PINs de seguridad actualizados'); setEmp(''); setAdm(''); },
      onError: (err) => toast(errorMessage(err), true),
    });
  };

  return (
    <form className="card stack-sm" onSubmit={submit}>
      <div className="section-title"><span>Seguridad y PINs de acceso</span></div>
      {status?.pins_are_default && (
        <div className="banner-warn" role="alert">
          <Icon.info /> <span>Los PINs siguen siendo los de fábrica. Cámbialos ahora para proteger la app.</span>
        </div>
      )}
      <p className="subtext">Claves numéricas de 4 dígitos. Se guardan cifradas y, tras 5 intentos fallidos, el acceso se bloquea 15 minutos.</p>
      <div className="grid-2">
        <div className="field">
          <label className="label" htmlFor="sp-emp">Nuevo PIN Empleado</label>
          <input id="sp-emp" type="password" inputMode="numeric" autoComplete="new-password" maxLength={4} pattern="[0-9]{4}" className="input mono" value={emp} onChange={(e) => setEmp(e.target.value.replace(/\D/g, ''))} required />
        </div>
        <div className="field">
          <label className="label" htmlFor="sp-adm">Nuevo PIN Administrador</label>
          <input id="sp-adm" type="password" inputMode="numeric" autoComplete="new-password" maxLength={4} pattern="[0-9]{4}" className="input mono" value={adm} onChange={(e) => setAdm(e.target.value.replace(/\D/g, ''))} required />
        </div>
      </div>
      <button type="submit" className="btn btn-primary btn-full" disabled={setPins.isPending}>{setPins.isPending ? 'Guardando…' : 'Actualizar PINs'}</button>
    </form>
  );
}
