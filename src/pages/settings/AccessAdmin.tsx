import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import QRCode from 'qrcode';
import { useAuth } from '../../auth/AuthProvider';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { Icon } from '../../components/icons';
import { Sheet, SheetHeader } from '../../components/Sheet';
import { useToast } from '../../components/Toast';
import {
  useCreateEnrollment,
  useCreateMember,
  useGenerateRecoveryCodes,
  useRevokePasskey,
  useSetPinLogin,
  useSetPins,
  useStaffOverview,
  useUpdateMember,
  type StaffMember,
} from '../../data/api';
import { copyText } from '../../lib/clipboard';
import { ROLE_LABEL } from '../../lib/domain';
import { fmtTimestamp } from '../../lib/format';
import { errorMessage } from '../../lib/supabase';

interface Enrollment { member: StaffMember; token: string; expiresAt: string }

const enrollUrl = (token: string) => `${location.origin}${location.pathname}#/vincular/${token}`;

export function AccessAdmin() {
  const toast = useToast();
  const navigate = useNavigate();
  const { logout } = useAuth();
  const { data: ov, isLoading, error } = useStaffOverview(true);
  const createEnrollment = useCreateEnrollment();
  const setPinLogin = useSetPinLogin();
  const revoke = useRevokePasskey();
  const genCodes = useGenerateRecoveryCodes();

  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [editing, setEditing] = useState<StaffMember | 'new' | null>(null);
  const [toRevoke, setToRevoke] = useState<{ id: string; label: string; name: string } | null>(null);
  const [confirmPin, setConfirmPin] = useState<boolean | null>(null);
  const [confirmCodes, setConfirmCodes] = useState(false);
  const [codes, setCodes] = useState<string[] | null>(null);

  if (isLoading) return <div className="card"><div className="skeleton" style={{ height: 180 }} /></div>;
  if (error || !ov) return <div className="card empty-state">{errorMessage(error, 'No se pudo cargar Accesos.')}</div>;

  const me = ov.members.find((m) => m.id === ov.current_member_id);
  const myDevices = me?.devices.length ?? 0;
  const onPasskey = ov.current_method === 'passkey';

  const startEnrollment = (member: StaffMember, here = false) => {
    createEnrollment.mutate(member.id, {
      onSuccess: ({ token, expires_at }) => {
        if (here) navigate(`/vincular/${token}`);
        else setEnrollment({ member, token, expiresAt: expires_at });
      },
      onError: (err) => toast(errorMessage(err), true),
    });
  };

  const applyPinLogin = (enabled: boolean) => {
    setPinLogin.mutate(enabled, {
      onSuccess: () => { toast(enabled ? 'Acceso con PIN reactivado' : 'Acceso con PIN desactivado'); setConfirmPin(null); },
      onError: (err) => toast(errorMessage(err), true),
    });
  };

  const doRevoke = () => {
    if (!toRevoke) return;
    revoke.mutate(toRevoke.id, {
      onSuccess: () => { toast('Dispositivo revocado'); setToRevoke(null); },
      onError: (err) => toast(errorMessage(err), true),
    });
  };

  const doCodes = () => {
    genCodes.mutate(undefined, {
      onSuccess: (list) => { setCodes(list); setConfirmCodes(false); },
      onError: (err) => toast(errorMessage(err), true),
    });
  };

  return (
    <>
      {/* Paso a paso para pasar del PIN compartido a passkeys */}
      {ov.pin_login_enabled ? (
        <div className="card stack-sm">
          <div className="section-title"><span>Activar acceso con Face ID</span></div>
          <p className="subtext" style={{ fontSize: 12.5 }}>Mientras el PIN esté activo, cualquiera que lo conozca puede entrar. Sigue los pasos para desactivarlo sin quedarte fuera.</p>
          <Step done={myDevices > 0} n={1} title="Vincula tu dispositivo" desc="Crea tu llave de acceso con Face ID en este celular.">
            <button type="button" className="btn btn-primary btn-xs" disabled={!me || createEnrollment.isPending} onClick={() => me && startEnrollment(me, true)}>
              <Icon.faceId size={16} /> Vincular este dispositivo
            </button>
          </Step>
          <Step done={onPasskey} n={2} title="Entra con Face ID" desc="Comprueba que tu llave de acceso funciona.">
            <button type="button" className="btn btn-outline btn-xs" disabled={myDevices === 0}
              onClick={async () => { await logout(); navigate('/', { replace: true }); }}>
              Salir y entrar con Face ID
            </button>
          </Step>
          <Step done={false} n={3} title="Desactiva el PIN" desc="Vincula antes el iPhone del empleado (abajo, en Personas).">
            <button type="button" className="btn btn-danger btn-xs" disabled={!onPasskey} onClick={() => setConfirmPin(false)}>Desactivar PIN</button>
          </Step>
        </div>
      ) : (
        <div className="card row-between" style={{ gap: 10 }}>
          <div className="row-wrap" style={{ gap: 10 }}>
            <span style={{ color: 'var(--ok)' }}><Icon.shield /></span>
            <div>
              <strong style={{ fontSize: 14 }}>Solo llaves de acceso</strong>
              <div className="subtext" style={{ fontSize: 12 }}>El acceso con PIN está desactivado.</div>
            </div>
          </div>
          <button type="button" className="link-btn" onClick={() => setConfirmPin(true)}>Reactivar PIN</button>
        </div>
      )}

      {/* Personas y dispositivos */}
      <div className="card stack-sm">
        <div className="row-between">
          <div className="section-title" style={{ margin: 0 }}><span>Personas</span></div>
          <button type="button" className="btn btn-primary btn-xs" onClick={() => setEditing('new')}><Icon.plus /> Agregar</button>
        </div>
        {ov.members.map((m) => (
          <div key={m.id} style={{ paddingTop: 10, borderTop: '1px solid var(--border)', opacity: m.active ? 1 : 0.55 }}>
            <div className="row-between" style={{ gap: 8 }}>
              <div className="row-wrap" style={{ gap: 10, minWidth: 0 }}>
                <div className="role-icon" style={{ width: 38, height: 38, background: 'var(--brand-ice)', color: 'var(--brand-blue)', fontWeight: 800 }}>{initials(m.display_name)}</div>
                <div style={{ minWidth: 0 }}>
                  <div className="row-wrap" style={{ gap: 6 }}>
                    <strong style={{ fontSize: 14 }}>{m.display_name}</strong>
                    <span className={'role-tag ' + m.role}>{ROLE_LABEL[m.role]}</span>
                    {m.id === ov.current_member_id && <span className="role-tag employee">Tú</span>}
                    {!m.active && <span className="role-tag employee">Inactivo</span>}
                  </div>
                  <div className="subtext" style={{ fontSize: 11.5 }}>{m.devices.length === 1 ? '1 dispositivo' : `${m.devices.length} dispositivos`}</div>
                </div>
              </div>
              <button type="button" className="btn-icon" aria-label={`Editar ${m.display_name}`} onClick={() => setEditing(m)}><Icon.edit /></button>
            </div>
            {m.devices.map((d) => (
              <div key={d.id} className="device-row">
                <Icon.phone />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600 }}>{d.label || 'Dispositivo'}</div>
                  <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>{d.last_used_at ? `Último uso: ${fmtTimestamp(d.last_used_at)}` : 'Sin uso todavía'}</div>
                </div>
                <button type="button" className="btn btn-outline btn-xs" onClick={() => setToRevoke({ id: d.id, label: d.label, name: m.display_name })}>Revocar</button>
              </div>
            ))}
            {m.active && (
              <button type="button" className="btn btn-sky btn-xs" style={{ marginTop: 8 }} disabled={createEnrollment.isPending} onClick={() => startEnrollment(m)}>
                <Icon.qr /> Vincular dispositivo
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Códigos de recuperación */}
      <div className="card stack-sm">
        <div className="section-title"><span>Códigos de recuperación</span><span>{ov.recovery_codes_left} disponibles</span></div>
        <p className="subtext" style={{ fontSize: 12.5 }}>Si pierdes tu celular, entra con uno de estos códigos y vincula el nuevo. Guárdalos fuera del teléfono (impresos o en otro dispositivo).</p>
        <button type="button" className="btn btn-outline btn-sm" disabled={genCodes.isPending}
          onClick={() => (ov.recovery_codes_left > 0 ? setConfirmCodes(true) : doCodes())}>
          <Icon.key /> {ov.recovery_codes_left > 0 ? 'Generar códigos nuevos' : 'Generar códigos'}
        </button>
      </div>

      {ov.pin_login_enabled && <PinsForm defaults={ov.pins_are_default} />}

      <EnrollmentSheet key={enrollment?.token ?? 'none'} enrollment={enrollment} isMe={enrollment?.member.id === ov.current_member_id} onClose={() => setEnrollment(null)} />
      <MemberSheet value={editing} onClose={() => setEditing(null)} onCreated={(m) => { setEditing(null); startEnrollment(m); }} />

      <Sheet open={!!codes} onClose={() => setCodes(null)} label="Códigos de recuperación">
        <SheetHeader title="Tus códigos de recuperación" subtitle="Se muestran solo esta vez" onClose={() => setCodes(null)} />
        <div className="stack-sm">
          <div className="code-grid">{codes?.map((c) => <span key={c}>{c}</span>)}</div>
          <button type="button" className="btn btn-primary btn-full" onClick={async () => {
            toast((await copyText((codes ?? []).join('\n'))) ? 'Códigos copiados' : 'No se pudo copiar', false);
          }}><Icon.copy /> Copiar todos</button>
          <p className="subtext" style={{ fontSize: 12 }}>Cada código funciona una sola vez. Los códigos anteriores dejaron de servir.</p>
        </div>
      </Sheet>

      <ConfirmSheet open={!!toRevoke} title="¿Revocar dispositivo?" confirmLabel="Revocar" busy={revoke.isPending} onConfirm={doRevoke} onClose={() => setToRevoke(null)}>
        <strong>{toRevoke?.name}</strong> ya no podrá entrar desde <strong>{toRevoke?.label || 'ese dispositivo'}</strong>. Si tiene la app abierta, se cerrará su sesión.
      </ConfirmSheet>
      <ConfirmSheet open={confirmPin !== null} title={confirmPin ? '¿Reactivar el PIN?' : '¿Desactivar el PIN?'} confirmLabel={confirmPin ? 'Reactivar' : 'Desactivar'}
        busy={setPinLogin.isPending} onConfirm={() => applyPinLogin(!!confirmPin)} onClose={() => setConfirmPin(null)}>
        {confirmPin
          ? 'Cualquiera con el PIN podrá volver a entrar. Úsalo solo de forma temporal.'
          : 'Desde ahora solo se podrá entrar con llave de acceso desde dispositivos vinculados. Se cerrarán las sesiones que entraron con PIN.'}
      </ConfirmSheet>
      <ConfirmSheet open={confirmCodes} title="¿Generar códigos nuevos?" confirmLabel="Generar" busy={genCodes.isPending} onConfirm={doCodes} onClose={() => setConfirmCodes(false)}>
        Los {ov.recovery_codes_left} códigos que te quedan dejarán de funcionar.
      </ConfirmSheet>
    </>
  );
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?';
}

function Step({ n, title, desc, done, children }: { n: number; title: string; desc: string; done: boolean; children: React.ReactNode }) {
  return (
    <div className="row-between" style={{ gap: 10, padding: '8px 0', borderTop: '1px solid var(--divider)', alignItems: 'flex-start' }}>
      <div className="row-wrap" style={{ gap: 10, alignItems: 'flex-start', flexWrap: 'nowrap' }}>
        <span className="mono" style={{
          width: 24, height: 24, borderRadius: 999, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 800,
          background: done ? 'var(--ok-bg)' : 'var(--bg)', color: done ? 'var(--ok)' : 'var(--text-2)', border: '1px solid var(--border)',
        }}>{done ? '✓' : n}</span>
        <div>
          <div style={{ fontWeight: 700, fontSize: 13.5 }}>{title}</div>
          <div className="subtext" style={{ fontSize: 11.5 }}>{desc}</div>
        </div>
      </div>
      {!done && <div style={{ flexShrink: 0 }}>{children}</div>}
    </div>
  );
}

function EnrollmentSheet({ enrollment, isMe, onClose }: { enrollment: Enrollment | null; isMe: boolean; onClose: () => void }) {
  const toast = useToast();
  const navigate = useNavigate();
  const [qr, setQr] = useState('');
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!enrollment) return;
    let alive = true;
    void QRCode.toDataURL(enrollUrl(enrollment.token), { margin: 1, width: 440, errorCorrectionLevel: 'M', color: { dark: '#0B2545', light: '#FFFFFF' } })
      .then((url) => { if (alive) setQr(url); });
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { alive = false; window.clearInterval(id); };
  }, [enrollment]);

  const left = enrollment ? Math.max(0, Math.floor((new Date(enrollment.expiresAt).getTime() - now) / 1000)) : 0;
  const mmss = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  const url = enrollment ? enrollUrl(enrollment.token) : '';

  return (
    <Sheet open={!!enrollment} onClose={onClose} label="Vincular dispositivo">
      <SheetHeader title={`Vincular dispositivo de ${enrollment?.member.display_name ?? ''}`} subtitle="Escanea el código con la cámara del iPhone" onClose={onClose} />
      <div className="stack-sm" style={{ alignItems: 'center', textAlign: 'center' }}>
        <div className="qr-frame">{qr ? <img src={qr} alt="Código QR de vinculación" /> : <div className="skeleton" style={{ width: 220, height: 220 }} />}</div>
        <div className={'mono'} style={{ fontWeight: 800, color: left ? 'var(--brand-blue)' : 'var(--danger, #DC2626)' }}>
          {left ? `Vence en ${mmss}` : 'Venció. Genera uno nuevo.'}
        </div>
        <ol className="subtext" style={{ textAlign: 'left', fontSize: 12.5, paddingLeft: 18, margin: 0 }}>
          <li>Abre la <strong>Cámara</strong> del iPhone y apunta al código.</li>
          <li>Toca el enlace y luego <strong>Activar Face ID / código</strong>.</li>
          <li>Listo. Desde ese momento entra con su llave de acceso.</li>
        </ol>
        <div className="grid-2" style={{ width: '100%' }}>
          <button type="button" className="btn btn-outline btn-sm" disabled={!left} onClick={async () => toast((await copyText(url)) ? 'Enlace copiado' : 'No se pudo copiar')}>
            <Icon.copy /> Copiar enlace
          </button>
          <a className="btn btn-wa btn-sm" href={`https://wa.me/?text=${encodeURIComponent(`Vincula tu iPhone a BurbuClean (vence en 10 min): ${url}`)}`} target="_blank" rel="noopener noreferrer">
            <Icon.wa /> WhatsApp
          </a>
        </div>
        {isMe && (
          <button type="button" className="btn btn-primary btn-full" disabled={!left} onClick={() => enrollment && navigate(`/vincular/${enrollment.token}`)}>
            <Icon.faceId size={16} /> Usar en este dispositivo
          </button>
        )}
        <p className="subtext" style={{ fontSize: 11.5 }}>El enlace sirve una sola vez. No lo compartas con nadie más.</p>
      </div>
    </Sheet>
  );
}

