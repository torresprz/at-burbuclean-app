import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { DEFAULT_PRICES } from '../utils/pricing';

const PRICE_FIELDS = [
  ['washPricePerKg', 'Lavado por kg', '0.5'],
  ['ironPricePerDozen', 'Planchado docena', '1'],
  ['hangerPrice', 'Gancho suelto', '0.5'],
  ['ironHangerExtraPerDozen', 'Extra gancho/docena', '1'],
  ['comforterPrice', 'Edredón', '1'],
  ['sneakersPrice', 'Tenis (par)', '1'],
  ['expressSurcharge', 'Recargo Exprés', '1'],
  ['pickupFee', 'Cargo a domicilio', '1'],
];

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
    <form onSubmit={handleSave} className="stack-md">
      <div>
        <h1 className="h1">Ajustes</h1>
        <p className="subtext">Tarifas de servicio y PINs de acceso</p>
      </div>

      <div className="card stack-sm">
        <div className="section-title"><span>Tarifas ($ MXN)</span></div>
        <div className="grid-2">
          {PRICE_FIELDS.map(([key, label, step]) => (
            <div key={key} className="field">
              <label className="label" htmlFor={'ap-' + key}>{label}</label>
              <input id={'ap-' + key} type="number" inputMode="decimal" step={step} min="0" className="input mono" value={form[key]} onChange={(e) => setField(key, e.target.value)} />
            </div>
          ))}
        </div>
      </div>

      <div className="card stack-sm">
        <div className="section-title"><span>Seguridad y PINs de acceso</span></div>
        <p className="subtext">Deja vacío para mantener el PIN actual.</p>
        <div className="grid-2">
          <div className="field">
            <label className="label" htmlFor="ap-op">Nuevo PIN Empleado</label>
            <input id="ap-op" type="password" inputMode="numeric" maxLength={8} className="input mono" value={newOperatorPin} onChange={(e) => setNewOperatorPin(e.target.value)} placeholder="••••" />
          </div>
          <div className="field">
            <label className="label" htmlFor="ap-adm">Nuevo PIN Administrador</label>
            <input id="ap-adm" type="password" inputMode="numeric" maxLength={8} className="input mono" value={newAdminPin} onChange={(e) => setNewAdminPin(e.target.value)} placeholder="••••" />
          </div>
        </div>
      </div>

      {error && <p className="msg-err">{error}</p>}
      {message && <p className="msg-ok">{message}</p>}
      <button type="submit" className="btn btn-primary btn-full" disabled={saving}>{saving ? 'Guardando...' : 'Guardar cambios'}</button>
    </form>
  );
}
