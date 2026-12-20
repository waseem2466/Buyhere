import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Check, Eye, Tag, Heart, Play } from 'lucide-react';
import { motion } from 'motion/react';
import { Product } from '../types';
import { CURRENCY_SYMBOL } from '../constants';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import StudioFrame from './StudioFrame';
import QuickViewModal from './QuickViewModal';
import { optimizeCloudinaryUrl } from '../utils/cloudinary';
import { getPriceRangeSummary } from '../utils/pricing';
import { getProductStockSummary } from '../utils/stockDisplay';
import { isPlayableProductVideoUrl } from '../utils/video';

interface ProductCardProps {
  product: Product;
}

const ProductCard: React.FC<ProductCardProps> = ({ product }) => {
  const { addToCart } = useCart();
  const { isWishlisted, toggleWishlist } = useWishlist();
  const [justAdded, setJustAdded] = useState(false);
  const [isQuickViewOpen, setIsQuickViewOpen] = useState(false);
  const saved = isWishlisted(product.id);
  
  const priceSummary = getPriceRangeSummary(product);
  const discountPrice = product.discount 
    ? product.price_retail * (1 - product.discount / 100) 
    : null;

  const isAllSizesOutOfStock = product.sizes && product.sizes.filter(s => s.trim() !== '').length > 0 && 
    product.sizes.filter(s => s.trim() !== '').every(size => product.outOfStockSizes?.includes(size));
  const isOutOfStock = product.stock <= 0 || isAllSizesOutOfStock;
  const stockSummary = getProductStockSummary(product);
  const hasVideo = isPlayableProductVideoUrl(product.videoUrl);

  const handleAddToCart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isOutOfStock) return;
    // Let shoppers choose their preferred options before adding variant products.
    if ((product.sizes?.filter(s => s.trim()).length || 0) > 1 ||
        (product.colors?.filter(s => s.trim()).length || 0) > 1 ||
        (product.materials?.filter(s => s.trim()).length || 0) > 1) {
      setIsQuickViewOpen(true);
      return;
    }
    
    // Choose first in-stock variant
    const availableSizes = product.sizes?.filter(s => s.trim() !== '' && !product.outOfStockSizes?.includes(s)) || [];
    const defaultSize = availableSizes.length > 0 ? availableSizes[0] : (product.sizes?.[0] || '');
    const defaultColor = product.colors?.[0] || '';
    const defaultMaterial = product.materials?.[0] || '';
    
    addToCart(product, 1, defaultSize || undefined, defaultColor || undefined, defaultMaterial || undefined);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1300);
  };

  const handleQuickView = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsQuickViewOpen(true);
  };

  const hasStudioFrame = product.studioFrame && product.studioFrame !== 'none';
  const hasSecondaryImage = !hasStudioFrame && product.images && product.images.length > 1 && Boolean(product.images[1]);

  return (
    <>
    <motion.div
      initial="initial"
      whileHover="hover"
      whileTap="tap"
      variants={{
        initial: { y: 0, scale: 1 },
        hover: isOutOfStock ? {} : { y: -8, scale: 1.015 },
      }}
      transition={{ type: 'spring', stiffness: 350, damping: 25 }}
      className="h-full flex flex-col"
    >
      <div
        className={`group glass-card rounded-[2rem] overflow-hidden flex flex-col h-full relative transition-all duration-300 ${isOutOfStock ? 'opacity-80' : 'hover:shadow-2xl'}`}
      >
        <Link to={`/product/${product.slug}`} aria-label={`View ${product.title}`} className="absolute inset-0 z-10 rounded-[2rem] focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-500 focus-visible:outline-offset-[-4px]" />
        {/* Discount Badge */}
        {product.discount && !isOutOfStock && (
          <motion.div 
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ 
              scale: [1, 1.04, 1],
              opacity: 1
            }}
            transition={{
              scale: {
                repeat: Infinity,
                duration: 2.5,
                ease: "easeInOut"
              },
              opacity: { duration: 0.3 }
            }}
            className="absolute top-2 right-2 sm:top-4 sm:right-4 z-10 bg-purple-600 text-white text-[10px] sm:text-xs font-black px-2 sm:px-3 py-1.5 rounded-full shadow-md cursor-default pointer-events-none inline-flex items-center gap-1"
          >
            <Tag size={12} /> {product.discount}% OFF
          </motion.div>
        )}

        {/* Sold Out Badge */}
        {isOutOfStock && (
          <div className="absolute top-4 left-4 z-10 bg-red-600 text-white text-[10px] font-black tracking-widest uppercase px-3 py-1.5 rounded-full shadow-md">
            SOLD OUT
          </div>
        )}
        {hasVideo && !isOutOfStock && (
          <div className="absolute bottom-3 left-3 z-10 bg-black/75 backdrop-blur-md text-white text-[10px] font-bold px-2.5 py-1 rounded-full inline-flex items-center gap-1 border border-white/15 pointer-events-none">
            <Play size={10} className="fill-white" /> Video
          </div>
        )}

        {/* Wishlist Heart Toggle */}
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleWishlist(product.id);
          }}
          aria-label={saved ? 'Remove from saved items' : 'Save to wishlist'}
          aria-pressed={saved}
          className={`absolute top-2 sm:top-4 ${isOutOfStock ? 'right-2 sm:right-4' : 'left-2 sm:left-4'} z-20 w-11 h-11 rounded-full backdrop-blur-md border flex items-center justify-center transition-all hover:scale-110 active:scale-95 cursor-pointer shadow-sm ${
            saved
              ? 'bg-rose-500 text-white border-rose-400'
              : 'bg-white/80 dark:bg-black/50 text-slate-600 dark:text-gray-200 border-white/60 dark:border-white/15 hover:text-rose-500'
          }`}
        >
          <Heart size={16} className={saved ? 'fill-white' : ''} />
        </button>
        
        {/* Image Area */}
        <div className={`relative aspect-square overflow-hidden ${hasStudioFrame ? 'p-0' : 'p-0 bg-gradient-to-br from-white/40 to-white/10 dark:from-white/5 dark:to-transparent'} transition-colors`}>
          {hasStudioFrame ? (
            <motion.div 
              variants={{
                initial: { scale: 1 },
                hover: { scale: 1.04 }
              }}
              transition={{ type: 'spring', stiffness: 220, damping: 25 }}
              className="w-full h-full"
            >
              <StudioFrame 
                src={optimizeCloudinaryUrl(product.images[0], { width: 600 })} 
                alt={product.title} 
                frame={product.studioFrame}
                reflection={product.studioReflection ?? true}
                shadow={product.studioShadow ?? true}
                scale={product.studioScale ?? 100}
              />
            </motion.div>
          ) : (
            <>
              <motion.img 
                variants={{
                  initial: { scale: 1 },
                  hover: { scale: 1.06 }
                }}
                transition={{ type: 'spring', stiffness: 220, damping: 25 }}
                src={optimizeCloudinaryUrl(product.images[0], { width: 800 })} 
                alt={product.title} 
                loading="lazy"
                decoding="async"
                className={`w-full h-full object-cover transition-opacity duration-500 ${hasSecondaryImage ? 'group-hover:opacity-0' : ''}`}
                referrerPolicy="no-referrer"
              />
              {hasSecondaryImage && (
                <img
                  src={optimizeCloudinaryUrl(product.images[1], { width: 800 })}
                  alt={`${product.title} preview`}
                  loading="lazy"
                  decoding="async"
                  className="absolute inset-0 w-full h-full object-cover opacity-0 group-hover:opacity-100 scale-105 transition-all duration-500 pointer-events-none"
                  referrerPolicy="no-referrer"
                />
              )}
            </>
          )}

          {/* Sold out semi-transparent visual overlay */}
          {isOutOfStock && (
            <div className="absolute inset-0 bg-black/40 backdrop-blur-[1px] flex items-center justify-center">
              <span className="bg-white/95 dark:bg-black/90 px-5 py-2.5 rounded-2xl text-xs font-black tracking-widest text-red-600 dark:text-red-400 border border-red-500/20 shadow-2xl">
                TEMPORARILY OUT OF STOCK
              </span>
            </div>
          )}
          
          {/* Dual Floating Action Dock (Quick View + Quick Add) */}
          <div className="absolute bottom-2 right-2 sm:bottom-4 sm:right-4 z-20 flex items-center gap-1 sm:gap-2 md:opacity-0 md:translate-y-2 md:group-hover:opacity-100 md:group-hover:translate-y-0 md:focus-within:opacity-100 md:focus-within:translate-y-0 transition-all duration-300">
            <button
              type="button"
              onClick={handleQuickView}
              className="w-11 h-11 rounded-full bg-white/90 dark:bg-slate-900/90 text-slate-800 dark:text-white border border-slate-200/80 dark:border-white/15 backdrop-blur-md flex items-center justify-center shadow-xl hover:scale-110 transition-transform cursor-pointer"
              aria-label="Quick view"
              title="Quick View"
            >
              <Eye size={18} />
            </button>

            {!isOutOfStock && (
              <button
                type="button"
                onClick={handleAddToCart}
                className={`w-11 h-11 rounded-full flex items-center justify-center shadow-xl hover:scale-110 active:scale-95 transition-all cursor-pointer ${
                  justAdded
                    ? 'bg-emerald-500 text-white'
                    : 'bg-gray-900 dark:bg-white text-white dark:text-gray-900 hover:bg-violet-600 dark:hover:bg-violet-500 dark:hover:text-white'
                }`}
                aria-label="Add to cart"
                title="Quick Add to Bag"
              >
                {justAdded ? <Check size={20} /> : <Plus size={20} />}
              </button>
            )}
          </div>
        </div>

        {/* Content Area */}
        <div className="p-3 sm:p-6 flex flex-col flex-grow min-w-0">
          <div className="flex-grow">
            <div className="flex flex-wrap items-center justify-between gap-1 sm:gap-2 mb-2">
              <p className="text-[10px] font-bold text-indigo-500 dark:text-indigo-400 uppercase tracking-widest truncate">
                {product.category}
              </p>
              {stockSummary.tone === 'out' ? (
                <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-500/15 text-red-600 dark:text-red-400 border border-red-500/25">
                  Out of Stock
                </span>
              ) : (
                <span
                  className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                    stockSummary.tone === 'low'
                      ? 'bg-red-500/15 text-red-600 dark:text-red-300 border-red-500/25'
                      : stockSummary.tone === 'medium'
                        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/25'
                        : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/25'
                  }`}
                >
                  {stockSummary.badgeText}
                </span>
              )}
            </div>
            <h3 className="font-bold text-gray-800 dark:text-white text-sm sm:text-lg leading-snug mb-2 break-words group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
              {product.title}
            </h3>
          </div>

          <div className="flex flex-wrap items-end gap-1 sm:gap-2 mt-2 sm:mt-4">
            {priceSummary.hasRange ? (
              <span className="text-sm sm:text-xl font-bold text-gray-900 dark:text-white">
                <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 mr-1">From</span>
                {CURRENCY_SYMBOL} {priceSummary.minPrice.toLocaleString()}
              </span>
            ) : discountPrice ? (
              <>
                <span className="text-sm sm:text-xl font-bold text-gray-900 dark:text-white">
                  {CURRENCY_SYMBOL} {Math.round(discountPrice).toLocaleString()}
                </span>
                <span className="text-sm text-gray-400 line-through mb-1">
                  {product.price_retail.toLocaleString()}
                </span>
              </>
            ) : (
              <span className="text-sm sm:text-xl font-bold text-gray-900 dark:text-white">
                {CURRENCY_SYMBOL} {product.price_retail.toLocaleString()}
              </span>
            )}
          </div>
        </div>
      </div>
    </motion.div>
    <QuickViewModal
      product={isQuickViewOpen ? product : null}
      onClose={() => setIsQuickViewOpen(false)}
    />
    </>
  );
};

export default ProductCard;
