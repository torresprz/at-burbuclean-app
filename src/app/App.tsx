import { lazy, Suspense } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HashRouter, Navigate, Route, Routes } from 'react-router';
import { AuthProvider } from '../auth/AuthProvider';
import { ToastProvider } from '../components/Toast';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { OfflineBanner } from '../components/OfflineBanner';
import { OpenAlerts, RequireRole, StaffLayout } from './StaffLayout';
import { LoginPage } from '../pages/LoginPage';
import { LegacyTrackRedirect } from './LegacyTrackRedirect';

// Las pantallas del personal se cargan bajo demanda: el cliente que rastrea su orden no las descarga.
const ClientLookupPage = lazy(() => import('../pages/ClientLookupPage').then((m) => ({ default: m.ClientLookupPage })));
const TrackPage = lazy(() => import('../pages/TrackPage').then((m) => ({ default: m.TrackPage })));
const PrivacyPage = lazy(() => import('../pages/PrivacyPage').then((m) => ({ default: m.PrivacyPage })));
const RecoveryPage = lazy(() => import('../pages/RecoveryPage').then((m) => ({ default: m.RecoveryPage })));
const AccountPage = lazy(() => import('../pages/AccountPage').then((m) => ({ default: m.AccountPage })));
const EnrollPage = lazy(() => import('../pages/EnrollPage').then((m) => ({ default: m.EnrollPage })));
const NewOrderPage = lazy(() => import('../pages/NewOrderPage').then((m) => ({ default: m.NewOrderPage })));
const OrdersPage = lazy(() => import('../pages/OrdersPage').then((m) => ({ default: m.OrdersPage })));
const SummaryPage = lazy(() => import('../pages/SummaryPage').then((m) => ({ default: m.SummaryPage })));
const CustomersPage = lazy(() => import('../pages/CustomersPage').then((m) => ({ default: m.CustomersPage })));
const SettingsPage = lazy(() => import('../pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 15_000, refetchOnWindowFocus: true, retry: 1 },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <OfflineBanner />
          <HashRouter>
            <LegacyTrackRedirect />
            <ErrorBoundary>
            <Suspense fallback={null}>
              <Routes>
                <Route path="/" element={<LoginPage />} />
                <Route path="/cliente" element={<ClientLookupPage />} />
                <Route path="/seguimiento/:folio/:code" element={<TrackPage />} />
                <Route path="/privacidad" element={<PrivacyPage />} />
                <Route path="/entrar" element={<Navigate to="/" replace />} />
                <Route path="/recuperar" element={<RecoveryPage />} />
                <Route path="/vincular/:token" element={<EnrollPage />} />
                <Route path="/acceso/*" element={<Navigate to="/" replace />} />
                <Route path="/app" element={<RequireRole roles={['employee', 'admin', 'owner']}><StaffLayout /></RequireRole>}>
                  <Route index element={<Navigate to="ordenes" replace />} />
                  <Route path="hoy" element={<Navigate to="/app/ordenes" replace />} />
                  <Route path="nueva" element={<NewOrderPage />} />
                  <Route path="ordenes" element={<OrdersPage />} />
                  <Route path="pedidos" element={<Navigate to="/app/ordenes" replace />} />
                  <Route path="resumen" element={<RequireRole roles={['admin', 'owner']}><SummaryPage /></RequireRole>} />
                  <Route path="avisos" element={<OpenAlerts />} />
                  <Route path="clientes" element={<CustomersPage />} />
                  <Route path="cuenta" element={<AccountPage />} />
                  <Route path="ajustes" element={<RequireRole roles={['admin', 'owner']}><SettingsPage /></RequireRole>} />
                </Route>
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
            </ErrorBoundary>
          </HashRouter>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
