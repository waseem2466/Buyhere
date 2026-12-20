import React, { useEffect, useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight, Sparkles, Wrench, Headphones, Truck, QrCode, CreditCard,
  Banknote, Clock, ChevronLeft, ChevronRight, Plus, ShieldCheck,
  RotateCcw, Tag, MapPin, MessageCircle, ShoppingBag, Utensils
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { storeService } from '../services/storeService';
import { Product, CategoryItem } from '../types';
import ProductCard from '../components/ProductCard';
import CategoryIcon from '../components/CategoryIcon';
import StudioFrame from '../components/StudioFrame';
import { CURRENCY_SYMBOL, DEFAULT_CATEGORIES, WHATSAPP_NUMBER } from '../constants';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { optimizeCloudinaryUrl } from '../utils/cloudinary';
import { categoryKey, uniqueCategories } from '../utils/categories';

const DELIVERY_ZONES = [
  {
    id: 'colombo',
    label: 'Colombo & Suburbs',
    eta: '1–2 Business Days',
    note: 'Priority courier dispatch from hub with Cash on Delivery & Lanka QR support.',
  },
  {
    id: 'metro',
    label: 'Kandy / Galle / Negombo',
    eta: '2–3 Business Days',
    note: 'Tracked doorstep courier delivery with live WhatsApp dispatch updates.',
  },
  {
    id: 'island',
    label: 'Island-Wide Sri Lanka',
    eta: '2–4 Business Days',
    note: 'Safe island-wide courier reach with PayPal, Lanka QR, or Cash on Delivery.',
  },
] as const;

const TRUST_TICKER_ITEMS = [
  { Icon: Truck, label: 'Island-Wide Express Delivery (1–4 Days)' },
  { Icon: Banknote, label: 'Cash on Delivery Across Sri Lanka' },
  { Icon: QrCode, label: 'Lanka QR Local Transfers' },
  { Icon: CreditCard, label: 'PayPal Verified International Checkout' },
  { Icon: ShieldCheck, label: 'Inspected Quality Before Dispatch' },
  { Icon: RotateCcw, label: '7-Day Hassle-Free Size Exchanges' },
  { Icon: Wrench, label: 'Pro-Grade Power Tools & Smart Gear' },
  { Icon: MessageCircle, label: '24/7 WhatsApp Shopping Concierge' },
] as const;

const Home: React.FC = () => {
  const initialProducts = storeService.getStoredProductsSync();
  const initialFeatured = initialProducts.filter(p => p.featured);
  const [allProducts, setAllProducts] = useState<Product[]>(initialProducts);
  const [featuredProducts, setFeaturedProducts] = useState<Product[]>(
    initialFeatured.length > 0 ? initialFeatured.slice(0, 6) : initialProducts.slice(0, 6)
  );
  const [categories, setCategories] = useState<CategoryItem[]>(() => uniqueCategories(storeService.getCachedCategoriesSync()));
  const [selectedHomeCategory, setSelectedHomeCategory] = useState<string>('All');
  const [loading, setLoading] = useState(initialProducts.length === 0);
  const [catalogSource, setCatalogSource] = useState<'live' | 'cache' | 'unavailable'>(initialProducts.length ? 'cache' : 'live');
  const [catalogRetry, setCatalogRetry] = useState(0);
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [isSpotlightPaused, setIsSpotlightPaused] = useState(false);
  const [selectedZone, setSelectedZone] = useState<string>('colombo');
  const navigate = useNavigate();
  const { addToCart } = useCart();
  const { recentlyViewedIds } = useWishlist();

  useEffect(() => {
    let active = true;
    const loadData = async () => {
      try {
        const [result, cats] = await Promise.all([
          storeService.getProductsWithStatus(),
          storeService.getCategories(),
        ]);
        if (!active) return;
        setCatalogSource(result.source);
        setAllProducts(result.products);
        setCategories(uniqueCategories(cats));
        const featured = result.products.filter(p => p.featured);
        setFeaturedProducts(featured.length > 0 ? featured.slice(0, 6) : result.products.slice(0, 6));
        setSpotlightIndex(0);
      } catch (error) {
        if (!active) return;
        setCatalogSource('unavailable');
        console.error('Error loading products:', error instanceof Error ? error.message : String(error));
      } finally {
        if (active) setLoading(false);
      }
    };
    if (allProducts.length === 0) setLoading(true);
    void loadData();
    return () => { active = false; };
  }, [catalogRetry]);

  useEffect(() => {
    if (featuredProducts.length <= 1 || isSpotlightPaused) return;
    const interval = setInterval(() => {
      setSpotlightIndex((prev) => (prev + 1) % featuredProducts.length);
    }, 5500);
    return () => clearInterval(interval);
  }, [featuredProducts.length, isSpotlightPaused]);

  const spotlightProduct = featuredProducts[spotlightIndex] || null;
  const spotlightUnavailable = Boolean(spotlightProduct && (spotlightProduct.stock <= 0 ||
    (spotlightProduct.sizes?.some(size => size.trim()) && spotlightProduct.sizes.filter(size => size.trim()).every(size => spotlightProduct.outOfStockSizes?.includes(size)))));
  const activeZone = DELIVERY_ZONES.find((z) => z.id === selectedZone) || DELIVERY_ZONES[0];

  const handleSpotlightQuickAdd = (product: Product) => {
    if (product.stock <= 0) return;
    if (product.sizes?.some(s => s.trim()) || product.colors?.length || product.materials?.length) {
      navigate(`/product/${product.slug}`);
      return;
    }
    addToCart(product, 1);
  };

  const filteredHomeProducts = useMemo(() => {
    if (selectedHomeCategory === 'All') {
      return featuredProducts;
    }
    return allProducts.filter(p => categoryKey(p.category) === categoryKey(selectedHomeCategory));
  }, [selectedHomeCategory, featuredProducts, allProducts]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    allProducts.forEach((p) => {
      const key = categoryKey(p.category);
      counts[key] = (counts[key] || 0) + 1;
    });
    return counts;
  }, [allProducts]);

  // Keep Home Categories grid balanced with populated stocked departments prioritized first
  const featuredHomeCategories = useMemo(() => {
    const populated = categories.filter((c) => (categoryCounts[categoryKey(c.name)] || 0) > 0);
    const empty = categories.filter((c) => (categoryCounts[categoryKey(c.name)] || 0) === 0);
    return [...populated, ...empty].slice(0, 8);
  }, [categories, categoryCounts]);

  const homeFilterTabs = useMemo(() => {
    const populated = categories.filter((c) => (categoryCounts[categoryKey(c.name)] || 0) > 0);
    return [{ name: 'All', icon: 'sparkles' }, ...(populated.length > 0 ? populated : categories)];
  }, [categories, categoryCounts]);

  const recentlyViewedProducts = useMemo(() => {
    if (recentlyViewedIds.length === 0 || allProducts.length === 0) return [];
    const byId = new Map(allProducts.map((p) => [p.id, p]));
    return recentlyViewedIds
      .map((id) => byId.get(id))
      .filter((p): p is Product => Boolean(p))
      .slice(0, 4);
  }, [recentlyViewedIds, allProducts]);

  const handleCategoryClick = (categoryName: string) => {
    navigate(`/shop?category=${encodeURIComponent(categoryName)}`);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-black text-slate-900 dark:text-white relative overflow-x-hidden font-sans transition-colors duration-300">
      
      {/* Architectural Ambient Backdrop */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,#7c3aed22,transparent_45%),radial-gradient(ellipse_at_bottom_left,#06b6d41c,transparent_40%)] dark:bg-[radial-gradient(ellipse_at_top_right,#7c3aed38,transparent_48%),radial-gradient(ellipse_at_bottom_left,#06b6d428,transparent_42%)] pointer-events-none z-0" />
      <div className="absolute inset-x-0 top-0 h-[760px] hero-grid-mask pointer-events-none z-0 opacity-70 dark:opacity-45" />
      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
        <div className="absolute top-[25%] right-[-8%] w-[46vw] h-[46vw] rounded-full bg-[radial-gradient(circle_at_center,rgba(124,58,237,0.14)_0%,transparent_70%)] blur-[110px]" />
        <div className="absolute bottom-[20%] left-[-10%] w-[46vw] h-[46vw] rounded-full bg-[radial-gradient(circle_at_center,rgba(6,182,212,0.11)_0%,transparent_70%)] blur-[110px]" />
      </div>

      <div className="relative z-10">
        
        {/* HERO SECTION */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 sm:pt-8 pb-14 sm:pb-20 grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="home-liquid-intro lg:col-span-6 space-y-4 sm:space-y-7 animate-fade-in min-w-0">
            {/* Editorial Status Pill */}
            <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white/80 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-[11px] sm:text-xs font-semibold uppercase tracking-[0.14em] text-slate-700 dark:text-slate-200 shadow-sm backdrop-blur-xl max-w-full">
              <span className="flex h-2 w-2 relative shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              <span>Sri Lanka · Island-wide delivery</span>
            </div>

            {/* Editorial Luxury Headline */}
            <div className="space-y-3 sm:space-y-4 home-reveal">
              <h1 className="text-[2.25rem] sm:text-5xl xl:text-[4.25rem] font-extrabold leading-[1.04] tracking-[-0.04em] text-slate-900 dark:text-white">
                Everyday finds.
                <span className="block mt-1 bg-gradient-to-r from-violet-600 via-fuchsia-500 to-cyan-500 dark:from-white dark:via-violet-300 dark:to-cyan-300 text-transparent bg-clip-text">
                  Made for you.
                </span>
              </h1>

              <p className="text-slate-600 dark:text-gray-300/90 text-base sm:text-lg leading-relaxed max-w-lg">
                Discover thoughtful finds for your everyday, selected to bring a little more ease and inspiration to your life.
              </p>
            </div>

            {/* Minimal Quick Department Links */}
            <div className="flex flex-wrap gap-2">
              {categories.slice(0, 4).map((category) => (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => handleCategoryClick(category.name)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold bg-white/70 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-gray-200 hover:border-violet-400/60 hover:text-violet-600 dark:hover:text-cyan-300 transition-all backdrop-blur-md"
                >
                  <CategoryIcon icon={category.icon} name={category.name} size={13} />
                  <span>{category.name}</span>
                </button>
              ))}
            </div>

            {/* Primary & Secondary CTAs */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 pt-1">
              <Link 
                to="/shop" 
                className="home-primary-cta group/cta px-7 py-3.5 sm:py-4 rounded-2xl bg-slate-950 dark:bg-white text-white dark:text-slate-950 font-bold hover:scale-[1.02] active:scale-[0.98] transition-all duration-300 shadow-2xl shadow-violet-500/15 flex items-center justify-center gap-2.5 text-sm sm:text-base"
              >
                <span>Shop the collection</span>
                <ArrowRight size={17} className="group-hover/cta:translate-x-1 transition-transform" />
              </Link>

              <a 
                href="#categories" 
                className="px-6 py-3.5 sm:py-4 rounded-2xl border border-slate-200 dark:border-white/15 bg-white/75 dark:bg-white/[0.04] backdrop-blur-xl hover:bg-white dark:hover:bg-white/10 transition-all font-semibold text-sm sm:text-base text-center text-slate-800 dark:text-gray-100"
              >
                Browse Departments
              </a>
            </div>

            {/* Architectural Unified Metrics Strip */}
            <div className="grid grid-cols-3 divide-x divide-slate-200/80 dark:divide-white/10 rounded-2xl bg-white/70 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 backdrop-blur-xl overflow-hidden shadow-sm">
              <div className="px-3.5 sm:px-5 py-3.5 sm:py-4 min-w-0">
                <p className="text-lg sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">{allProducts.length || '—'}</p>
                <p className="text-slate-500 dark:text-gray-400 mt-0.5 text-[10px] sm:text-[11px] uppercase font-semibold tracking-wider">Products</p>
              </div>
              <div className="px-3.5 sm:px-5 py-3.5 sm:py-4 min-w-0">
                <p className="text-lg sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">{categories.length || '—'}</p>
                <p className="text-slate-500 dark:text-gray-400 mt-0.5 text-[10px] sm:text-[11px] uppercase font-semibold tracking-wider">Departments</p>
              </div>
              <div className="px-3.5 sm:px-5 py-3.5 sm:py-4 min-w-0">
                <p className="text-lg sm:text-2xl font-extrabold tracking-tight bg-gradient-to-r from-violet-600 to-cyan-500 dark:from-violet-300 dark:to-cyan-300 text-transparent bg-clip-text">LK</p>
                <p className="text-slate-500 dark:text-gray-400 mt-0.5 text-[10px] sm:text-[11px] uppercase font-semibold tracking-wider">Island-wide</p>
              </div>
            </div>
          </div>

          {/* Hero Full-Bleed Architectural Gallery Showcase */}
          <div
            className="lg:col-span-6 relative group min-w-0"
            onMouseEnter={() => setIsSpotlightPaused(true)}
            onMouseLeave={() => setIsSpotlightPaused(false)}
          >
            <div className="absolute -inset-4 bg-gradient-to-tr from-violet-600/20 via-fuchsia-500/10 to-cyan-500/20 blur-3xl rounded-[44px] pointer-events-none opacity-80" />

            <div className="relative overflow-hidden luxury-ring rounded-[32px] h-[440px] sm:h-[520px] bg-slate-900 border border-slate-200/80 dark:border-white/15 shadow-2xl">
              {spotlightProduct ? (
                <>
                  {/* Crossfading Full-Bleed Photography Layers */}
                  <Link
                    to={`/product/${spotlightProduct.slug}`}
                    aria-label={`View ${spotlightProduct.title}`}
                    className="block absolute inset-0 w-full h-full"
                  >
                    {featuredProducts.map((item, idx) => {
                      const isActive = idx === spotlightIndex;
                      const itemStudio = item.studioFrame && item.studioFrame !== 'none';
                      return (
                        <div
                          key={item.id}
                          aria-hidden={!isActive}
                          className={`absolute inset-0 w-full h-full transition-all duration-700 ease-out ${
                            isActive
                              ? 'opacity-100 scale-100 z-[1]'
                              : 'opacity-0 scale-105 pointer-events-none z-0'
                          }`}
                        >
                          {itemStudio ? (
                            <StudioFrame
                              src={optimizeCloudinaryUrl(item.images[0], { width: 1000 })}
                              alt={item.title}
                              frame={item.studioFrame}
                              reflection={item.studioReflection ?? true}
                              shadow={item.studioShadow ?? true}
                              scale={item.studioScale ?? 100}
                            />
                          ) : (
                            <img
                              src={optimizeCloudinaryUrl(item.images[0], { width: 1100 })}
                              alt={item.title}
                              loading={idx < 2 ? 'eager' : 'lazy'}
                              decoding="async"
                              fetchPriority={idx === 0 ? 'high' : 'auto'}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                            />
                          )}
                        </div>
                      );
                    })}
                    {/* Editorial Top & Bottom Readability Scrims */}
                    <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/55 via-black/20 to-transparent pointer-events-none z-[2]" />
                    <div className="absolute inset-x-0 bottom-0 h-52 bg-gradient-to-t from-black/85 via-black/45 to-transparent pointer-events-none z-[2]" />
                  </Link>

                  {/* Top Floating Header Overlay */}
                  <div className="absolute top-4 inset-x-4 sm:top-5 sm:inset-x-5 z-10 flex items-center justify-between gap-3 pointer-events-none">
                    <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/45 border border-white/15 backdrop-blur-xl text-[11px] font-bold uppercase tracking-wider text-white pointer-events-auto">
                      <Sparkles size={12} className="text-cyan-300" />
                      <span>Spotlight · {spotlightProduct.category}</span>
                    </div>

                    <div className="flex items-center gap-2 pointer-events-auto">
                      {spotlightProduct.discount ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-violet-600/90 text-white text-[11px] font-black shadow-lg backdrop-blur-md">
                          <Tag size={11} /> {spotlightProduct.discount}% OFF
                        </span>
                      ) : null}

                      {featuredProducts.length > 1 && (
                        <div className="inline-flex items-center gap-1 p-1 rounded-full bg-black/45 border border-white/15 backdrop-blur-xl">
                          <button
                            type="button"
                            onClick={() => setSpotlightIndex((prev) => (prev - 1 + featuredProducts.length) % featuredProducts.length)}
                            aria-label="Previous featured product"
                            className="w-7 h-7 rounded-full text-white hover:bg-white/20 flex items-center justify-center transition-colors"
                          >
                            <ChevronLeft size={14} />
                          </button>
                          <span className="text-[10px] font-mono font-bold text-white/80 px-1">
                            {String(spotlightIndex + 1).padStart(2, '0')}/{String(featuredProducts.length).padStart(2, '0')}
                          </span>
                          <button
                            type="button"
                            onClick={() => setSpotlightIndex((prev) => (prev + 1) % featuredProducts.length)}
                            aria-label="Next featured product"
                            className="w-7 h-7 rounded-full text-white hover:bg-white/20 flex items-center justify-center transition-colors"
                          >
                            <ChevronRight size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Bottom Floating Frosted Product Dock */}
                  <div className="absolute bottom-4 inset-x-4 sm:bottom-5 sm:inset-x-5 z-10 p-4 sm:p-5 rounded-2xl bg-black/55 border border-white/15 backdrop-blur-2xl shadow-2xl">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
                      <div className="min-w-0">
                        <Link
                          to={`/product/${spotlightProduct.slug}`}
                          className="font-bold text-base sm:text-xl text-white hover:text-cyan-300 transition-colors block truncate"
                        >
                          {spotlightProduct.title}
                        </Link>
                        <div className="flex items-baseline gap-2.5 mt-0.5">
                          <span className="text-lg sm:text-xl font-black text-cyan-300">
                            {CURRENCY_SYMBOL}{' '}
                            {Math.round(
                              spotlightProduct.discount
                                ? spotlightProduct.price_retail * (1 - spotlightProduct.discount / 100)
                                : spotlightProduct.price_retail
                            ).toLocaleString()}
                          </span>
                          {spotlightProduct.discount ? (
                            <span className="text-xs text-white/55 line-through">
                              {CURRENCY_SYMBOL} {spotlightProduct.price_retail.toLocaleString()}
                            </span>
                          ) : null}
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300/90 ml-auto sm:ml-2">
                            {spotlightUnavailable ? 'Sold Out' : 'In Stock'}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleSpotlightQuickAdd(spotlightProduct)}
                          disabled={spotlightUnavailable}
                          className="px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all bg-white text-slate-950 hover:bg-cyan-300 disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                          <Plus size={14} />
                          <span>{spotlightUnavailable ? 'Sold Out' : (spotlightProduct.sizes?.some(s => s.trim()) || spotlightProduct.colors?.length || spotlightProduct.materials?.length) ? 'Choose Options' : 'Add to Bag'}</span>
                        </button>
                        <Link
                          to={`/product/${spotlightProduct.slug}`}
                          className="px-3.5 py-2.5 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 text-white border border-white/15 inline-flex items-center gap-1 transition-colors"
                        >
                          <span>View</span>
                          <ArrowRight size={13} />
                        </Link>
                      </div>
                    </div>

                    {featuredProducts.length > 1 && (
                      <div className="flex items-center gap-1.5 mt-3.5 pt-3 border-t border-white/10">
                        {featuredProducts.map((fp, idx) => (
                          <button
                            key={fp.id}
                            type="button"
                            onClick={() => setSpotlightIndex(idx)}
                            aria-label={`Show ${fp.title}`}
                            className={`h-1 rounded-full transition-all ${
                              idx === spotlightIndex
                                ? 'flex-[2] bg-gradient-to-r from-violet-400 to-cyan-300'
                                : 'flex-1 bg-white/25 hover:bg-white/45'
                            }`}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(ellipse_at_25%_20%,rgba(139,92,246,0.52),transparent_48%),radial-gradient(ellipse_at_75%_60%,rgba(6,182,212,0.34),transparent_45%),linear-gradient(135deg,#1e1b4b,#0f172a_60%,#312e81)]" />
                  <div aria-hidden="true" className="absolute left-[18%] top-[14%] h-[56%] w-[64%] rounded-[40%] border border-white/20 rotate-[-18deg] shadow-[0_0_100px_rgba(139,92,246,0.25)]" />
                  <img
                    src="https://images.unsplash.com/photo-1523381210434-271e8be1f52b?q=80&w=1200&auto=format&fit=crop"
                    alt="WR Smile & Supplies Featured Collection"
                    onError={(event) => { event.currentTarget.style.visibility = 'hidden'; }}
                    className="relative w-full h-full object-cover filter brightness-90 group-hover:scale-105 transition-transform duration-700 ease-out"
                  />
                  <div className="absolute bottom-5 inset-x-5 bg-black/55 backdrop-blur-2xl rounded-2xl p-5 border border-white/15 shadow-2xl">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-xs text-cyan-300 font-bold uppercase tracking-widest flex items-center gap-1">
                          <Sparkles size={12} /> Trending Collection
                        </p>
                        <h3 className="text-xl font-bold mt-1 text-white">Curated Luxury Arrivals</h3>
                      </div>
                      <Link
                        to="/shop"
                        className="px-5 py-2.5 rounded-xl bg-white text-black font-semibold hover:bg-neutral-200 transition-colors text-sm"
                      >
                        Explore
                      </Link>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </section>

        {/* LUXURY TRUST & PERKS TICKER STRIP */}
        <section className="border-y border-slate-200/70 dark:border-white/[0.08] bg-white/50 dark:bg-white/[0.02] backdrop-blur-xl overflow-hidden py-3.5 [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
          <div className="animate-marquee flex items-center gap-12">
            {[...TRUST_TICKER_ITEMS, ...TRUST_TICKER_ITEMS].map(({ Icon, label }, idx) => (
              <div
                key={idx}
                className="inline-flex items-center gap-2.5 text-[11px] font-semibold tracking-[0.12em] uppercase text-slate-600 dark:text-slate-300/85 shrink-0"
              >
                <span className="w-6 h-6 rounded-full bg-slate-900/5 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-violet-600 dark:text-cyan-300 flex items-center justify-center">
                  <Icon size={12} />
                </span>
                <span>{label}</span>
              </div>
            ))}
          </div>
        </section>


        {/* TOP CATEGORIES SECTION */}
        <section id="categories" className="max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-20 scroll-mt-24">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-10 gap-4">
            <div>
              <div className="text-xs font-bold tracking-[0.16em] text-violet-600 dark:text-cyan-300 uppercase mb-2 flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-violet-600 dark:bg-cyan-300" /> Curated Departments
              </div>
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">Shop by Category</h2>
              <p className="text-slate-600 dark:text-gray-400 mt-1.5 text-sm">
                Explore the collections and find something that feels just right for you.
              </p>
            </div>

            <Link 
              to="/shop" 
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-slate-200 dark:border-white/15 bg-white/75 dark:bg-white/[0.04] hover:bg-white dark:hover:bg-white/10 transition-colors text-xs sm:text-sm font-semibold text-slate-800 dark:text-gray-200 w-fit shrink-0"
            >
              <span>All {categories.length} Departments</span>
              <ArrowRight size={14} />
            </Link>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
            {featuredHomeCategories.map((category) => {
              const count = categoryCounts[categoryKey(category.name)] || 0;
              return (
                <Link
                  key={category.id}
                  to={`/shop?category=${encodeURIComponent(category.name)}`}
                  className="group relative p-4 sm:p-6 rounded-3xl bg-white/80 dark:bg-white/[0.035] border border-slate-200/90 dark:border-white/10 hover:border-violet-400/70 dark:hover:border-white/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 backdrop-blur-xl hover:-translate-y-1.5 hover:bg-white dark:hover:bg-white/[0.06] transition-all duration-300 overflow-hidden shadow-sm hover:shadow-2xl"
                >
                  {/* Subtle Ambient Corner Sheen */}
                  <div className={`absolute -top-8 -right-8 w-32 h-32 bg-gradient-to-br ${category.gradient || 'from-violet-500/20 to-cyan-500/20'} blur-2xl rounded-full opacity-50 group-hover:opacity-95 transition-opacity`} />
                  
                  <div className="relative flex items-center justify-between mb-6">
                    <div className="w-12 h-12 rounded-2xl bg-slate-900/5 dark:bg-white/[0.07] border border-slate-200/80 dark:border-white/15 flex items-center justify-center text-slate-900 dark:text-white group-hover:bg-slate-950 group-hover:text-white dark:group-hover:bg-white dark:group-hover:text-slate-950 transition-colors duration-300">
                      <CategoryIcon icon={category.icon} name={category.name} size={21} />
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-slate-100/90 dark:bg-white/[0.06] text-slate-600 dark:text-gray-300 border border-slate-200/60 dark:border-white/10">
                      {count} {count === 1 ? 'item' : 'items'}
                    </span>
                  </div>

                  <h3 className="relative text-base sm:text-lg font-bold text-slate-900 dark:text-white group-hover:text-violet-600 dark:group-hover:text-cyan-300 transition-colors">
                    {category.name}
                  </h3>
                  <p className="relative text-slate-600 dark:text-gray-400 text-xs mt-1.5 leading-relaxed line-clamp-2">
                    {category.description || 'Premium quality selection'}
                  </p>
                  <div className="relative mt-5 pt-3.5 border-t border-slate-200/60 dark:border-white/[0.07] flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-gray-300 group-hover:text-violet-600 dark:group-hover:text-cyan-300 transition-colors">
                    <span>Explore Collection</span>
                    <ArrowRight size={13} className="group-hover:translate-x-1 transition-transform" />
                  </div>
                </Link>
              );
            })}
          </div>
        </section>


        {/* TRENDING PRODUCTS (INTERACTIVE TAB FILTERS) */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-18">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-4">
            <div>
              <div className="text-xs font-bold tracking-[0.16em] text-cyan-600 dark:text-cyan-300 uppercase mb-2 flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-600 dark:bg-cyan-300" /> Curated Selection
              </div>
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">Trending Now</h2>
              <p className="text-slate-600 dark:text-gray-400 mt-1.5 text-sm">
                Handpicked customer favorites updated live from our Sri Lanka catalog.
              </p>
            </div>

            <Link
              to="/shop"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-slate-950 dark:bg-white text-white dark:text-slate-950 font-bold hover:scale-[1.02] active:scale-[0.98] transition-all text-xs sm:text-sm w-fit shrink-0 shadow-lg"
            >
              <span>Shop All Products</span>
              <ArrowRight size={14} />
            </Link>
          </div>

          {/* INTERACTIVE CATEGORY TAPS */}
          <div className="mb-10 overflow-x-auto pb-2 no-scrollbar">
            <div className="inline-flex gap-1.5 min-w-max p-1.5 bg-white/80 dark:bg-white/[0.04] border border-slate-200/90 dark:border-white/10 rounded-full backdrop-blur-2xl shadow-lg">
              {homeFilterTabs.map((tab) => {
                const isActive = selectedHomeCategory === tab.name;
                return (
                  <button
                    key={tab.name}
                    onClick={() => setSelectedHomeCategory(tab.name)}
                    aria-pressed={isActive}
                    className={`relative px-4 py-2 rounded-full text-xs font-semibold tracking-wide flex items-center gap-1.5 transition-colors duration-200 outline-none cursor-pointer ${
                      isActive
                        ? 'text-white dark:text-slate-950'
                        : 'text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="home-cat-pill"
                        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                        className="absolute inset-0 rounded-full bg-slate-950 dark:bg-white shadow-md"
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-1.5">
                      <CategoryIcon icon={tab.icon} name={tab.name} size={13} />
                      <span>{tab.name}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {!loading && catalogSource === 'cache' && <p role="status" className="mb-5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">Showing saved products. Prices and availability may have changed. <button type="button" onClick={() => setCatalogRetry(n => n + 1)} className="font-bold underline">Try again</button></p>}
          {loading ? (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-8">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-96 rounded-[2.5rem] bg-slate-200/70 dark:bg-neutral-900 border border-slate-200 dark:border-white/5 animate-pulse"></div>
              ))}
            </div>
          ) : catalogSource === 'unavailable' ? (
            <div role="alert" className="text-center py-16 px-6 bg-white/70 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-[32px]">
              <p className="text-slate-700 dark:text-gray-200 text-lg font-semibold">We couldn't load products right now.</p>
              <p className="mt-2 text-sm text-slate-500 dark:text-gray-400">Please check your connection and try again.</p>
              <button type="button" onClick={() => setCatalogRetry(n => n + 1)} className="mt-5 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-bold text-white">Try again</button>
            </div>
          ) : filteredHomeProducts.length === 0 ? (
            <div className="text-center py-20 px-6 bg-white/70 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-[32px] backdrop-blur-2xl">
              <p className="text-slate-600 dark:text-gray-400 text-lg">No products found in this category.</p>
              <Link to="/shop" className="text-violet-600 dark:text-cyan-400 hover:underline mt-2 inline-block font-semibold">
                Explore entire catalog →
              </Link>
            </div>
          ) : (
            <motion.div 
              layout
              className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-8"
            >
              <AnimatePresence mode="popLayout">
                {filteredHomeProducts.map((product) => (
                  <motion.div
                    layout
                    key={product.id}
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.92 }}
                    transition={{ duration: 0.35, ease: "easeOut" }}
                  >
                    <ProductCard product={product} />
                  </motion.div>
                ))}
              </AnimatePresence>
            </motion.div>
          )}
        </section>


        {/* RECENTLY VIEWED PRODUCTS */}
        {recentlyViewedProducts.length > 0 && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-14 sm:pb-20">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-10 gap-3">
              <div>
                <div className="text-sm font-bold tracking-widest text-cyan-600 dark:text-cyan-400 uppercase mb-1.5 flex items-center gap-1.5">
                  <Clock size={14} /> Continue Exploring
                </div>
                <h2 className="text-3xl font-extrabold text-slate-900 dark:text-white">Recently Viewed</h2>
              </div>
              <Link
                to="/shop"
                className="text-sm font-bold text-violet-600 dark:text-cyan-400 hover:underline inline-flex items-center gap-1"
              >
                Explore Full Store <ArrowRight size={14} />
              </Link>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
              {recentlyViewedProducts.map((item) => (
                <ProductCard key={item.id} product={item} />
              ))}
            </div>
          </section>
        )}


        {/* ISLANDWIDE DELIVERY & LANKA QR PAYMENT ASSURANCE */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-20">
          <div className="relative overflow-hidden luxury-ring rounded-[36px] border border-slate-200/90 dark:border-white/10 bg-gradient-to-br from-white/90 via-violet-50/50 to-slate-100/80 dark:from-white/[0.04] dark:via-slate-900/75 dark:to-slate-950/90 backdrop-blur-3xl p-7 sm:p-10 lg:p-14 shadow-2xl">
            <div className="absolute top-0 right-0 w-[35%] h-[35%] bg-violet-600/12 blur-[100px] rounded-full pointer-events-none" />
            
            <div className="relative grid lg:grid-cols-2 gap-10 lg:gap-12 items-center">
              <div className="space-y-6">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/80 dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 text-[11px] font-bold uppercase tracking-[0.14em] text-violet-700 dark:text-cyan-300">
                  <Truck size={13} /> Island-Wide Delivery Assurance
                </div>

                <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-[1.08] text-slate-900 dark:text-white">
                  Built for Effortless Sri Lankan Delivery
                </h2>

                <p className="text-slate-600 dark:text-gray-300 text-sm sm:text-base leading-relaxed max-w-xl">
                  Every order is quality-checked before dispatch. Choose Cash on Delivery, Lanka QR local transfers, or international Card &amp; PayPal checkout with live WhatsApp concierge support.
                </p>

                {/* Interactive Sri Lanka Delivery Speed Estimator */}
                <div className="p-4 sm:p-5 rounded-3xl bg-white/80 dark:bg-black/35 border border-slate-200/80 dark:border-white/10 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-widest text-slate-500 dark:text-gray-400 inline-flex items-center gap-1.5">
                      <MapPin size={12} className="text-cyan-500" /> Check Delivery Window
                    </span>
                    <span className="text-xs font-extrabold text-violet-600 dark:text-cyan-300">
                      {activeZone.eta}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {DELIVERY_ZONES.map((zone) => (
                      <button
                        key={zone.id}
                        type="button"
                        onClick={() => setSelectedZone(zone.id)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                          selectedZone === zone.id
                            ? 'bg-slate-950 dark:bg-white text-white dark:text-slate-950 shadow-md'
                            : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-gray-300 hover:bg-slate-200 dark:hover:bg-white/10'
                        }`}
                      >
                        {zone.label}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-gray-300 leading-relaxed">
                    {activeZone.note}
                  </p>
                </div>

                <div className="flex flex-wrap gap-3 pt-1">
                  <Link 
                    to="/shop" 
                    className="px-7 py-3.5 rounded-2xl bg-slate-950 dark:bg-white text-white dark:text-slate-950 font-bold hover:scale-[1.02] transition-all outline-none text-sm"
                  >
                    Start Shopping
                  </Link>

                  <a
                    href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent('Hi WR Smile & Supplies, I would like assistance picking a product!')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-6 py-3.5 rounded-2xl border border-slate-300 dark:border-white/15 bg-white/75 dark:bg-white/[0.04] hover:bg-white dark:hover:bg-white/10 transition-colors font-semibold text-sm text-slate-900 dark:text-white inline-flex items-center gap-2"
                  >
                    <MessageCircle size={16} className="text-[#25D366]" /> WhatsApp Concierge
                  </a>
                </div>
              </div>

              {/* Unified Glass Bento Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-6 rounded-3xl bg-white/85 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 hover:border-violet-300 dark:hover:border-white/25 transition-colors">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/12 border border-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-300 mb-4">
                    <QrCode size={19} />
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Lanka QR</h3>
                  <p className="text-slate-600 dark:text-gray-400 text-xs mt-1.5 leading-relaxed">
                    Instant local transfers with zero extra card surcharges.
                  </p>
                </div>

                <div className="p-6 rounded-3xl bg-white/85 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 hover:border-violet-300 dark:hover:border-white/25 transition-colors">
                  <div className="w-10 h-10 rounded-xl bg-blue-500/12 border border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-300 mb-4">
                    <CreditCard size={19} />
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Card &amp; PayPal</h3>
                  <p className="text-slate-600 dark:text-gray-400 text-xs mt-1.5 leading-relaxed">
                    Encrypted Visa, Mastercard, Amex &amp; PayPal express checkout.
                  </p>
                </div>

                <div className="p-6 rounded-3xl bg-white/85 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 hover:border-violet-300 dark:hover:border-white/25 transition-colors">
                  <div className="w-10 h-10 rounded-xl bg-cyan-500/12 border border-cyan-500/20 flex items-center justify-center text-cyan-600 dark:text-cyan-300 mb-4">
                    <Banknote size={19} />
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Cash on Delivery</h3>
                  <p className="text-slate-600 dark:text-gray-400 text-xs mt-1.5 leading-relaxed">
                    Inspect on doorstep arrival and pay cash anywhere in Sri Lanka.
                  </p>
                </div>

                <div className="p-6 rounded-3xl bg-white/85 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 hover:border-violet-300 dark:hover:border-white/25 transition-colors">
                  <div className="w-10 h-10 rounded-xl bg-violet-500/12 border border-violet-500/20 flex items-center justify-center text-violet-600 dark:text-violet-300 mb-4">
                    <ShieldCheck size={19} />
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Quality Inspected</h3>
                  <p className="text-slate-600 dark:text-gray-400 text-xs mt-1.5 leading-relaxed">
                    Dedicated Kanthale dispatch hub with direct WhatsApp care.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

      </div>
    </div>
  );
};

export default Home;
