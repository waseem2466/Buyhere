import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { useDrawer } from './useDrawer';
import { Search, X, ArrowRight, Sparkles, Plus, Check, Tag } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { storeService } from '../services/storeService';
import { CategoryItem, Product } from '../types';
import { CURRENCY_SYMBOL } from '../constants';
import { useCart } from '../context/CartContext';
import { optimizeCloudinaryUrl } from '../utils/cloudinary';
import CategoryIcon from './CategoryIcon';

interface CommandSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

/** Instant Command-K product & category spotlight search overlay. */
const CommandSearchModal: React.FC<CommandSearchModalProps> = ({ isOpen, onClose }) => {
  const [query, setQuery] = useState('');
  const [products, setProducts] = useState<Product[]>(() => storeService.getStoredProductsSync());
  const [categories, setCategories] = useState<CategoryItem[]>(() => storeService.getCachedCategoriesSync());
  const [loading, setLoading] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [catalogSource, setCatalogSource] = useState<'live' | 'cache' | 'unavailable'>('live');
  const [retry, setRetry] = useState(0);
  const [addedId, setAddedId] = useState<string | null>(null);
  const navigate = useNavigate();
  const { addToCart } = useCart();
  const panelRef = useDrawer(isOpen, onClose);

  useEffect(() => {
    if (!isOpen || hasLoaded) return;
    if (products.length === 0) setLoading(true);
    Promise.all([storeService.getProductsWithStatus(), storeService.getCategories()])
      .then(([result, cats]) => {
        setProducts(result.products);
        setCatalogSource(result.source);
        if (cats.length > 0) setCategories(cats);
        setHasLoaded(result.source !== 'unavailable');
      })
      .catch((err) => {
        setCatalogSource('unavailable');
        console.error('Search spotlight load failed:', err instanceof Error ? err.message : String(err));
      })
      .finally(() => setLoading(false));
  }, [isOpen, hasLoaded, retry]);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      const featured = products.filter((p) => p.featured);
      return (featured.length > 0 ? featured : products).slice(0, 6);
    }
    return products
      .filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [products, query]);

  const handleSearchAll = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    navigate(trimmed ? `/shop?q=${encodeURIComponent(trimmed)}` : '/shop');
    onClose();
  };

  const handleSelectProduct = (slug: string) => {
    navigate(`/product/${slug}`);
    onClose();
  };

  const handleSelectCategory = (catName: string) => {
    navigate(`/shop?category=${encodeURIComponent(catName)}`);
    onClose();
  };

  const handleQuickAdd = (e: React.MouseEvent, product: Product) => {
    e.stopPropagation();
    if ([product.sizes, product.colors, product.materials].some(options => options?.some(option => option.trim()))) {
      handleSelectProduct(product.slug);
      return;
    }
    onClose();
    const availableSizes = product.sizes?.filter((s) => s.trim() !== '' && !product.outOfStockSizes?.includes(s)) || [];
    const defaultSize = availableSizes[0] || product.sizes?.[0] || undefined;
    addToCart(product, 1, defaultSize, product.colors?.[0] || undefined, product.materials?.[0] || undefined);
    setAddedId(product.id);
    setTimeout(() => setAddedId(null), 1200);
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[80] flex items-start justify-center pt-16 sm:pt-24 px-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/65 backdrop-blur-md"
          />

          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label="Search products"
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.96, y: -16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -12 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="relative w-full max-w-2xl rounded-3xl overflow-hidden bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-white/15 shadow-[0_32px_80px_-15px_rgba(0,0,0,0.6)] backdrop-blur-2xl"
          >
            {/* Search Bar */}
            <form onSubmit={handleSearchAll} className="flex items-center gap-3 px-5 py-4 border-b border-slate-200/80 dark:border-white/10">
              <Search size={20} className="text-violet-600 dark:text-cyan-400 shrink-0" />
              <input
                type="text"
                aria-label="Search products"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search power tools, smart tech, fashion, skincare..."
                className="w-full bg-transparent text-sm sm:text-base text-slate-900 dark:text-white placeholder:text-slate-400 outline-none font-medium"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="text-xs font-semibold text-slate-400 hover:text-slate-700 dark:hover:text-white px-2 py-1 rounded-lg"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 dark:text-gray-400 transition-colors"
                aria-label="Close search"
              >
                <X size={18} />
              </button>
            </form>

            {/* Body */}
            <div className="max-h-[65vh] overflow-y-auto p-5 space-y-5">
              {/* Quick Categories */}
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400 dark:text-gray-400 mb-2.5">
                  Browse Departments
                </p>
                <div className="flex flex-wrap gap-2">
                  {categories.slice(0, 8).map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => handleSelectCategory(cat.name)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-white/5 hover:bg-violet-600 hover:text-white dark:hover:bg-violet-600 text-slate-700 dark:text-gray-200 border border-slate-200/80 dark:border-white/10 transition-all cursor-pointer"
                    >
                      <CategoryIcon icon={cat.icon} name={cat.name} size={13} />
                      <span>{cat.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Matching / Featured Products */}
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400 dark:text-gray-400 flex items-center gap-1.5">
                    <Sparkles size={12} className="text-violet-500" />
                    {query.trim() ? `Matches (${filteredProducts.length})` : 'Featured Spotlight'}
                  </p>
                  {query.trim() && (
                    <button
                      type="button"
                      onClick={handleSearchAll}
                      className="text-xs font-bold text-violet-600 dark:text-cyan-400 hover:underline inline-flex items-center gap-1"
                    >
                      View all in Shop <ArrowRight size={12} />
                    </button>
                  )}
                </div>

                {!loading && catalogSource === 'cache' && <p role="status" className="mb-3 text-xs text-amber-700 dark:text-amber-300">Showing saved products. Prices and availability may have changed.</p>}
                {loading ? (
                  <div className="space-y-2.5">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="h-16 rounded-2xl bg-slate-100 dark:bg-white/5 animate-pulse" />
                    ))}
                  </div>
                ) : catalogSource === 'unavailable' ? (
                  <div role="alert" className="py-8 text-center text-sm text-slate-600 dark:text-gray-300">
                    <p>Search is temporarily unavailable. Please try again.</p>
                    <button type="button" onClick={() => setRetry(n => n + 1)} className="mt-3 font-bold text-violet-600 dark:text-cyan-400 underline">Try again</button>
                  </div>
                ) : filteredProducts.length === 0 ? (
                  <div className="py-10 text-center rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10">
                    <p className="text-sm font-medium text-slate-600 dark:text-gray-300">No items matching &ldquo;{query}&rdquo;</p>
                    <button
                      type="button"
                      onClick={() => {
                        navigate('/shop');
                        onClose();
                      }}
                      className="mt-2 text-xs font-bold text-violet-600 dark:text-cyan-400 hover:underline"
                    >
                      Browse full catalog →
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {filteredProducts.map((product) => {
                      const finalPrice = product.discount
                        ? product.price_retail * (1 - product.discount / 100)
                        : product.price_retail;
                      const sizes = product.sizes?.filter(size => size.trim()) || [];
                      const outOfStock = product.stock <= 0 || (sizes.length > 0 && sizes.every(size => product.outOfStockSizes?.includes(size)));
                      const hasOptions = [product.sizes, product.colors, product.materials].some(options => options?.some(option => option.trim()));
                      const justAdded = addedId === product.id;

                      return (
                        <div
                          key={product.id}
                          className="group flex items-center gap-3.5 p-2.5 rounded-2xl hover:bg-slate-100/90 dark:hover:bg-white/10 border border-transparent hover:border-slate-200 dark:hover:border-white/10 transition-all"
                        >
                          <img
                            src={optimizeCloudinaryUrl(product.images[0], { width: 120 })}
                            alt={product.title}
                            className="w-14 h-14 rounded-xl object-cover bg-white/80 dark:bg-black/30 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-violet-600 dark:text-cyan-400">
                                {product.category}
                              </span>
                              {product.discount ? (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-black px-1.5 py-0.5 rounded bg-purple-600/15 text-purple-600 dark:text-purple-300">
                                  <Tag size={9} /> {product.discount}% OFF
                                </span>
                              ) : null}
                            </div>
                            <Link to={`/product/${product.slug}`} onClick={onClose} className="block font-bold text-sm text-slate-900 dark:text-white truncate hover:text-violet-600 dark:hover:text-cyan-300 transition-colors">
                              {product.title}
                            </Link>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-xs font-extrabold text-slate-800 dark:text-gray-100">
                                {CURRENCY_SYMBOL} {finalPrice.toLocaleString()}
                              </span>
                              {product.discount ? (
                                <span className="text-[11px] text-slate-400 line-through">
                                  {product.price_retail.toLocaleString()}
                                </span>
                              ) : null}
                            </div>
                          </div>
                          {!outOfStock ? (
                            <button
                              type="button"
                              onClick={(e) => handleQuickAdd(e, product)}
                              className={`shrink-0 px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1 transition-all ${
                                justAdded
                                  ? 'bg-emerald-500 text-white'
                                  : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-violet-600 dark:hover:bg-violet-500 dark:hover:text-white'
                              }`}
                              aria-label={hasOptions ? `Choose options for ${product.title}` : `Add ${product.title} to bag`}
                              title={hasOptions ? "Choose options" : "Quick add to bag"}
                            >
                              {justAdded ? <Check size={14} /> : <Plus size={14} />}
                              <span className="hidden sm:inline">{justAdded ? 'Added' : hasOptions ? 'Choose' : 'Add'}</span>
                            </button>
                          ) : (
                            <span className="text-[10px] font-bold uppercase text-red-500 px-2">Sold out</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Footer Shortcuts */}
            <div className="px-5 py-3 bg-slate-50/90 dark:bg-black/30 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-between text-[11px] text-slate-500 dark:text-gray-400">
              <span>Press <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-white/10 border border-slate-200 dark:border-white/15 font-mono text-[10px]">Enter</kbd> to view all results</span>
              <span><kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-white/10 border border-slate-200 dark:border-white/15 font-mono text-[10px]">Esc</kbd> to close</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default CommandSearchModal;
