import { useEffect, useRef, useState } from 'react';
import { DiscountField } from '../components/DiscountField';
import { PhotoButton } from '../components/OrderPhotos';
import { MAX_PHOTOS, useAddPhotos } from '../data/photos';
import { CustomerPicker } from '../components/CustomerPicker';
import { isValidPhone, normalizePhone } from '../lib/phone';
import { tidyName } from '../lib/names';
import { Icon } from '../components/icons';
import { PageHeader } from '../components/Section';
import { ServicePicker } from '../components/ServicePicker';
import { SlideToConfirm } from '../components/SlideToConfirm';
import { SendOrderSheet } from '../components/SendOrderSheet';
import { useToast } from '../components/Toast';
import { DEFAULT_PUBLIC_SETTINGS, useCreateOrder, useCustomers, useOrders, usePublicSettings, useServices } from '../data/api';
import { PAYMENT_METHODS, PAYMENT_METHOD_LABEL, PAYMENT_SHORT, PAYMENT_STATUSES, type DiscountType, type PaymentMethod, type PaymentStatus, type ServiceType, type ServiceUnit } from '../lib/domain';
import { closedOn, firstName, fmtDateLabel, fmtItemDetail, fmtMoney, nextDeliveryISO, onlyNumber, todayISO, unitLabel } from '../lib/format';
import { DRAFT_KEY } from '../lib/orderDraft';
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
  feeOther: boolean;
  deliveryDate: string;
  deliveryTime: string;
  serviceSearch: string;
  selectedServiceId: string;
  qtyInput: string;
  items: DraftItem[];
  discountType: DiscountType;
  discountValue: string;
  paymentStatus: PaymentStatus | null;
  paymentMethod: PaymentMethod | null;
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
  feeOther: false,
  deliveryDate: nextDeliveryISO(1),
  deliveryTime: '',
  serviceSearch: '',
  selectedServiceId: '',
  qtyInput: '1',
  items: [],
  discountType: 'pesos',
  discountValue: '',
  paymentStatus: null, // sin preselección: hay que preguntar si ya pagó
  paymentMethod: null,
  advancePaid: '',
  customerNotes: '',
  internalNotes: '',
});

