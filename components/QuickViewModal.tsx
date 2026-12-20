import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDrawer } from './useDrawer';
import { useNavigate } from 'react-router-dom';
import { X, Plus, Minus, ShoppingBag, ArrowRight, Tag, ShieldCheck, Truck, Zap, Heart, MessageCircle } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Product } from '../types';
import { CURRENCY_SYMBOL, WHATSAPP_NUMBER } from '../constants';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import StudioFrame from './StudioFrame';
import { optimizeCloudinaryUrl } from '../utils/cloudinary';
import { getDiscountedUnitPrice, getVariantBasePrice } from '../utils/pricing';
import { buildProductInquiryWhatsAppUrl, getProductStockSummary } from '../utils/stockDisplay';

interface QuickViewModalProps {
  product: Product | null;
  onClose: () => void;
}

/** Glassmorphic product Quick-View dialog so shoppers can inspect variants & add without leaving scroll position. */
const QuickViewModal: React.FC<QuickViewModalProps> = ({ product, onClose }) => {
  const navigate = useNavigate();
  const { addToCart, toggleCart } = useCart();
  const { isWishlisted, toggleWishlist, recordProductView } = useWishlist();
  const [activeImage, setActiveImage] = useState(0);
  const [qty, setQty] = useState(1);
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [selectedMaterial, setSelectedMaterial] = useState('');
  const panelRef = useDrawer(Boolean(product), onClose);

  useEffect(() => {
    if (!product) return;
    recordProductView(product.id);
    setActiveImage(0);
    setQty(1);
    const availableSizes = product.sizes?.filter((s) => s.trim() !== '' && !product.outOfStockSizes?.includes(s)) || [];
    setSelectedSize(availableSizes[0] || product.sizes?.find((s) => s.trim() !== '') || '');
    setSelectedColor(product.colors?.find((c) => c.trim() !== '') || '');
    setSelectedMaterial(product.materials?.find((m) => m.trim() !== '') || '');
  }, [product?.id]);

  if (typeof document === 'undefined' || !product) return null;

  const validSizes = product.sizes?.filter((s) => s.trim() !== '') || [];
  const validColors = product.colors?.filter((c) => c.trim() !== '') || [];
  const validMaterials = product.materials?.filter((m) => m.trim() !== '') || [];
  const isSizeOut = selectedSize ? product.outOfStockSizes?.includes(selectedSize) : false;
  const isAllSizesOut = validSizes.length > 0 && validSizes.every((s) => product.outOfStockSizes?.includes(s));
  const isOutOfStock = product.stock <= 0 || isAllSizesOut;
  const activeBasePrice = getVariantBasePrice(product, selectedSize || undefined);
  const discountPrice = Math.round(getDiscountedUnitPrice(activeBasePrice, product.discount));
  const stockSummary = getProductStockSummary(product, selectedSize || undefined);
  const hasStudioFrame = product.studioFrame && product.studioFrame !== 'none';

  const handleAdd = () => {
    if (isOutOfStock || isSizeOut) return;
    addToCart(product, qty, selectedSize || undefined, selectedColor || undefined, selectedMaterial || undefined);
    onClose();
  };

  const handleBuyNow = () => {
    if (isOutOfStock || isSizeOut) return;
    addToCart(product, qty, selectedSize || undefined, selectedColor || undefined, selectedMaterial || undefined);
    onClose();
    toggleCart(false);
    navigate('/checkout');
  };

  return createPortal(
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[75] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
      >
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-slate-950/70 backdrop-blur-md"
        />

        <motion.div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label={`Quick view: ${product.title}`}
          tabIndex={-1}
          initial={{ opacity: 0, scale: 0.94, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 12 }}
          transition={{ type: 'spring', stiffness: 320, damping: 26 }}
          onClick={(e) => e.stopPropagation()}
          className="relative w-full max-w-4xl rounded-[2rem] overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 shadow-2xl grid md:grid-cols-2 max-h-[90vh]"
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Quick View"
            className="absolute top-4 right-4 z-20 p-2 rounded-full bg-white/80 dark:bg-black/60 text-slate-700 dark:text-white hover:scale-105 transition-transform shadow-md"
          >
            <X size={18} />
          </button>

          {/* Left Visual Stage */}
          <div className="bg-slate-50 dark:bg-black/40 p-5 flex flex-col gap-3 justify-center">
            <div className="relative aspect-square rounded-2xl overflow-hidden bg-white dark:bg-slate-950 border border-slate-200/70 dark:border-white/10">
              {product.discount && !isOutOfStock ? (
                <span className="absolute top-3 left-3 z-10 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-purple-600 text-white text-xs font-black shadow-md">
                  <Tag size={11} /> {product.discount}% OFF
                </span>
              ) : null}
              {hasStudioFrame ? (
                <StudioFrame
                  src={optimizeCloudinaryUrl(product.images[activeImage] || product.images[0], { width: 900 })}
                  alt={product.title}
                  frame={product.studioFrame}
                  reflection={product.studioReflection ?? true}
                  shadow={product.studioShadow ?? true}
                  scale={product.studioScale ?? 100}
                />
              ) : (
                <img
                  src={optimizeCloudinaryUrl(product.images[activeImage] || product.images[0], { width: 900 })}
                  alt={product.title}
                  className="w-full h-full object-cover"
                />
              )}
            </div>

            {product.images.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {product.images.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`View product image ${idx + 1}`}
                    aria-pressed={activeImage === idx}
                    onClick={() => setActiveImage(idx)}
                    className={`w-14 h-14 rounded-xl overflow-hidden border-2 shrink-0 transition-all ${
                      activeImage === idx
                        ? 'border-violet-600 scale-105'
                        : 'border-transparent opacity-60 hover:opacity-100'
                    }`}
                  >
                    <img src={optimizeCloudinaryUrl(img, { width: 160 })} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right Product Specs & Variants */}
          <div className="p-6 sm:p-8 flex flex-col justify-between overflow-y-auto">
            <div className="space-y-4">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-widest text-violet-600 dark:text-cyan-400">
                  {product.category}
                </span>
                <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 leading-tight">
                  {product.title}
                </h2>
              </div>

              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-3">
                  <span className="text-2xl font-black text-slate-900 dark:text-white">
                    {CURRENCY_SYMBOL} {discountPrice.toLocaleString()}
                  </span>
                  {product.discount ? (
                    <span className="text-sm text-slate-400 line-through">
                      {CURRENCY_SYMBOL} {activeBasePrice.toLocaleString()}
                    </span>
                  ) : null}
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                    stockSummary.tone === 'out'
                      ? 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/25'
                      : stockSummary.tone === 'low'
                        ? 'bg-red-500/15 text-red-600 dark:text-red-300 border-red-500/25'
                        : stockSummary.tone === 'medium'
                          ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/25'
                          : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/25'
                  }`}
                >
                  {stockSummary.badgeText}
                </span>
              </div>

              <p className="text-sm text-slate-600 dark:text-gray-300 leading-relaxed line-clamp-3">
                {product.description}
              </p>

              {/* Variants */}
              {validSizes.length > 0 && (
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-gray-400 mb-1.5">
                    Size
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {validSizes.map((sz) => {
                      const out = product.outOfStockSizes?.includes(sz);
                      const active = selectedSize === sz;
                      return (
                        <button
                          key={sz}
                          type="button"
                          disabled={out}
                          aria-pressed={active}
                          onClick={() => setSelectedSize(sz)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                            out
                              ? 'opacity-40 line-through cursor-not-allowed border-slate-200 dark:border-white/10'
                              : active
                              ? 'bg-violet-600 text-white border-violet-600 shadow-md'
                              : 'border-slate-200 dark:border-white/15 text-slate-700 dark:text-gray-200 hover:border-violet-400'
                          }`}
                        >
                          {sz}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {validColors.length > 0 && (
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-gray-400 mb-1.5">
                    Color
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {validColors.map((color) => (
                      <button
                        key={color}
                        type="button"
                        aria-pressed={selectedColor === color}
                        onClick={() => setSelectedColor(color)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                          selectedColor === color
                            ? 'bg-violet-600 text-white border-violet-600 shadow-md'
                            : 'border-slate-200 dark:border-white/15 text-slate-700 dark:text-gray-200 hover:border-violet-400'
                        }`}
                      >
                        {color}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {validMaterials.length > 0 && (
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-gray-400 mb-1.5">
                    Material
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {validMaterials.map((mat) => (
                      <button
                        key={mat}
                        type="button"
                        aria-pressed={selectedMaterial === mat}
                        onClick={() => setSelectedMaterial(mat)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                          selectedMaterial === mat
                            ? 'bg-violet-600 text-white border-violet-600 shadow-md'
                            : 'border-slate-200 dark:border-white/15 text-slate-700 dark:text-gray-200 hover:border-violet-400'
                        }`}
                      >
                        {mat}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Assurances */}
              <div className="grid grid-cols-2 gap-2 pt-2 text-[11px] text-slate-500 dark:text-gray-400">
                <div className="flex items-center gap-1.5">
                  <Truck size={14} className="text-cyan-500 shrink-0" /> 1–4 day Sri Lanka delivery
                </div>
                <div className="flex items-center gap-1.5">
                  <ShieldCheck size={14} className="text-emerald-500 shrink-0" /> COD / PayPal / Lanka QR
                </div>
              </div>
            </div>

            <div className="pt-6 mt-6 border-t border-slate-200/80 dark:border-white/10 space-y-3">
              {stockSummary.available ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-gray-400">
                    <span>Available stock</span>
                    <span className={`font-bold ${stockSummary.tone === 'low' || stockSummary.tone === 'medium' ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                      {stockSummary.detailText}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/10 border border-slate-200 dark:border-white/10">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        onClick={() => setQty((q) => Math.max(1, q - 1))}
                        disabled={qty <= 1}
                        className="p-1 hover:text-violet-600 dark:hover:text-cyan-400 disabled:opacity-40"
                      >
                        <Minus size={14} />
                      </button>
                      <span className="w-6 text-center text-sm font-bold">{qty}</span>
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        onClick={() => setQty((q) => Math.min(Math.max(1, product.stock), q + 1))}
                        disabled={product.stock <= 0 || qty >= product.stock}
                        className="p-1 hover:text-violet-600 dark:hover:text-cyan-400 disabled:opacity-40"
                      >
                        <Plus size={14} />
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={Boolean(isSizeOut)}
                      onClick={handleAdd}
                      className="flex-1 py-3 px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-sm hover:opacity-90 transition-all inline-flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      <ShoppingBag size={16} /> Add to Bag
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="rounded-xl bg-red-500/10 border border-red-500/25 px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-300">
                    {stockSummary.detailText}
                  </div>
                  <a
                    href={buildProductInquiryWhatsAppUrl(WHATSAPP_NUMBER, product, {
                      mode: 'restock',
                      selectedSize: selectedSize || undefined,
                      selectedColor: selectedColor || undefined,
                    })}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-3 px-4 rounded-xl bg-[#25D366] text-white font-bold text-xs sm:text-sm hover:opacity-95 transition-opacity inline-flex items-center justify-center gap-2 shadow-md"
                  >
                    <MessageCircle size={15} /> Notify Me on WhatsApp When Restocked
                  </a>
                </div>
              )}

              <div className="flex items-center gap-2.5">
                {stockSummary.available && (
                  <button
                    type="button"
                    disabled={Boolean(isSizeOut)}
                    onClick={handleBuyNow}
                    className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 text-white font-bold text-sm hover:scale-[1.01] transition-transform inline-flex items-center justify-center gap-1.5 shadow-lg shadow-violet-500/20"
                  >
                    <Zap size={15} /> Instant Checkout
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => toggleWishlist(product.id)}
                  aria-label={isWishlisted(product.id) ? 'Remove from saved items' : 'Save to wishlist'}
                  aria-pressed={isWishlisted(product.id)}
                  className={`p-3 rounded-xl border transition-colors ${
                    isWishlisted(product.id)
                      ? 'bg-rose-500 text-white border-rose-500'
                      : 'border-slate-200 dark:border-white/15 text-slate-600 dark:text-gray-300 hover:text-rose-500'
                  }`}
                >
                  <Heart size={16} className={isWishlisted(product.id) ? 'fill-white' : ''} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate(`/product/${product.slug}`);
                  }}
                  className="py-3 px-4 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-bold text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors inline-flex items-center gap-1"
                >
                  Full Details <ArrowRight size={13} />
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>,
    document.body
  );
};

export default QuickViewModal;
