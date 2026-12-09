import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from '../components/icons';
import { PageHeader, Section } from '../components/Section';
import { ROLE_LABEL, isAdminRole } from '../lib/domain';
import { Mascot } from '../components/Mascot';
import { useMyDay } from '../data/api';
import { fmtMoney } from '../lib/format';
import { setThemePref, themePref, type ThemePref } from '../lib/theme';

const THEMES: { value: ThemePref; label: string }[] = [
  { value: 'system', label: 'Sistema' },
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Oscuro' },
];

export function AccountPage() {
  const { member, logout } = useAuth();
  const navigate = useNavigate();
  const [pref, setPref] = useState(themePref);
  const day = useMyDay(member?.member_id);
  const show = (v: string) => (day.isLoading ? '…' : day.error ? '—' : v);

  const choose = (p: ThemePref) => {
    setThemePref(p);
    setPref(p);
  };

  return (
    <>
      <PageHeader title="Mi cuenta" />

      {member && (
        <div className="card account-card">
          <div className="account-avatar" aria-hidden="true"><Mascot className="mascot-mini" /></div>
          <div style={{ minWidth: 0 }}>
            <div className="account-name">{member.display_name}</div>
            <div className="account-role">{ROLE_LABEL[member.role]}</div>
          </div>
        </div>
      )}

      {member && (
        <Section icon={<Icon.calendar />} title="Mi día" hint="Lo que llevas hoy desde las 12 de la noche">
          <div className="grid-2">
            <div className="myday-tile">
              <span>Notas creadas</span>
              <strong className="mono">{show(String(day.data?.notes ?? 0))}</strong>
            </div>
            <div className="myday-tile">
              <span>Cobrado{day.data?.payments ? ` · ${day.data.payments} ${day.data.payments === 1 ? 'pago' : 'pagos'}` : ''}</span>
              <strong className="mono ok">{show(fmtMoney(day.data?.collected ?? 0))}</strong>
            </div>
          </div>
        </Section>
      )}

      {isAdminRole(member?.role) && (
        <Link to="/app/ajustes" className="card account-link">
          <span className="account-link-icon" aria-hidden="true"><Icon.navSettings /></span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <strong>Ajustes del negocio</strong>
            <span>Catálogo, precios, personal y datos del negocio</span>
          </span>
          <Icon.chevR />
        </Link>
      )}

      <Section icon={<Icon.moon />} title="Apariencia" hint="Sistema sigue el modo claro u oscuro de tu iPhone">
        <div className="seg seg-3" role="group" aria-label="Apariencia">
          {THEMES.map((t) => (
            <button key={t.value} type="button" className={'seg-btn' + (pref === t.value ? ' active' : '')} aria-pressed={pref === t.value} onClick={() => choose(t.value)}>
              {t.label}
            </button>
          ))}
        </div>
      </Section>

      <button type="button" className="btn btn-outline btn-full btn-lg account-logout"
        onClick={async () => { await logout(); navigate('/', { replace: true }); }}>
        <Icon.logout /> <span>Cerrar sesión</span>
      </button>

      <p className="app-version">Versión {__APP_VERSION__}</p>
    </>
  );
}
