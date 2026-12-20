import React, { Suspense, lazy, useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ShoppingCart, Menu, X, Sun, Moon, User as UserIcon, LogOut, Search, Heart } from 'lucide-react';
import { motion } from 'motion/react';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { APP_NAME, LOGO_URL } from '../constants';

const CommandSearchModal = lazy(() => import('./CommandSearchModal'));

const Navbar: React.FC = () => {
  const { cartCount, toggleCart } = useCart();
  const { wishlistCount, toggleWishlistDrawer } = useWishlist();
  const { isDarkMode, toggleTheme } = useTheme();
  const { user, isAdmin, logout } = useAuth();
  const [logoFailed, setLogoFailed] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [navSearch, setNavSearch] = useState('');
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 10);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    setIsMobileMenuOpen(false);
    setIsSearchOpen(false);
  }, [location]);

  useEffect(() => {
    const handleShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);

  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMobileMenuOpen(false);
        document.getElementById('mobile-menu-toggle')?.focus();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isMobileMenuOpen]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = navSearch.trim();
    navigate(trimmed ? `/shop?q=${encodeURIComponent(trimmed)}` : '/shop');
    setIsSearchOpen(false);
  };

  const navLinks = [
    { name: 'Home', path: '/' },
    { name: 'Shop', path: '/shop' },
    { name: 'Track Order', path: '/track-order' },
    { name: 'Contact', path: '/contact' },
  ];

  return (
    <div className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 flex justify-center ${isScrolled ? 'py-4' : 'py-6'}`}>
      <nav 
        className={`w-[95%] max-w-7xl transition-all duration-300 px-3.5 sm:px-6 ${
          isScrolled 
            ? 'nav-glass rounded-full py-2.5 sm:py-3 shadow-xl' 
            : 'nav-glass rounded-full py-2.5 sm:py-3'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2.5 sm:gap-3 group shrink-0">
            <div className="h-9 sm:h-12 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-xl sm:rounded-2xl bg-white/95 shadow-lg ring-1 ring-black/5 dark:ring-white/20 flex items-center justify-center group-hover:scale-105 transition-transform duration-300">
              {logoFailed ? <span className="text-sm font-extrabold text-slate-900">WR</span> : <img
                onError={() => setLogoFailed(true)}
                src={LOGO_URL}
                alt={APP_NAME}
                className="h-full w-auto object-contain"
              />}
            </div>
            <span className={`text-lg sm:text-xl font-bold tracking-tight transition-opacity duration-300 ${isScrolled ? 'opacity-100' : 'opacity-100'} text-gray-900 dark:text-white hidden sm:block`}>
              {APP_NAME}
            </span>
          </Link>

          {/* Desktop Links - Centered */}
          <div className="hidden md:flex items-center gap-1">
            <div className="p-1.5 rounded-full bg-white/55 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 backdrop-blur-xl shadow-sm flex items-center gap-1">
              {[...navLinks, ...(isAdmin ? [{ name: 'Admin', path: '/admin' }] : [])].map((link) => {
                const isActive = location.pathname === link.path;
                return (
                  <Link
                    key={link.path}
                    to={link.path}
                    aria-current={isActive ? 'page' : undefined}
                    className={`relative px-5 py-2 rounded-full text-sm font-semibold transition-colors duration-200 ${
                      isActive
                        ? 'text-white'
                        : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="nav-active-pill"
                        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                        className="absolute inset-0 rounded-full bg-gradient-to-r from-violet-600 to-cyan-500 shadow-md shadow-violet-500/20"
                      />
                    )}
                    <span className="relative z-10">{link.name}</span>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Right Actions */}
          <div className="flex items-center gap-0.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => { setIsMobileMenuOpen(false); setIsSearchOpen(true); }}
              className="hidden lg:flex items-center gap-2.5 px-3.5 py-2 rounded-full bg-white/60 dark:bg-white/5 hover:bg-white dark:hover:bg-white/10 border border-slate-200/80 dark:border-white/10 text-xs font-medium text-slate-500 dark:text-gray-300 transition-all shadow-sm"
              aria-label="Open Spotlight Search"
            >
              <Search size={14} className="text-violet-600 dark:text-cyan-400" />
              <span>Search...</span>
              <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-[10px] font-mono text-slate-400 dark:text-gray-400 border border-slate-200 dark:border-white/10">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setIsSearchOpen(true)}
              className="lg:hidden p-2 sm:p-2.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-gray-700 dark:text-gray-200 transition-all"
              aria-label="Search Products"
            >
              <Search size={18} strokeWidth={2} />
            </button>

            <button 
              onClick={toggleTheme}
              className="p-2 sm:p-2.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-gray-700 dark:text-gray-200 transition-all"
              aria-label={isDarkMode ? 'Switch to light theme' : 'Switch to dark theme'}
            >
              {isDarkMode ? <Sun size={18} strokeWidth={2} /> : <Moon size={18} strokeWidth={2} />}
            </button>

            <button
              type="button"
              onClick={() => toggleWishlistDrawer(true)}
              className="relative p-2 sm:p-2.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-gray-700 dark:text-gray-200 transition-all group"
              aria-label={`Open saved items, ${wishlistCount} items`}
            >
              <Heart size={18} strokeWidth={2} className={wishlistCount > 0 ? 'text-rose-500' : ''} />
              {wishlistCount > 0 && (
                <span className="absolute top-0 right-0 w-4 h-4 sm:w-5 sm:h-5 bg-rose-500 text-white text-[9px] sm:text-[10px] font-bold flex items-center justify-center rounded-full shadow-lg border-2 border-white dark:border-gray-900 group-hover:scale-110 transition-transform">
                  {wishlistCount}
                </span>
              )}
            </button>

            <button 
              onClick={() => toggleCart(true)}
              className="relative p-2 sm:p-2.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-gray-700 dark:text-gray-200 transition-all group"
              aria-label={`Open cart, ${cartCount} items`}
            >
              <ShoppingCart size={18} strokeWidth={2} />
              {cartCount > 0 && (
                <span className="absolute top-0 right-0 w-4 h-4 sm:w-5 sm:h-5 bg-indigo-600 text-white text-[9px] sm:text-[10px] font-bold flex items-center justify-center rounded-full shadow-lg border-2 border-white dark:border-gray-900 group-hover:scale-110 transition-transform">
                  {cartCount}
                </span>
              )}
            </button>

            <div className="h-6 w-px bg-gray-200 dark:bg-gray-700 hidden sm:block"></div>

            {user ? (
              <Link to="/profile" aria-label="My account" className="hidden sm:block">
                <div className="w-10 h-10 rounded-full bg-gradient-to-r from-indigo-500 to-fuchsia-500 p-[2px] cursor-pointer hover:shadow-lg transition-all">
                  <div className="w-full h-full bg-white dark:bg-gray-900 rounded-full flex items-center justify-center text-sm font-bold text-gray-700 dark:text-white">
                    {user.name.charAt(0).toUpperCase()}
                  </div>
                </div>
              </Link>
            ) : (
              <Link 
                to="/login"
                className="hidden sm:flex items-center gap-2 px-6 py-2.5 rounded-full bg-gray-900 dark:bg-white text-white dark:text-gray-900 font-bold text-sm shadow-lg hover:shadow-xl hover:-translate-y-0.5 transition-all"
              >
                <span>Login</span>
              </Link>
            )}

            <button 
              className="md:hidden p-2 text-gray-700 dark:text-gray-200"
              id="mobile-menu-toggle"
              type="button"
              aria-label={isMobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={isMobileMenuOpen}
              aria-controls="mobile-menu"
              onClick={() => setIsMobileMenuOpen(open => !open)}
            >
              {isMobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile Menu */}
      {isMobileMenuOpen && (
        <div id="mobile-menu" className="md:hidden absolute top-24 left-4 right-4 max-h-[calc(100dvh-7rem)] overflow-y-auto overscroll-contain glass-panel rounded-3xl animate-fade-in-down shadow-2xl p-4 z-40 border border-white/20">
          <div className="flex flex-col gap-2">
            <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-white/50 dark:bg-white/10 border border-gray-200 dark:border-white/10 mb-1">
              <Search size={16} className="text-gray-400" />
              <input
                type="search"
                aria-label="Search products"
                value={navSearch}
                onChange={(e) => setNavSearch(e.target.value)}
                placeholder="Search products..."
                className="bg-transparent text-sm text-gray-900 dark:text-white outline-none flex-1 min-w-0"
              />
            </form>
            {navLinks.map((link) => (
              <Link
                key={link.path}
                to={link.path}
                aria-current={location.pathname === link.path ? 'page' : undefined}
                onClick={() => setIsMobileMenuOpen(false)}
                className={`p-4 rounded-2xl font-semibold transition-colors flex items-center justify-between ${
                  location.pathname === link.path
                    ? 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-300'
                    : 'text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/5'
                }`}
              >
                {link.name}
              </Link>
            ))}
            {isAdmin && (
              <Link
                to="/admin"
                className="p-4 rounded-2xl font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/5"
              >
                Admin Dashboard
              </Link>
            )}
            <hr className="border-gray-100 dark:border-gray-700/50 my-2" />
            {user ? (
              <>
                <Link to="/profile" className="p-4 rounded-2xl font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/5 flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-indigo-100 dark:bg-indigo-900/50 flex items-center justify-center text-indigo-600">
                    <UserIcon size={16} />
                  </div>
                  My Profile
                </Link>
                <button 
                  onClick={handleLogout}
                  className="w-full p-4 rounded-2xl font-semibold text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 flex items-center gap-3 text-left"
                >
                  <div className="w-8 h-8 rounded-full bg-red-100 dark:bg-red-900/50 flex items-center justify-center text-red-500">
                    <LogOut size={16} />
                  </div>
                  Sign Out
                </button>
              </>
            ) : (
              <Link
                to="/login"
                className="p-4 rounded-2xl font-bold bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-center shadow-lg mt-2"
              >
                Sign In / Register
              </Link>
            )}
          </div>
        </div>
      )}

      {isSearchOpen && (
        <Suspense fallback={null}>
          <CommandSearchModal isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
        </Suspense>
      )}
    </div>
  );
};

export default Navbar;
