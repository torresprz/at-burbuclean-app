import { useState } from "react";
import { supabase } from "../lib/supabase";
import { calculateOrderTotals, DEFAULT_PRICES } from "../utils/pricing";
import { Icon } from './icons';
import { money } from '../utils/constants';

function Qty({ label, value, onChange, unit, step = "1" }) {
  return (
    <div className="field">
      <label className="label">{label}</label>
      <div className="qty-wrap">
        <input type="number" inputMode="decimal" step={step} min="0" value={value} onChange={(e) => onChange(e.target.value)} placeholder="0" />
        <div className="qty-unit">{unit}</div>
      </div>
    </div>
  );
}

export default function OrderForm({ pin, prices = DEFAULT_PRICES, onOrderCreated }) {
  const p = { ...DEFAULT_PRICES, ...prices };
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerAddress, setCustomerAddress] = useState("");
  const [isPickup, setIsPickup] = useState(false);
  const [isExpress, setIsExpress] = useState(false);
  const [washKg, setWashKg] = useState("");
  const [ironDozens, setIronDozens] = useState("");
  const [ironWithHangers, setIronWithHangers] = useState(false);
  const [hangersCount, setHangersCount] = useState("");
  const [comfortersCount, setComfortersCount] = useState("");
  const [sneakersCount, setSneakersCount] = useState("");
  const [discount, setDiscount] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("pendiente");
  const [advancePaid, setAdvancePaid] = useState("");
  const [promisedDate, setPromisedDate] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const totals = calculateOrderTotals({ prices: p, washKg, ironDozens, ironWithHangers, hangersCount, comfortersCount, sneakersCount, isExpress, isPickup, discount });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!customerName.trim() || !customerPhone.trim()) {
      setError("Nombre y teléfono del cliente son obligatorios.");
      return;
    }
    if (totals.total <= 0) {
      setError("Agrega al menos un servicio con importe mayor a $0.");
      return;
    }
    setSaving(true);
    setError("");
    const items = [];
    if (Number(washKg) > 0) items.push({ concept: "Lavado (" + washKg + " kg)", qty: Number(washKg), amount: totals.washTotal });
    if (Number(ironDozens) > 0) items.push({ concept: "Planchado (" + ironDozens + " doc." + (ironWithHangers ? " con gancho" : "") + ")", qty: Number(ironDozens), amount: totals.ironBaseTotal + totals.ironHangerExtra });
    if (Number(hangersCount) > 0) items.push({ concept: "Ganchos (" + hangersCount + " pzas)", qty: Number(hangersCount), amount: totals.hangersTotal });
    if (Number(comfortersCount) > 0) items.push({ concept: "Edredones (" + comfortersCount + " pzas)", qty: Number(comfortersCount), amount: totals.comfortersTotal });
    if (Number(sneakersCount) > 0) items.push({ concept: "Tenis (" + sneakersCount + " pares)", qty: Number(sneakersCount), amount: totals.sneakersTotal });
    if (isExpress && totals.expressTotal > 0) items.push({ concept: "Servicio Exprés", qty: 1, amount: totals.expressTotal });
    if (isPickup && totals.pickupTotal > 0) items.push({ concept: "Servicio a Domicilio", qty: 1, amount: totals.pickupTotal });
    const finalAdvance = paymentStatus === "pagado" ? totals.total : paymentStatus === "anticipo" ? Math.min(totals.total, Math.max(0, Number(advancePaid) || 0)) : 0;
    try {
      const { data, error: rpcError } = await supabase.rpc("create_order_with_pin", { p_pin: pin, p_customer_name: customerName.trim(), p_customer_phone: customerPhone.trim(), p_customer_address: customerAddress.trim() || null, p_is_pickup: isPickup, p_is_express: isExpress, p_payment_status: paymentStatus, p_advance_paid: finalAdvance, p_items: items, p_subtotal: totals.subtotal, p_discount: totals.discount, p_total: totals.total, p_notes: notes.trim() || null, p_promised_date: promisedDate || null });
      if (rpcError) throw rpcError;
      setCustomerName(""); setCustomerPhone(""); setCustomerAddress(""); setIsPickup(false); setIsExpress(false); setWashKg(""); setIronDozens(""); setIronWithHangers(false); setHangersCount(""); setComfortersCount(""); setSneakersCount(""); setDiscount(""); setPaymentStatus("pendiente"); setAdvancePaid(""); setPromisedDate(""); setNotes("");
      if (onOrderCreated) onOrderCreated(data);
    } catch (err) {
      setError(err.message || "No se pudo guardar la orden");
    } finally {
      setSaving(false);
    }
  };

  const balance = paymentStatus === "anticipo" ? Math.max(0, totals.total - Math.min(totals.total, Number(advancePaid) || 0)) : 0;

  return (
    <form onSubmit={handleSubmit} className="stack-md">
      <div>
        <h1 className="h1">Nueva Nota</h1>
        <p className="subtext">Registra el servicio y genera el folio.</p>
      </div>

      <div className="card stack-sm">
        <div className="section-title"><span>1. Cliente y entrega</span></div>
        <div className="field">
          <label className="label" htmlFor="dn-name">Nombre del cliente *</label>
          <input id="dn-name" type="text" required className="input" value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Nombre completo" />
        </div>
        <div className="field">
          <label className="label" htmlFor="dn-phone">WhatsApp / Teléfono *</label>
          <input id="dn-phone" type="tel" inputMode="numeric" required className="input mono" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="55 1234 5678" />
        </div>
        <div className="field">
          <span className="label">Modalidad</span>
          <div className="seg seg-2">
            <button type="button" className={"seg-btn" + (!isPickup ? " active" : "")} onClick={() => setIsPickup(false)}>Mostrador</button>
            <button type="button" className={"seg-btn" + (isPickup ? " active" : "")} onClick={() => setIsPickup(true)}>A domicilio{p.pickupFee > 0 ? ` (+$${p.pickupFee})` : ""}</button>
          </div>
        </div>
        {isPickup && (
          <div className="field">
            <label className="label" htmlFor="dn-addr">Dirección de recolección / entrega</label>
            <input id="dn-addr" type="text" className="input" value={customerAddress} onChange={(e) => setCustomerAddress(e.target.value)} placeholder="Calle, número, colonia..." />
          </div>
        )}
        <label className="check-row">
          <input type="checkbox" checked={isExpress} onChange={(e) => setIsExpress(e.target.checked)} />
          Servicio Exprés (+${p.expressSurcharge})
        </label>
        <div className="field">
          <label className="label" htmlFor="dn-date">Fecha promesa de entrega</label>
          <input id="dn-date" type="date" className="input" value={promisedDate} onChange={(e) => setPromisedDate(e.target.value)} />
        </div>
      </div>

      <div className="card stack-sm">
        <div className="section-title"><span>2. Servicios</span></div>
        <div className="grid-2">
          <Qty label={`Lavado ($${p.washPricePerKg}/kg)`} value={washKg} onChange={setWashKg} unit="kg" step="0.1" />
          <Qty label={`Planchado ($${p.ironPricePerDozen}/doc.)`} value={ironDozens} onChange={setIronDozens} unit="doc." step="0.5" />
        </div>
        <label className="check-row">
          <input type="checkbox" checked={ironWithHangers} onChange={(e) => setIronWithHangers(e.target.checked)} />
          Planchado en gancho (+${p.ironHangerExtraPerDozen}/doc.)
        </label>
        <div className="grid-2">
          <Qty label={`Ganchos ($${p.hangerPrice} c/u)`} value={hangersCount} onChange={setHangersCount} unit="pza" />
          <Qty label={`Edredones ($${p.comforterPrice})`} value={comfortersCount} onChange={setComfortersCount} unit="pza" />
          <Qty label={`Tenis ($${p.sneakersPrice} par)`} value={sneakersCount} onChange={setSneakersCount} unit="par" />
          <Qty label="Descuento" value={discount} onChange={setDiscount} unit="$" />
        </div>
      </div>

      <div className="card stack-sm">
        <div className="section-title"><span>3. Pago y observaciones</span></div>
        <div className="field">
          <span className="label">Estatus de pago</span>
          <div className="seg seg-3">
            <button type="button" className={"seg-btn" + (paymentStatus === "pendiente" ? " active-warn" : "")} onClick={() => setPaymentStatus("pendiente")}>Pendiente</button>
            <button type="button" className={"seg-btn" + (paymentStatus === "anticipo" ? " active" : "")} onClick={() => setPaymentStatus("anticipo")}>Anticipo</button>
            <button type="button" className={"seg-btn" + (paymentStatus === "pagado" ? " active-ok" : "")} onClick={() => setPaymentStatus("pagado")}>Pagado</button>
          </div>
        </div>
        {paymentStatus === "anticipo" && (
          <div className="field">
            <label className="label" htmlFor="dn-adv">Monto de anticipo ($ MXN)</label>
            <input id="dn-adv" type="number" inputMode="decimal" min="0" className="input mono" value={advancePaid} onChange={(e) => setAdvancePaid(e.target.value)} placeholder="Ej. 100.00" />
          </div>
        )}
        <div className="field">
          <label className="label" htmlFor="dn-notes">Observaciones / Prendas delicadas</label>
          <textarea id="dn-notes" rows={2} className="textarea" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ej. Sin suavizante, ropa blanca separada..." />
        </div>
      </div>

      <div className="card stack-sm" style={{ borderColor: "var(--brand-ice-border)" }}>
        <div className="row-between" style={{ fontSize: 13, color: "var(--text-2)" }}>
          <span>Subtotal</span><span className="mono">{money(totals.subtotal)}</span>
        </div>
        {totals.discount > 0 && (
          <div className="row-between" style={{ fontSize: 13, color: "var(--brand-blue)", fontWeight: 600 }}>
            <span>Descuento</span><span className="mono">-{money(totals.discount)}</span>
          </div>
        )}
        <div className="row-between" style={{ paddingTop: 8, borderTop: "1px solid var(--border)" }}>
          <span style={{ fontWeight: 800, fontSize: 14 }}>TOTAL A PAGAR</span>
          <span className="mono" style={{ fontSize: 21, fontWeight: 800, color: "var(--brand-blue)" }}>{money(totals.total)}</span>
        </div>
        {paymentStatus === "anticipo" && (
          <div className="row-between" style={{ fontSize: 12.5, color: "var(--warn)", fontWeight: 700 }}>
            <span>Saldo pendiente</span><span className="mono">{money(balance)}</span>
          </div>
        )}
        {error && <p className="msg-err">{error}</p>}
        <button type="submit" className="btn btn-primary btn-full" disabled={saving}>
          <Icon.check /> <span>{saving ? "Guardando..." : "Guardar Nota y Generar Folio"}</span>
        </button>
      </div>
    </form>
  );
}
