import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from '../components/icons';
import { PageHeader, Section } from '../components/Section';
import { ROLE_LABEL } from '../lib/domain';
import { Mascot } from '../components/Mascot';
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
