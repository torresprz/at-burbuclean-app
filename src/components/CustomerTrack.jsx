import { useState } from "react";
import { supabase } from "../lib/supabase";

const STATUS_LABELS = { recibido: "Recibido en sucursal", en_proceso: "En proceso de lavado/planchado", listo: "Listo para entrega", entregado: "Entregado", cancelado: "Cancelado" };
const PAYMENT_LABELS = { pendiente: "Pago pendiente", anticipo: "Anticipo registrado", pagado: "Pagado" };

export default function CustomerTrack() {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [order, setOrder] = useState(null);
  const [searched, setSearched] = useState(false);

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!code.trim()) return;
    setLoading(true);
    setError("");
    setSearched(true);
    setOrder(null);
    try {
      const { data, error: rpcError } = await supabase.rpc("track_order", { p_tracking_code: code.trim() });
      if (rpcError) throw rpcError;
      setOrder(Array.isArray(data) && data.length > 0 ? data[0] : null);
    } catch (err) {
      setError(err.message || "No se pudo consultar el código");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5 rounded-2xl bg-white p-6 shadow-xs border border-sky-100">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Rastrea tu Servicio</h2>
        <p className="text-sm text-slate-500">Ingresa el código de rastreo de tu nota de Burbuclean Lavandería &amp; Planchaduría.</p>
      </div>
      <form onSubmit={handleSearch} className="flex flex-col gap-3 sm:flex-row">
        <input type="text" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Ej. A1B2C3" maxLength={12} className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 font-mono text-base uppercase tracking-wider focus:border-sky-500 focus:outline-none" />
        <button type="submit" disabled={loading} className="rounded-xl bg-sky-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-sky-700 disabled:opacity-50">{loading ? "Buscando..." : "Consultar"}</button>
      </form>
      {error && <p className="text-sm font-medium text-red-600">{error}</p>}
      {searched && !loading && !order && !error && <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">No encontramos ninguna nota con ese código. Verifica tu nota o escríbenos por WhatsApp al 55 9835 1729.</p>}
      {order && (
        <div className="rounded-2xl bg-sky-50/70 p-5 border border-sky-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-lg font-extrabold text-slate-900">Folio #{order.folio} · {order.tracking_code}</span>
            <span className="rounded-full bg-sky-600 px-3 py-1 text-xs font-bold text-white">{STATUS_LABELS[order.status] || order.status}</span>
          </div>
          <p className="text-sm text-slate-700">Cliente: <strong>{order.customer_name}</strong></p>
          <p className="text-sm text-slate-700">Pago: <strong>{PAYMENT_LABELS[order.payment_status] || order.payment_status}</strong> · Total: <strong>${Number(order.total || 0).toFixed(2)} MXN</strong> · Restante: <strong>${Math.max(0, Number(order.total || 0) - Number(order.advance_paid || 0)).toFixed(2)} MXN</strong></p>
          {order.promised_date && <p className="text-xs text-slate-500">Fecha estimada de entrega: {order.promised_date}</p>}
        </div>
      )}
    </div>
  );
}
