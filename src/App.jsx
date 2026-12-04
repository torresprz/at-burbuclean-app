import { useCallback, useEffect, useState } from 'react';
import { supabase } from './lib/supabase';
import { DEFAULT_PRICES } from './utils/pricing';
import PinModal from './components/PinModal';
import OrderForm from './components/OrderForm';
import OrdersList from './components/OrdersList';
import PngNoteModal from './components/PngNoteModal';
import CustomerTrack from './components/CustomerTrack';
import AdminPanel from './components/AdminPanel';
import { Icon } from './components/icons';
import { Logo } from './components/ui';
import { BUSINESS } from './utils/constants';

const ROLE_LABELS = { client: 'Cliente · En vivo', operator: 'Empleado', admin: 'Administrador' };

export default function App() {
  const [role, setRole] = useState(null); // null | 'client' | 'operator' | 'admin'
  const [pinRole, setPinRole] = useState(null); // role awaiting PIN
  const [tab, setTab] = useState('notas');
  const [prices, setPrices] = useState(DEFAULT_PRICES);
  const [pin, setPin] = useState('');
  const [orders, setOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [selectedPngOrder, setSelectedPngOrder] = useState(null);

  const fetchPrices = useCallback(async () => {
    const { data } = await supabase.from('public_prices').select('*').maybeSingle();
    if (data) {
      setPrices({
        washPricePerKg: Number(data.wash_price_per_kg),
        ironPricePerDozen: Number(data.iron_price_per_dozen),
        hangerPrice: Number(data.hanger_price),
        ironHangerExtraPerDozen: Number(data.iron_hanger_extra_per_dozen),
        comforterPrice: Number(data.comforter_price),
        sneakersPrice: Number(data.sneakers_price),
        expressSurcharge: Number(data.express_surcharge),
        pickupFee: Number(data.pickup_fee),
      });
    }
  }, []);

  const fetchOrders = useCallback(async (pinToUse) => {
    const activePin = pinToUse || pin;
    if (!activePin) return;
    setLoadingOrders(true);
    try {
      const { data, error } = await supabase.rpc('get_orders_with_pin', { p_pin: activePin });
      if (!error && Array.isArray(data)) setOrders(data);
    } finally {
      setLoadingOrders(false);
    }
  }, [pin]);

  useEffect(() => { fetchPrices(); }, [fetchPrices]);

  const handlePinSuccess = (validPin) => {
    setPin(validPin);
    setRole(pinRole);
    setPinRole(null);
    setTab('notas');
    fetchOrders(validPin);
  };

  const logout = () => { setRole(null); setPinRole(null); setPin(''); setOrders([]); };

  const goTab = (t) => { setTab(t); if (t === 'pedidos') fetchOrders(); window.scrollTo(0, 0); };

  const isStaff = role === 'operator' || role === 'admin';
  const activeCount = orders.filter((o) => o.status !== 'entregado' && o.status !== 'cancelado').length;

  return (
    <div className="app-shell">
      {role && (
        <header className="top-bar">
          <div className="brand-lockup">
            <Logo size={30} />
            <div className="brand-text">
              <div className="brand-name">Burbuclean</div>
              <div className="brand-role"><span className="live-dot" /><span>{ROLE_LABELS[role]}</span></div>
            </div>
          </div>
          <button type="button" className="btn btn-outline btn-xs" onClick={logout}>Cambiar rol</button>
        </header>
      )}

      <main className={'main-content' + (isStaff ? '' : ' no-nav')} style={role ? undefined : { padding: 0 }}>
        {!role && !pinRole && <Portal onPick={(r) => (r === 'client' ? setRole('client') : setPinRole(r))} />}
        {!role && pinRole && <PinModal role={pinRole} onBack={() => setPinRole(null)} onSuccess={handlePinSuccess} />}
        {role === 'client' && <CustomerTrack />}
        {isStaff && tab === 'notas' && (
          <OrderForm pin={pin} prices={prices} onOrderCreated={(created) => { fetchOrders(pin); if (created) setSelectedPngOrder(created); }} />
        )}
        {isStaff && tab === 'pedidos' && (
          <OrdersList pin={pin} orders={orders} loading={loadingOrders} onRefresh={() => fetchOrders(pin)} onSelectPng={setSelectedPngOrder} onNew={() => goTab('notas')} />
        )}
        {role === 'admin' && tab === 'admin' && <AdminPanel adminPin={pin} prices={prices} onSaved={fetchPrices} />}
      </main>

      {isStaff && (
        <nav className={'bottom-nav ' + (role === 'admin' ? 'cols-3' : 'cols-2')} aria-label="Menú principal">
          <button type="button" className={'nav-btn' + (tab === 'notas' ? ' active' : '')} onClick={() => goTab('notas')}><Icon.note /><span>Nueva Nota</span></button>
          <button type="button" className={'nav-btn' + (tab === 'pedidos' ? ' active' : '')} onClick={() => goTab('pedidos')}>
            <Icon.list /><span>Pedidos</span>{activeCount > 0 && <span className="nav-badge">{activeCount}</span>}
          </button>
          {role === 'admin' && (
            <button type="button" className={'nav-btn' + (tab === 'admin' ? ' active' : '')} onClick={() => goTab('admin')}><Icon.cog /><span>Ajustes</span></button>
          )}
        </nav>
      )}

      <PngNoteModal order={selectedPngOrder} onClose={() => setSelectedPngOrder(null)} />
    </div>
  );
}

function RoleCard({ icon, bg, fg, title, desc, onClick }) {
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

function Portal({ onPick }) {
  return (
    <div className="portal-wrap">
      <div className="portal-hero">
        <Logo size={64} />
        <div>
          <h1 className="h1" style={{ color: 'var(--brand-blue)' }}>Burbuclean</h1>
          <p className="subtext" style={{ fontWeight: 600 }}>Lavandería &amp; Planchaduría</p>
        </div>
      </div>
      <div className="stack-sm">
        <RoleCard icon={<Icon.user />} bg="var(--brand-ice)" fg="var(--brand-blue)" title="Cliente" desc="Consulta tu pedido con tu código de rastreo" onClick={() => onPick('client')} />
        <RoleCard icon={<Icon.briefcase />} bg="#E0F2FE" fg="#0369A1" title="Empleado" desc="Crear notas, mover etapas y enviar por WhatsApp" onClick={() => onPick('operator')} />
        <RoleCard icon={<Icon.shield />} bg="#ECFDF5" fg="#047857" title="Administrador" desc="Tarifas, PINs y operación completa" onClick={() => onPick('admin')} />
      </div>
      <div className="card" style={{ padding: '13px 14px', textAlign: 'center' }}>
        <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-2)' }}>{BUSINESS.address}</div>
        <div className="row-wrap" style={{ justifyContent: 'center', marginTop: 10 }}>
          <a href={'https://wa.me/52' + BUSINESS.whatsapp} target="_blank" rel="noopener noreferrer" className="btn btn-sky btn-xs"><Icon.wa /> WhatsApp {BUSINESS.whatsappLabel}</a>
        </div>
      </div>
    </div>
  );
}
