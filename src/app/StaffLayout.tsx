import { lazy, Suspense, useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { Navigate, NavLink, Outlet, useLocation, useNavigate, useOutletContext } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from '../components/icons';
import { useAlerts } from '../data/alerts';
import { useOrders, useOrdersRealtime } from '../data/api';
import { cleanExpiredPhotos } from '../data/photos';
import { ROLE_LABEL, isAdminRole, workForToday, type StaffRole } from '../lib/domain';
import { useToast } from '../components/Toast';
import { todayISO } from '../lib/format';
import { Mascot } from '../components/Mascot';
import { Shell } from './Shell';

/** Protege rutas por rol. La seguridad real la aplica RLS en el servidor; esto es UX. */
export function RequireRole({ roles, children }: { roles: StaffRole[]; children: ReactNode }) {
  const { ready, role } = useAuth();
  if (!ready) return null;
  if (!role) return <Navigate to="/" replace />;
  if (!roles.includes(role)) return <Navigate to="/app/ordenes" replace />;
  return <>{children}</>;
}

const AlertsSheet = lazy(() => import('../components/AlertsSheet').then((m) => ({ default: m.AlertsSheet })));

export interface SearchContext { searching: boolean; setSearching: (open: boolean) => void }
interface StaffContext extends SearchContext { openAlerts: () => void }

/** «/app/avisos», el enlace de la notificación de cada mañana: abre los avisos sobre Órdenes. */
export function OpenAlerts() {
  const { openAlerts } = useOutletContext<StaffContext>();
  useEffect(openAlerts, [openAlerts]);
  return <Navigate to="/app/ordenes" replace />;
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
  const canClean = isAdminRole(role);
  useEffect(() => {
    if (canClean) void cleanExpiredPhotos(todayISO());
  }, [canClean]);
  const { data: orders } = useOrders();
  const work = workForToday(orders ?? [], todayISO(0));
  const dueToday = work.late.length + work.today.length;
  const { unread } = useAlerts();
  const isAdmin = isAdminRole(role);
  const { pathname } = useLocation();
  // En Órdenes, junto a la campana, una lupa despliega el buscador y los filtros.
  const [searching, setSearching] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const openAlerts = useCallback(() => setAlertsOpen(true), []);
  const closeAlerts = useCallback(() => setAlertsOpen(false), []);
  const inOrders = pathname === '/app/ordenes';
  const tabs: NavTab[] = [
    { to: '/app/ordenes', icon: <Icon.navOrders />, label: 'Órdenes', badge: dueToday },
    { to: '/app/clientes', icon: <Icon.navCustomers />, label: 'Clientes' },
    ...(isAdmin ? [
      { to: '/app/resumen', icon: <Icon.navSummary />, label: 'Resumen' },
      { to: '/app/ajustes', icon: <Icon.navSettings />, label: 'Ajustes' },
    ] : []),
  ];
  // «Nueva orden» va al centro del menú como burbuja de vidrio (siempre hay un número par de los demás).
  tabs.splice(tabs.length / 2, 0, { to: '/app/nueva', icon: <Icon.plus />, label: 'Nueva orden', plus: true });
  const userName = member?.display_name || (role ? ROLE_LABEL[role] : '');

  return (
    <Shell
      userName={userName}
      account={
        <NavLink to="/app/cuenta" className={({ isActive }) => 'avatar-btn' + (isActive ? ' active' : '')} aria-label="Mi cuenta" onClick={() => window.scrollTo({ top: 0 })}>
          <Mascot className="mascot-mini" />
        </NavLink>
      }
      corner={<>
        {inOrders && (
          <button type="button" className="corner-btn" aria-label={searching ? 'Cerrar búsqueda' : 'Buscar y filtrar'} aria-expanded={searching} onClick={() => setSearching(!searching)}>
            {searching ? <Icon.x /> : <Icon.search />}
          </button>
        )}
        <button type="button" className="corner-btn" aria-haspopup="dialog" aria-label={unread ? `Avisos, ${unread} sin revisar` : 'Avisos'} onClick={openAlerts}>
          <Icon.navBell />
          {!!unread && <span className="nav-badge" aria-hidden="true">{unread}</span>}
        </button>
      </>}
      nav={<BottomNav tabs={tabs} />}
    >
      <div key={pathname} className="page page-enter">
        <Outlet context={{ searching, setSearching, openAlerts } satisfies StaffContext} />
      </div>
      {alertsOpen && <Suspense fallback={null}><AlertsSheet onClose={closeAlerts} /></Suspense>}
    </Shell>
  );
}

/**
 * Muestra u oculta el menú inferior (y mueve la barra de cobro) con un atributo en <html>:
 * - "compact": al bajar con el dedo el menú se encoge; recupera su tamaño al subir, cerca del inicio o del final de la página, o al cambiar de pantalla.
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
      else if (hidden) root.dataset.nav = 'compact';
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

interface NavTab { to: string; icon: ReactNode; label: string; badge?: number; plus?: boolean }

/**
 * Menú inferior solo con íconos. Se usa tocando o deslizando el dedo:
 * la lente sigue al dedo y al soltar abre la opción que quedó debajo.
 */
function BottomNav({ tabs }: { tabs: NavTab[] }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const activeIndex = tabs.findIndex((t) => pathname.startsWith(t.to));
  const [drag, setDrag] = useState<number | null>(null);
  const start = useRef<{ x: number; id: number } | null>(null);

  // Posición del dedo → índice continuo (0 … n-1) para que la lente lo siga.
  const indexAt = (el: HTMLElement, clientX: number) => {
    const r = el.getBoundingClientRect();
    const slot = (r.width - 12) / tabs.length;
    return Math.min(Math.max((clientX - r.left - 6) / slot - 0.5, 0), tabs.length - 1);
  };

  const onPointerDown = (e: PointerEvent<HTMLElement>) => { start.current = { x: e.clientX, id: e.pointerId }; };
  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    if (!start.current || start.current.id !== e.pointerId) return;
    if (drag === null) {
      if (Math.abs(e.clientX - start.current.x) < 8) return;
      // Desde aquí es un deslizamiento: capturamos el dedo y el toque ya no cuenta como clic en el ícono.
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    setDrag(indexAt(e.currentTarget, e.clientX));
  };
  const onPointerEnd = (e: PointerEvent<HTMLElement>) => {
    if (drag !== null) {
      const tab = tabs[Math.round(indexAt(e.currentTarget, e.clientX))];
      if (tab && !pathname.startsWith(tab.to)) { navigate(tab.to); window.scrollTo({ top: 0 }); }
    }
    start.current = null;
    setDrag(null);
  };

  const lens = drag ?? Math.max(activeIndex, 0);
  const hover = drag === null ? -1 : Math.round(drag);
  return (
    <nav className={`bottom-nav glass cols-${tabs.length}` + (drag !== null ? ' dragging' : '') + (tabs[drag === null ? activeIndex : hover]?.plus ? ' on-plus' : '')} aria-label="Menú principal"
      data-active={drag === null ? activeIndex : hover} style={{ '--active': lens } as CSSProperties}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
      <span className="nav-lens" aria-hidden="true" />
      {tabs.map((t, i) => (
        <NavLink key={t.to} to={t.to} aria-label={t.badge ? `${t.label}, ${t.badge} pendientes` : t.label} title={t.label}
          className={({ isActive }) => 'nav-btn' + (t.plus ? ' nav-plus' : '') + ((hover === -1 ? isActive : hover === i) ? ' active' : '')}
          onClick={() => window.scrollTo({ top: 0 })}>
          {t.plus ? <span className="nav-plus-bubble">{t.icon}</span> : t.icon}
          {!!t.badge && <span className="nav-badge" aria-hidden="true">{t.badge}</span>}
        </NavLink>
      ))}
    </nav>
  );
}

const IDLE_MS = 15 * 60_000;

/** Cierra la sesión tras 15 min sin uso (p. ej. el celular olvidado en el mostrador). */
function useIdleLock(onIdle: () => Promise<void>) {
  // Al volver a la app coinciden el temporizador y visibilitychange: solo el primero cierra la sesión.
  const locking = useRef(false);
  useEffect(() => {
    let last = Date.now();
    const bump = () => { last = Date.now(); };
    const check = () => {
      if (locking.current || Date.now() - last <= IDLE_MS) return;
      locking.current = true;
      // Si el cierre falla, se vuelve a intentar en la siguiente revisión.
      onIdle().catch(() => { locking.current = false; });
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
