import type { ReactNode } from 'react';
import { Navigate, NavLink, Outlet, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from '../components/icons';
import { useOrders, useOrdersRealtime } from '../data/api';
import { ROLE_LABEL, type StaffRole } from '../lib/domain';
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
  const { role, logout } = useAuth();
  const navigate = useNavigate();
  useOrdersRealtime();
  const { data: orders } = useOrders();
  const active = orders?.filter((o) => o.status !== 'entregado').length ?? 0;
  const isAdmin = role === 'admin';

  const item = (to: string, icon: ReactNode, label: string, badge = 0) => (
    <NavLink to={to} className={({ isActive }) => 'nav-btn' + (isActive ? ' active' : '')} onClick={() => window.scrollTo({ top: 0 })}>
      {icon}
      <span>{label}</span>
      {badge > 0 && <span className="nav-badge">{badge}</span>}
    </NavLink>
  );

  return (
    <Shell
      roleLabel={role ? ROLE_LABEL[role] : ''}
      onSwitchRole={async () => {
        await logout();
        navigate('/', { replace: true });
      }}
      nav={
        <nav className={'bottom-nav ' + (isAdmin ? 'cols-4' : 'cols-2')} aria-label="Menú principal">
          {item('/app/nueva', <Icon.note />, isAdmin ? 'Nueva' : 'Nueva Nota')}
          {item('/app/pedidos', <Icon.list />, 'Pedidos', active)}
          {isAdmin && item('/app/resumen', <Icon.chart />, 'Resumen')}
          {isAdmin && item('/app/ajustes', <Icon.cog />, 'Ajustes')}
        </nav>
      }
    >
      <Outlet />
    </Shell>
  );
}
