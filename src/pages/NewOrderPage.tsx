import { useEffect, useMemo, useRef, useState } from 'react';
import { CustomerPicker } from '../components/CustomerPicker';
import { normalizePhone } from '../lib/phone';
import { Icon } from '../components/icons';
import { OrderDetailSheet } from '../components/OrderDetailSheet';
import { PngSheet } from '../components/PngSheet';
import { useToast } from '../components/Toast';
import { DEFAULT_PUBLIC_SETTINGS, useCreateOrder, useOrders, usePublicSettings, useServices, useSettings } from '../data/api';
import {
  CATEGORIES,
  DISCOUNTS,
  type DiscountKey,
  type Order,
  type PaymentStatus,
  type ReceiptOrder,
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
  const [pngOrder, setPngOrder] = useState<ReceiptOrder | null>(null);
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
    toast('Concepto agregado');
  };

  const draftAsReceipt = (): ReceiptOrder => ({
    folio: settings?.next_folio ?? 0,
    code: 'PREV',
    customer_name: d.customerName.trim() || 'Cliente de mostrador',
    customer_phone: d.customerPhone,
    service_type: d.serviceType,
    delivery_fee: tot.deliveryFee,
    delivery_date: d.deliveryDate || null,
    delivery_time: d.deliveryTime || null,
    items: d.items,
    subtotal: tot.subtotal,
    discount_key: d.discountKey,
    discount_amount: tot.discountAmount,
    total: tot.total,
    payment_status: d.paymentStatus,
    advance_paid: tot.advancePaid,
    customer_notes: d.customerNotes.trim(),
    status: 'recibido',
  });

  const save = () => {
    if (!d.customerName.trim()) return toast('Escribe el nombre del cliente', true);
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
          toast(`Nota #${res.folio} guardada`);
        },
        onError: (err) => toast(errorMessage(err, 'No se pudo guardar la nota'), true),
      },
    );
  };

  return (
    <>
      <div className="row-between">
        <div>
          <h1 className="h1">Nueva Nota</h1>
          <p className="subtext">
            Folio siguiente: <strong className="mono" style={{ color: 'var(--brand-blue)' }}>#{settings?.next_folio ?? '…'}</strong>
          </p>
        </div>
        <button type="button" className="btn btn-outline btn-xs" onClick={() => { setDraft(blankDraft()); toast('Formulario reiniciado'); }}>Limpiar</button>
      </div>

      {/* 1. Cliente y entrega */}
      <div className="card stack-sm">
        <div className="section-title"><span>1. Cliente y entrega</span></div>
        <CustomerPicker
          value={{ name: d.customerName, phone: d.customerPhone, customerId: d.customerId }}
          onChange={(v) => setDraft((prev) => ({ ...prev, customerName: v.name, customerPhone: v.phone, customerId: v.customerId }))}
        />
        <div className="field">
          <span className="label">Modalidad</span>
          <div className="seg seg-2">
            <button type="button" className={'seg-btn' + (d.serviceType === 'mostrador' ? ' active' : '')} onClick={() => set('serviceType', 'mostrador')}>Mostrador</button>
            <button type="button" className={'seg-btn' + (d.serviceType === 'domicilio' ? ' active' : '')} onClick={() => set('serviceType', 'domicilio')}>A domicilio</button>
          </div>
        </div>
        {d.serviceType === 'domicilio' && (
          <div className="field">
            <label className="label" htmlFor="dn-fee">Costo de envío / recolección ($ MXN)</label>
            <input id="dn-fee" type="number" inputMode="decimal" min="0" step="5" className="input mono" value={d.deliveryFee} onChange={(e) => set('deliveryFee', e.target.value)} placeholder="0.00" />
          </div>
        )}
        <div className="field">
          <div className="row-between">
            <span className="label">Entrega estimada</span>
            <div className="row-wrap">
              {[0, 1, 2].map((off) => (
                <button key={off} type="button" className={'chip' + (d.deliveryDate === todayISO(off) ? ' active' : '')} onClick={() => set('deliveryDate', todayISO(off))}>
                  {off === 0 ? 'Hoy' : off === 1 ? 'Mañana' : '+2 días'}
                </button>
              ))}
            </div>
          </div>
          <div className="grid-2">
            <input type="date" className="input" aria-label="Fecha de entrega" value={d.deliveryDate} onChange={(e) => set('deliveryDate', e.target.value)} />
            <input type="time" className="input" aria-label="Hora de entrega" value={d.deliveryTime} onChange={(e) => set('deliveryTime', e.target.value)} />
          </div>
        </div>
      </div>

      {/* 2. Servicios */}
      <div className="card stack-sm">
        <div className="section-title">
          <span>2. Servicios</span>
          <span style={{ color: 'var(--brand-sky)' }}>{services.length} en catálogo</span>
        </div>
        {quick.length > 0 && (
          <div className="field">
            <span className="label">Más usados</span>
            <div className="quick-grid">
              {quick.map((sv) => (
                <button key={sv.id} type="button" className={'quick-svc' + (selected?.id === sv.id ? ' active' : '')} aria-pressed={selected?.id === sv.id} onClick={() => pickQuick(sv.id)}>
                  <b>{sv.name}</b>
                  <span>{fmtMoney(sv.price)}/{sv.unit}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        <input type="text" className="input" value={d.serviceSearch} onChange={(e) => set('serviceSearch', e.target.value)} placeholder="Buscar en todo el catálogo (ej. exprés, edredón, tenis…)" aria-label="Buscar servicio" />
        <div className="field">
          <label className="label" htmlFor="dn-combo">Selecciona un servicio</label>
          <select id="dn-combo" className="select" value={selected?.id ?? ''} disabled={loadingServices} onChange={(e) => setDraft((p) => ({ ...p, selectedServiceId: e.target.value, qtyInput: '1' }))}>
            {!filtered.length && <option value="">{loadingServices ? 'Cargando catálogo…' : 'Sin resultados'}</option>}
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
          <label className="label" htmlFor="dn-qty">{isKg ? 'Peso en kilos (acepta decimales, ej. 4.5)' : 'Cantidad'}</label>
          <div className="qty-wrap">
            <input ref={qtyRef} id="dn-qty" type="number" inputMode="decimal" step={isKg ? '0.1' : '1'} min={isKg ? '0.1' : '1'} value={d.qtyInput} onChange={(e) => set('qtyInput', e.target.value)} placeholder={isKg ? 'Ej. 4.5' : '1'} />
            <div className="qty-unit">{selected?.unit ?? 'pza'}</div>
          </div>
          {isKg && (
            <div className="row-wrap" style={{ marginTop: 4 }}>
              <button type="button" className="chip" onClick={() => set('qtyInput', String(+((parseFloat(d.qtyInput) || 0) + 0.5).toFixed(1)))}>+0.5 kg</button>
              <button type="button" className="chip" onClick={() => set('qtyInput', String(+((parseFloat(d.qtyInput) || 0) + 1).toFixed(1)))}>+1 kg</button>
              <button type="button" className="chip" onClick={() => set('qtyInput', '3')}>3 kg</button>
              <button type="button" className="chip" onClick={() => set('qtyInput', '5')}>5 kg</button>
            </div>
          )}
        </div>
        <div className="calc-banner" aria-live="polite">
          <span className="tabular" style={{ fontSize: 12, fontWeight: 600, color: 'var(--brand-blue)' }}>{live?.breakdown ?? ''}</span>
          <span className="mono" style={{ fontSize: 15.5, fontWeight: 800, color: 'var(--brand-blue)', flexShrink: 0 }}>{fmtMoney(live?.subtotal)}</span>
        </div>
        <button type="button" className="btn btn-primary btn-full" disabled={!selected} onClick={addItem}><Icon.plus /> <span>Agregar a la nota{live && live.subtotal > 0 ? ` · ${fmtMoney(live.subtotal)}` : ''}</span></button>

        {d.items.length > 0 && (
          <div className="stack-xs" style={{ paddingTop: 10, borderTop: '1px solid var(--border)' }}>
            <div className="section-title"><span>Conceptos ({d.items.length})</span></div>
            {d.items.map((it, i) => (
              <div key={i} className="cart-item">
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 700 }}>{it.name}</div>
                  <div className="tabular" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{it.breakdown}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                  <span className="mono" style={{ fontSize: 14, fontWeight: 800, color: 'var(--brand-blue)' }}>{fmtMoney(it.subtotal)}</span>
                  <button type="button" className="btn-icon danger" aria-label={`Quitar ${it.name}`} onClick={() => set('items', d.items.filter((_, j) => j !== i))}><Icon.trash /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3. Descuento y pago */}
      <div className="card stack-sm">
        <div className="section-title"><span>3. Descuento y pago</span></div>
        <div className="field">
          <span className="label">Descuento de lealtad</span>
          <div className="seg seg-3">
            {(Object.keys(DISCOUNTS) as DiscountKey[]).map((k) => (
              <button key={k} type="button" className={'seg-btn' + (d.discountKey === k ? ' active' : '')} onClick={() => set('discountKey', k)}>{DISCOUNTS[k].short}</button>
            ))}
          </div>
        </div>
        <div className="field">
          <span className="label">Estatus de pago</span>
          <div className="seg seg-3">
            <button type="button" className={'seg-btn' + (d.paymentStatus === 'pendiente' ? ' active-warn' : '')} onClick={() => set('paymentStatus', 'pendiente')}>Pendiente</button>
            <button type="button" className={'seg-btn' + (d.paymentStatus === 'anticipo' ? ' active' : '')} onClick={() => set('paymentStatus', 'anticipo')}>Anticipo</button>
            <button type="button" className={'seg-btn' + (d.paymentStatus === 'pagado' ? ' active-ok' : '')} onClick={() => set('paymentStatus', 'pagado')}>Pagado</button>
          </div>
        </div>
        {d.paymentStatus === 'anticipo' && (
          <div className="field">
            <label className="label" htmlFor="dn-adv">Monto de anticipo ($ MXN)</label>
            <input id="dn-adv" type="number" inputMode="decimal" min="0" step="1" className="input mono" value={d.advancePaid} onChange={(e) => set('advancePaid', e.target.value)} placeholder="Ej. 100.00" />
          </div>
        )}
        <div className="field">
          <label className="label" htmlFor="dn-cnotes">Indicaciones para el cliente (visible en nota)</label>
          <input id="dn-cnotes" type="text" className="input" maxLength={500} value={d.customerNotes} onChange={(e) => set('customerNotes', e.target.value)} placeholder="Ej. Sin suavizante, camisas en gancho" />
        </div>
        <div className="field">
          <label className="label" htmlFor="dn-inotes">Nota interna (oculta al cliente)</label>
          <input id="dn-inotes" type="text" className="input" maxLength={500} value={d.internalNotes} onChange={(e) => set('internalNotes', e.target.value)} placeholder="Ej. Revisar botón o mancha previa" />
        </div>
      </div>

      {/* 4. Resumen y acciones */}
      <div className="card stack-sm" style={{ borderColor: 'var(--brand-ice-border)' }}>
        <div className="row-between" style={{ fontSize: 13, color: 'var(--text-2)' }}>
          <span>Subtotal</span><span className="mono">{fmtMoney(tot.subtotal)}</span>
        </div>
        {tot.discountAmount > 0 && (
          <div className="row-between" style={{ fontSize: 13, color: 'var(--brand-blue)', fontWeight: 600 }}>
            <span>{tot.discountLabel}</span><span className="mono">-{fmtMoney(tot.discountAmount)}</span>
          </div>
        )}
        {tot.deliveryFee > 0 && (
          <div className="row-between" style={{ fontSize: 13, color: 'var(--text-2)' }}>
            <span>Envío / Recolección</span><span className="mono">{fmtMoney(tot.deliveryFee)}</span>
          </div>
        )}
        <div className="row-between" style={{ paddingTop: 8, borderTop: '1px solid var(--border)' }}>
          <span style={{ fontWeight: 800, fontSize: 14 }}>TOTAL A PAGAR</span>
          <span className="mono" style={{ fontSize: 21, fontWeight: 800, color: 'var(--brand-blue)' }}>{fmtMoney(tot.total)}</span>
        </div>
        {d.paymentStatus === 'anticipo' && (
          <div className="row-between" style={{ fontSize: 12.5, color: 'var(--warn)', fontWeight: 700 }}>
            <span>Saldo pendiente</span><span className="mono">{fmtMoney(tot.balance)}</span>
          </div>
        )}
        <div className="stack-xs" style={{ paddingTop: 4 }}>
          <button type="button" className="btn btn-primary btn-full" disabled={createOrder.isPending} onClick={save}>
            <Icon.check /> <span>{createOrder.isPending ? 'Guardando…' : 'Guardar Nota y Generar Folio'}</span>
          </button>
          <button type="button" className="btn btn-sky btn-full" onClick={() => (d.items.length ? setPngOrder(draftAsReceipt()) : toast('Agrega al menos un servicio para generar la imagen', true))}>
            <Icon.image /> <span>Vista previa en Imagen PNG</span>
          </button>
        </div>
      </div>

      {d.items.length > 0 && (
        <>
          <div className="checkout-spacer" aria-hidden="true" />
          <div className="checkout-bar glass" role="region" aria-label="Total de la nota">
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-2)' }}>
                {d.items.length === 1 ? '1 concepto' : `${d.items.length} conceptos`}{d.customerName.trim() ? ` · ${d.customerName.trim()}` : ''}
              </div>
              <div className="mono" style={{ fontSize: 19, fontWeight: 800, color: 'var(--brand-blue)', lineHeight: 1.15 }}>{fmtMoney(tot.total)}</div>
            </div>
            <button type="button" className="btn btn-primary" disabled={createOrder.isPending} onClick={save}>
              <Icon.check /> <span>{createOrder.isPending ? 'Guardando…' : 'Guardar'}</span>
            </button>
          </div>
        </>
      )}

      <OrderDetailSheet order={savedOrder} settings={s} newlySaved onClose={() => setSavedId(null)} onOpenPng={(o: Order) => setPngOrder(o)} />
      <PngSheet order={pngOrder} settings={s} onClose={() => setPngOrder(null)} />
    </>
  );
}
