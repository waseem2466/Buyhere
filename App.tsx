import React, { Suspense, lazy, useEffect, useState } from 'react';
import { HashRouter, Routes, Route, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Analytics } from '@vercel/analytics/react';
import { SpeedInsights } from '@vercel/speed-insights/react';
import { CartProvider } from './context/CartContext';
import { WishlistProvider } from './context/WishlistContext';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import Navbar from './components/Navbar';
import CartSidebar from './components/CartSidebar';
import WishlistSidebar from './components/WishlistSidebar';
import Footer from './components/Footer';
import WhatsAppFloat from './components/WhatsAppFloat';
import { APP_NAME, LOGO_URL } from './constants';
import Home from './pages/Home';
import Shop from './pages/Shop';

const ProductDetails = lazy(() => import('./pages/ProductDetails'));
const Checkout = lazy(() => import('./pages/Checkout'));
const Admin = lazy(() => import('./pages/Admin'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const Contact = lazy(() => import('./pages/Contact'));
const Login = lazy(() => import('./pages/Login'));
const Profile = lazy(() => import('./pages/Profile'));
const Privacy = lazy(() => import('./pages/Privacy'));
const TrackOrder = lazy(() => import('./pages/TrackOrder'));
const ShippingReturns = lazy(() => import('./pages/ShippingReturns'));
const NotFound = lazy(() => import('./pages/NotFound'));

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
  useEffect(() => {
    window.scrollTo(0, 0);
    if (!pathname.startsWith('/product/') && !pathname.startsWith('/shop/')) {
      document.title = ROUTE_TITLES[pathname] || `${APP_NAME} — Smart Marketplace`;
    }
  }, [pathname]);
  return null;
};

const App: React.FC = () => {
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Brief initial splash transition
    const timer = setTimeout(() => setIsLoading(false), 600);
    return () => clearTimeout(timer);
  }, []);

  if (isLoading) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-white dark:bg-slate-950">
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 1.2 }}
          className="flex flex-col items-center gap-4"
        >
          <div className="relative w-20 h-20">
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
              className="absolute inset-0 rounded-full border-4 border-violet-200 dark:border-violet-900 border-t-violet-600"
            />
            <div className="absolute inset-1.5 rounded-full bg-white/95 flex items-center justify-center p-2 shadow-inner">
              <img src={LOGO_URL} alt={APP_NAME} className="w-full h-full object-contain" />
            </div>
          </div>
          <motion.p
            animate={{ opacity: [0.5, 1, 0.5] }}
            transition={{ duration: 1.5, repeat: Infinity }}
            className="text-sm font-medium text-slate-500 dark:text-slate-400 tracking-widest uppercase"
          >
            WR Smile &amp; Supplies
          </motion.p>
        </motion.div>
      </div>
    );
  }

  return (
    <ThemeProvider>
      <AuthProvider>
        <WishlistProvider>
          <CartProvider>
            <HashRouter>
              <ScrollToTop />
              <div className="min-h-screen flex flex-col font-sans text-gray-900 dark:text-gray-100 transition-colors duration-300 overflow-x-hidden w-full relative">
                <Navbar />
                <CartSidebar />
                <WishlistSidebar />
              
              <main className="flex-grow pt-20">
                <Suspense
                  fallback={
                    <div className="min-h-[60vh] flex items-center justify-center">
                      <div className="w-10 h-10 rounded-full border-4 border-violet-200 dark:border-violet-900 border-t-violet-600 animate-spin" />
                    </div>
                  }
                >
                  <AnimatePresence mode="wait">
                    <Routes>
                      <Route path="/" element={<Home />} />
                      <Route path="/shop" element={<Shop />} />
                      {/* Support both routing styles so existing links / product details work seamless */}
                      <Route path="/product/:slug" element={<ProductDetails />} />
                      <Route path="/shop/:slug" element={<ProductDetails />} />
                      <Route path="/checkout" element={<Checkout />} />
                      <Route path="/admin" element={<Admin />} />
                      <Route path="/admin-dashboard" element={<AdminDashboard />} />
                      <Route path="/contact" element={<Contact />} />
                      <Route path="/login" element={<Login />} />
                      <Route path="/profile" element={<Profile />} />
                      <Route path="/privacy" element={<Privacy />} />
                      <Route path="/track-order" element={<TrackOrder />} />
                      <Route path="/shipping-returns" element={<ShippingReturns />} />
                      <Route path="*" element={<NotFound />} />
                    </Routes>
                  </AnimatePresence>
                </Suspense>
              </main>

              <Footer />
              <WhatsAppFloat />
            </div>
          </HashRouter>
          <Analytics />
          <SpeedInsights />
          </CartProvider>
        </WishlistProvider>
      </AuthProvider>
    </ThemeProvider>
  );
};

export default App;
