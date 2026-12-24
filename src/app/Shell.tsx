import type { ReactNode } from 'react';
import { Icon } from '../components/icons';
import { Lights, Snow } from '../components/Christmas';
import { Logo } from '../components/Logo';
import { firstName, greeting } from '../lib/format';
import { usePublicSettings } from '../data/api';

interface ShellProps {
  /** Texto bajo la marca (rol). Sin él no se muestra la barra superior. */
  roleLabel?: string;
  /** Nombre de la sesión: reemplaza la marca por un saludo personalizado. */
  userName?: string;
  onSwitchRole?: () => void;
  /** Acceso a la cuenta (mascota) junto al saludo. */
  account?: ReactNode;
  /** Cápsula derecha del encabezado. Sin ella se muestra la fecha. */
  corner?: ReactNode;
  nav?: ReactNode;
  children: ReactNode;
}

export function Shell({ roleLabel, userName, onSwitchRole, account, corner, nav, children }: ShellProps) {
  const { data: s } = usePublicSettings();
  const showBar = !!(roleLabel || userName);
  return (
    <div className="app-shell">
      <Snow />
      {showBar && (
        <header className={'top-bar ' + (userName ? 'split' : 'glass')}>
          <div className={'brand-lockup' + (userName ? ' glass' : '')}>
            {/* Con sesión, la mascota (Mi cuenta) va junto al saludo en lugar del logo. */}
            {userName ? account : <Logo size={30} />}
            <div className="brand-text">
              {userName ? (
                <>
                  <div className="greet-sub">{greeting()}</div>
                  <div className="greet-name">{firstName(userName)}</div>
                </>
              ) : (
                <>
                  <div className="brand-name">{s?.short_name || 'BurbuClean'}</div>
                  <div className="brand-role"><span className="live-dot" /><span>{roleLabel}</span></div>
                </>
              )}
            </div>
          </div>
          <div className={'top-bar-end' + (userName ? ' glass' : '') + (corner ? ' is-round' : '')}>
            {userName && (corner ?? <TodayLabel />)}
            {onSwitchRole && (
              <button type="button" className="btn btn-ghost btn-xs" onClick={onSwitchRole} aria-label="Cerrar sesión">
                <Icon.logout /> <span>Salir</span>
              </button>
            )}
          </div>
        </header>
      )}
      {showBar && <Lights />}
      <main className={'main-content' + (nav ? '' : ' no-nav')} style={showBar ? undefined : { padding: 0 }}>
        {children}
      </main>
      {nav}
    </div>
  );
}

/** Fecha de hoy en dos líneas, alineada a la derecha: «Sábado» / «5 de diciembre». */
function TodayLabel({ now = new Date() }: { now?: Date }) {
  const weekday = now.toLocaleDateString('es-MX', { weekday: 'long' });
  return (
    <time className="today-label" dateTime={now.toISOString().slice(0, 10)}>
      <span className="greet-sub">{weekday.charAt(0).toUpperCase() + weekday.slice(1)}</span>
      <span className="today-date">{now.toLocaleDateString('es-MX', { day: 'numeric', month: 'long' })}</span>
    </time>
  );
}

