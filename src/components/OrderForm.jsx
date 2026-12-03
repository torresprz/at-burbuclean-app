import { useState } from "react";
import { supabase } from "../lib/supabase";
import { calculateOrderTotals, DEFAULT_PRICES } from "../utils/pricing";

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
  return (
    <form onSubmit={handleSubmit} className="space-y-6 rounded-2xl bg-white p-5 shadow-xs border border-sky-100">
      <h2 className="text-lg font-bold text-slate-900">Nueva Nota de Servicio — Burbuclean</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-semibold uppercase text-slate-500">Cliente *</label>
          <input type="text" required value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Nombre completo" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none" />
        </div>
        <div>
          <label className="block text-xs font-semibold uppercase text-slate-500">WhatsApp / Teléfono *</label>
          <input type="tel" required value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="55 9835 1729" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none" />
        </div>
      </div>
      <div className="flex flex-wrap gap-4">
        <label className="flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
          <input type="checkbox" checked={isPickup} onChange={(e) => setIsPickup(e.target.checked)} className="rounded text-sky-600" />
          Servicio a domicilio
        </label>
        <label className="flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
          <input type="checkbox" checked={isExpress} onChange={(e) => setIsExpress(e.target.checked)} className="rounded text-sky-600" />
          Servicio Exprés (+${p.expressSurcharge})
        </label>
      </div>
      {isPickup && (
        <div>
          <label className="block text-xs font-semibold uppercase text-slate-500">Dirección de recolección / entrega</label>
          <input type="text" value={customerAddress} onChange={(e) => setCustomerAddress(e.target.value)} placeholder="C. Belisario Domínguez 88-MZ 019, San Francisco Coacalco..." className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none" />
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="block text-xs font-semibold text-slate-600">Lavado (kg a ${p.washPricePerKg})</label>
          <input type="number" step="0.1" min="0" value={washKg} onChange={(e) => setWashKg(e.target.value)} placeholder="0" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600">Planchado (docenas a ${p.ironPricePerDozen})</label>
          <input type="number" step="0.5" min="0" value={ironDozens} onChange={(e) => setIronDozens(e.target.value)} placeholder="0" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          <label className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
            <input type="checkbox" checked={ironWithHangers} onChange={(e) => setIronWithHangers(e.target.checked)} />
            En gancho (+${p.ironHangerExtraPerDozen}/doc.)
          </label>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600">Ganchos sueltos (${p.hangerPrice} c/u)</label>
          <input type="number" min="0" value={hangersCount} onChange={(e) => setHangersCount(e.target.value)} placeholder="0" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600">Edredones (${p.comforterPrice} c/u)</label>
          <input type="number" min="0" value={comfortersCount} onChange={(e) => setComfortersCount(e.target.value)} placeholder="0" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600">Tenis (${p.sneakersPrice} par)</label>
          <input type="number" min="0" value={sneakersCount} onChange={(e) => setSneakersCount(e.target.value)} placeholder="0" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600">Descuento ($)</label>
          <input type="number" min="0" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="block text-xs font-semibold text-slate-600">Estado de pago</label>
          <select value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white">
            <option value="pendiente">Pendiente</option>
            <option value="anticipo">Anticipo</option>
            <option value="pagado">Pagado</option>
          </select>
        </div>
        {paymentStatus === "anticipo" && (
          <div>
            <label className="block text-xs font-semibold text-slate-600">Monto anticipo ($)</label>
            <input type="number" min="0" value={advancePaid} onChange={(e) => setAdvancePaid(e.target.value)} placeholder="0" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
        )}
        <div>
          <label className="block text-xs font-semibold text-slate-600">Fecha promesa entrega</label>
          <input type="date" value={promisedDate} onChange={(e) => setPromisedDate(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
      </div>
      <div>
        <label className="block text-xs font-semibold text-slate-600">Observaciones / Prendas delicadas</label>
        <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ej. Sin suavizante, ropa blanca separada..." className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
      </div>
      {error && <p className="text-sm font-medium text-red-600">{error}</p>}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-sky-50 p-4 border border-sky-100">
        <div>
          <p className="text-xs text-slate-500">Total a cobrar</p>
          <p className="text-2xl font-extrabold text-sky-900">${totals.total.toFixed(2)} MXN</p>
        </div>
        <button type="submit" disabled={saving} className="rounded-xl bg-sky-600 px-6 py-3 text-sm font-bold text-white shadow-xs hover:bg-sky-700 disabled:opacity-50">{saving ? "Guardando..." : "Registrar Nota"}</button>
      </div>
    </form>
  );
}
