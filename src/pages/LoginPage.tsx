import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { useToast } from '../components/Toast';
import { WasherHero } from '../components/WasherHero';
import { loginWithPasskey, passkeyErrorMessage, prepareLogin, supportsPasskeys, type LoginChallenge } from '../lib/staffAuth';

const WORDMARK = [...'BurbuClean'];
const UNSUPPORTED = 'Abre la app desde Safari o desde el ícono de Burbuclean en tu pantalla de inicio.';

export function LoginPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { role, member, acceptSession } = useAuth();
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
        <p className="login-welcome">Bienvenido a</p>
        <h1 className="wordmark" aria-label="BurbuClean">
          {WORDMARK.map((ch, i) => <span key={i} aria-hidden="true" style={{ '--i': i } as CSSProperties}>{ch}</span>)}
        </h1>
        <p className="wordmark-tag">Lavandería &amp; Planchaduría</p>
      </div>
      <button type="button" className="btn btn-primary btn-full btn-lg login-cta" disabled={busy || waiting} onClick={enter}>
        {busy ? 'Verificando…' : 'Acceder'}
      </button>
    </div>
  );
}
