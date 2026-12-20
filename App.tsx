import React, { Suspense, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Analytics } from '@vercel/analytics/react';
import { SpeedInsights } from '@vercel/speed-insights/react';
import { CartProvider } from './context/CartContext';
import { WishlistProvider } from './context/WishlistContext';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import RouteErrorBoundary from './components/RouteErrorBoundary';
import { lazyWithRetry } from './utils/lazyWithRetry';
import { APP_NAME } from './constants';
import Home from './pages/Home';
const CartSidebar = lazyWithRetry(() => import('./components/CartSidebar'));
const WishlistSidebar = lazyWithRetry(() => import('./components/WishlistSidebar'));
const WhatsAppFloat = lazyWithRetry(() => import('./components/WhatsAppFloat'));
const Shop = lazyWithRetry(() => import('./pages/Shop'));
const ProductDetails = lazyWithRetry(() => import('./pages/ProductDetails'));

const Checkout = lazyWithRetry(() => import('./pages/Checkout'));
const Admin = lazyWithRetry(() => import('./pages/Admin'));
const AdminDashboard = lazyWithRetry(() => import('./pages/AdminDashboard'));
const Contact = lazyWithRetry(() => import('./pages/Contact'));
const Login = lazyWithRetry(() => import('./pages/Login'));
const Profile = lazyWithRetry(() => import('./pages/Profile'));
const Privacy = lazyWithRetry(() => import('./pages/Privacy'));
const TrackOrder = lazyWithRetry(() => import('./pages/TrackOrder'));
const ShippingReturns = lazyWithRetry(() => import('./pages/ShippingReturns'));
const NotFound = lazyWithRetry(() => import('./pages/NotFound'));

const ROUTE_TITLES: Record<string, string> = {
  '/': `${APP_NAME} — Sri Lanka's Premium Smart Marketplace`,
  '/shop': `Shop Catalog — ${APP_NAME}`,
  '/checkout': `Checkout — ${APP_NAME}`,
  '/track-order': `Track Order — ${APP_NAME}`,
  '/shipping-returns': `Shipping & Returns — ${APP_NAME}`,
  '/contact': `Contact Us — ${APP_NAME}`,
  '/login': `Sign In — ${APP_NAME}`,
  '/profile': `My Account — ${APP_NAME}`,
  '/privacy': `Privacy Policy — ${APP_NAME}`,
  '/admin': `Admin Console — ${APP_NAME}`,
  '/admin-dashboard': `Admin Dashboard — ${APP_NAME}`,
};

const ScrollToTop: React.FC = () => {
  const { pathname } = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (window.location.hash.startsWith('#/')) {
      navigate(window.location.hash.slice(1), { replace: true });
      return;
    }
    window.scrollTo(0, 0);
    if (!pathname.startsWith('/product/') && !pathname.startsWith('/shop/')) {
      document.title = ROUTE_TITLES[pathname] || `${APP_NAME} — Smart Marketplace`;
    }
  }, [pathname, navigate]);
  return null;
};

const App: React.FC = () => {
  // Warm common storefront route chunks during browser idle time so page transitions feel instant.
  useEffect(() => {
    const warmRoutes = () => {
      void import('./pages/Shop').catch(() => undefined);
      void import('./pages/ProductDetails').catch(() => undefined);
    };
    const w = window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(warmRoutes, { timeout: 2500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(warmRoutes, 1200);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <ThemeProvider>
      <AuthProvider>
        <WishlistProvider>
          <CartProvider>
            <BrowserRouter>
              <ScrollToTop />
              <div className="min-h-screen flex flex-col font-sans text-gray-900 dark:text-gray-100 transition-colors duration-300 overflow-x-hidden w-full relative">
                <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:rounded-lg focus:bg-white focus:px-4 focus:py-3 focus:text-slate-900 focus:shadow-lg">Skip to main content</a>
                <Navbar />
                <Suspense fallback={null}>
                  <CartSidebar />
                  <WishlistSidebar />
                </Suspense>
              
              <main id="main-content" tabIndex={-1} className="flex-grow pt-20">
                <RouteErrorBoundary>
                  <Suspense
                    fallback={
                      <div role="status" aria-label="Loading page" className="min-h-[60vh] flex items-center justify-center">
                        <div className="w-10 h-10 rounded-full border-4 border-violet-200 dark:border-violet-900 border-t-violet-600 animate-spin" />
                      </div>
                    }
                  >
                    <Routes>
                        <Route path="/" element={<Home />} />
                        <Route path="/shop" element={<Shop />} />
                        {/* Support both routing styles so existing links / product details work seamless */}
                        <Route path="/product/:slug" element={<ProductDetails />} />
                        <Route path="/shop/:slug" element={<ProductDetails />} />
                        <Route path="/checkout" element={<Checkout />} />
                        <Route path="/admin" element={<Admin />} />
                        <Route path="/admin-dashboard" element={<Navigate to="/admin" replace />} />
                        <Route path="/contact" element={<Contact />} />
                        <Route path="/login" element={<Login />} />
                        <Route path="/profile" element={<Profile />} />
                        <Route path="/privacy" element={<Privacy />} />
                        <Route path="/track-order" element={<TrackOrder />} />
                        <Route path="/shipping-returns" element={<ShippingReturns />} />
                        <Route path="*" element={<NotFound />} />
                    </Routes>
                  </Suspense>
                </RouteErrorBoundary>
              </main>

              <Footer />
              <Suspense fallback={null}>
                <WhatsAppFloat />
              </Suspense>
            </div>
          </BrowserRouter>
          <Analytics />
          <SpeedInsights />
          </CartProvider>
        </WishlistProvider>
      </AuthProvider>
    </ThemeProvider>
  );
};

export default App;
