import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Minus, Plus, ShoppingBag, ArrowLeft, Share2, Check, Zap, Heart, Clock, Star, Trash2, ChevronRight, Truck, ShieldCheck, Banknote, Copy, MessageCircle, Send, Play } from 'lucide-react';
import { storeService } from '../services/storeService';
import { Product, ProductReview } from '../types';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { useAuth } from '../context/AuthContext';
import { APP_NAME, CURRENCY_SYMBOL, WHATSAPP_NUMBER } from '../constants';
import StudioFrame from '../components/StudioFrame';
import ProductCard from '../components/ProductCard';
import ProductVideoPlayer from '../components/ProductVideoPlayer';
import { isPlayableProductVideoUrl } from '../utils/video';
import { buildProductInquiryWhatsAppUrl, getProductStockSummary } from '../utils/stockDisplay';
import { optimizeCloudinaryUrl } from '../utils/cloudinary';
import { LEGACY_PRODUCT_SLUG_ALIASES } from '../utils/slug';
import { buildProductJsonLd, setDocumentMeta } from '../utils/seo';
import {
  buildFacebookShareUrl,
  buildProductShareUrl,
  buildProductSocialCaption,
  buildTelegramShareUrl,
  buildWhatsAppShareUrl,
} from '../utils/share';
import { getDiscountedUnitPrice, getVariantBasePrice } from '../utils/pricing';

