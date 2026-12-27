import React, { lazy as reactLazy, Suspense, ComponentType } from 'react';

// Si falla la carga de una página (versión nueva publicada y la del navegador está desactualizada),
// recargamos automáticamente una vez para obtener los archivos nuevos.
const lazy = <T extends ComponentType<any>>(factory: () => Promise<{ default: T }>) =>
  reactLazy(() =>
    factory().catch((err) => {
      const key = 'youbox_chunk_reload_at';
      const last = Number(sessionStorage.getItem(key) || 0);
      if (Date.now() - last > 10000) {
        sessionStorage.setItem(key, String(Date.now()));
        window.location.reload();
        return new Promise<{ default: T }>(() => {});
      }
      throw err;
    })
  );
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { queryClient } from './lib/queryClient';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Layout } from './components/Layout';

// Lazy loaded pages
const Dashboard = lazy(() => import('./pages/Dashboard').then(m => ({ default: m.Dashboard })));
const QuickEntry = lazy(() => import('./pages/QuickEntry').then(m => ({ default: m.QuickEntry })));
const ClientEntry = lazy(() => import('./pages/ClientEntry').then(m => ({ default: m.ClientEntry })));
const Warehouse = lazy(() => import('./pages/Warehouse').then(m => ({ default: m.Warehouse })));
const Inventory = lazy(() => import('./pages/Inventory').then(m => ({ default: m.Inventory })));
const Consolidation = lazy(() => import('./pages/Consolidation').then(m => ({ default: m.Consolidation })));
const Billing = lazy(() => import('./pages/Billing').then(m => ({ default: m.Billing })));
const Settings = lazy(() => import('./pages/Settings').then(m => ({ default: m.Settings })));
const Tariffs = lazy(() => import('./pages/Tariffs').then(m => ({ default: m.Tariffs })));
const Users = lazy(() => import('./pages/Users').then(m => ({ default: m.Users })));
const Branches = lazy(() => import('./pages/Branches').then(m => ({ default: m.Branches })));
const Login = lazy(() => import('./pages/Login').then(m => ({ default: m.Login })));
const Expenses = lazy(() => import('./pages/Expenses').then(m => ({ default: m.Expenses })));
const Payments = lazy(() => import('./pages/Payments').then(m => ({ default: m.Payments })));
const Register = lazy(() => import('./pages/Register').then(m => ({ default: m.Register })));
const Reports = lazy(() => import('./pages/Reports').then(m => ({ default: m.Reports })));
const PublicTracking = lazy(() => import('./pages/PublicTracking').then(m => ({ default: m.PublicTracking })));
const PublicEstimator = lazy(() => import('./pages/PublicEstimator').then(m => ({ default: m.PublicEstimator })));
const Profile = lazy(() => import('./pages/Profile').then(m => ({ default: m.Profile })));
const PreAlertsAdmin = lazy(() => import('./pages/PreAlertsAdmin').then(m => ({ default: m.PreAlertsAdmin })));
const ClientPreAlerts = lazy(() => import('./pages/ClientPreAlerts').then(m => ({ default: m.ClientPreAlerts })));
const UserDashboard = lazy(() => import('./pages/UserDashboard').then(m => ({ default: m.UserDashboard })));
const Purchases = lazy(() => import('./pages/Purchases').then(m => ({ default: m.Purchases })));
const LandingHome = lazy(() => import('./pages/LandingHome').then(m => ({ default: m.LandingHome })));
const TermsAndConditions = lazy(() => import('./pages/TermsAndConditions').then(m => ({ default: m.TermsAndConditions })));

// Loading Component for Suspense
const PageLoader = () => (
  <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3">
    <div className="h-10 w-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
    <p className="text-sm font-bold text-slate-500 animate-pulse">Cargando módulo...</p>
  </div>
);

