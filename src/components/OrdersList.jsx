import { useState } from "react";
import { supabase } from "../lib/supabase";

const STATUS_LABELS = { recibido: "Recibido", en_proceso: "En proceso", listo: "Listo", entregado: "Entregado", cancelado: "Cancelado" };
const STATUS_COLORS = { recibido: "bg-sky-100 text-sky-800", en_proceso: "bg-amber-100 text-amber-800", listo: "bg-emerald-100 text-emerald-800", entregado: "bg-slate-200 text-slate-700", cancelado: "bg-rose-100 text-rose-800" };
const PAYMENT_LABELS = { pendiente: "Pendiente", anticipo: "Anticipo", pagado: "Pagado" };

export default function OrdersList({ pin, orders = [], loading, onRefresh, onSelectPng }) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [updatingId, setUpdatingId] = useState(null);

  const filtered = orders.filter((o) => {
    const matchesStatus = statusFilter === "todos" || o.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchesQuery = !q || String(o.folio).includes(q) || (o.tracking_code || "").toLowerCase().includes(q) || (o.customer_name || "").toLowerCase().includes(q) || (o.customer_phone || "").includes(q);
    return matchesStatus && matchesQuery;
  });

  const handleUpdate = async (order, nextStatus, nextPayment, nextAdvance) => {
    setUpdatingId(order.id);
    try {
      const { error } = await supabase.rpc("update_order_status_with_pin", { p_pin: pin, p_order_id: order.id, p_status: nextStatus, p_payment_status: nextPayment, p_advance_paid: nextAdvance });
      if (error) throw error;
      if (onRefresh) onRefresh();
    } catch (err) {
      alert(err.message || "No se pudo actualizar la orden");
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-4 rounded-2xl bg-white p-5 shadow-xs border border-sky-100">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-900">Notas de Servicio ({filtered.length})</h2>
        <div className="flex flex-wrap gap-2">
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar folio, código o cliente..." className="rounded-xl border border-slate-300 px-3 py-1.5 text-sm" />
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-1.5 text-sm bg-white">
            <option value="todos">Todos los estados</option>
            <option value="recibido">Recibido</option>
            <option value="en_proceso">En proceso</option>
            <option value="listo">Listo</option>
            <option value="entregado">Entregado</option>
            <option value="cancelado">Cancelado</option>
          </select>
          <button type="button" onClick={onRefresh} className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-sm font-semibold text-sky-700 hover:bg-sky-100">Actualizar</button>
        </div>
      </div>
      {loading ? <p className="py-8 text-center text-sm text-slate-500">Cargando notas...</p> : filtered.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">No hay notas que coincidan con el filtro.</p> : (
        <div className="divide-y divide-slate-100">
          {filtered.map((order) => (
            <div key={order.id} className="py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-extrabold text-slate-900">Folio #{order.folio}</span>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">{order.tracking_code}</span>
                  <span className={"rounded-full px-2.5 py-0.5 text-xs font-semibold " + (STATUS_COLORS[order.status] || "bg-slate-100 text-slate-700")}>{STATUS_LABELS[order.status] || order.status}</span>
                  <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-medium text-sky-800 border border-sky-100">{PAYMENT_LABELS[order.payment_status] || order.payment_status}</span>
                </div>
                <p className="text-sm font-semibold text-slate-800">{order.customer_name} · <span className="font-normal text-slate-600">{order.customer_phone}</span></p>
                <p className="text-xs text-slate-500">Total: <strong className="text-slate-800">${Number(order.total).toFixed(2)}</strong> · Anticipo/Pagado: <strong className="text-slate-800">${Number(order.advance_paid).toFixed(2)}</strong>{order.promised_date ? " · Entrega: " + order.promised_date : ""}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select disabled={updatingId === order.id} value={order.status} onChange={(e) => handleUpdate(order, e.target.value, order.payment_status, order.advance_paid)} className="rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs font-medium bg-white">
                  <option value="recibido">Recibido</option>
                  <option value="en_proceso">En proceso</option>
                  <option value="listo">Listo</option>
                  <option value="entregado">Entregado</option>
                  <option value="cancelado">Cancelado</option>
                </select>
                <select disabled={updatingId === order.id} value={order.payment_status} onChange={(e) => handleUpdate(order, order.status, e.target.value, e.target.value === "pagado" ? Number(order.total) : Number(order.advance_paid))} className="rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs font-medium bg-white">
                  <option value="pendiente">Pendiente</option>
                  <option value="anticipo">Anticipo</option>
                  <option value="pagado">Pagado</option>
                </select>
                <button type="button" onClick={() => onSelectPng && onSelectPng(order)} className="rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700">Nota PNG</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