const ProductDetails: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { addToCart, toggleCart } = useCart();
  const { isWishlisted, toggleWishlist, recentlyViewedIds, recordProductView } = useWishlist();
  const { user, isAdmin } = useAuth();
  
  const [product, setProduct] = useState<Product | null>(null);
  const [relatedProducts, setRelatedProducts] = useState<Product[]>([]);
  const [allCatalog, setAllCatalog] = useState<Product[]>([]);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [qty, setQty] = useState(1);
  const [activeImage, setActiveImage] = useState(0);
  const [showingVideo, setShowingVideo] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [shareMenuOpen, setShareMenuOpen] = useState(false);

  // Variant States
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [selectedMaterial, setSelectedMaterial] = useState<string>('');

  useEffect(() => {
    if (!slug) return;
    const redirectedSlug = LEGACY_PRODUCT_SLUG_ALIASES[slug];
    if (redirectedSlug && redirectedSlug !== slug) {
      navigate(`/product/${redirectedSlug}`, { replace: true });
      return;
    }
    let cancelled = false;
    setLoadError(false);
    setActiveImage(0);
    setShowingVideo(false);
    setQty(1);

    const cachedCatalog = storeService.getStoredProductsSync();
    const cachedMatch = cachedCatalog.find(p => p.slug === slug);
    if (cachedMatch) {
      setProduct(cachedMatch);
      setAllCatalog(cachedCatalog);
      const relatedCached = cachedCatalog.filter(p => p.id !== cachedMatch.id && p.category === cachedMatch.category).slice(0, 3);
      setRelatedProducts(relatedCached.length > 0 ? relatedCached : cachedCatalog.filter(p => p.id !== cachedMatch.id).slice(0, 3));
      recordProductView(cachedMatch.id);
      const cachedSizes = cachedMatch.sizes?.filter(s => !cachedMatch.outOfStockSizes?.includes(s)) || [];
      setSelectedSize(cachedSizes[0] || cachedMatch.sizes?.[0] || '');
      setSelectedColor(cachedMatch.colors?.[0] || '');
      setSelectedMaterial(cachedMatch.materials?.[0] || '');
      setLoading(false);
    } else {
      setSelectedSize('');
      setSelectedColor('');
      setSelectedMaterial('');
      setProduct(null);
      setLoading(true);
    }

    storeService.getProductBySlug(slug)
      .then((data) => {
        if (cancelled) return;
        setProduct(data || null);
        setLoading(false);
        if (data) {
            recordProductView(data.id);
            const availableSizes = data.sizes?.filter(s => !data.outOfStockSizes?.includes(s)) || [];
            setSelectedSize(current => cachedMatch && availableSizes.includes(current) ? current : availableSizes[0] || data.sizes?.[0] || '');
            setSelectedColor(current => cachedMatch && data.colors?.includes(current) ? current : data.colors?.[0] || '');
            setSelectedMaterial(current => cachedMatch && data.materials?.includes(current) ? current : data.materials?.[0] || '');

          Promise.all([
            storeService.getProductsWithStatus(),
            storeService.getReviews(data.id),
          ]).then(([catalog, prodReviews]) => {
            if (cancelled) return;
            const all = catalog.products;
            setAllCatalog(all);
            setReviews(prodReviews);
            const related = all
              .filter(p => p.id !== data.id && p.category === data.category)
              .slice(0, 3);
            setRelatedProducts(related.length > 0 ? related : all.filter(p => p.id !== data.id).slice(0, 3));
          }).catch(() => {
            // Keep cached related catalog and reviews
          });
        }
      })
      .catch(err => {
        if (cancelled) return;
        console.error("ProductDetails: failed to fetch product details:", err instanceof Error ? err.message : String(err));
        if (!cachedMatch) setLoadError(true);
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug, retryCount]);

  // Dynamic Browser Title, Meta Tags, Canonical URL & Schema.org Product JSON-LD
  useEffect(() => {
    if (!product) {
      if (!loading) {
        setDocumentMeta({
          title: `Product Not Found — ${APP_NAME}`,
          description: 'Explore live products at WR Smile & Supplies Sri Lanka.',
          canonicalUrl: window.location.href.split('?')[0],
          robots: 'noindex, nofollow',
        });
      }
      return;
    }

    const canonicalUrl = buildProductShareUrl(product.slug || product.id);
    const finalPrice = product.discount
      ? Math.round(product.price_retail * (1 - product.discount / 100))
      : product.price_retail;
    const priceLabel = finalPrice > 0 ? ` — LKR ${finalPrice.toLocaleString()}` : '';

    setDocumentMeta({
      title: `${product.title}${priceLabel} | ${APP_NAME}`,
      description: `${product.description || product.title} — Island-wide COD, LankaQR & Card/PayPal at WR Smile & Supplies Sri Lanka.`,
      canonicalUrl,
      robots: 'index, follow',
    });

    const ld = buildProductJsonLd(product, canonicalUrl, reviews);

    let script = document.getElementById('product-jsonld') as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = 'product-jsonld';
      script.type = 'application/ld+json';
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify(ld);
    return () => {
      script?.remove();
    };
  }, [product, reviews, loading]);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product || !user || !reviewComment.trim()) return;
    setSubmittingReview(true);
    try {
      const added = await storeService.addReview({
        productId: product.id,
        userId: user.uid,
        userName: user.name || user.email.split('@')[0],
        rating: reviewRating,
        comment: reviewComment,
      });
      setReviews((prev) => [added, ...prev]);
      setReviewComment('');
      setReviewRating(5);
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleReviewDelete = async (reviewId: string) => {
    if (!product) return;
    await storeService.deleteReview(reviewId, product.id);
    setReviews((prev) => prev.filter((r) => r.id !== reviewId));
  };

  const handleShare = async () => {
    if (!product) return;
    setShareMenuOpen((prev) => !prev);
  };

  const handleCopyShareLink = async () => {
    if (!product) return;
    try {
      await navigator.clipboard.writeText(buildProductShareUrl(product.slug));
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleCopyCaption = async () => {
    if (!product) return;
    try {
      await navigator.clipboard.writeText(buildProductSocialCaption(product));
      setCopiedCaption(true);
      setTimeout(() => setCopiedCaption(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleNativeShare = async () => {
    if (!product || !navigator.share) return;
    try {
      await navigator.share({
        title: product.title,
        text: buildProductSocialCaption(product),
        url: buildProductShareUrl(product.slug),
      });
      setShareMenuOpen(false);
    } catch {
      // User cancelled native share sheet
    }
  };

  if (loading) return <div className="h-screen flex items-center justify-center"><div className="w-10 h-10 border-4 border-purple-600 border-t-transparent rounded-full animate-spin"></div></div>;
  
  if (loadError && !product) return (
    <div role="alert" className="min-h-[60vh] px-6 flex flex-col items-center justify-center gap-4 text-center text-gray-800 dark:text-gray-100">
      <h2 className="text-2xl font-bold">Could not load this product</h2>
      <p className="text-sm text-gray-600 dark:text-gray-300">Please check your connection and try again.</p>
      <button type="button" onClick={() => setRetryCount(value => value + 1)} className="rounded-xl bg-violet-600 px-5 py-3 font-semibold text-white">Try again</button>
      <Link to="/shop" className="text-purple-600 dark:text-purple-400 hover:underline">Back to Shop</Link>
    </div>
  );

  if (!product) return (
    <div className="h-screen flex flex-col items-center justify-center gap-4 text-gray-800 dark:text-gray-100">
      <h2 className="text-2xl font-bold">Product not found</h2>
      <button onClick={() => navigate('/shop')} className="text-purple-600 dark:text-purple-400 hover:underline">Back to Shop</button>
    </div>
  );

  const activeBasePrice = getVariantBasePrice(product, selectedSize || undefined);
  const discountPrice = getDiscountedUnitPrice(activeBasePrice, product.discount);

  const hasStudioFrame = product.studioFrame && product.studioFrame !== 'none';
  const hasVideo = isPlayableProductVideoUrl(product.videoUrl);
  const stockSummary = getProductStockSummary(product, selectedSize || undefined);
  const averageRating = reviews.length > 0
    ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
    : null;
  const isVariantUnavailable = product.stock <= 0 || (selectedSize ? product.outOfStockSizes?.includes(selectedSize) : false);

  const savingsAmount = product.discount ? Math.max(0, Math.round(activeBasePrice - discountPrice)) : 0;

  return (
    <div className="pt-6 md:pt-8 pb-32 md:pb-20 px-4 sm:px-6 max-w-7xl mx-auto min-h-screen">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-gray-500 dark:text-gray-400 mb-6">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/70 dark:bg-white/5 border border-gray-200/80 dark:border-white/10 hover:text-gray-900 dark:hover:text-white transition-colors mr-1"
        >
          <ArrowLeft size={14} /> Back
        </button>
        <Link to="/" className="hover:text-gray-900 dark:hover:text-white transition-colors">Home</Link>
        <ChevronRight size={13} className="opacity-50" />
        <Link to="/shop" className="hover:text-gray-900 dark:hover:text-white transition-colors">Shop</Link>
        <ChevronRight size={13} className="opacity-50" />
        <Link
          to={`/shop?category=${encodeURIComponent(product.category)}`}
          className="hover:text-gray-900 dark:hover:text-white transition-colors"
        >
          {product.category}
        </Link>
        <ChevronRight size={13} className="opacity-50" />
        <span className="text-gray-900 dark:text-white font-semibold truncate max-w-[200px] sm:max-w-xs">{product.title}</span>
      </nav>

      <div className="grid grid-cols-[minmax(0,1fr)] md:grid-cols-2 gap-5 md:gap-10 lg:gap-14 min-w-0">
        {/* Gallery */}
        <div className="space-y-4 min-w-0">
          <div className="aspect-square max-h-[min(88vw,420px)] md:max-h-none rounded-[2rem] overflow-hidden glass-card p-0 bg-gradient-to-br from-violet-50 via-white to-cyan-50 dark:from-slate-800 dark:via-slate-900 dark:to-violet-950 relative shadow-xl shadow-violet-950/5">
            <div aria-hidden="true" className="absolute inset-0 flex items-center justify-center text-violet-300/50 dark:text-violet-300/20"><ShoppingBag size={72} strokeWidth={1} /></div>
            {showingVideo && hasVideo && product.videoUrl ? (
              <ProductVideoPlayer
                url={product.videoUrl}
                title={product.title}
                poster={optimizeCloudinaryUrl(product.images?.[0] || '', { width: 1200 })}
                className="relative w-full h-full"
              />
            ) : hasStudioFrame ? (
              <StudioFrame 
                src={optimizeCloudinaryUrl(product.images?.[activeImage] || product.images?.[0] || '', { width: 1200 })} 
                alt={product.title} 
                frame={product.studioFrame}
                reflection={product.studioReflection ?? true}
                shadow={product.studioShadow ?? true}
                scale={product.studioScale ? product.studioScale * 1.1 : 100} // slight scale boost for detail page
              />
            ) : (
              <img 
                onError={(event) => { event.currentTarget.style.visibility = 'hidden'; }}
                onLoad={(event) => { event.currentTarget.style.visibility = 'visible'; }}
                src={optimizeCloudinaryUrl(product.images?.[activeImage] || product.images?.[0] || '', { width: 1200 })} 
                alt={product.title} 
                className="relative w-full h-full object-contain rounded-2xl"
              />
            )}
          </div>
          {((product.images?.length || 0) > 1 || hasVideo) && <div className="flex gap-2 sm:gap-4 overflow-x-auto max-w-full pb-2" aria-label="Product media">
            {(product.images || []).map((img, idx) => (
              <button 
                key={idx}
                type="button"
                onClick={() => { setShowingVideo(false); setActiveImage(idx); }}
                aria-label={`View product image ${idx + 1}`}
                aria-pressed={!showingVideo && activeImage === idx}
                className={`w-14 h-14 sm:w-20 sm:h-20 rounded-xl overflow-hidden border-2 transition-all flex-shrink-0 ${!showingVideo && activeImage === idx ? 'border-purple-600 ring-2 ring-purple-600/20' : 'border-transparent opacity-70 hover:opacity-100'}`}
              >
                <img src={optimizeCloudinaryUrl(img, { width: 200 })} alt="" className="w-full h-full object-cover" />
              </button>
            ))}
            {hasVideo && (
              <button
                type="button"
                onClick={() => setShowingVideo(true)}
                aria-label="Play product video"
                aria-pressed={showingVideo}
                className={`w-14 h-14 sm:w-20 sm:h-20 rounded-xl overflow-hidden border-2 transition-all flex-shrink-0 bg-slate-900 text-white flex flex-col items-center justify-center gap-1 ${showingVideo ? 'border-purple-600 ring-2 ring-purple-600/20' : 'border-white/15 opacity-80 hover:opacity-100'}`}
              >
                <Play size={18} className="fill-white" />
                <span className="text-[10px] font-bold uppercase tracking-wider">Video</span>
              </button>
            )}
          </div>}
        </div>

        {/* Info */}
        <div className="glass-panel p-5 sm:p-8 lg:p-9 rounded-[2rem] h-fit animate-fade-in-up min-w-0 shadow-xl shadow-violet-950/5">
          <div className="flex justify-between items-start mb-4">
            <span className="bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300 px-3 py-1 rounded-full text-sm font-bold uppercase tracking-wide">
              {product.category}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => toggleWishlist(product.id)}
                aria-label={isWishlisted(product.id) ? 'Remove from saved items' : 'Save to wishlist'}
                aria-pressed={isWishlisted(product.id)}
                className={`p-2 rounded-full border transition-all ${
                  isWishlisted(product.id)
                    ? 'bg-rose-500 text-white border-rose-500'
                    : 'hover:bg-gray-100 dark:hover:bg-white/10 text-gray-500 dark:text-gray-400 border-transparent'
                }`}
              >
                <Heart size={18} className={isWishlisted(product.id) ? 'fill-white' : ''} />
              </button>
              <div className="relative">
                <button
                  type="button"
                  onClick={handleShare}
                  aria-label="Share product"
                  aria-expanded={shareMenuOpen}
                  className="px-3 py-2 hover:bg-gray-100 dark:hover:bg-white/10 rounded-full text-gray-500 dark:text-gray-400 transition-colors flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
                >
                  <Share2 size={18} />
                  <span className="hidden sm:inline">Share</span>
                </button>

                {shareMenuOpen && (
                  <div className="absolute right-0 mt-2 w-60 p-2 rounded-2xl glass-panel border border-slate-200/80 dark:border-white/15 shadow-2xl z-30 space-y-1 text-xs">
                    <a
                      href={buildWhatsAppShareUrl(product)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setShareMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-gray-800 dark:text-gray-100 hover:bg-emerald-500/15 hover:text-emerald-600 dark:hover:text-emerald-300 font-semibold transition-colors"
                    >
                      <MessageCircle size={15} className="text-[#25D366]" /> Share on WhatsApp
                    </a>
                    <a
                      href={buildFacebookShareUrl(product.slug)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setShareMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-gray-800 dark:text-gray-100 hover:bg-blue-500/15 hover:text-blue-600 dark:hover:text-blue-300 font-semibold transition-colors"
                    >
                      <Share2 size={15} className="text-blue-500" /> Share on Facebook
                    </a>
                    <a
                      href={buildTelegramShareUrl(product)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setShareMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-gray-800 dark:text-gray-100 hover:bg-sky-500/15 hover:text-sky-600 dark:hover:text-sky-300 font-semibold transition-colors"
                    >
                      <Send size={15} className="text-sky-500" /> Share on Telegram
                    </a>
                    <div className="border-t border-gray-200/60 dark:border-white/10 my-1" />
                    <button
                      type="button"
                      onClick={handleCopyCaption}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-gray-800 dark:text-gray-100 hover:bg-purple-500/15 font-semibold transition-colors text-left"
                    >
                      {copiedCaption ? <Check size={15} className="text-emerald-500" /> : <Copy size={15} className="text-purple-500" />}
                      <span>{copiedCaption ? 'Copied Promo Post!' : 'Copy Social Post + Link'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyShareLink}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-gray-800 dark:text-gray-100 hover:bg-slate-500/15 font-semibold transition-colors text-left"
                    >
                      {copiedShare ? <Check size={15} className="text-emerald-500" /> : <Copy size={15} />}
                      <span>{copiedShare ? 'Link Copied!' : 'Copy Direct Link'}</span>
                    </button>
                    {typeof navigator !== 'undefined' && 'share' in navigator && (
                      <button
                        type="button"
                        onClick={handleNativeShare}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-gray-800 dark:text-gray-100 hover:bg-slate-500/15 font-semibold transition-colors text-left"
                      >
                        <Share2 size={15} />
                        <span>Device Share Menu</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          <h1 className="text-[1.8rem] sm:text-3xl md:text-4xl font-extrabold tracking-tight leading-tight text-gray-900 dark:text-white mb-3 break-words [overflow-wrap:anywhere]">{product.title}</h1>

          {averageRating && (
            <a
              href="#reviews"
              className="inline-flex items-center gap-2 mb-4 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-xs font-bold text-amber-600 dark:text-amber-300"
            >
              <span className="inline-flex items-center gap-0.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star
                    key={n}
                    size={12}
                    className={n <= Math.round(Number(averageRating)) ? 'fill-amber-400 text-amber-400' : 'text-gray-300 dark:text-gray-600'}
                  />
                ))}
              </span>
              <span>{averageRating} ({reviews.length} {reviews.length === 1 ? 'review' : 'reviews'})</span>
            </a>
          )}
          
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <span className="text-3xl sm:text-4xl font-extrabold text-purple-600 dark:text-purple-400">
              {CURRENCY_SYMBOL} {Math.round(discountPrice).toLocaleString()}
            </span>
            {product.discount ? (
              <>
                <span className="text-lg sm:text-xl text-gray-400 line-through">
                  {CURRENCY_SYMBOL} {activeBasePrice.toLocaleString()}
                </span>
                <span className="px-2.5 py-1 rounded-full text-xs font-extrabold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
                  Save {product.discount}% · {CURRENCY_SYMBOL} {savingsAmount.toLocaleString()}
                </span>
              </>
            ) : null}
          </div>

          {/* Live Stock Transparency & Urgency Meter */}
          <div className="mb-6 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
                  stockSummary.tone === 'out'
                    ? 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/25'
                    : stockSummary.tone === 'low'
                      ? 'bg-red-500/15 text-red-600 dark:text-red-300 border-red-500/25'
                      : stockSummary.tone === 'medium'
                        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/25'
                        : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/25'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    stockSummary.tone === 'out'
                      ? 'bg-red-500'
                      : stockSummary.tone === 'low'
                        ? 'bg-red-500 animate-pulse'
                        : stockSummary.tone === 'medium'
                          ? 'bg-amber-500'
                          : 'bg-emerald-500'
                  }`}
                />
                {stockSummary.detailText}
              </span>
            </div>
            {stockSummary.available && stockSummary.remainingQty <= 15 && (
              <div className="w-full max-w-xs h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    stockSummary.tone === 'low' ? 'bg-red-500' : 'bg-amber-500'
                  }`}
                  style={{ width: `${stockSummary.urgencyPercent}%` }}
                />
              </div>
            )}
          </div>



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
                      aria-pressed={selectedColor === colour}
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
                        aria-pressed={selectedSize === sz}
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
                      aria-pressed={selectedMaterial === mat}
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
            <div className="flex flex-wrap items-center gap-3 sm:gap-6 pt-2">
              <span className="font-medium text-gray-700 dark:text-gray-300">Quantity</span>
              <div className="flex items-center gap-4 bg-white/60 dark:bg-white/10 rounded-xl px-4 py-2 border border-slate-200 dark:border-gray-600">
                <button 
                  aria-label="Decrease quantity"
                  type="button"
                  onClick={() => setQty(Math.max(1, qty - 1))}
                  disabled={product.stock <= 0 || qty <= 1}
                  className="p-1 hover:text-purple-600 dark:hover:text-purple-400 dark:text-gray-200 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <Minus size={18} />
                </button>
                <span className="font-bold text-lg w-8 text-center text-gray-900 dark:text-white">{!stockSummary.available ? 0 : qty}</span>
                <button 
                  aria-label="Increase quantity"
                  type="button"
                  onClick={() => setQty(Math.min(product.stock, qty + 1))}
                  disabled={!stockSummary.available || qty >= product.stock}
                  className="p-1 hover:text-purple-600 dark:hover:text-purple-400 dark:text-gray-200 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <Plus size={18} />
                </button>
              </div>
              <span className="text-sm text-gray-500 dark:text-gray-400">
                {!stockSummary.available ? (
                  <span className="text-red-500 font-bold">{stockSummary.detailText}</span>
                ) : (
                  stockSummary.detailText
                )}
              </span>
            </div>

            {/* Actions */}
            <div className="flex flex-col sm:flex-row gap-3">
              <button 
                onClick={() => addToCart(product, qty, selectedSize || undefined, selectedColor || undefined, selectedMaterial || undefined)}
                disabled={!stockSummary.available}
                className={`flex-1 py-4 rounded-xl font-bold text-base shadow-xl transition-all flex items-center justify-center gap-2 ${
                  !stockSummary.available
                    ? 'bg-gray-100 dark:bg-zinc-800 text-gray-400 dark:text-gray-600 cursor-not-allowed shadow-none'
                    : 'bg-gray-900 dark:bg-white/10 dark:border dark:border-white/20 text-white hover:bg-gray-800 dark:hover:bg-white/20 hover:shadow-2xl hover:-translate-y-0.5'
                }`}
              >
                <ShoppingBag size={20} />
                {stockSummary.isProductOut
                  ? 'Temporarily Sold Out'
                  : stockSummary.isSizeOut
                    ? `Size ${selectedSize} Sold Out`
                    : 'Add to Cart'
                }
              </button>

              {stockSummary.available ? (
                <button
                  type="button"
                  onClick={() => {
                    addToCart(product, qty, selectedSize || undefined, selectedColor || undefined, selectedMaterial || undefined);
                    toggleCart(false);
                    navigate('/checkout');
                  }}
                  className="px-6 py-4 rounded-xl font-bold text-base bg-gradient-to-r from-violet-600 to-cyan-500 text-white shadow-xl hover:opacity-95 hover:-translate-y-0.5 transition-all flex items-center justify-center gap-2"
                >
                  <Zap size={18} /> Buy Now
                </button>
              ) : (
                <a
                  href={buildProductInquiryWhatsAppUrl(WHATSAPP_NUMBER, product, {
                    mode: 'restock',
                    selectedSize: selectedSize || undefined,
                    selectedColor: selectedColor || undefined,
                  })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-6 py-4 rounded-xl font-bold text-sm sm:text-base bg-[#25D366] text-white shadow-xl hover:opacity-95 transition-all flex items-center justify-center gap-2"
                >
                  <MessageCircle size={18} /> Notify Me on WhatsApp
                </a>
              )}
            </div>

            {stockSummary.available && (
              <a
                href={buildProductInquiryWhatsAppUrl(WHATSAPP_NUMBER, product, {
                  mode: 'question',
                  selectedSize: selectedSize || undefined,
                  selectedColor: selectedColor || undefined,
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
              >
                <MessageCircle size={14} /> Have a question about sizing, specs, or delivery? Ask on WhatsApp
              </a>
            )}

            {/* Store Assurance Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-3 border-t border-gray-200/50 dark:border-white/10 text-[11px] font-semibold text-gray-600 dark:text-gray-300">
              <div className="flex items-center gap-1.5 rounded-xl bg-white/50 dark:bg-white/5 px-2.5 py-2 border border-gray-200/60 dark:border-white/10">
                <Truck size={14} className="text-cyan-500 shrink-0" />
                <span className="truncate">1–4 Day Courier</span>
              </div>
              <div className="flex items-center gap-1.5 rounded-xl bg-white/50 dark:bg-white/5 px-2.5 py-2 border border-gray-200/60 dark:border-white/10">
                <ShieldCheck size={14} className="text-emerald-500 shrink-0" />
                <span>Shop with support</span>
              </div>
              <div className="flex items-center gap-1.5 rounded-xl bg-white/50 dark:bg-white/5 px-2.5 py-2 border border-gray-200/60 dark:border-white/10">
                <Banknote size={14} className="text-violet-500 shrink-0" />
                <span>Payment options</span>
              </div>
            </div>

          {product.description && (
            <section aria-labelledby="product-description-heading" className="mt-7 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/65 dark:bg-white/[0.04] p-5 sm:p-6">
              <h2 id="product-description-heading" className="mb-3 text-xs font-bold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">Product details</h2>
              <p className="text-gray-700 dark:text-gray-300 leading-relaxed text-base whitespace-pre-line break-words [overflow-wrap:anywhere]">
                {product.description}
              </p>
            </section>
          )}

            {(product.brand || product.sku || (product.specs && product.specs.length > 0)) && (
              <div className="mt-5 pt-4 border-t border-gray-200/50 dark:border-white/10 space-y-3">
                {(product.brand || product.sku) && (
                  <div className="flex flex-wrap gap-2 text-xs">
                    {product.brand && (
                      <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/5 border border-gray-200/70 dark:border-white/10 text-gray-700 dark:text-gray-200 font-semibold">
                        Brand: {product.brand}
                      </span>
                    )}
                    {product.sku && (
                      <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/5 border border-gray-200/70 dark:border-white/10 text-gray-600 dark:text-gray-300 font-mono">
                        SKU: {product.sku}
                      </span>
                    )}
                  </div>
                )}
                {product.specs && product.specs.length > 0 && (
                  <div className="rounded-2xl border border-gray-200/70 dark:border-white/10 overflow-hidden bg-white/40 dark:bg-white/[0.02]">
                    <div className="px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 border-b border-gray-200/50 dark:border-white/10">
                      Specifications
                    </div>
                    <div className="divide-y divide-gray-200/40 dark:divide-white/5">
                      {product.specs.slice(0, 12).map((spec, idx) => (
                        <div key={idx} className="grid grid-cols-3 gap-2 px-3.5 py-2 text-xs">
                          <span className="text-gray-500 dark:text-gray-400 font-medium">{spec.label}</span>
                          <span className="col-span-2 text-gray-900 dark:text-gray-100 font-semibold">{spec.value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Customer Reviews Section */}
      <section id="reviews" className="mt-20 scroll-mt-24">
        <div className="glass-panel p-6 sm:p-8 rounded-3xl space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-200/50 dark:border-white/10 pb-5">
            <div>
              <h2 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <Star size={22} className="text-amber-400 fill-amber-400" />
                Verified Customer Reviews
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                {reviews.length > 0
                  ? `Rated ${averageRating}/5 across ${reviews.length} customer ${reviews.length === 1 ? 'review' : 'reviews'}`
                  : 'Be the first customer to share feedback on this product'}
              </p>
            </div>
          </div>

          {user ? (
            <form onSubmit={handleReviewSubmit} className="p-5 rounded-2xl bg-white/60 dark:bg-black/25 border border-gray-200/70 dark:border-white/10 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300">
                  Your Rating as {user.name}
                </span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setReviewRating(star)}
                      aria-label={`Rate ${star} stars`}
                      className="p-1 hover:scale-110 transition-transform cursor-pointer"
                    >
                      <Star
                        size={20}
                        className={star <= reviewRating ? 'fill-amber-400 text-amber-400' : 'text-gray-300 dark:text-gray-600'}
                      />
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                rows={2}
                required
                maxLength={1000}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Share quality, fit, delivery speed, or overall experience..."
                className="w-full px-4 py-3 rounded-xl bg-white dark:bg-slate-900/80 border border-gray-200 dark:border-white/15 text-sm text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-purple-500"
              />
              <button
                type="submit"
                disabled={submittingReview}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 text-white text-xs font-bold shadow-md hover:opacity-95 disabled:opacity-50"
              >
                {submittingReview ? 'Submitting...' : 'Post Review'}
              </button>
            </form>
          ) : (
            <div className="p-4 rounded-2xl bg-white/50 dark:bg-white/5 border border-gray-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm text-gray-600 dark:text-gray-300">Sign in to leave a verified rating and review.</span>
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold"
              >
                Sign In to Review
              </button>
            </div>
          )}

          {reviews.length > 0 && (
            <div className="grid sm:grid-cols-2 gap-4">
              {reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="p-5 rounded-2xl bg-white/60 dark:bg-white/5 border border-gray-200/70 dark:border-white/10 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-sm text-gray-900 dark:text-white">{rev.userName}</p>
                      <div className="flex items-center gap-0.5 mt-0.5">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <Star
                            key={n}
                            size={12}
                            className={n <= rev.rating ? 'fill-amber-400 text-amber-400' : 'text-gray-300 dark:text-gray-600'}
                          />
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-gray-400">
                        {new Date(rev.createdAt).toLocaleDateString()}
                      </span>
                      {(isAdmin || user?.uid === rev.userId) && (
                        <button
                          type="button"
                          onClick={() => handleReviewDelete(rev.id)}
                          aria-label="Delete review"
                          className="text-red-400 hover:text-red-500 p-1"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">{rev.comment}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <section className="mt-20">
          <div className="flex items-center justify-between mb-8">
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white">You May Also Like</h2>
            <button onClick={() => navigate('/shop')} className="text-sm font-semibold text-purple-600 dark:text-purple-400 hover:underline">
              View All →
            </button>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-8">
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
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-8">
              {recentList.map((item) => (
                <ProductCard key={item.id} product={item} />
              ))}
            </div>
          </section>
        );
      })()}

      {/* Sticky Mobile Purchase Bar */}
      <div style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
        className="md:hidden fixed bottom-0 inset-x-0 z-40 px-4 py-3 bg-white/90 dark:bg-slate-950/90 backdrop-blur-xl border-t border-slate-200 dark:border-white/10 shadow-[0_-10px_30px_rgba(0,0,0,0.2)] flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{product.title}</p>
          <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{[selectedSize, selectedColor, selectedMaterial, `Qty ${qty}`].filter(Boolean).join(' · ')}</p>
          <p className="text-sm font-black text-purple-600 dark:text-cyan-400">
            {CURRENCY_SYMBOL} {discountPrice.toLocaleString()}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={isVariantUnavailable}
            aria-label="Add selected item to bag"
            onClick={() => addToCart(product, qty, selectedSize || undefined, selectedColor || undefined, selectedMaterial || undefined)}
            className="px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold disabled:opacity-40"
          >
            Add
          </button>
          <button
            type="button"
            disabled={isVariantUnavailable}
            onClick={() => {
              addToCart(product, qty, selectedSize || undefined, selectedColor || undefined, selectedMaterial || undefined);
              toggleCart(false);
              navigate('/checkout');
            }}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 text-white text-xs font-bold disabled:opacity-40"
          >
            Buy Now
          </button>
        </div>
      </div>
    </div>
  );
};

export default ProductDetails;
