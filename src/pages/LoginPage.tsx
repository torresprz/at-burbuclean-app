import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { useToast } from '../components/Toast';
import { WasherHero } from '../components/WasherHero';
import { usePublicSettings } from '../data/api';
import { loginWithPasskey, passkeyErrorMessage, prepareLogin, supportsPasskeys, type LoginChallenge } from '../lib/staffAuth';

const UNSUPPORTED = 'Abre la app desde Safari o desde el ícono de Burbuclean en tu pantalla de inicio.';

export function LoginPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { role, member, acceptSession } = useAuth();
  const { data: s } = usePublicSettings();
  const [challenge, setChallenge] = useState<LoginChallenge | null>(null);
  const [prepError, setPrepError] = useState('');
  const [busy, setBusy] = useState(false);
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
    if (busy) return;
    if (!supported) return toast(UNSUPPORTED, true);
    if (!challenge) {
      if (prepError) {
        toast(prepError, true);
        prepare();
      }
      return;
    }
    setBusy(true);
    setChallenge(null);
    loginWithPasskey(challenge)
      .then(acceptSession)
      .catch((err: unknown) => {
        toast(passkeyErrorMessage(err), true);
        prepare();
      })
      .finally(() => setBusy(false));
  };

  const waiting = supported && !challenge && !prepError;
  return (
    <div className="login-screen">
      <WasherHero />
      <div className="login-copy">
        <h1 className="login-title">Bienvenido</h1>
        <p className="login-sub">{s?.short_name || 'Burbuclean'} · Lavandería &amp; Planchaduría</p>
      </div>
      <button type="button" className="btn btn-primary btn-full btn-lg login-cta" disabled={busy || waiting} onClick={enter}>
        {busy ? 'Verificando…' : 'Acceder'}
      </button>
    </div>
  );
}
