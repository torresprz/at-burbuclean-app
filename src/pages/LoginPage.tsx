import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { Shell } from '../app/Shell';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from '../components/icons';
import { Logo } from '../components/Logo';
import { useToast } from '../components/Toast';
import { usePublicSettings } from '../data/api';
import {
  loginWithPasskey,
  loginWithRecovery,
  passkeyErrorMessage,
  prepareLogin,
  supportsPasskeys,
  type LoginChallenge,
} from '../lib/staffAuth';

export function LoginPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { role, member, acceptSession } = useAuth();
  const { data: s } = usePublicSettings();
  const [challenge, setChallenge] = useState<LoginChallenge | null>(null);
  const [prepError, setPrepError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showRecovery, setShowRecovery] = useState(false);
  const [code, setCode] = useState('');
  const supported = supportsPasskeys();

  useEffect(() => {
    if (role) {
      toast(`Hola, ${member?.display_name ?? ''}`.trim());
      navigate('/app/nueva', { replace: true });
    }
  }, [role, member, navigate, toast]);

  // El reto se pide por adelantado para que el toque llame a Face ID sin esperas (requisito de Safari).
  const prepare = useCallback(() => {
    prepareLogin()
      .then((c) => { setChallenge(c); setPrepError(''); })
      .catch((err: Error) => setPrepError(err.message));
  }, []);
  useEffect(() => {
    if (supported) prepare();
  }, [supported, prepare]);

  const enter = () => {
    if (!challenge || busy) return;
    setBusy(true);
    const current = challenge;
    setChallenge(null);
    loginWithPasskey(current)
      .then(acceptSession)
      .catch((err: unknown) => {
        toast(passkeyErrorMessage(err), true);
        prepare();
      })
      .finally(() => setBusy(false));
  };

  const submitRecovery = (e: FormEvent) => {
    e.preventDefault();
    if (busy || code.trim().length < 10) return;
    setBusy(true);
    loginWithRecovery(code)
      .then(acceptSession)
      .catch((err: Error) => toast(err.message, true))
      .finally(() => setBusy(false));
  };

  return (
    <Shell>
      <div className="portal-wrap">
        <button type="button" className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start', paddingLeft: 0 }} onClick={() => navigate('/')}>
          <Icon.back /> <span>Volver</span>
        </button>

        <div className="card auth-card">
          <Logo size={44} />
          <h1 className="h2" style={{ marginTop: 8 }}>Acceso del personal</h1>
          <p className="subtext">{s?.short_name || 'Burbuclean'} · Lavandería &amp; Planchaduría</p>

          <div className={'auth-badge' + (busy ? ' busy' : '')}><Icon.faceId size={42} /></div>

          {supported ? (
            <>
              <button type="button" className="btn btn-primary btn-full btn-lg" disabled={!challenge || busy} onClick={enter}>
                {busy ? 'Verificando…' : challenge ? 'Entrar' : 'Preparando…'}
              </button>
              <p className="subtext" style={{ fontSize: 12.5, marginTop: 4 }}>Usa Face ID o el código de tu iPhone</p>
              {prepError && (
                <button type="button" className="link-btn" onClick={prepare}>{prepError} · Reintentar</button>
              )}
            </>
          ) : (
            <div className="banner-warn" style={{ textAlign: 'left' }}>
              Este navegador no admite passkeys. Abre la app desde Safari o desde el ícono de Burbuclean en tu pantalla de inicio.
            </div>
          )}

          <div className="auth-foot" style={{ marginTop: 10 }}><Icon.lock /> Solo dispositivos vinculados por el Propietario</div>
        </div>

        {s?.pin_login_enabled && (
          <div className="card stack-sm">
            <div className="section-title"><span>Acceso temporal con PIN</span></div>
            <p className="subtext" style={{ fontSize: 12 }}>Disponible hasta que el Propietario active las passkeys para todos.</p>
            <div className="grid-2">
              <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate('/entrar/pin/empleado')}><Icon.briefcase /> Empleado</button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate('/entrar/pin/admin')}><Icon.shield /> Propietario</button>
            </div>
          </div>
        )}

        <div style={{ textAlign: 'center' }}>
          {!showRecovery ? (
            <button type="button" className="link-btn" onClick={() => setShowRecovery(true)}>¿Perdiste tu dispositivo? Usa un código de recuperación</button>
          ) : (
            <form className="card stack-sm" onSubmit={submitRecovery} style={{ textAlign: 'left' }}>
              <label className="label" htmlFor="recovery">Código de recuperación</label>
              <input
                id="recovery" className="input mono" value={code} autoComplete="one-time-code" autoCapitalize="characters"
                placeholder="XXXXX-XXXXX" maxLength={14} onChange={(e) => setCode(e.target.value.toUpperCase())}
              />
              <button type="submit" className="btn btn-primary btn-full" disabled={busy || code.replace(/[^A-Z0-9]/g, '').length !== 10}><Icon.key /> Entrar con código</button>
              <p className="subtext" style={{ fontSize: 11.5 }}>Cada código sirve una sola vez. Después vincula tu nuevo dispositivo desde Ajustes → Accesos.</p>
            </form>
          )}
        </div>
      </div>
    </Shell>
  );
}
