import React from 'react';
import { useDrawer } from './useDrawer';
import { X, Plus, Minus, Trash2, Truck, ShieldCheck, ArrowRight, Sparkles, AlertTriangle } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { Link } from 'react-router-dom';
import { CURRENCY_SYMBOL } from '../constants';
import { optimizeCloudinaryUrl } from '../utils/cloudinary';
import { getCartLineKey, getMaxAllowedQtyForLine } from '../utils/cartStock';

const CartSidebar: React.FC = () => {
  const { cart, isCartOpen, toggleCart, updateQty, removeFromCart, cartTotal, cartCount, stockNotice, clearStockNotice } = useCart();

  const panelRef = useDrawer(isCartOpen, () => toggleCart(false));
  if (!isCartOpen) return null;

  const totalSavings = cart.reduce((sum, item) => {
    if (!item.discount) return sum;
    return sum + (item.price_retail * (item.discount / 100)) * item.qty;
  }, 0);

  return (
    <div className="fixed inset-0 z-[60] flex justify-end">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity"
        onClick={() => toggleCart(false)}
      />

      {/* Sidebar */}
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="cart-title" tabIndex={-1} className="relative w-full max-w-md h-full glass-panel border-l border-white/40 shadow-2xl flex flex-col animate-slide-in-right">
        <div className="p-4 sm:p-6 flex items-center justify-between border-b border-gray-200/30 dark:border-gray-700/30">
          <div>
            <h2 id="cart-title" className="text-2xl font-bold text-gray-800 dark:text-white flex items-center gap-2">
              Your Bag
              {cartCount > 0 && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-violet-600 text-white">
                  {cartCount}
                </span>
              )}
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 flex items-center gap-1">
              <Truck size={12} className="text-cyan-500" /> Island-wide courier · 1–4 business days
            </p>
          </div>
          <button 
            aria-label="Close shopping bag"
            onClick={() => toggleCart(false)}
            className="p-2 rounded-full hover:bg-gray-100/50 dark:hover:bg-white/10 transition-colors text-gray-500 dark:text-gray-400"
          >
            <X size={24} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {stockNotice && (
            <div className="flex items-start justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-xs font-semibold text-amber-700 dark:text-amber-300">
              <span className="inline-flex items-start gap-2">
                <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                <span>{stockNotice}</span>
              </span>
              <button
                type="button"
                onClick={clearStockNotice}
                aria-label="Dismiss notice"
                className="p-0.5 opacity-70 hover:opacity-100"
              >
                <X size={13} />
              </button>
            </div>
          )}

          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-gray-500 dark:text-gray-400 gap-4">
              <ShoppingBagIcon className="w-16 h-16 opacity-30" />
              <p className="text-lg">Your cart is empty</p>
              <Link to="/shop"
                onClick={() => toggleCart(false)}
                className="px-6 py-2 bg-purple-600 text-white rounded-xl shadow-lg hover:shadow-purple-500/30 transition-all"
              >
                Start Shopping
              </Link>
            </div>
          ) : (
            cart.map((item) => {
              const uniqueKey = getCartLineKey(item);
              const maxAllowed = getMaxAllowedQtyForLine(
                cart,
                item,
                item.selectedSize,
                item.selectedColor,
                item.selectedMaterial
              );
              const atStockCap = maxAllowed <= 0 || item.qty >= maxAllowed;
              const exceedsStock = item.qty > maxAllowed || maxAllowed <= 0;
              return (
                <div key={uniqueKey} className="flex gap-3.5 sm:gap-4 p-3.5 sm:p-4 glass-card rounded-xl">
                  <img 
                    src={optimizeCloudinaryUrl(item.images[0], { width: 160 })} 
                    alt={item.title} 
                    className="w-16 h-16 object-cover rounded-lg shadow-sm shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-gray-800 dark:text-gray-100 line-clamp-1">{item.title}</h3>
                    <p className="text-purple-600 dark:text-purple-400 text-sm font-medium">
                      {CURRENCY_SYMBOL} {(item.price_retail * (1 - (item.discount || 0)/100)).toLocaleString()}
                    </p>

                    {/* Variant selections tags display */}
                    {(item.selectedSize || item.selectedColor || item.selectedMaterial) && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {item.selectedSize && (
                          <span className="px-1.5 py-0.5 text-[10px] font-bold bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 rounded border border-gray-200 dark:border-gray-700">
                            Size: {item.selectedSize}
                          </span>
                        )}
                        {item.selectedColor && (
                          <span className="px-1.5 py-0.5 text-[10px] font-bold bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 rounded border border-gray-200 dark:border-gray-700">
                            Color: {item.selectedColor}
                          </span>
                        )}
                        {item.selectedMaterial && (
                          <span className="px-1.5 py-0.5 text-[10px] font-bold bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 rounded border border-gray-200 dark:border-gray-700">
                            Mat: {item.selectedMaterial}
                          </span>
                        )}
                      </div>
                    )}

                    {(exceedsStock || (item.stock > 0 && item.stock <= 5) || atStockCap) && (
                      <p className={`text-[10px] font-bold mt-1 ${
                        exceedsStock
                          ? 'text-red-500'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}>
                        {maxAllowed <= 0
                          ? 'Currently out of stock'
                          : exceedsStock
                            ? `Only ${maxAllowed} available — please reduce qty`
                            : atStockCap
                              ? `Max available stock (${maxAllowed})`
                              : `Only ${item.stock} left in stock`}
                      </p>
                    )}
                    
                    <div className="flex items-center justify-between mt-2.5">
                      <div className="flex items-center gap-3 bg-white/40 dark:bg-white/10 rounded-lg px-2 py-1">
                        <button 
                          aria-label={`Decrease quantity of ${item.title}`}
                          onClick={() => updateQty(item.id, item.qty - 1, item.selectedSize, item.selectedColor, item.selectedMaterial)}
                          className="p-1 hover:text-purple-600 dark:hover:text-purple-400 dark:text-gray-200 disabled:opacity-50"
                        >
                          <Minus size={12} />
                        </button>
                        <span className="text-sm font-medium w-4 text-center text-gray-800 dark:text-gray-200">{item.qty}</span>
                        <button 
                          aria-label={`Increase quantity of ${item.title}`}
                          onClick={() => updateQty(item.id, item.qty + 1, item.selectedSize, item.selectedColor, item.selectedMaterial)}
                          disabled={atStockCap}
                          title={atStockCap ? `Maximum available stock (${maxAllowed}) reached` : 'Increase quantity'}
                          className="p-1 hover:text-purple-600 dark:hover:text-purple-400 dark:text-gray-200 disabled:opacity-35 disabled:cursor-not-allowed"
                        >
                          <Plus size={12} />
                        </button>
                      </div>
                      <button 
                        aria-label={`Remove ${item.title} from bag`}
                        onClick={() => removeFromCart(item.id, item.selectedSize, item.selectedColor, item.selectedMaterial)}
                        className="text-red-400 hover:text-red-600 p-2"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {cart.length > 0 && (
          <div className="p-4 sm:p-6 border-t border-gray-200/30 dark:border-gray-700/30 bg-white/40 dark:bg-gray-900/50 backdrop-blur-md space-y-3 sm:space-y-4">
            {totalSavings > 0 && (
              <div className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles size={13} /> Deal Savings Applied
                </span>
                <span>-{CURRENCY_SYMBOL} {totalSavings.toLocaleString()}</span>
              </div>
            )}

            <div className="flex justify-between items-center">
              <span className="text-gray-600 dark:text-gray-300 font-medium">Subtotal</span>
              <span className="text-2xl font-extrabold text-gray-800 dark:text-white">
                {CURRENCY_SYMBOL} {cartTotal.toLocaleString()}
              </span>
            </div>

            <p className="text-xs text-gray-500 dark:text-gray-400">Delivery charges are confirmed separately.</p>
            <Link
              to="/checkout"
              onClick={() => toggleCart(false)}
              className="flex items-center justify-center gap-2 w-full py-3.5 sm:py-4 bg-gradient-to-r from-violet-600 via-purple-600 to-cyan-500 text-white text-center font-bold rounded-2xl shadow-lg hover:shadow-violet-500/30 hover:scale-[1.01] transition-all"
            >
              <span>Checkout Now</span>
              <ArrowRight size={17} />
            </Link>
            <button
              type="button"
              onClick={() => toggleCart(false)}
              className="w-full py-1.5 text-xs font-semibold text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors"
            >
              Continue Shopping
            </button>
            <p className="text-center text-[11px] text-gray-500 dark:text-gray-400 flex items-center justify-center gap-1.5">
              <ShieldCheck size={13} className="text-emerald-500" /> COD, Lanka QR &amp; PayPal supported at checkout
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

// Helper component for empty state icon
const ShoppingBagIcon = ({ className }: { className?: string }) => (
  <svg 
    xmlns="http://www.w3.org/2000/svg" 
    viewBox="0 0 24 24" 
    fill="none" 
    stroke="currentColor" 
    strokeWidth="1.5" 
    strokeLinecap="round" 
    strokeLinejoin="round" 
    className={className}
  >
    <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
    <line x1="3" y1="6" x2="21" y2="6" />
    <path d="M16 10a4 4 0 0 1-8 0" />
  </svg>
);

export default CartSidebar;