function MemberSheet({ value, onClose, onCreated }: { value: StaffMember | 'new' | null; onClose: () => void; onCreated: (m: StaffMember) => void }) {
  return (
    <Sheet open={!!value} onClose={onClose} label={value === 'new' ? 'Agregar persona' : 'Editar persona'}>
      {value && <MemberForm key={value === 'new' ? 'new' : value.id} member={value === 'new' ? null : value} onClose={onClose} onCreated={onCreated} />}
    </Sheet>
  );
}

function MemberForm({ member, onClose, onCreated }: { member: StaffMember | null; onClose: () => void; onCreated: (m: StaffMember) => void }) {
  const toast = useToast();
  const create = useCreateMember();
  const update = useUpdateMember();
  const [name, setName] = useState(member?.display_name ?? '');
  const [role, setRole] = useState<'admin' | 'employee'>(member?.role === 'admin' ? 'admin' : 'employee');
  const [active, setActive] = useState(member?.active ?? true);
  const busy = create.isPending || update.isPending;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return toast('Escribe un nombre', true);
    if (member) {
      update.mutate({ id: member.id, name: n, active }, {
        onSuccess: () => { toast('Cambios guardados'); onClose(); },
        onError: (err) => toast(errorMessage(err), true),
      });
    } else {
      create.mutate({ name: n, role }, {
        onSuccess: (id) => { toast(`${n} agregado`); onCreated({ id, display_name: n, role, active: true, devices: [] }); },
        onError: (err) => toast(errorMessage(err), true),
      });
    }
  };

  return (
    <form className="stack-sm" onSubmit={submit}>
      <SheetHeader title={member ? 'Editar persona' : 'Agregar persona'} subtitle={member ? ROLE_LABEL[member.role] : 'Después vinculas su dispositivo con un QR'} onClose={onClose} />
      <div className="field">
        <label className="label" htmlFor="mb-name">Nombre</label>
        <input id="mb-name" className="input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Ej. Laura" autoFocus />
      </div>
      {!member && (
        <div className="field">
          <span className="label">Rol</span>
          <div className="seg seg-2" role="radiogroup">
            {(['admin', 'employee'] as const).map((r) => (
              <button key={r} type="button" role="radio" aria-checked={role === r} className={'seg-btn' + (role === r ? ' active' : '')} onClick={() => setRole(r)}>{ROLE_LABEL[r]}</button>
            ))}
          </div>
          <p className="subtext" style={{ fontSize: 11.5, marginTop: 6 }}>
            {role === 'admin' ? 'Ve todo, cancela órdenes y edita precios. No ve los datos del negocio, el banco ni los accesos.' : 'Crea órdenes, mueve etapas, registra pagos y avisa por WhatsApp.'}
          </p>
        </div>
      )}
      {member && member.role !== 'owner' && (
        <label className="row-wrap" style={{ gap: 8, fontSize: 13.5, fontWeight: 600 }}>
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Cuenta activa
          {!active && <span className="subtext" style={{ fontSize: 11.5, fontWeight: 400 }}>(se cierran sus sesiones al guardar)</span>}
        </label>
      )}
      <button type="submit" className="btn btn-primary btn-full" disabled={busy}>{busy ? 'Guardando…' : member ? 'Guardar' : 'Agregar y vincular'}</button>
    </form>
  );
}

