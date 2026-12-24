import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { Shell } from '../app/Shell';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from '../components/icons';
import { useToast } from '../components/Toast';
import { loginWithRecovery } from '../lib/staffAuth';

/** Ruta oculta (#/recuperar): entrada del Propietario con código de recuperación si pierde su iPhone. */
export function RecoveryPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { role, acceptSession } = useAuth();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (role) navigate('/app/ordenes', { replace: true });
  }, [role, navigate]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    loginWithRecovery(code)
      .then(acceptSession)
      .catch((err: Error) => toast(err.message, true))
      .finally(() => setBusy(false));
  };

  return (
    <Shell>
      <div className="portal-wrap">
        <form className="card stack-sm" onSubmit={submit}>
          <label className="label" htmlFor="recovery">Código de recuperación</label>
          <input
            id="recovery" className="input mono" value={code} autoComplete="one-time-code" autoCapitalize="characters"
            placeholder="XXXXX-XXXXX" maxLength={14} onChange={(e) => setCode(e.target.value.toUpperCase())}
          />
          <button type="submit" className="btn btn-primary btn-full" disabled={busy || code.replace(/[^A-Z0-9]/g, '').length !== 10}><Icon.key /> Entrar con código</button>
          <p className="subtext" style={{ fontSize: 11.5 }}>Cada código sirve una sola vez. Después vincula tu nuevo dispositivo desde Ajustes → Accesos.</p>
        </form>
      </div>
    </Shell>
  );
}
