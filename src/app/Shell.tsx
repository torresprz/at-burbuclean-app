import type { ReactNode } from 'react';
import { Logo } from '../components/Logo';
import { usePublicSettings } from '../data/api';

interface ShellProps {
  /** Texto bajo la marca (rol). Sin él no se muestra la barra superior. */
  roleLabel?: string;
  onSwitchRole?: () => void;
  nav?: ReactNode;
  children: ReactNode;
}

export function Shell({ roleLabel, onSwitchRole, nav, children }: ShellProps) {
  const { data: s } = usePublicSettings();
  return (
    <div className="app-shell">
      {roleLabel && (
        <header className="top-bar">
          <div className="brand-lockup">
            <Logo size={30} />
            <div className="brand-text">
              <div className="brand-name">{s?.short_name || 'Burbuclean'}</div>
              <div className="brand-role"><span className="live-dot" /><span>{roleLabel}</span></div>
            </div>
          </div>
          {onSwitchRole && <button type="button" className="btn btn-outline btn-xs" onClick={onSwitchRole}>Cambiar rol</button>}
        </header>
      )}
      <main className={'main-content' + (nav ? '' : ' no-nav')} style={roleLabel ? undefined : { padding: 0 }}>
        {children}
      </main>
      {nav}
    </div>
  );
}
