import { useCallback, useEffect, useState } from 'react';
import { supabase } from './lib/supabase';
import { DEFAULT_PRICES } from './utils/pricing';
import PinModal from './components/PinModal';
import OrderForm from './components/OrderForm';
import OrdersList from './components/OrdersList';
import PngNoteModal from './components/PngNoteModal';
import CustomerTrack from './components/CustomerTrack';
import AdminPanel from './components/AdminPanel';

export default function App() {
  const [tab, setTab] = useState('rastreo');
  const [prices, setPrices] = useState(DEFAULT_PRICES);
  const [operatorPin, setOperatorPin] = useState('');
  const [adminPin, setAdminPin] = useState('');
  const [pinModal, setPinModal] = useState({ open: false, role: 'operator', targetTab: 'notas' });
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
    const activePin = pinToUse || operatorPin || adminPin;
    if (!activePin) return;
    setLoadingOrders(true);
    try {
      const { data, error } = await supabase.rpc('get_orders_with_pin', { p_pin: activePin });
      if (!error && Array.isArray(data)) setOrders(data);
    } finally {
      setLoadingOrders(false);
    }
  }, [operatorPin, adminPin]);

  useEffect(() => { fetchPrices(); }, [fetchPrices]);
  const openProtectedTab = (targetTab, requiredRole) => {
    if (requiredRole === 'admin' && adminPin) { setTab(targetTab); return; }
    if (requiredRole === 'operator' && (operatorPin || adminPin)) { setTab(targetTab); fetchOrders(); return; }
    setPinModal({ open: true, role: requiredRole, targetTab });
  };

  const handlePinSuccess = (validPin) => {
    if (pinModal.role === 'admin') setAdminPin(validPin);
    else setOperatorPin(validPin);
    const nextTab = pinModal.targetTab;
    setPinModal({ open: false, role: 'operator', targetTab: 'notas' });
    setTab(nextTab);
    fetchOrders(validPin);
  };

  const activeStaffPin = operatorPin || adminPin;

  return (
    <div className="min-h-screen bg-gradient-to-b from-sky-50 via-white to-slate-50 text-slate-900">
      <header className="bg-sky-950 text-white shadow-md">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-4">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight">Burbuclean Lavandería &amp; Planchaduría</h1>
            <p className="text-xs text-sky-200">C. Belisario Domínguez 88-MZ 019, San Francisco Coacalco · WhatsApp 55 9835 1729</p>
          </div>
          <nav className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setTab('rastreo')} className={"rounded-xl px-3.5 py-2 text-xs font-bold transition " + (tab === 'rastreo' ? 'bg-sky-500 text-white' : 'bg-sky-900/70 text-sky-100 hover:bg-sky-800')}>Rastreo Cliente</button>
            <button type="button" onClick={() => openProtectedTab('notas', 'operator')} className={"rounded-xl px-3.5 py-2 text-xs font-bold transition " + (tab === 'notas' ? 'bg-sky-500 text-white' : 'bg-sky-900/70 text-sky-100 hover:bg-sky-800')}>Operación / Notas</button>
            <button type="button" onClick={() => openProtectedTab('admin', 'admin')} className={"rounded-xl px-3.5 py-2 text-xs font-bold transition " + (tab === 'admin' ? 'bg-sky-500 text-white' : 'bg-sky-900/70 text-sky-100 hover:bg-sky-800')}>Admin</button>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
        {tab === 'rastreo' && <CustomerTrack />}
        {tab === 'notas' && activeStaffPin && (
          <>
            <OrderForm pin={activeStaffPin} prices={prices} onOrderCreated={(created) => { fetchOrders(activeStaffPin); if (created) setSelectedPngOrder(created); }} />
            <OrdersList pin={activeStaffPin} orders={orders} loading={loadingOrders} onRefresh={() => fetchOrders(activeStaffPin)} onSelectPng={setSelectedPngOrder} />
          </>
        )}
        {tab === 'admin' && adminPin && <AdminPanel adminPin={adminPin} prices={prices} onSaved={fetchPrices} />}
      </main>
      <PinModal isOpen={pinModal.open} role={pinModal.role} onClose={() => setPinModal((p) => ({ ...p, open: false }))} onSuccess={handlePinSuccess} />
      <PngNoteModal order={selectedPngOrder} onClose={() => setSelectedPngOrder(null)} />
    </div>
  );
}
