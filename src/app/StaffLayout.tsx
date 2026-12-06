import { useCallback, useEffect, type CSSProperties, type ReactNode } from 'react';
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from '../components/icons';
import { useOrders, useOrdersRealtime } from '../data/api';
import { ROLE_LABEL, isAdminRole, type StaffRole } from '../lib/domain';
import { useToast } from '../components/Toast';
import { initials } from '../lib/format';
import { Shell } from './Shell';

/** Protege rutas por rol. La seguridad real la aplica RLS en el servidor; esto es UX. */
export function RequireRole({ roles, children }: { roles: StaffRole[]; children: ReactNode }) {
  const { ready, role } = useAuth();
  if (!ready) return null;
  if (!role) return <Navigate to="/" replace />;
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
    navigate('/', { replace: true });
    toast('Sesión bloqueada por inactividad');
  }, [logout, navigate, toast]);
  useIdleLock(lock);
  useNavVisibility();
  const { data: orders } = useOrders();
  const active = orders?.filter((o) => o.status !== 'entregado').length ?? 0;
  const isAdmin = isAdminRole(role);
  const { pathname } = useLocation();
  const tabs = isAdmin ? ['/app/nueva', '/app/ordenes', '/app/resumen', '/app/ajustes'] : ['/app/nueva', '/app/ordenes'];
  const userName = member?.display_name || (role ? ROLE_LABEL[role] : '');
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
      userName={userName}
      account={
        <NavLink to="/app/cuenta" className={({ isActive }) => 'avatar-btn' + (isActive ? ' active' : '')} aria-label="Mi cuenta" onClick={() => window.scrollTo({ top: 0 })}>
          {initials(userName)}
        </NavLink>
      }
      nav={
        <nav className={'bottom-nav glass ' + (isAdmin ? 'cols-4' : 'cols-2')} aria-label="Menú principal"
          data-active={activeIndex} style={{ '--active': Math.max(activeIndex, 0) } as CSSProperties}>
          <span className="nav-lens" aria-hidden="true" />
          {item('/app/nueva', <Icon.note />, 'Nueva')}
          {item('/app/ordenes', <Icon.list />, 'Órdenes', active)}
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

/**
 * Muestra u oculta el menú inferior (y mueve la barra de cobro) con un atributo en <html>:
 * - "hidden": al bajar con el dedo; vuelve al subir, cerca del inicio o del final de la página, o al cambiar de pantalla.
 * - "keyboard": mientras se escribe en un campo, para que no tape el teclado.
 */
function useNavVisibility() {
  const { pathname } = useLocation();
  useEffect(() => {
    const root = document.documentElement;
    let lastY = window.scrollY;
    let hidden = false;
    let typing = false;
    const apply = () => {
      if (typing) root.dataset.nav = 'keyboard';
      else if (hidden) root.dataset.nav = 'hidden';
      else delete root.dataset.nav;
    };
    const onScroll = () => {
      const y = window.scrollY;
      const nearBottom = window.innerHeight + y >= document.documentElement.scrollHeight - 40;
      if (y < 60 || nearBottom) hidden = false;
      else if (y - lastY > 8) hidden = true;
      else if (lastY - y > 8) hidden = false;
      else return;
      lastY = y;
      apply();
    };
    const isField = (el: EventTarget | null) =>
      el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement ||
      (el instanceof HTMLInputElement && !['button', 'checkbox', 'radio', 'submit', 'reset', 'range', 'color', 'file', 'date', 'time'].includes(el.type));
    const onFocusIn = (e: FocusEvent) => { if (isField(e.target)) { typing = true; apply(); } };
    // Al pasar de un campo a otro llega focusout y luego focusin: esperamos un instante para no parpadear.
    const onFocusOut = () => window.setTimeout(() => { typing = isField(document.activeElement); apply(); }, 50);
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    apply();
    return () => {
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      delete root.dataset.nav;
    };
  }, [pathname]);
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
