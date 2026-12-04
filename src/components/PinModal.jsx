import { useState } from 'react';
import { supabase } from '../lib/supabase';
import { Icon } from './icons';

const MAX = 8;

export default function PinModal({ role = 'operator', onBack, onSuccess }) {
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const isAdmin = role === 'admin';

  const tap = (d) => { setError(''); setPin((p) => (p.length < MAX ? p + d : p)); };

  const submit = async () => {
    if (!pin || loading) return;
    setLoading(true);
    setError('');
    try {
      const { data, error: rpcError } = await supabase.rpc('verify_pin', { p_role: role, p_pin: pin });
      if (rpcError) throw rpcError;
      if (!data) { setError('PIN incorrecto. Intenta de nuevo.'); setPin(''); return; }
      onSuccess(pin);
    } catch (err) {
      setError(err.message || 'Error al verificar PIN');
    } finally {
      setLoading(false);
    }
  };

  const dots = Math.max(4, pin.length);

  return (
    <div className="portal-wrap">
      <button type="button" className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start', paddingLeft: 0 }} onClick={onBack}>
        <Icon.back /> <span>Volver</span>
      </button>
      <div className="card" style={{ textAlign: 'center', padding: '22px 16px' }}>
        <div style={{ width: 48, height: 48, borderRadius: 14, background: 'var(--brand-ice)', color: 'var(--brand-blue)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 10px' }}>
          {isAdmin ? <Icon.shield /> : <Icon.briefcase />}
        </div>
        <h2 className="h2">{isAdmin ? 'Acceso Administrador' : 'Acceso Empleado'}</h2>
        <p className="subtext">{isAdmin ? 'Tarifas, PINs y operación completa' : 'Crear notas, actualizar etapas y avisar clientes'}</p>

        <div className="pin-dots">
          {Array.from({ length: dots }, (_, i) => (
            <div key={i} className={'pin-dot' + (error ? ' error' : i < pin.length ? ' filled' : '')} />
          ))}
        </div>

        <div className="pin-pad">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => (
            <button key={n} type="button" className="pin-key" onClick={() => tap(n)}>{n}</button>
          ))}
          <button type="button" className="pin-key" style={{ fontSize: 13, color: 'var(--text-muted)' }} onClick={() => { setPin(''); setError(''); }}>Borrar</button>
          <button type="button" className="pin-key" onClick={() => tap('0')}>0</button>
          <button type="button" className="pin-key" style={{ fontSize: 16 }} onClick={() => setPin((p) => p.slice(0, -1))}>⌫</button>
        </div>

        {error && <p className="msg-err" style={{ marginTop: 14 }}>{error}</p>}
        <button type="button" className="btn btn-primary btn-full" style={{ marginTop: 16, maxWidth: 280 }} disabled={!pin || loading} onClick={submit}>
          {loading ? 'Verificando...' : 'Entrar'}
        </button>
      </div>
    </div>
  );
}
