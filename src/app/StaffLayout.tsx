import { useCallback, useEffect, type CSSProperties, type ReactNode } from 'react';
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from '../components/icons';
import { useOrders, useOrdersRealtime } from '../data/api';
import { ROLE_LABEL, isAdminRole, type StaffRole } from '../lib/domain';
import { useToast } from '../components/Toast';
import { Shell } from './Shell';

/** Protege rutas por rol. La seguridad real la aplica RLS en el servidor; esto es UX. */
export function RequireRole({ roles, children }: { roles: StaffRole[]; children: ReactNode }) {
  const { ready, role } = useAuth();
  if (!ready) return null;
  if (!role) return <Navigate to="/entrar" replace />;
  if (!roles.includes(role)) return <Navigate to="/app/nueva" replace />;
  return <>{children}</>;
}

export function StaffLayout() {
  const { role, member, logout } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  useOrdersRealtime();

  const lock = useCallback(async () => {
    await logout();
    navigate('/entrar', { replace: true });
    toast('Sesión bloqueada por inactividad');
  }, [logout, navigate, toast]);
  useIdleLock(lock);
  const { data: orders } = useOrders();
  const active = orders?.filter((o) => o.status !== 'entregado').length ?? 0;
  const isAdmin = isAdminRole(role);
  const { pathname } = useLocation();
  const tabs = isAdmin ? ['/app/nueva', '/app/pedidos', '/app/resumen', '/app/ajustes'] : ['/app/nueva', '/app/pedidos'];
  const activeIndex = tabs.findIndex((t) => pathname.startsWith(t));

  const item = (to: string, icon: ReactNode, label: string, badge = 0) => (
    <NavLink to={to} className={({ isActive }) => 'nav-btn' + (isActive ? ' active' : '')} onClick={() => window.scrollTo({ top: 0 })}>
      {icon}
      <span>{label}</span>
      {badge > 0 && <span className="nav-badge">{badge}</span>}
    </NavLink>
  );

  return (
    <Shell
      roleLabel={role ? `${member?.display_name ?? ''} · ${ROLE_LABEL[role]}` : ''}
      onSwitchRole={async () => {
        await logout();
        navigate('/entrar', { replace: true });
      }}
      nav={
        <nav className={'bottom-nav glass ' + (isAdmin ? 'cols-4' : 'cols-2')} aria-label="Menú principal"
          data-active={activeIndex} style={{ '--active': Math.max(activeIndex, 0) } as CSSProperties}>
          <span className="nav-lens" aria-hidden="true" />
          {item('/app/nueva', <Icon.note />, isAdmin ? 'Nueva' : 'Nueva Nota')}
          {item('/app/pedidos', <Icon.list />, 'Pedidos', active)}
          {isAdmin && item('/app/resumen', <Icon.chart />, 'Resumen')}
          {isAdmin && item('/app/ajustes', <Icon.cog />, 'Ajustes')}
        </nav>
      }
    >
      <div key={pathname} className="page page-enter">
        <Outlet />
      </div>
    </Shell>
  );
}

const IDLE_MS = 15 * 60_000;

/** Cierra la sesión tras 15 min sin uso (p. ej. el celular olvidado en el mostrador). */
function useIdleLock(onIdle: () => void) {
  useEffect(() => {
    let last = Date.now();
    const bump = () => { last = Date.now(); };
    const check = () => {
      if (Date.now() - last > IDLE_MS) onIdle();
    };
    const events = ['pointerdown', 'keydown', 'touchstart', 'scroll'] as const;
    events.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    document.addEventListener('visibilitychange', check);
    const id = window.setInterval(check, 30_000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, bump));
      document.removeEventListener('visibilitychange', check);
      window.clearInterval(id);
    };
  }, [onIdle]);
}
