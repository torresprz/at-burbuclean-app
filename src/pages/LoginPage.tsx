import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { useToast } from '../components/Toast';
import logotipo from '../assets/brand/burbuclean-logotipo.svg';
import { Mascot, type MascotMood } from '../components/Mascot';
import { loginWithPasskey, passkeyErrorMessage, prepareLogin, supportsPasskeys, type LoginChallenge } from '../lib/staffAuth';

const UNSUPPORTED = 'Abre la app desde Safari o desde el ícono de BurbuClean en tu pantalla de inicio.';

export function LoginPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { role, member, acceptSession } = useAuth();
  const [challenge, setChallenge] = useState<LoginChallenge | null>(null);
  const [prepError, setPrepError] = useState('');
  const [busy, setBusy] = useState(false);
  const [mood, setMood] = useState<MascotMood>('idle');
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
      // Burbu celebra un instante antes de entrar.
      .then((session) => { setMood('happy'); return new Promise<typeof session>((r) => window.setTimeout(() => r(session), 650)); })
      .then(acceptSession)
      .catch((err: unknown) => {
        setMood('sad');
        window.setTimeout(() => setMood('idle'), 2600);
        toast(passkeyErrorMessage(err), true);
        prepare();
      })
      .finally(() => setBusy(false));
  };

  const waiting = supported && !challenge && !prepError;
  return (
    <div className="login-screen login-hero">
      <div className="login-bubbles" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <span key={i} />)}</div>
      <div className="login-center">
        {/* Burbu sube desde abajo como una burbuja. Tocarla también entra. */}
        <button type="button" className="mascot-stage" disabled={busy || waiting} onClick={enter} aria-label="Acceder">
          <span className="mascot-flight">
            <Mascot mood={mood} className="mascot-hero" />
          </span>
        </button>
        <button type="button" className="btn btn-lg login-glass" disabled={busy || waiting} onClick={enter}>
          {busy ? 'Verificando…' : 'Acceder'}
        </button>
      </div>
      <footer className="login-brand">
        <h1 className="wordmark-logo"><img src={logotipo} alt="BurbuClean" /></h1>
        <p>Lavandería &amp; Planchaduría</p>
      </footer>
    </div>
  );
}
