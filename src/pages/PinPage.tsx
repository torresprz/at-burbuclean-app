import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { Shell } from '../app/Shell';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from '../components/icons';
import { useToast } from '../components/Toast';
import type { StaffRole } from '../lib/domain';

const ROUTE_ROLE: Record<string, StaffRole> = { empleado: 'employee', admin: 'admin' };
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

export function PinPage() {
  const { role: roleParam = '' } = useParams();
  const role = ROUTE_ROLE[roleParam];
  const navigate = useNavigate();
  const toast = useToast();
  const { loginWithPin, role: sessionRole } = useAuth();
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (sessionRole) navigate('/app/nueva', { replace: true });
  }, [sessionRole, navigate]);

  if (!role) return <Navigate to="/" replace />;
  const isAdmin = role === 'admin';

  const submit = (value: string) => {
    setBusy(true);
    loginWithPin(role, value)
      .then(() => toast(`Sesión iniciada: ${isAdmin ? 'Administrador' : 'Empleado'}`))
      .catch((err: Error) => {
        setError(true);
        toast(err.message || 'PIN incorrecto', true);
        window.setTimeout(() => {
          setPin('');
          setError(false);
        }, 520);
      })
      .finally(() => setBusy(false));
  };

  const tap = (d: string) => {
    if (busy || error || pin.length >= 4) return;
    const next = pin + d;
    setPin(next);
    if (next.length === 4) submit(next);
  };

  return (
    <Shell>
      <div className="portal-wrap">
        <button type="button" className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start', paddingLeft: 0 }} onClick={() => navigate('/')}>
          <Icon.back /> <span>Volver</span>
        </button>
        <div className="card" style={{ textAlign: 'center', padding: '22px 16px' }}>
          <div style={{ width: 48, height: 48, borderRadius: 14, background: 'var(--brand-ice)', color: 'var(--brand-blue)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 10px' }}>
            {isAdmin ? <Icon.shield /> : <Icon.briefcase />}
          </div>
          <h2 className="h2">{isAdmin ? 'Acceso Administrador' : 'Acceso Empleado'}</h2>
          <p className="subtext">{isAdmin ? 'Control total, reportes, catálogo y seguridad' : 'Crear notas, actualizar etapas y avisar clientes'}</p>

          <div className="pin-dots" aria-label={`${pin.length} de 4 dígitos`}>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className={'pin-dot' + (error ? ' error' : i < pin.length ? ' filled' : '')} />
            ))}
          </div>

          <div className="pin-pad">
            {KEYS.map((n) => (
              <button key={n} type="button" className="pin-key" disabled={busy} onClick={() => tap(n)}>{n}</button>
            ))}
            <button type="button" className="pin-key" style={{ fontSize: 13, color: 'var(--text-muted)' }} disabled={busy} onClick={() => setPin('')}>Borrar</button>
            <button type="button" className="pin-key" disabled={busy} onClick={() => tap('0')}>0</button>
            <button type="button" className="pin-key" style={{ fontSize: 16 }} disabled={busy} onClick={() => setPin((p) => p.slice(0, -1))} aria-label="Borrar último dígito">⌫</button>
          </div>
          {busy && <p className="subtext" style={{ marginTop: 14 }}>Verificando…</p>}
        </div>
      </div>
    </Shell>
  );
}
