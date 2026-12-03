import { useState } from 'react';
import { supabase } from '../lib/supabase';

export default function PinModal({ isOpen, role = 'operator', title, onClose, onSuccess }) {
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!pin.trim()) return;
    setLoading(true);
    setError('');
    try {
      const { data, error: rpcError } = await supabase.rpc('verify_pin', { p_role: role, p_pin: pin.trim() });
      if (rpcError) throw rpcError;
      if (!data) {
        setError('PIN incorrecto. Intenta de nuevo.');
        setLoading(false);
        return;
      }
      const validPin = pin.trim();
      setPin('');
      onSuccess(validPin);
    } catch (err) {
      setError(err.message || 'Error al verificar PIN');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl border border-sky-100">
        <h3 className="text-lg font-bold text-slate-900">{title || (role === 'admin' ? 'Acceso Administrador' : 'Acceso Operador')}</h3>
        <p className="mt-1 text-sm text-slate-500">Ingresa tu PIN para continuar.</p>
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <input type="password" inputMode="numeric" maxLength={8} autoFocus value={pin} onChange={(e) => setPin(e.target.value)} placeholder="••••" className="w-full rounded-xl border border-slate-300 px-4 py-3 text-center text-2xl tracking-widest focus:border-sky-500 focus:outline-none" />
          {error && <p className="text-sm font-medium text-red-600">{error}</p>}
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => { setPin(''); setError(''); onClose(); }} className="rounded-xl px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">Cancelar</button>
            <button type="submit" disabled={loading} className="rounded-xl bg-sky-600 px-5 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50">{loading ? 'Verificando...' : 'Entrar'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
