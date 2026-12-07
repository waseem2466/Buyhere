import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Minus, Plus, ShoppingBag, ArrowLeft, Share2, Check, Zap, Heart, Clock } from 'lucide-react';
import { storeService } from '../services/storeService';
import { Product } from '../types';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { CURRENCY_SYMBOL } from '../constants';
import StudioFrame from '../components/StudioFrame';
import ProductCard from '../components/ProductCard';
import { optimizeCloudinaryUrl } from '../utils/cloudinary';

const ProductDetails: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { addToCart } = useCart();
  const { isWishlisted, toggleWishlist, recentlyViewedIds, recordProductView } = useWishlist();
  
  const [product, setProduct] = useState<Product | null>(null);
  const [relatedProducts, setRelatedProducts] = useState<Product[]>([]);
  const [allCatalog, setAllCatalog] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [qty, setQty] = useState(1);
  const [activeImage, setActiveImage] = useState(0);
  const [copiedShare, setCopiedShare] = useState(false);

  // Variant States
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [selectedMaterial, setSelectedMaterial] = useState<string>('');

  useEffect(() => {
    if (slug) {
      setLoading(true);
      setActiveImage(0);
      setQty(1);
      storeService.getProductBySlug(slug)
        .then(async (data) => {
          setProduct(data || null);
          if (data) {
            recordProductView(data.id);
            const availableSizes = data.sizes?.filter(s => !data.outOfStockSizes?.includes(s)) || [];
            if (availableSizes.length > 0) {
              setSelectedSize(availableSizes[0]);
            } else if (data.sizes && data.sizes.length > 0) {
              setSelectedSize(data.sizes[0]);
            } else {
              setSelectedSize('');
            }
            setSelectedColor(data.colors && data.colors.length > 0 ? data.colors[0] : '');
            setSelectedMaterial(data.materials && data.materials.length > 0 ? data.materials[0] : '');

            const all = await storeService.getProducts();
            setAllCatalog(all);
            const related = all
              .filter(p => p.id !== data.id && p.category === data.category)
              .slice(0, 3);
            setRelatedProducts(related.length > 0 ? related : all.filter(p => p.id !== data.id).slice(0, 3));
          }
          setLoading(false);
        })
        .catch(err => {
          console.error("ProductDetails: failed to fetch product details:", err instanceof Error ? err.message : String(err));
          setLoading(false);
        });
    }
  }, [slug]);

  const handleShare = async () => {
    if (!product) return;
    const shareUrl = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: product.title, text: product.description, url: shareUrl });
        return;
      } catch {
        // Fallback to clipboard if dismissed/unsupported
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  if (loading) return <div className="h-screen flex items-center justify-center"><div className="w-10 h-10 border-4 border-purple-600 border-t-transparent rounded-full animate-spin"></div></div>;
  
  if (!product) return (
    <div className="h-screen flex flex-col items-center justify-center gap-4 text-gray-800 dark:text-gray-100">
      <h2 className="text-2xl font-bold">Product not found</h2>
      <button onClick={() => navigate('/shop')} className="text-purple-600 dark:text-purple-400 hover:underline">Back to Shop</button>
    </div>
  );

  const discountPrice = product.discount 
    ? product.price_retail * (1 - product.discount / 100) 
    : product.price_retail;

  const hasStudioFrame = product.studioFrame && product.studioFrame !== 'none';

  return (
    <div className="pt-32 pb-20 px-6 max-w-7xl mx-auto min-h-screen">
      <button 
        onClick={() => navigate(-1)} 
        className="flex items-center gap-2 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white mb-8 transition-colors"
      >
        <ArrowLeft size={20} /> Back
      </button>

      <div className="grid md:grid-cols-2 gap-12">
        {/* Gallery */}
        <div className="space-y-4">
          <div className="aspect-square rounded-3xl overflow-hidden glass-card p-0 bg-white/50 dark:bg-white/5 relative">
            {hasStudioFrame ? (
              <StudioFrame 
                src={optimizeCloudinaryUrl(product.images[activeImage], { width: 1200 })} 
                alt={product.title} 
                frame={product.studioFrame}
                reflection={product.studioReflection ?? true}
                shadow={product.studioShadow ?? true}
                scale={product.studioScale ? product.studioScale * 1.1 : 100} // slight scale boost for detail page
              />
            ) : (
              <img 
                src={optimizeCloudinaryUrl(product.images[activeImage], { width: 1200 })} 
                alt={product.title} 
                className="w-full h-full object-cover rounded-2xl shadow-sm"
              />
            )}
          </div>
          <div className="flex gap-4 overflow-x-auto pb-2">
            {product.images.map((img, idx) => (
              <button 
                key={idx}
                onClick={() => setActiveImage(idx)}
                className={`w-20 h-20 rounded-xl overflow-hidden border-2 transition-all flex-shrink-0 ${activeImage === idx ? 'border-purple-600 ring-2 ring-purple-600/20' : 'border-transparent opacity-70 hover:opacity-100'}`}
              >
                <img src={optimizeCloudinaryUrl(img, { width: 200 })} alt="" className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        </div>

        {/* Info */}
        <div className="glass-panel p-8 rounded-3xl h-fit animate-fade-in-up">
          <div className="flex justify-between items-start mb-4">
            <span className="bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300 px-3 py-1 rounded-full text-sm font-bold uppercase tracking-wide">
              {product.category}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => toggleWishlist(product.id)}
                aria-label={isWishlisted(product.id) ? 'Remove from saved items' : 'Save to wishlist'}
                className={`p-2 rounded-full border transition-all ${
                  isWishlisted(product.id)
                    ? 'bg-rose-500 text-white border-rose-500'
                    : 'hover:bg-gray-100 dark:hover:bg-white/10 text-gray-500 dark:text-gray-400 border-transparent'
                }`}
              >
                <Heart size={18} className={isWishlisted(product.id) ? 'fill-white' : ''} />
              </button>
              <button
                type="button"
                onClick={handleShare}
                aria-label="Share product"
                className="px-3 py-2 hover:bg-gray-100 dark:hover:bg-white/10 rounded-full text-gray-500 dark:text-gray-400 transition-colors flex items-center gap-1.5 text-xs font-semibold"
              >
                {copiedShare ? <><Check size={16} className="text-green-500" /> Copied</> : <Share2 size={20} />}
              </button>
            </div>
          </div>

          <h1 className="text-3xl md:text-4xl font-bold text-gray-900 dark:text-white mb-4">{product.title}</h1>
          
          <div className="flex items-end gap-4 mb-6">
            <span className="text-4xl font-bold text-purple-600 dark:text-purple-400">
              {CURRENCY_SYMBOL} {discountPrice.toLocaleString()}
            </span>
            {product.discount && (
              <span className="text-xl text-gray-400 line-through mb-1">
                {CURRENCY_SYMBOL} {product.price_retail.toLocaleString()}
              </span>
            )}
          </div>

          <p className="text-gray-600 dark:text-gray-300 leading-relaxed mb-8 text-lg">
            {product.description}
          </p>

          <div className="space-y-6 pt-6 border-t border-gray-200/50 dark:border-gray-700/50">
            {/* COLOR VARIANT PICKER */}
            {product.colors && product.colors.filter(c => c.trim() !== '').length > 0 && (
              <div className="space-y-2">
                <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest">Available Colors</span>
                <div className="flex flex-wrap gap-2.5">
                  {product.colors.filter(c => c.trim() !== '').map((colour) => (
                    <button
                      key={colour}
                      type="button"
                      onClick={() => setSelectedColor(colour)}
                      className={`px-4 py-2 rounded-xl text-sm font-semibold border-2 transition-all ${
                        selectedColor === colour 
                          ? 'border-purple-600 bg-purple-500/10 text-purple-600 dark:text-purple-400 ring-2 ring-purple-600/20' 
                          : 'border-gray-200 dark:border-zinc-800 bg-white/40 dark:bg-zinc-900/40 text-gray-700 dark:text-gray-300 hover:border-gray-400'
                      }`}
                    >
                      {colour}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* SIZE VARIANT PICKER */}
            {product.sizes && product.sizes.filter(s => s.trim() !== '').length > 0 && (
              <div className="space-y-2">
                <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest">Select Size</span>
                <div className="flex flex-wrap gap-2.5">
                  {product.sizes.filter(s => s.trim() !== '').map((sz) => {
                    const isSizeOutOfStock = product.outOfStockSizes?.includes(sz);
                    return (
                      <button
                        key={sz}
                        type="button"
                        disabled={isSizeOutOfStock}
                        onClick={() => setSelectedSize(sz)}
                        className={`px-4 py-2 rounded-xl text-sm font-bold border-2 transition-all relative ${
                          isSizeOutOfStock
                            ? 'border-gray-200 dark:border-zinc-800 bg-gray-100/50 dark:bg-zinc-900/10 text-gray-400 dark:text-gray-600 line-through cursor-not-allowed opacity-50'
                            : selectedSize === sz 
                              ? 'border-purple-600 bg-purple-500/10 text-purple-600 dark:text-purple-400 ring-2 ring-purple-600/20 cursor-pointer' 
                              : 'border-gray-200 dark:border-zinc-800 bg-white/40 dark:bg-zinc-900/40 text-gray-700 dark:text-gray-300 hover:border-gray-400 cursor-pointer'
                        }`}
                      >
                        {sz}
                        {isSizeOutOfStock && (
                          <span className="absolute -top-1.5 -right-1.5 px-1 py-0.5 text-[8px] bg-red-600 text-white rounded-md whitespace-nowrap scale-90 leading-tight font-extrabold shadow-sm">
                            SOLD OUT
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* MATERIAL VARIANT PICKER */}
            {product.materials && product.materials.filter(m => m.trim() !== '').length > 0 && (
              <div className="space-y-2">
                <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest">Material Premium Option</span>
                <div className="flex flex-wrap gap-2.5">
                  {product.materials.filter(m => m.trim() !== '').map((mat) => (
                    <button
                      key={mat}
                      type="button"
                      onClick={() => setSelectedMaterial(mat)}
                      className={`px-4 py-2 rounded-xl text-sm font-semibold border-2 transition-all ${
                        selectedMaterial === mat 
                          ? 'border-purple-600 bg-purple-500/10 text-purple-600 dark:text-purple-400 ring-2 ring-purple-600/20' 
                          : 'border-gray-200 dark:border-zinc-800 bg-white/40 dark:bg-zinc-900/40 text-gray-700 dark:text-gray-300 hover:border-gray-400'
                      }`}
                    >
                      {mat}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Quantity */}
            <div className="flex items-center gap-6 pt-2">
              <span className="font-medium text-gray-700 dark:text-gray-300">Quantity</span>
              <div className="flex items-center gap-4 bg-white/60 dark:bg-white/10 rounded-xl px-4 py-2 border border-white dark:border-gray-600">
                <button 
                  onClick={() => setQty(Math.max(1, qty - 1))}
                  disabled={product.stock <= 0}
                  className="p-1 hover:text-purple-600 dark:hover:text-purple-400 dark:text-gray-200 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <Minus size={18} />
                </button>
                <span className="font-bold text-lg w-8 text-center text-gray-900 dark:text-white">{product.stock <= 0 ? 0 : qty}</span>
                <button 
                  onClick={() => setQty(Math.min(product.stock, qty + 1))}
                  disabled={product.stock <= 0 || qty >= product.stock}
                  className="p-1 hover:text-purple-600 dark:hover:text-purple-400 dark:text-gray-200 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <Plus size={18} />
                </button>
              </div>
              <span className="text-sm text-gray-500 dark:text-gray-400">
                {product.stock <= 0 ? (
                  <span className="text-red-500 font-bold">Sold Out</span>
                ) : (
                  `${product.stock} pieces available`
                )}
              </span>
            </div>

            {/* Actions */}
            <div className="flex flex-col sm:flex-row gap-3">
              <button 
                onClick={() => addToCart(product, qty, selectedSize || undefined, selectedColor || undefined, selectedMaterial || undefined)}
                disabled={product.stock <= 0 || (selectedSize ? product.outOfStockSizes?.includes(selectedSize) : false)}
                className={`flex-1 py-4 rounded-xl font-bold text-base shadow-xl transition-all flex items-center justify-center gap-2 ${
                  (product.stock <= 0 || (selectedSize ? product.outOfStockSizes?.includes(selectedSize) : false))
                    ? 'bg-gray-100 dark:bg-zinc-800 text-gray-400 dark:text-gray-600 cursor-not-allowed shadow-none'
                    : 'bg-gray-900 dark:bg-white dark:text-gray-900 text-white hover:bg-gray-800 dark:hover:bg-gray-200 hover:shadow-2xl hover:-translate-y-0.5'
                }`}
              >
                <ShoppingBag size={20} />
                {product.stock <= 0 
                  ? 'Temporarily Sold Out' 
                  : (selectedSize && product.outOfStockSizes?.includes(selectedSize)) 
                    ? 'Selected Size Sold Out' 
                    : 'Add to Cart'
                }
              </button>

              {!(product.stock <= 0 || (selectedSize ? product.outOfStockSizes?.includes(selectedSize) : false)) && (
                <button
                  type="button"
                  onClick={() => {
                    addToCart(product, qty, selectedSize || undefined, selectedColor || undefined, selectedMaterial || undefined);
                    navigate('/checkout');
                  }}
                  className="px-6 py-4 rounded-xl font-bold text-base bg-gradient-to-r from-violet-600 to-cyan-500 text-white shadow-xl hover:opacity-95 hover:-translate-y-0.5 transition-all flex items-center justify-center gap-2"
                >
                  <Zap size={18} /> Buy Now
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <section className="mt-20">
          <div className="flex items-center justify-between mb-8">
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white">You May Also Like</h2>
            <button onClick={() => navigate('/shop')} className="text-sm font-semibold text-purple-600 dark:text-purple-400 hover:underline">
              View All →
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
            {relatedProducts.map(item => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}

      {/* Recently Viewed */}
      {(() => {
        const byId = new Map(allCatalog.map((p) => [p.id, p]));
        const recentList = recentlyViewedIds
          .filter((id) => id !== product.id)
          .map((id) => byId.get(id))
          .filter((p): p is Product => Boolean(p))
          .slice(0, 3);
        if (recentList.length === 0) return null;
        return (
          <section className="mt-16">
            <div className="flex items-center justify-between mb-8">
              <h2 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <Clock size={20} className="text-cyan-500" /> Recently Viewed
              </h2>
              <button onClick={() => navigate('/shop')} className="text-sm font-semibold text-cyan-600 dark:text-cyan-400 hover:underline">
                Browse Catalog →
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
              {recentList.map((item) => (
                <ProductCard key={item.id} product={item} />
              ))}
            </div>
          </section>
        );
      })()}
    </div>
  );
};

export default ProductDetails;