const FEE_PRESETS = ['15', '20', '30'];
const PAYMENTS = PAYMENT_STATUSES.map((value) => ({ value, label: PAYMENT_SHORT[value] }));
const DELIVERY: { value: ServiceType; label: string }[] = [
  { value: 'mostrador', label: 'Sucursal' },
  { value: 'domicilio', label: 'Domicilio' },
];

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
  const { data: s = DEFAULT_PUBLIC_SETTINGS } = usePublicSettings();
  const { data: orders } = useOrders();
  const createOrder = useCreateOrder();
  const { data: customers } = useCustomers();
  // Cliente que no estaba en el directorio: se ofrece guardarlo en Contactos antes de mandar la nota.
  const [newContact, setNewContact] = useState<{ name: string; phone: string } | null>(null);

  // Se suben al guardar la orden; mientras tanto viven solo en esta pantalla.
  const [photos, setPhotos] = useState<{ blob: Blob; url: string }[]>([]);
  const addPhotos = useAddPhotos();
  const clearPhotos = () => { photos.forEach((p) => URL.revokeObjectURL(p.url)); setPhotos([]); };

  const [savedId, setSavedId] = useState<string | null>(null);
  const savedOrder = savedId ? orders?.find((o) => o.id === savedId) ?? null : null;

  const selected = services.find((c) => c.id === d.selectedServiceId);
  const isKg = selected?.unit === 'kg';
  const live = selected && d.qtyInput ? calculateServiceLine(selected, d.qtyInput) : null;
  const qtyRef = useRef<HTMLInputElement>(null);

  const discountValue = Number(d.discountValue) || 0;
  const tot = computeTotals({
    lineSubtotals: d.items.map((i) => i.subtotal),
    discountType: d.discountType,
    discountValue,
    serviceType: d.serviceType,
    deliveryFee: d.deliveryFee,
    paymentStatus: d.paymentStatus ?? 'pendiente',
    advancePaid: d.advancePaid,
  });

  const pickService = (id: string) => {
    setDraft((p) => ({ ...p, selectedServiceId: id, qtyInput: '' }));
    window.setTimeout(() => qtyRef.current?.focus(), 60);
  };

  const addItem = () => {
    if (!selected) return toast('Elige el tipo de servicio', true);
    const qty = parseFloat(d.qtyInput);
    if (Number.isNaN(qty) || qty <= 0) return toast('Escribe la cantidad', true);
    const calc = calculateServiceLine(selected, qty);
    setDraft((prev) => ({
      ...prev,
      selectedServiceId: '',
      qtyInput: '',
      items: [...prev.items, { service_id: selected.id, name: selected.name, unit: selected.unit, qty: calc.qty, unit_price: selected.price, subtotal: calc.subtotal, breakdown: calc.breakdown }],
    }));
    toast(`${selected.name} agregado`);
  };

  const save = () => {
    if (!d.customerName.trim()) { window.scrollTo({ top: 0, behavior: 'smooth' }); return toast('Escribe el nombre del cliente', true); }
    if (!d.items.length) return toast('Agrega al menos un servicio', true);
    if (d.discountType === 'porcentaje' ? discountValue > 100 : discountValue > tot.subtotal) {
      return toast(d.discountType === 'porcentaje' ? 'El descuento no puede pasar de 100%' : 'El descuento no puede ser mayor al costo de los servicios', true);
    }
    const paysNow = tot.advancePaid > 0;
    if (!d.paymentStatus) return toast('Indica el pago: Pendiente, Anticipo o Pagado', true);
    if (d.paymentStatus === 'anticipo' && !paysNow) return toast('Escribe el monto del anticipo', true);
    if (paysNow && !d.paymentMethod) return toast('Elige el método de pago', true);
    const closed = closedOn(d.deliveryDate);
    if (closed) return toast(`No hay entregas ${closed}. Cambia la fecha de entrega.`, true);
    const phone = normalizePhone(d.customerPhone);
    const isNew = !!customers && isValidPhone(phone) && !customers.some((c) => c.phone === phone);
    createOrder.mutate(
      {
        customer_name: tidyName(d.customerName),
        customer_phone: phone,
        service_type: d.serviceType,
        delivery_fee: Number(d.deliveryFee) || 0,
        delivery_date: d.deliveryDate,
        delivery_time: d.deliveryTime,
        items: d.items.map((i) => ({ service_id: i.service_id, qty: i.qty })),
        discount_type: d.discountType,
        discount_value: discountValue,
        payment_status: d.paymentStatus,
        payment_method: paysNow ? d.paymentMethod : null,
        advance_paid: Number(d.advancePaid) || 0,
        customer_notes: d.customerNotes.trim(),
        internal_notes: d.internalNotes.trim(),
      },
      {
        onSuccess: (res) => {
          setDraft(blankDraft());
          setSavedId(res.id);
          setNewContact(isNew ? { name: tidyName(d.customerName), phone } : null);
          toast(`Orden #${res.folio} creada`);
          if (photos.length) {
            addPhotos.mutate({ orderId: res.id, photos: photos.map((p) => p.blob) }, {
              onError: () => toast(`La orden #${res.folio} se guardó, pero faltaron fotos. Agrégalas desde «Ver detalle».`, true),
            });
            clearPhotos();
          }
        },
        onError: (err) => toast(errorMessage(err, 'No se pudo crear la orden'), true),
      },
    );
  };

  return (
    <>
      <PageHeader
        title="Nueva orden"
        action={
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setDraft(blankDraft()); clearPhotos(); toast('Orden reiniciada'); }}>
            <Icon.refresh /> <span>Reiniciar</span>
          </button>
        }
      />

      <div className="card order-form">
        <CustomerPicker
          label="Nombre del cliente"
          placeholder="Nombre o teléfono"
          value={{ name: d.customerName, phone: d.customerPhone, customerId: d.customerId }}
          onChange={(v) => setDraft((prev) => ({ ...prev, customerName: v.name, customerPhone: v.phone, customerId: v.customerId }))}
        />

        <ServicePicker services={services} loading={loadingServices} value={d.selectedServiceId} onChange={pickService} />

        {selected && (
          <div className="field">
            <label className="label" htmlFor="dn-qty">Cantidad</label>
            <div className="qty-wrap">
              <input ref={qtyRef} id="dn-qty" type="text" inputMode={isKg ? 'decimal' : 'numeric'} pattern={isKg ? '[0-9]*[.]?[0-9]*' : '[0-9]*'}
                autoComplete="off" value={d.qtyInput} placeholder={isKg ? '4.5' : '1'}
                onChange={(e) => set('qtyInput', onlyNumber(e.target.value, isKg))}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addItem(); } }} />
              {unitLabel(selected) && <div className="qty-unit">{unitLabel(selected, Number(d.qtyInput) || 2)}</div>}
            </div>
            {live?.breakdown && <span className="field-help tabular" aria-live="polite">{fmtItemDetail({ ...selected, ...live, unit_price: selected.price })} = {fmtMoney(live.subtotal)}</span>}
          </div>
        )}

        <button type="button" className="btn btn-sky btn-full" onClick={addItem}>
          <Icon.plus /> <span>Agregar servicio{live && live.subtotal > 0 ? ` · ${fmtMoney(live.subtotal)}` : ''}</span>
        </button>

        {d.items.length > 0 && d.customerName.trim() && !d.customerPhone && (
          <p className="phone-missing" role="status">
            <Icon.info /> <span>Sin teléfono no podrás avisarle a {firstName(tidyName(d.customerName))} cuando su orden esté lista. Agrégalo con «Nuevo», junto al nombre.</span>
          </p>
        )}

        {d.items.length > 0 && (
          <ul className="line-items" aria-label="Servicios de la orden">
            {d.items.map((it, i) => (
              <li key={i} className="line-item">
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="line-name">{it.name}</div>
                  <div className="line-meta tabular">{fmtItemDetail(it)}</div>
                </div>
                <span className="mono line-amount">{fmtMoney(it.subtotal)}</span>
                <button type="button" className="btn-icon danger" aria-label={`Quitar ${it.name}`} onClick={() => set('items', d.items.filter((_, j) => j !== i))}><Icon.trash /></button>
              </li>
            ))}
          </ul>
        )}

        <div className="field">
          <span className="label">Entrega</span>
          <div className="seg seg-2" role="group" aria-label="Entrega">
            {DELIVERY.map((t) => (
              <button key={t.value} type="button" className={'seg-btn' + (d.serviceType === t.value ? ' active' : '')} aria-pressed={d.serviceType === t.value} onClick={() => set('serviceType', t.value)}>
                {t.label}
              </button>
            ))}
          </div>
          {d.serviceType === 'domicilio' && (
            <>
              <div className="fee-options" role="group" aria-label="Costo de envío">
                {FEE_PRESETS.map((f) => {
                  const on = !d.feeOther && d.deliveryFee === f;
                  return (
                    <button key={f} type="button" className={'chip' + (on ? ' active' : '')} aria-pressed={on}
                      onClick={() => setDraft((p) => ({ ...p, deliveryFee: f, feeOther: false }))}>${f}</button>
                  );
                })}
                <button type="button" className={'chip' + (d.feeOther ? ' active' : '')} aria-pressed={d.feeOther}
                  onClick={() => setDraft((p) => ({ ...p, feeOther: true, deliveryFee: '' }))}>Otro</button>
              </div>
              {d.feeOther && (
                <div className="input-affix">
                  <span aria-hidden="true">$</span>
                  <input type="text" inputMode="numeric" pattern="[0-9]*" className="input mono" aria-label="Otro costo de envío" autoFocus
                    value={d.deliveryFee} placeholder="0" onChange={(e) => set('deliveryFee', onlyNumber(e.target.value, false))} />
                </div>
              )}
            </>
          )}
        </div>

        <label className="date-btn">
          <Icon.calendar />
          <span className="date-btn-text">
            <span>Fecha estimada de entrega</span>
            <strong>{fmtDateLabel(d.deliveryDate)}</strong>
          </span>
          <Icon.chevR />
          <input type="date" aria-label="Fecha estimada de entrega" min={todayISO(0)} value={d.deliveryDate}
            onChange={(e) => {
              const v = e.target.value;
              if (!v) return;
              const closed = closedOn(v);
              if (closed) return toast(`No hay entregas ${closed}. Elige otro día.`, true);
              set('deliveryDate', v);
            }} />
        </label>

        <DiscountField label="Descuento (opcional)" type={d.discountType} value={d.discountValue}
          onChange={(discountType, discountValue) => setDraft((p) => ({ ...p, discountType, discountValue }))} />

        <div className="order-total">
          <span>Total a pagar</span>
          <strong className="mono">{fmtMoney(tot.total)}</strong>
          {tot.discountAmount > 0 && <small>Incluye descuento de {fmtMoney(tot.discountAmount)}</small>}
          {tot.deliveryFee > 0 && <small>Incluye envío de {fmtMoney(tot.deliveryFee)}</small>}
        </div>

        <div className="field">
          <span className="label">Pago</span>
          <div className="seg seg-3 seg-tight" role="group" aria-label="Pago">
            {PAYMENTS.map((p) => (
              <button key={p.value} type="button" className={'seg-btn' + (d.paymentStatus === p.value ? ' active' : '')} aria-pressed={d.paymentStatus === p.value} onClick={() => set('paymentStatus', p.value)}>
                {p.label}
              </button>
            ))}
          </div>
          {d.paymentStatus === 'anticipo' && (
            <>
              <div className="input-affix">
                <span aria-hidden="true">$</span>
                <input type="text" inputMode="decimal" className="input mono" aria-label="Monto del anticipo" value={d.advancePaid} placeholder="Monto del anticipo"
                  onChange={(e) => set('advancePaid', onlyNumber(e.target.value, true))} />
              </div>
              {tot.balance > 0 && <span className="field-help">Saldo: <strong className="mono">{fmtMoney(tot.balance)}</strong></span>}
            </>
          )}
          {(d.paymentStatus === 'pagado' || d.paymentStatus === 'anticipo') && (
            <div className="seg seg-3" role="group" aria-label="Método de pago">
              {PAYMENT_METHODS.map((m) => (
                <button key={m} type="button" className={'seg-btn' + (d.paymentMethod === m ? ' active' : '')} aria-pressed={d.paymentMethod === m} onClick={() => set('paymentMethod', m)}>
                  {PAYMENT_METHOD_LABEL[m]}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="field">
          <label className="label" htmlFor="dn-cnotes">Comentarios del cliente</label>
          <input id="dn-cnotes" type="text" className="input" maxLength={500} value={d.customerNotes} onChange={(e) => set('customerNotes', e.target.value)} placeholder="Ej. sin suavizante, camisas en gancho" />
        </div>
        <div className="field">
          <label className="label" htmlFor="dn-inotes">Comentarios internos</label>
          <input id="dn-inotes" type="text" className="input" maxLength={500} value={d.internalNotes} onChange={(e) => set('internalNotes', e.target.value)} placeholder="Solo los ve el personal" />
        </div>

        <div className="field">
          <div className="row-between">
            <span className="label">Fotos (opcional)</span>
            <PhotoButton room={MAX_PHOTOS - photos.length} onPhotos={(list) => setPhotos((p) => [...p, ...list.map((blob) => ({ blob, url: URL.createObjectURL(blob) }))].slice(0, MAX_PHOTOS))} />
          </div>
          {photos.length > 0 ? (
            <div className="photo-grid">
              {photos.map((p, n) => (
                <div key={p.url} className="photo-thumb">
                  <img src={p.url} alt={`Foto ${n + 1}`} />
                  <button type="button" className="photo-remove" aria-label={`Quitar foto ${n + 1}`}
                    onClick={() => { URL.revokeObjectURL(p.url); setPhotos((list) => list.filter((x) => x.url !== p.url)); }}>×</button>
                </div>
              ))}
            </div>
          ) : <span className="field-help">Manchas, daños o detalles por recordar. Solo las ve el personal.</span>}
        </div>

        <SlideToConfirm variant="ios" label="Desliza para crear la orden" busyLabel="Creando…" busy={createOrder.isPending} disabled={!d.items.length} onConfirm={save} />
      </div>

      <SendOrderSheet order={savedOrder} settings={s} newContact={newContact} onClose={() => setSavedId(null)} />
    </>
  );
}
