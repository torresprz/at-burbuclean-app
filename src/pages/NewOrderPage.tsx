import { useEffect, useMemo, useRef, useState } from 'react';
import { CustomerPicker } from '../components/CustomerPicker';
import { normalizePhone } from '../lib/phone';
import { Icon } from '../components/icons';
import { PageHeader, Section } from '../components/Section';
import { SendOrderSheet } from '../components/SendOrderSheet';
import { useToast } from '../components/Toast';
import { DEFAULT_PUBLIC_SETTINGS, useCreateOrder, useOrders, usePublicSettings, useServices, useSettings } from '../data/api';
import {
  CATEGORIES,
  DISCOUNTS,
  PAYMENT_LABEL,
  SERVICE_TYPE_LABEL,
  type DiscountKey,
  type PaymentStatus,
  type ServiceType,
  type ServiceUnit,
} from '../lib/domain';
import { fmtMoney, todayISO } from '../lib/format';
import { calculateServiceLine, computeTotals } from '../lib/pricing';
import { errorMessage } from '../lib/supabase';

interface DraftItem {
  service_id: string;
  name: string;
  unit: ServiceUnit;
  qty: number;
  unit_price: number;
  subtotal: number;
  breakdown: string;
}

interface Draft {
  customerName: string;
  customerPhone: string;
  customerId: string | null;
  serviceType: ServiceType;
  deliveryFee: string;
  deliveryDate: string;
  deliveryTime: string;
  serviceSearch: string;
  selectedServiceId: string;
  qtyInput: string;
  items: DraftItem[];
  discountKey: DiscountKey;
  paymentStatus: PaymentStatus;
  advancePaid: string;
  customerNotes: string;
  internalNotes: string;
}

const blankDraft = (): Draft => ({
  customerName: '',
  customerPhone: '',
  customerId: null,
  serviceType: 'mostrador',
  deliveryFee: '',
  deliveryDate: todayISO(1),
  deliveryTime: '17:00',
  serviceSearch: '',
  selectedServiceId: '',
  qtyInput: '1',
  items: [],
  discountKey: 'none',
  paymentStatus: 'pendiente',
  advancePaid: '',
  customerNotes: '',
  internalNotes: '',
});

const DRAFT_KEY = 'burbuclean-draft';
/** Descuentos de lealtad ocultos por ahora; el cálculo sigue soportándolos. */
const SHOW_DISCOUNTS = false;
const QUICK_DEFAULTS = ['Lavado por kilo', 'Lavado por kilo – Exprés', 'Docena de planchado - Estándar', 'Cobertor / Edredón matrimonial'];

/** El borrador sobrevive al cambiar de pestaña o recargar (solo en esta pestaña del navegador). */
function useDraft() {
  const [draft, setDraft] = useState<Draft>(() => {
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      return raw ? { ...blankDraft(), ...(JSON.parse(raw) as Partial<Draft>) } : blankDraft();
    } catch {
      return blankDraft();
    }
  });
  useEffect(() => {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  }, [draft]);
  return [draft, setDraft] as const;
}

