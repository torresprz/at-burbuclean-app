import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { DEFAULT_PRICES } from '../utils/pricing';

export default function AdminPanel({ adminPin, prices = DEFAULT_PRICES, onSaved }) {
  const [form, setForm] = useState({ ...DEFAULT_PRICES, ...prices });
  const [newOperatorPin, setNewOperatorPin] = useState('');
  const [newAdminPin, setNewAdminPin] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setForm({ ...DEFAULT_PRICES, ...prices });
  }, [prices]);

  const setField = (key, val) => setForm((prev) => ({ ...prev, [key]: val }));

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    setError('');
    try {
      const { error: rpcError } = await supabase.rpc('update_settings_with_pin', { p_admin_pin: adminPin, p_wash_price_per_kg: Number(form.washPricePerKg), p_iron_price_per_dozen: Number(form.ironPricePerDozen), p_hanger_price: Number(form.hangerPrice), p_iron_hanger_extra_per_dozen: Number(form.ironHangerExtraPerDozen), p_comforter_price: Number(form.comforterPrice), p_sneakers_price: Number(form.sneakersPrice), p_express_surcharge: Number(form.expressSurcharge), p_pickup_fee: Number(form.pickupFee), p_new_operator_pin: newOperatorPin.trim() || null, p_new_admin_pin: newAdminPin.trim() || null });
      if (rpcError) throw rpcError;
      setNewOperatorPin('');
      setNewAdminPin('');
      setMessage('Configuración actualizada correctamente.');
      if (onSaved) onSaved();
    } catch (err) {
      setError(err.message || 'No se pudo guardar la configuración');
    } finally {
      setSaving(false);
    }
  };
  return (
    <form onSubmit={handleSave} className="space-y-6 rounded-2xl bg-white p-6 shadow-xs border border-sky-100">
      <h2 className="text-xl font-bold text-slate-900">Panel de Administración — Tarifas y PINs</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="block text-xs font-semibold text-slate-600">Lavado por kg ($)</label>
          <input type="number" step="0.5" min="0" value={form.washPricePerKg} onChange={(e) => setField('washPricePerKg', e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600">Planchado docena ($)</label>
          <input type="number" step="1" min="0" value={form.ironPricePerDozen} onChange={(e) => setField('ironPricePerDozen', e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600">Gancho suelto ($)</label>
          <input type="number" step="0.5" min="0" value={form.hangerPrice} onChange={(e) => setField('hangerPrice', e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600">Extra gancho/docena ($)</label>
          <input type="number" step="1" min="0" value={form.ironHangerExtraPerDozen} onChange={(e) => setField('ironHangerExtraPerDozen', e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600">Edredón ($)</label>
          <input type="number" step="1" min="0" value={form.comforterPrice} onChange={(e) => setField('comforterPrice', e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600">Tenis par ($)</label>
          <input type="number" step="1" min="0" value={form.sneakersPrice} onChange={(e) => setField('sneakersPrice', e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600">Recargo Exprés ($)</label>
          <input type="number" step="1" min="0" value={form.expressSurcharge} onChange={(e) => setField('expressSurcharge', e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600">Cargo domicilio ($)</label>
          <input type="number" step="1" min="0" value={form.pickupFee} onChange={(e) => setField('pickupFee', e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 pt-2 border-t border-slate-100">
        <div>
          <label className="block text-xs font-semibold text-slate-600">Nuevo PIN Operador (opcional)</label>
          <input type="password" inputMode="numeric" maxLength={8} value={newOperatorPin} onChange={(e) => setNewOperatorPin(e.target.value)} placeholder="Dejar vacío para mantener" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600">Nuevo PIN Administrador (opcional)</label>
          <input type="password" inputMode="numeric" maxLength={8} value={newAdminPin} onChange={(e) => setNewAdminPin(e.target.value)} placeholder="Dejar vacío para mantener" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
      </div>
      {error && <p className="text-sm font-medium text-red-600">{error}</p>}
      {message && <p className="text-sm font-medium text-emerald-600">{message}</p>}
      <button type="submit" disabled={saving} className="rounded-xl bg-sky-700 px-6 py-2.5 text-sm font-bold text-white hover:bg-sky-800 disabled:opacity-50">{saving ? 'Guardando...' : 'Guardar Cambios'}</button>
    </form>
  );
}
