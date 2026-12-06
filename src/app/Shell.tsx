import type { ReactNode } from 'react';
import { Icon } from '../components/icons';
import { Logo } from '../components/Logo';
import { usePublicSettings } from '../data/api';

interface ShellProps {
  /** Texto bajo la marca (rol). Sin él no se muestra la barra superior. */
  roleLabel?: string;
  /** Nombre de la sesión: reemplaza la marca por un saludo personalizado. */
  userName?: string;
  onSwitchRole?: () => void;
  /** Acceso a la cuenta (círculo con iniciales) a la derecha del encabezado. */
  account?: ReactNode;
  nav?: ReactNode;
  children: ReactNode;
}

export function Shell({ roleLabel, userName, onSwitchRole, account, nav, children }: ShellProps) {
  const { data: s } = usePublicSettings();
  const showBar = !!(roleLabel || userName);
  return (
    <div className="app-shell">
      {showBar && (
        <header className="top-bar glass">
          <div className="brand-lockup">
            <Logo size={30} />
            <div className="brand-text">
              {userName ? (
                <>
                  <div className="greet-sub">{greeting()}</div>
                  <div className="greet-name">{firstName(userName)}</div>
                </>
              ) : (
                <>
                  <div className="brand-name">{s?.short_name || 'Burbuclean'}</div>
                  <div className="brand-role"><span className="live-dot" /><span>{roleLabel}</span></div>
                </>
              )}
            </div>
          </div>
          <div className="top-bar-end">
            {userName && <TodayLabel />}
            {account}
            {onSwitchRole && (
              <button type="button" className="btn btn-ghost btn-xs" onClick={onSwitchRole} aria-label="Cerrar sesión">
                <Icon.logout /> <span>Salir</span>
              </button>
            )}
          </div>
        </header>
      )}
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

function greeting(now = new Date()): string {
  const h = now.getHours();
  return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
}

const firstName = (full: string) => full.trim().split(/\s+/)[0] || full;