export function NewOrderPage() {
  const toast = useToast();
  const [d, setDraft] = useDraft();
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((prev) => ({ ...prev, [k]: v }));

  const { data: services = [], isLoading: loadingServices } = useServices();
  const { data: settings } = useSettings();
  const { data: s = DEFAULT_PUBLIC_SETTINGS } = usePublicSettings();
  const { data: orders } = useOrders();
  const createOrder = useCreateOrder();

  const [savedId, setSavedId] = useState<string | null>(null);
  const savedOrder = savedId ? orders?.find((o) => o.id === savedId) ?? null : null;

  const q = d.serviceSearch.trim().toLowerCase();
  const filtered = useMemo(
    () => services.filter((c) => !q || c.name.toLowerCase().includes(q) || c.category.toLowerCase().includes(q)),
    [services, q],
  );
  const selected = filtered.find((c) => c.id === d.selectedServiceId) ?? filtered[0];
  const isKg = selected?.unit === 'kg';
  const live = selected ? calculateServiceLine(selected, d.qtyInput) : null;
  const qtyRef = useRef<HTMLInputElement>(null);

  // Servicios frecuentes: los más pedidos en notas anteriores; si aún no hay historial, los básicos.
  const quick = useMemo(() => {
    const counts = new Map<string, number>();
    for (const o of orders ?? []) for (const it of o.items) counts.set(it.name, (counts.get(it.name) ?? 0) + 1);
    const ranked = [...services].sort((a, b) => (counts.get(b.name) ?? 0) - (counts.get(a.name) ?? 0)).filter((sv) => counts.has(sv.name));
    const basics = services.filter((sv) => QUICK_DEFAULTS.includes(sv.name));
    return [...ranked, ...basics].filter((sv, i, arr) => arr.findIndex((x) => x.id === sv.id) === i).slice(0, 4);
  }, [orders, services]);

  const pickQuick = (id: string) => {
    setDraft((p) => ({ ...p, selectedServiceId: id, serviceSearch: '', qtyInput: '1' }));
    window.setTimeout(() => { qtyRef.current?.focus(); qtyRef.current?.select(); }, 50);
  };
  const tot = computeTotals({
    lineSubtotals: d.items.map((i) => i.subtotal),
    discountKey: d.discountKey,
    serviceType: d.serviceType,
    deliveryFee: d.deliveryFee,
    paymentStatus: d.paymentStatus,
    advancePaid: d.advancePaid,
  });

  const addItem = () => {
    if (!selected) return;
    const qty = parseFloat(d.qtyInput);
    if (Number.isNaN(qty) || qty <= 0) {
      toast('Ingresa una cantidad o peso válido', true);
      return;
    }
    const calc = calculateServiceLine(selected, qty);
    setDraft((prev) => ({
      ...prev,
      qtyInput: '1',
      items: [...prev.items, { service_id: selected.id, name: selected.name, unit: selected.unit, qty: calc.qty, unit_price: selected.price, subtotal: calc.subtotal, breakdown: calc.breakdown }],
    }));
    toast(`${selected.name} agregado`);
  };

  const save = () => {
    if (!d.customerName.trim()) { window.scrollTo({ top: 0, behavior: 'smooth' }); return toast('Indica el nombre del cliente', true); }
    if (!d.items.length) return toast('Agrega al menos un servicio', true);
    createOrder.mutate(
      {
        customer_name: d.customerName.trim(),
        customer_phone: normalizePhone(d.customerPhone),
        service_type: d.serviceType,
        delivery_fee: Number(d.deliveryFee) || 0,
        delivery_date: d.deliveryDate,
        delivery_time: d.deliveryTime,
        items: d.items.map((i) => ({ service_id: i.service_id, qty: i.qty })),
        discount_key: d.discountKey,
        payment_status: d.paymentStatus,
        advance_paid: Number(d.advancePaid) || 0,
        customer_notes: d.customerNotes.trim(),
        internal_notes: d.internalNotes.trim(),
      },
      {
        onSuccess: (res) => {
          setDraft(blankDraft());
          setSavedId(res.id);
          toast(`Pedido #${res.folio} creado`);
        },
        onError: (err) => toast(errorMessage(err, 'No se pudo crear el pedido'), true),
      },
    );
  };

  const canCreate = d.items.length > 0 && !createOrder.isPending;

  return (
    <>
      <PageHeader
        title="Nuevo pedido"
        hint={<>Folio <strong className="mono" style={{ color: 'var(--brand-blue)' }}>#{settings?.next_folio ?? '…'}</strong></>}
        action={
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setDraft(blankDraft()); toast('Pedido reiniciado'); }}>
            <Icon.refresh /> <span>Reiniciar</span>
          </button>
        }
      />

      <Section icon={<Icon.users />} title="Cliente" hint="Busca por nombre o teléfono">
        <CustomerPicker
          value={{ name: d.customerName, phone: d.customerPhone, customerId: d.customerId }}
          onChange={(v) => setDraft((prev) => ({ ...prev, customerName: v.name, customerPhone: v.phone, customerId: v.customerId }))}
        />
      </Section>

      <Section icon={<Icon.calendar />} title="Entrega" hint="Cuándo y cómo recibe su ropa">
        <div className="seg seg-2" role="group" aria-label="Tipo de entrega">
          {(['mostrador', 'domicilio'] as ServiceType[]).map((t) => (
            <button key={t} type="button" className={'seg-btn' + (d.serviceType === t ? ' active' : '')} aria-pressed={d.serviceType === t} onClick={() => set('serviceType', t)}>
              {SERVICE_TYPE_LABEL[t]}
            </button>
          ))}
        </div>
        {d.serviceType === 'domicilio' && (
          <div className="field">
            <label className="label" htmlFor="dn-fee">Costo de envío</label>
            <div className="input-affix">
              <span aria-hidden="true">$</span>
              <input id="dn-fee" type="number" inputMode="decimal" min="0" step="5" className="input mono" value={d.deliveryFee} onChange={(e) => set('deliveryFee', e.target.value)} placeholder="0.00" />
            </div>
          </div>
        )}
        <div className="field">
          <span className="label">Fecha de entrega</span>
          <div className="seg seg-3" role="group" aria-label="Fecha rápida">
            {[0, 1, 2].map((off) => (
              <button key={off} type="button" className={'seg-btn' + (d.deliveryDate === todayISO(off) ? ' active' : '')} aria-pressed={d.deliveryDate === todayISO(off)} onClick={() => set('deliveryDate', todayISO(off))}>
                {off === 0 ? 'Hoy' : off === 1 ? 'Mañana' : 'Pasado mañana'}
              </button>
            ))}
          </div>
          <div className="grid-2">
            <input type="date" className="input" aria-label="Fecha de entrega" value={d.deliveryDate} onChange={(e) => set('deliveryDate', e.target.value)} />
            <input type="time" className="input" aria-label="Hora de entrega" value={d.deliveryTime} onChange={(e) => set('deliveryTime', e.target.value)} />
          </div>
        </div>
      </Section>

      <Section icon={<Icon.basket />} title="Servicios" hint={`${services.length} servicios disponibles`}>
        {quick.length > 0 && (
          <div className="field">
            <span className="label">Más solicitados</span>
            <div className="quick-grid">
              {quick.map((sv) => (
                <button key={sv.id} type="button" className={'quick-svc' + (selected?.id === sv.id ? ' active' : '')} aria-pressed={selected?.id === sv.id} onClick={() => pickQuick(sv.id)}>
                  <b>{sv.name}</b>
                  <span>{fmtMoney(sv.price)} / {sv.unit}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="field">
          <label className="label" htmlFor="dn-combo">Servicio</label>
          <div className="combo">
            <span className="combo-icon" aria-hidden="true"><Icon.search /></span>
            <input type="search" className="input combo-input" value={d.serviceSearch} onChange={(e) => set('serviceSearch', e.target.value)} placeholder="Buscar: exprés, edredón, tenis…" aria-label="Buscar servicio" />
          </div>
          <select id="dn-combo" className="select" value={selected?.id ?? ''} disabled={loadingServices} onChange={(e) => setDraft((p) => ({ ...p, selectedServiceId: e.target.value, qtyInput: '1' }))}>
            {!filtered.length && <option value="">{loadingServices ? 'Cargando servicios…' : 'Sin resultados'}</option>}
            {CATEGORIES.map((cat) => {
              const rows = filtered.filter((c) => c.category === cat);
              if (!rows.length) return null;
              return (
                <optgroup key={cat} label={cat}>
                  {rows.map((r) => <option key={r.id} value={r.id}>{r.name} — {fmtMoney(r.price)}/{r.unit}</option>)}
                </optgroup>
              );
            })}
          </select>
        </div>
        <div className="field">
          <label className="label" htmlFor="dn-qty">{isKg ? 'Peso (kg)' : 'Cantidad'}</label>
          <div className="qty-wrap">
            <input ref={qtyRef} id="dn-qty" type="number" inputMode="decimal" step={isKg ? '0.1' : '1'} min={isKg ? '0.1' : '1'} value={d.qtyInput} onChange={(e) => set('qtyInput', e.target.value)} placeholder={isKg ? '4.5' : '1'} />
            <div className="qty-unit">{selected?.unit ?? 'pza'}</div>
          </div>
          {isKg && (
            <div className="row-wrap">
              {[['+0.5 kg', 0.5], ['+1 kg', 1]].map(([lbl, inc]) => (
                <button key={lbl} type="button" className="chip" onClick={() => set('qtyInput', String(+((parseFloat(d.qtyInput) || 0) + Number(inc)).toFixed(1)))}>{lbl}</button>
              ))}
              {['3', '5'].map((v) => <button key={v} type="button" className="chip" onClick={() => set('qtyInput', v)}>{v} kg</button>)}
            </div>
          )}
          {live?.breakdown && <span className="field-help tabular" aria-live="polite">{live.breakdown}</span>}
        </div>
        <button type="button" className="btn btn-sky btn-full" disabled={!selected} onClick={addItem}>
          <Icon.plus /> <span>Agregar{live && live.subtotal > 0 ? ` · ${fmtMoney(live.subtotal)}` : ''}</span>
        </button>

        {d.items.length > 0 && (
          <ul className="line-items" aria-label="Servicios del pedido">
            {d.items.map((it, i) => (
              <li key={i} className="line-item">
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="line-name">{it.name}</div>
                  <div className="line-meta tabular">{it.breakdown}</div>
                </div>
                <span className="mono line-amount">{fmtMoney(it.subtotal)}</span>
                <button type="button" className="btn-icon danger" aria-label={`Quitar ${it.name}`} onClick={() => set('items', d.items.filter((_, j) => j !== i))}><Icon.trash /></button>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section icon={<Icon.wallet />} title="Pago" hint="Puedes cobrar ahora o al entregar">
        {SHOW_DISCOUNTS && (
          <div className="field">
            <span className="label">Descuento</span>
            <div className="seg seg-3">
              {(Object.keys(DISCOUNTS) as DiscountKey[]).map((k) => (
                <button key={k} type="button" className={'seg-btn' + (d.discountKey === k ? ' active' : '')} onClick={() => set('discountKey', k)}>{DISCOUNTS[k].short}</button>
              ))}
            </div>
          </div>
        )}
        <div className="seg seg-3" role="group" aria-label="Estado de pago">
          {(['pendiente', 'anticipo', 'pagado'] as PaymentStatus[]).map((p) => (
            <button key={p} type="button" className={'seg-btn' + (d.paymentStatus === p ? ' active' : '')} aria-pressed={d.paymentStatus === p} onClick={() => set('paymentStatus', p)}>
              {p === 'pendiente' ? 'Por cobrar' : PAYMENT_LABEL[p]}
            </button>
          ))}
        </div>
        {d.paymentStatus === 'anticipo' && (
          <div className="field">
            <label className="label" htmlFor="dn-adv">Monto del anticipo</label>
            <div className="input-affix">
              <span aria-hidden="true">$</span>
              <input id="dn-adv" type="number" inputMode="decimal" min="0" step="1" className="input mono" value={d.advancePaid} onChange={(e) => set('advancePaid', e.target.value)} placeholder="100.00" />
            </div>
          </div>
        )}
        <div className="field">
          <label className="label" htmlFor="dn-cnotes">Instrucciones especiales</label>
          <input id="dn-cnotes" type="text" className="input" maxLength={500} value={d.customerNotes} onChange={(e) => set('customerNotes', e.target.value)} placeholder="Sin suavizante, camisas en gancho…" />
          <span className="field-help">Aparecen en la nota del cliente.</span>
        </div>
        <div className="field">
          <label className="label" htmlFor="dn-inotes">Nota interna</label>
          <input id="dn-inotes" type="text" className="input" maxLength={500} value={d.internalNotes} onChange={(e) => set('internalNotes', e.target.value)} placeholder="Mancha previa, botón flojo…" />
          <span className="field-help">Solo la ve el personal.</span>
        </div>

        <dl className="totals">
          <div><dt>Subtotal</dt><dd className="mono">{fmtMoney(tot.subtotal)}</dd></div>
          {tot.discountAmount > 0 && <div className="accent"><dt>{tot.discountLabel}</dt><dd className="mono">-{fmtMoney(tot.discountAmount)}</dd></div>}
          {tot.deliveryFee > 0 && <div><dt>Envío</dt><dd className="mono">{fmtMoney(tot.deliveryFee)}</dd></div>}
          <div className="grand"><dt>Total</dt><dd className="mono">{fmtMoney(tot.total)}</dd></div>
          {d.paymentStatus === 'anticipo' && <div className="warn"><dt>Saldo por cobrar</dt><dd className="mono">{fmtMoney(tot.balance)}</dd></div>}
        </dl>
      </Section>

      <div className="checkout-spacer" aria-hidden="true" />
      <div className="checkout-bar glass" role="region" aria-label="Crear pedido">
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="checkout-meta">
            {d.items.length ? `${d.items.length === 1 ? '1 servicio' : `${d.items.length} servicios`}${d.customerName.trim() ? ` · ${d.customerName.trim()}` : ''}` : 'Agrega un servicio'}
          </div>
          <div className="mono checkout-total">{fmtMoney(tot.total)}</div>
        </div>
        <button type="button" className="btn btn-primary" disabled={!canCreate} onClick={save}>
          <span>{createOrder.isPending ? 'Creando…' : 'Crear pedido'}</span> {!createOrder.isPending && <Icon.arrowR />}
        </button>
      </div>

      <SendOrderSheet order={savedOrder} settings={s} onClose={() => setSavedId(null)} />
    </>
  );
}