// Root shell: shows public LandingHome on "/" for guests, redirects guest access
// on protected sub-routes to "/login", and renders authenticated Layout for signed-in users.
function RootShell() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#071526] flex items-center justify-center">
        <div className="h-8 w-8 border-2 border-[#f6d72d]/30 border-t-[#f6d72d] rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    if (location.pathname === '/') {
      return <LandingHome />;
    }
    return <Navigate to="/login" replace />;
  }

  return <Layout />;
}

// Staff route (Admin, Operador, Facturador)
function StaffRoute({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  if (user?.role !== 'admin' && user?.role !== 'operador' && user?.role !== 'facturador') {
    return <Navigate to="/inventory" replace />;
  }
  return <>{children}</>;
}

// Operador Route (Admin, Operador)
function OperadorRoute({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  if (user?.role !== 'admin' && user?.role !== 'operador') {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}

// Facturador Route (Admin, Facturador)
function FacturadorRoute({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  if (user?.role !== 'admin' && user?.role !== 'facturador') {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}

// Admin Only Route (Admin)
function AdminOnlyRoute({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  if (user?.role !== 'admin') {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}

function AppRoutes() {
  const { user } = useAuth();
  const isClient = user && (user.role === 'cliente');

  return (
    <>
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 4000,
          style: { background: '#fff', color: '#334155', fontWeight: 'bold', padding: '16px', borderRadius: '12px' },
          success: { iconTheme: { primary: '#10B981', secondary: '#fff' } },
          error: { iconTheme: { primary: '#EF4444', secondary: '#fff' } },
        }}
      />
      <Suspense fallback={<PageLoader />}>
        <Routes>
          {/* Public routes */}
          <Route path="/inicio" element={<LandingHome />} />
          <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
          <Route path="/register" element={user ? <Navigate to="/" replace /> : <Register />} />
          <Route path="/tracking" element={<PublicTracking />} />
          <Route path="/cotizador" element={<PublicEstimator />} />
          <Route path="/terminos" element={<TermsAndConditions />} />

          {/* Root & Protected routes */}
          <Route path="/" element={<RootShell />}>
            <Route
              index
              element={isClient ? <UserDashboard /> : <Dashboard />}
            />
            <Route path="entry" element={<OperadorRoute><QuickEntry /></OperadorRoute>} />
            <Route path="client-entry" element={<OperadorRoute><ClientEntry /></OperadorRoute>} />
            <Route path="pre-alerts" element={<OperadorRoute><PreAlertsAdmin /></OperadorRoute>} />
            <Route path="warehouse" element={<OperadorRoute><Warehouse /></OperadorRoute>} />
            <Route path="inventory" element={<Inventory />} />
            <Route path="consolidation" element={<OperadorRoute><Consolidation /></OperadorRoute>} />
            <Route path="compras" element={<OperadorRoute><Purchases /></OperadorRoute>} />
            <Route path="iphone-sales" element={<Navigate to="/compras" replace />} />
            <Route path="billing" element={<Billing />} />
            <Route path="settings" element={<AdminOnlyRoute><Settings /></AdminOnlyRoute>} />
            <Route path="tariffs" element={<AdminOnlyRoute><Tariffs /></AdminOnlyRoute>} />
            <Route path="users" element={<AdminOnlyRoute><Users /></AdminOnlyRoute>} />
            <Route path="branches" element={<AdminOnlyRoute><Branches /></AdminOnlyRoute>} />
            <Route path="expenses" element={<FacturadorRoute><Expenses /></FacturadorRoute>} />
            <Route path="reports" element={<FacturadorRoute><Reports /></FacturadorRoute>} />

            {/* Pages under development or placeholders */}
            <Route path="profile" element={<Profile />} />
            <Route path="payments" element={<FacturadorRoute><Payments /></FacturadorRoute>} />
            <Route path="client-pre-alerts" element={<ClientPreAlerts />} />
            <Route path="geography" element={<AdminOnlyRoute><Navigate to="/settings" replace /></AdminOnlyRoute>} />
          </Route>

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </BrowserRouter>
      {/* Only loaded in development – zero cost in production */}
      <ReactQueryDevtools initialIsOpen={false} buttonPosition="bottom-left" />
    </QueryClientProvider>
  );
}
