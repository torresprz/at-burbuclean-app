import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Shell } from '../app/Shell';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from '../components/icons';
import { Logo } from '../components/Logo';
import { useToast } from '../components/Toast';
import { ROLE_LABEL } from '../lib/domain';
import {
  deviceLabel,
  enrollPasskey,
  passkeyErrorMessage,
  prepareEnroll,
  supportsPasskeys,
  type EnrollChallenge,
} from '../lib/staffAuth';

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

export function EnrollPage() {
  const { token = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { acceptSession, member } = useAuth();
  const [challenge, setChallenge] = useState<EnrollChallenge | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [enrolledName, setEnrolledName] = useState('');
  const supported = supportsPasskeys();

  const prepare = useCallback(() => {
    prepareEnroll(token)
      .then((c) => { setChallenge(c); setError(''); })
      .catch((err: Error) => setError(err.message));
  }, [token]);
  useEffect(() => {
    if (supported) prepare();
  }, [supported, prepare]);

  const enroll = () => {
    if (!challenge || busy) return;
    setBusy(true);
    const current = challenge;
    setChallenge(null);
    enrollPasskey(current, deviceLabel())
      .then((tokens) => {
        setEnrolledName(tokens.display_name);
        return acceptSession(tokens);
      })
      .then(() => setDone(true))
      .catch((err: unknown) => {
        toast(passkeyErrorMessage(err), true);
        prepare();
      })
      .finally(() => setBusy(false));
  };

  const name = enrolledName || member?.display_name || '';

  return (
    <Shell>
      <div className="portal-wrap">
        <div className="card auth-card">
          <Logo size={44} />
          {done ? (
            <>
              <div className="auth-badge ok"><span style={{ display: 'flex', transform: 'scale(2.4)' }}><Icon.check /></span></div>
              <h1 className="h2">¡Listo{name ? `, ${name}` : ''}!</h1>
              <p className="subtext">Este dispositivo quedó vinculado. Desde ahora entras con Face ID o el código del iPhone.</p>
              {!isStandalone() && (
                <div className="banner-warn" style={{ textAlign: 'left', marginTop: 8 }}>
                  <span>Para usarla como app: en Safari toca <strong>Compartir</strong> → <strong>Agregar a pantalla de inicio</strong>, ábrela desde el ícono y toca <strong>Entrar</strong>.</span>
                </div>
              )}
              <button type="button" className="btn btn-primary btn-full btn-lg" style={{ marginTop: 10 }} onClick={() => navigate('/app/ordenes', { replace: true })}>
                Continuar
              </button>
            </>
          ) : (
            <>
              <h1 className="h2" style={{ marginTop: 8 }}>Vincular este dispositivo</h1>
              {challenge ? (
                <p className="subtext">
                  Para <strong>{challenge.display_name}</strong> · {ROLE_LABEL[challenge.role]}
                </p>
              ) : (
                <p className="subtext">{error ? ' ' : 'Verificando código…'}</p>
              )}
              <div className={'auth-badge' + (busy ? ' busy' : '')}><Icon.faceId size={42} /></div>

              {!supported ? (
                <div className="banner-warn" style={{ textAlign: 'left' }}>Este navegador no admite llaves de acceso. Abre el enlace en Safari.</div>
              ) : error ? (
                <>
                  <div className="banner-warn" style={{ textAlign: 'left' }}>{error}</div>
                  <button type="button" className="btn btn-outline btn-full" style={{ marginTop: 8 }} onClick={() => navigate('/', { replace: true })}>Ir al inicio de sesión</button>
                </>
              ) : (
                <>
                  <button type="button" className="btn btn-primary btn-full btn-lg" disabled={!challenge || busy} onClick={enroll}>
                    {busy ? 'Vinculando…' : 'Activar Face ID / código'}
                  </button>
                  <p className="subtext" style={{ fontSize: 12, marginTop: 4 }}>
                    Se crea una llave de acceso que se guarda en el chip de seguridad de este dispositivo. Nadie más puede usarla.
                  </p>
                </>
              )}
              <div className="auth-foot" style={{ marginTop: 10 }}><Icon.lock /> El código del QR sirve una sola vez y vence en 10 minutos</div>
            </>
          )}
        </div>
      </div>
    </Shell>
  );
}
