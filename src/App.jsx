import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { Toaster } from 'react-hot-toast';
import Spinner from './components/ui/Spinner';
import ErrorBoundary from './components/ui/ErrorBoundary';

// Layouts
import AdminLayout from './components/layout/AdminLayout';
import CustomerLayout from './components/layout/CustomerLayout';

// Customer Pages (MenuPage kept eager for instant QR scan load)
import MenuPage from './pages/customer/MenuPage';
const CartPage = lazy(() => import('./pages/customer/CartPage'));
const OrderStatusPage = lazy(() => import('./pages/customer/OrderStatusPage'));

// Admin Pages (Lazy-loaded so customer QR load stays ultra-fast)
const LoginPage = lazy(() => import('./pages/admin/LoginPage'));
const DashboardPage = lazy(() => import('./pages/admin/DashboardPage'));
const PosPage = lazy(() => import('./pages/admin/PosPage'));
const WalletPage = lazy(() => import('./pages/admin/WalletPage'));
const MenuManagePage = lazy(() => import('./pages/admin/MenuManagePage'));
const CategoryPage = lazy(() => import('./pages/admin/CategoryPage'));
const TablePage = lazy(() => import('./pages/admin/TablePage'));
const OnlineQrPage = lazy(() => import('./pages/admin/OnlineQrPage'));
const OrderPage = lazy(() => import('./pages/admin/OrderPage'));
const ChatManagePage = lazy(() => import('./pages/admin/ChatManagePage'));
const ReportPage = lazy(() => import('./pages/admin/ReportPage'));
const SettingsPage = lazy(() => import('./pages/admin/SettingsPage'));
const SubscriptionPage = lazy(() => import('./pages/admin/SubscriptionPage'));
const LandingPage = lazy(() => import('./pages/LandingPage'));
const LegalPage = lazy(() => import('./pages/LegalPage'));

// Master Superadmin Portal (Lazy-loaded)
const MasterRoute = lazy(() => import('./components/layout/MasterRoute'));
const MasterPortalPage = lazy(() => import('./pages/master/MasterPortalPage'));

function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return <Spinner text="Memverifikasi..." />;
  if (!isAuthenticated) return <Navigate to="/admin/login" replace />;
  return children;
}

function AppRoutes() {
  return (
    <Routes>
      {/* Customer Routes */}
      <Route element={<CustomerLayout />}>
        {/* QR Meja (Dine In) */}
        <Route path="/order/:storeId/:tableId" element={<MenuPage />} />
        <Route path="/order/:storeId/:tableId/cart" element={<CartPage />} />
        {/* Order Online / Dari Rumah */}
        <Route path="/order/:storeId" element={<MenuPage />} />
        <Route path="/order/:storeId/cart" element={<CartPage />} />
        <Route path="/order-status/:orderId" element={<OrderStatusPage />} />
      </Route>

      {/* Admin Routes */}
      <Route path="/admin/login" element={<LoginPage />} />
      <Route
        path="/admin"
        element={
          <ProtectedRoute>
            <AdminLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="pos" element={<PosPage />} />
        <Route path="wallet" element={<WalletPage />} />
        <Route path="menu" element={<MenuManagePage />} />
        <Route path="categories" element={<CategoryPage />} />
        <Route path="tables" element={<TablePage />} />
        <Route path="online-qr" element={<OnlineQrPage />} />
        <Route path="orders" element={<OrderPage />} />
        <Route path="chats" element={<ChatManagePage />} />
        <Route path="reports" element={<ReportPage />} />
        <Route path="subscription" element={<SubscriptionPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>

      {/* Master Superadmin Route (Multi-tier Security Protected) */}
      <Route
        path="/master-portal"
        element={
          <MasterRoute>
            <MasterPortalPage />
          </MasterRoute>
        }
      />

      {/* Landing Page & Legal */}
      <Route path="/" element={<LandingPage />} />
      <Route path="/privacy" element={<LegalPage type="privacy" />} />
      <Route path="/terms" element={<LegalPage type="terms" />} />
      <Route path="*" element={
        <div className="min-h-screen flex items-center justify-center bg-slate-50">
          <div className="text-center">
            <h1 className="text-6xl font-bold text-slate-300 mb-4">404</h1>
            <p className="text-slate-500 mb-4">Halaman tidak ditemukan</p>
            <a href="/" className="text-primary hover:text-primary-dark font-medium">Kembali</a>
          </div>
        </div>
      } />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ErrorBoundary>
          <Suspense fallback={<Spinner text="Memuat halaman..." />}>
            <AppRoutes />
          </Suspense>
        </ErrorBoundary>
        <Toaster
          position="top-center"
          toastOptions={{
            duration: 3000,
            style: {
              borderRadius: '12px',
              background: '#1e293b',
              color: '#fff',
              fontSize: '14px',
            },
          }}
        />
      </AuthProvider>
    </BrowserRouter>
  );
}