function PinsForm({ defaults }: { defaults: boolean }) {
  const toast = useToast();
  const setPins = useSetPins();
  const [emp, setEmp] = useState('');
  const [adm, setAdm] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(emp) || !/^\d{4}$/.test(adm)) return toast('Cada PIN debe tener exactamente 4 dígitos', true);
    setPins.mutate({ employee: emp, admin: adm }, {
      onSuccess: () => { toast('PIN actualizados'); setEmp(''); setAdm(''); },
      onError: (err) => toast(errorMessage(err), true),
    });
  };

  return (
    <form className="card stack-sm" onSubmit={submit}>
      <div className="section-title"><span>PIN temporal</span></div>
      {defaults && (
        <div className="banner-warn" role="alert"><Icon.info /> <span>Los PIN siguen siendo los predeterminados (1234 / 2026). Cámbialos o desactiva el acceso con PIN.</span></div>
      )}
      <div className="grid-2">
        <div className="field">
          <label className="label" htmlFor="sp-emp">PIN de empleado</label>
          <input id="sp-emp" type="password" inputMode="numeric" autoComplete="new-password" maxLength={4} className="input mono" value={emp} onChange={(e) => setEmp(e.target.value.replace(/\D/g, ''))} required />
        </div>
        <div className="field">
          <label className="label" htmlFor="sp-adm">PIN de administrador</label>
          <input id="sp-adm" type="password" inputMode="numeric" autoComplete="new-password" maxLength={4} className="input mono" value={adm} onChange={(e) => setAdm(e.target.value.replace(/\D/g, ''))} required />
        </div>
      </div>
      <button type="submit" className="btn btn-outline btn-full" disabled={setPins.isPending}>{setPins.isPending ? 'Guardando…' : 'Cambiar PIN'}</button>
    </form>
  );
}
