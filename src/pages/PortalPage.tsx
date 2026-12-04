import { useEffect, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Shell } from '../app/Shell';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from '../components/icons';
import { Logo } from '../components/Logo';
import { usePublicSettings } from '../data/api';
import { fmtPhone } from '../lib/format';

function RoleCard({ icon, bg, fg, title, desc, onClick }: { icon: ReactNode; bg: string; fg: string; title: string; desc: string; onClick: () => void }) {
  return (
    <button type="button" className="role-card" onClick={onClick}>
      <div className="role-icon" style={{ background: bg, color: fg }}>{icon}</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 15.5, fontWeight: 700 }}>{title}</div>
        <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{desc}</div>
      </div>
      <span style={{ color: 'var(--text-light)' }}><Icon.chevR /></span>
    </button>
  );
}

export function PortalPage() {
  const navigate = useNavigate();
  const { role } = useAuth();
  const { data: s } = usePublicSettings();

  // Personal con sesión activa entra directo a su panel.
  useEffect(() => {
    if (role) navigate('/app/nueva', { replace: true });
  }, [role, navigate]);

  return (
    <Shell>
      <div className="portal-wrap">
        <div className="portal-hero">
          <Logo size={64} />
          <div>
            <h1 className="h1" style={{ color: 'var(--brand-blue)' }}>{s?.short_name || 'Burbuclean'}</h1>
            <p className="subtext" style={{ fontWeight: 600 }}>Lavandería &amp; Planchaduría</p>
          </div>
        </div>

        <div className="stack-sm">
          <RoleCard icon={<Icon.user />} bg="var(--brand-ice)" fg="var(--brand-blue)" title="Cliente" desc="Consulta tu pedido y guarda tu nota PNG" onClick={() => navigate('/cliente')} />
          <RoleCard icon={<Icon.briefcase />} bg="#E0F2FE" fg="#0369A1" title="Empleado" desc="Crear notas, mover etapas y enviar por WhatsApp" onClick={() => navigate('/acceso/empleado')} />
          <RoleCard icon={<Icon.shield />} bg="#ECFDF5" fg="#047857" title="Administrador" desc="Control total, ingresos, catálogo y PINs" onClick={() => navigate('/acceso/admin')} />
        </div>

        {s && (s.address || s.whatsapp) && (
          <div className="card" style={{ padding: '13px 14px', textAlign: 'center' }}>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-2)' }}>{s.address}</div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3 }}>{s.hours}</div>
            <div className="row-wrap" style={{ justifyContent: 'center', marginTop: 10 }}>
              {s.whatsapp && (
                <a href={`https://wa.me/521${s.whatsapp}`} target="_blank" rel="noopener noreferrer" className="btn btn-sky btn-xs">
                  <Icon.wa /> WhatsApp {fmtPhone(s.whatsapp)}
                </a>
              )}
              {s.catalog_url && (
                <a href={s.catalog_url} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-xs"><Icon.ext /> Catálogo</a>
              )}
            </div>
          </div>
        )}
      </div>
    </Shell>
  );
}
