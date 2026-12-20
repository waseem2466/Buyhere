import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDrawer } from './useDrawer';
import { X, Heart, ShoppingBag, Trash2, ArrowRight } from 'lucide-react';
import { useWishlist } from '../context/WishlistContext';
import { useCart } from '../context/CartContext';
import { storeService } from '../services/storeService';
import { Product } from '../types';
import { CURRENCY_SYMBOL } from '../constants';
import { optimizeCloudinaryUrl } from '../utils/cloudinary';

/** Slide-over Saved Favorites / Wishlist drawer synced with live catalog prices & stock. */
const WishlistSidebar: React.FC = () => {
  const { wishlistIds, isWishlistOpen, toggleWishlistDrawer, removeFromWishlist, clearWishlist } = useWishlist();
  const { addToCart } = useCart();
  const [products, setProducts] = useState<Product[]>(() => storeService.getStoredProductsSync());
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const panelRef = useDrawer(isWishlistOpen, () => toggleWishlistDrawer(false));

  useEffect(() => {
    if (!isWishlistOpen) return;
    if (products.length === 0) setLoading(true);
    setLoadError(false);
    storeService
      .getProductsWithStatus()
      .then((result) => {
        setProducts(result.products);
        setLoadError(result.source !== 'live');
      })
      .catch((err) => {
        setLoadError(true);
        console.error('Wishlist load failed:', err instanceof Error ? err.message : String(err));
      })
      .finally(() => setLoading(false));
  }, [isWishlistOpen, retry]);

  const savedProducts = useMemo(() => {
    if (wishlistIds.length === 0) return [];
    const byId = new Map(products.map((p) => [p.id, p]));
    return wishlistIds.map((id) => byId.get(id)).filter((p): p is Product => Boolean(p));
  }, [products, wishlistIds]);

  if (!isWishlistOpen) return null;

  const handleMoveToBag = (product: Product) => {
    const availableSizes = product.sizes?.filter((s) => s.trim() !== '' && !product.outOfStockSizes?.includes(s)) || [];
    addToCart(
      product,
      1,
      availableSizes[0] || product.sizes?.[0] || undefined,
      product.colors?.[0] || undefined,
      product.materials?.[0] || undefined
    );
    toggleWishlistDrawer(false);
  };

  return (
    <div className="fixed inset-0 z-[60] flex justify-end">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity"
        onClick={() => toggleWishlistDrawer(false)}
      />

      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="wishlist-title" tabIndex={-1} className="relative w-full max-w-md h-full glass-panel border-l border-white/40 shadow-2xl flex flex-col animate-slide-in-right">
        <div className="p-4 sm:p-6 flex items-center justify-between border-b border-gray-200/30 dark:border-gray-700/30">
          <div>
            <h2 id="wishlist-title" className="text-2xl font-bold text-gray-800 dark:text-white flex items-center gap-2">
              <Heart size={20} className="text-rose-500 fill-rose-500" />
              Saved Items
              {wishlistIds.length > 0 && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-rose-500 text-white">
                  {wishlistIds.length}
                </span>
              )}
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Bookmark your favorite finds &amp; move them to your bag anytime
            </p>
          </div>
          <button
            type="button"
            onClick={() => toggleWishlistDrawer(false)}
            className="p-2 rounded-full hover:bg-gray-100/50 dark:hover:bg-white/10 transition-colors text-gray-500 dark:text-gray-400"
            aria-label="Close Saved Items"
          >
            <X size={24} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {loadError && savedProducts.length > 0 && <div role="status" className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-100">Showing saved product information. Prices and availability may have changed. <button type="button" onClick={() => setRetry(n => n + 1)} className="font-bold underline">Try again</button></div>}
          {wishlistIds.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-gray-500 dark:text-gray-400 gap-4 text-center">
              <Heart className="w-16 h-16 opacity-25 text-rose-500" />
              <div>
                <p className="text-lg font-semibold text-gray-800 dark:text-gray-100">No saved items yet</p>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  Tap the heart icon on any product to save it here.
                </p>
              </div>
              <Link
                to="/shop"
                onClick={() => toggleWishlistDrawer(false)}
                className="px-6 py-2.5 bg-gradient-to-r from-violet-600 to-cyan-500 text-white font-bold text-sm rounded-xl shadow-lg hover:opacity-95 transition-opacity inline-flex items-center gap-1.5"
              >
                Explore Shop <ArrowRight size={15} />
              </Link>
            </div>
          ) : loading && savedProducts.length === 0 ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-24 rounded-2xl bg-slate-200/70 dark:bg-white/5 animate-pulse" />
              ))}
            </div>
          ) : loadError && savedProducts.length === 0 ? (
            <div role="alert" className="text-center py-12 text-gray-600 dark:text-gray-300"><p>We couldn't load your saved items. Please try again.</p><button type="button" onClick={() => setRetry(n => n + 1)} className="mt-4 px-5 py-2 rounded-xl bg-violet-600 text-white font-bold">Try again</button></div>
          ) : savedProducts.length === 0 ? (
            <p className="text-center py-12 text-gray-500">Your saved products are no longer available in the catalog.</p>
          ) : (
            savedProducts.map((item) => {
              const finalPrice = item.discount
                ? item.price_retail * (1 - item.discount / 100)
                : item.price_retail;
              const isAllSizesOut =
                item.sizes &&
                item.sizes.filter((s) => s.trim() !== '').length > 0 &&
                item.sizes.filter((s) => s.trim() !== '').every((sz) => item.outOfStockSizes?.includes(sz));
              const outOfStock = item.stock <= 0 || isAllSizesOut;
              const hasOptions = [item.sizes, item.colors, item.materials].some(options => options?.some(option => option.trim()));

              return (
                <div key={item.id} className="flex gap-4 p-4 glass-card rounded-2xl">
                  <Link
                    to={`/product/${item.slug}`}
                    onClick={() => toggleWishlistDrawer(false)}
                    className="shrink-0"
                  >
                    <img
                      src={optimizeCloudinaryUrl(item.images[0], { width: 160 })}
                      alt={item.title}
                      className="w-20 h-20 object-cover rounded-xl shadow-sm bg-white/80 dark:bg-black/30"
                    />
                  </Link>
                  <div className="flex-1 min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-violet-600 dark:text-cyan-400">
                      {item.category}
                    </span>
                    <Link
                      to={`/product/${item.slug}`}
                      onClick={() => toggleWishlistDrawer(false)}
                      className="block font-bold text-sm text-gray-800 dark:text-gray-100 truncate hover:text-violet-600 dark:hover:text-cyan-300"
                    >
                      {item.title}
                    </Link>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-sm font-extrabold text-purple-600 dark:text-purple-400">
                        {CURRENCY_SYMBOL} {finalPrice.toLocaleString()}
                      </span>
                      {item.discount ? (
                        <span className="text-xs text-gray-400 line-through">
                          {item.price_retail.toLocaleString()}
                        </span>
                      ) : null}
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-3">
                      {hasOptions && !outOfStock ? (
                        <Link to={`/product/${item.slug}`} onClick={() => toggleWishlistDrawer(false)} className="flex-1 py-2 px-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold text-center">Choose options</Link>
                      ) : <button
                        type="button"
                        disabled={Boolean(outOfStock)}
                        onClick={() => handleMoveToBag(item)}
                        className="flex-1 py-2 px-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-40 cursor-pointer"
                      >
                        <ShoppingBag size={13} />
                        {outOfStock ? 'Sold Out' : 'Move to Bag'}
                      </button>}
                      <button
                        type="button"
                        onClick={() => removeFromWishlist(item.id)}
                        className="p-2 rounded-xl text-red-400 hover:text-red-500 hover:bg-red-500/10 transition-colors"
                        aria-label={`Remove ${item.title} from saved`}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {wishlistIds.length > 0 && (
          <div className="p-5 border-t border-gray-200/30 dark:border-gray-700/30 bg-white/40 dark:bg-gray-900/50 backdrop-blur-md flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={clearWishlist}
              className="text-xs font-semibold text-gray-500 dark:text-gray-400 hover:text-red-500 transition-colors"
            >
              Clear All
            </button>
            <Link
              to="/shop"
              onClick={() => toggleWishlistDrawer(false)}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-md"
            >
              Continue Shopping <ArrowRight size={14} />
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};

export default WishlistSidebar;
