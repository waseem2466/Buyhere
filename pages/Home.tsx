import React, { useEffect, useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight, Sparkles, Wrench, Headphones, Truck, QrCode, CreditCard,
  Banknote, Clock, ChevronLeft, ChevronRight, Plus, Check, ShieldCheck,
  RotateCcw, Tag, MapPin, MessageCircle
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
  const initialProducts = storeService.getCachedProductsSync();
  const initialFeatured = initialProducts.filter(p => p.featured);
  const [allProducts, setAllProducts] = useState<Product[]>(initialProducts);
  const [featuredProducts, setFeaturedProducts] = useState<Product[]>(
    initialFeatured.length > 0 ? initialFeatured.slice(0, 6) : initialProducts.slice(0, 6)
  );
  const [categories, setCategories] = useState<CategoryItem[]>(() => storeService.getCachedCategoriesSync());
  const [selectedHomeCategory, setSelectedHomeCategory] = useState<string>('All');
  const [loading, setLoading] = useState(initialProducts.length === 0);
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [isSpotlightPaused, setIsSpotlightPaused] = useState(false);
  const [spotlightAdded, setSpotlightAdded] = useState(false);
  const [selectedZone, setSelectedZone] = useState<string>('colombo');
  const navigate = useNavigate();
  const { addToCart } = useCart();
  const { recentlyViewedIds } = useWishlist();

  useEffect(() => {
    const loadData = async () => {
      try {
        const [products, cats] = await Promise.all([
          storeService.getProducts(),
          storeService.getCategories(),
        ]);
        setAllProducts(products);
        setCategories(cats);
        // Filter featured products or get the first 6
        const featured = products.filter(p => p.featured);
        setFeaturedProducts(featured.length > 0 ? featured.slice(0, 6) : products.slice(0, 6));
      } catch (error) {
        console.error("Error loading products:", error instanceof Error ? error.message : String(error));
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, []);

  useEffect(() => {
    if (featuredProducts.length <= 1 || isSpotlightPaused) return;
    const interval = setInterval(() => {
      setSpotlightIndex((prev) => (prev + 1) % featuredProducts.length);
    }, 5500);
    return () => clearInterval(interval);
  }, [featuredProducts.length, isSpotlightPaused]);

  const spotlightProduct = featuredProducts[spotlightIndex] || null;
  const activeZone = DELIVERY_ZONES.find((z) => z.id === selectedZone) || DELIVERY_ZONES[0];

  const handleSpotlightQuickAdd = (product: Product) => {
    const availableSizes = product.sizes?.filter(s => s.trim() !== '' && !product.outOfStockSizes?.includes(s)) || [];
    addToCart(
      product,
      1,
      availableSizes[0] || product.sizes?.[0] || undefined,
      product.colors?.[0] || undefined,
      product.materials?.[0] || undefined
    );
    setSpotlightAdded(true);
    setTimeout(() => setSpotlightAdded(false), 1300);
  };

  const filteredHomeProducts = useMemo(() => {
    if (selectedHomeCategory === 'All') {
      return featuredProducts;
    }
    return allProducts.filter(p => p.category === selectedHomeCategory);
  }, [selectedHomeCategory, featuredProducts, allProducts]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    allProducts.forEach((p) => {
      counts[p.category] = (counts[p.category] || 0) + 1;
    });
    return counts;
  }, [allProducts]);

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
      
      {/* Background Effects matching color and liquidglass */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,#7c3aed25,transparent_40%),radial-gradient(circle_at_bottom_left,#06b6d420,transparent_35%)] dark:bg-[radial-gradient(circle_at_top_right,#7c3aed40,transparent_40%),radial-gradient(circle_at_bottom_left,#06b6d435,transparent_35%)] pointer-events-none z-0" />
      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
        <div className="absolute top-[35%] right-[-10%] w-[50vw] h-[50vw] rounded-full bg-[radial-gradient(circle_at_center,rgba(124,58,237,0.12)_0%,transparent_70%)] blur-[100px] animate-pulse duration-[10000ms]"></div>
        <div className="absolute bottom-[20%] left-[-10%] w-[50vw] h-[50vw] rounded-full bg-[radial-gradient(circle_at_center,rgba(6,182,212,0.12)_0%,transparent_70%)] blur-[100px]"></div>
      </div>

      <div className="relative z-10">
        
        {/* HERO SECTION */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 sm:pt-10 pb-16 sm:pb-20 grid lg:grid-cols-2 gap-10 lg:gap-14 items-center">
          <div className="space-y-6 sm:space-y-8 animate-fade-in min-w-0">
            {/* Sri Lanka Luxe Badge */}
            <div className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-full bg-white/70 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs sm:text-sm font-medium tracking-wide shadow-lg dark:shadow-2xl backdrop-blur-md max-w-full">
              <span className="flex h-2.5 w-2.5 relative shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-cyan-500"></span>
              </span>
              <span className="inline-flex items-center gap-1.5 truncate">
                <Sparkles size={14} className="text-cyan-500 shrink-0" /> Sri Lanka&apos;s Luxury Smart Marketplace
              </span>
            </div>

            {/* Dynamic Typography Header */}
            <h1 className="text-4xl sm:text-5xl md:text-7xl font-black leading-tight tracking-tight">
              Smart Shopping
              <span className="block bg-gradient-to-r from-violet-500 via-fuchsia-500 to-cyan-500 dark:from-violet-400 dark:via-fuchsia-400 dark:to-cyan-400 text-transparent bg-clip-text">
                Starts Here
              </span>
              In One Place
            </h1>

            {/* Structured Description */}
            <p className="text-slate-600 dark:text-gray-300 text-base sm:text-lg leading-relaxed max-w-xl">
              Discover pro-grade power tools, hardware &amp; DIY gear, smart electronics, fashion, footwear, handbags, beauty, and curated home essentials in one modern luxury marketplace.
            </p>

            {/* Quick Featured Category Pills */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleCategoryClick('Power Tools')}
                className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-full text-xs font-bold bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-300 hover:bg-amber-500/25 transition-colors"
              >
                <Wrench size={13} /> Power Tools &amp; Hardware
              </button>
              <button
                type="button"
                onClick={() => handleCategoryClick('Tech & Gadgets')}
                className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-full text-xs font-bold bg-violet-500/15 border border-violet-500/30 text-violet-600 dark:text-violet-300 hover:bg-violet-500/25 transition-colors"
              >
                <Headphones size={13} /> Smart Tech &amp; Electrical
              </button>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap gap-3 sm:gap-4 pt-2 sm:pt-4">
              <Link 
                to="/shop" 
                className="px-6 sm:px-8 py-3.5 sm:py-4 rounded-2xl bg-gradient-to-r from-violet-600 via-indigo-600 to-cyan-500 text-white font-bold hover:scale-105 active:scale-95 transition duration-300 shadow-2xl shadow-indigo-500/20 flex items-center gap-2 text-sm sm:text-base"
              >
                <span>Shop Now</span>
                <ArrowRight size={18} />
              </Link>

              <a 
                href="#categories" 
                className="px-6 sm:px-8 py-3.5 sm:py-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-white/5 backdrop-blur-xl hover:bg-white dark:hover:bg-white/10 transition-colors font-semibold text-sm sm:text-base"
              >
                Explore Categories
              </a>
            </div>

            {/* Multi-counter Stats */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-4 pt-8 sm:pt-10 border-t border-slate-200 dark:border-white/5">
              <div className="p-3 sm:p-5 rounded-2xl sm:rounded-3xl bg-white/70 dark:bg-white/5 border border-slate-200 dark:border-white/10 backdrop-blur-xl min-w-0">
                <h2 className="text-xl sm:text-3xl font-bold bg-gradient-to-r from-slate-900 to-slate-500 dark:from-white dark:to-gray-400 bg-clip-text text-transparent">5K+</h2>
                <p className="text-slate-500 dark:text-gray-400 mt-1 text-[10px] sm:text-xs uppercase font-semibold tracking-wider truncate">Products</p>
              </div>

              <div className="p-3 sm:p-5 rounded-2xl sm:rounded-3xl bg-white/70 dark:bg-white/5 border border-slate-200 dark:border-white/10 backdrop-blur-xl min-w-0">
                <h2 className="text-xl sm:text-3xl font-bold bg-gradient-to-r from-slate-900 to-slate-500 dark:from-white dark:to-gray-400 bg-clip-text text-transparent">2K+</h2>
                <p className="text-slate-500 dark:text-gray-400 mt-1 text-[10px] sm:text-xs uppercase font-semibold tracking-wider truncate">Customers</p>
              </div>

              <div className="p-3 sm:p-5 rounded-2xl sm:rounded-3xl bg-white/70 dark:bg-white/5 border border-slate-200 dark:border-white/10 backdrop-blur-xl min-w-0">
                <h2 className="text-xl sm:text-3xl font-bold bg-gradient-to-r from-slate-900 to-slate-500 dark:from-white dark:to-gray-400 bg-clip-text text-transparent">24/7</h2>
                <p className="text-slate-500 dark:text-gray-400 mt-1 text-[10px] sm:text-xs uppercase font-semibold tracking-wider truncate">Support</p>
              </div>
            </div>
          </div>

          {/* Hero Premium Live Featured Product Stage */}
          <div
            className="relative group min-w-0"
            onMouseEnter={() => setIsSpotlightPaused(true)}
            onMouseLeave={() => setIsSpotlightPaused(false)}
          >
            {/* Background Blur Orbs */}
            <div className="absolute -top-10 -left-10 w-52 h-52 bg-violet-600/25 blur-3xl rounded-full pointer-events-none" />
            <div className="absolute -bottom-10 -right-10 w-52 h-52 bg-cyan-600/25 blur-3xl rounded-full pointer-events-none" />

            <div className="relative overflow-hidden luxury-ring bg-white/75 dark:bg-slate-900/70 border border-slate-200 dark:border-white/15 rounded-[40px] p-5 sm:p-6 backdrop-blur-2xl shadow-2xl">
              {spotlightProduct ? (
                <>
                  {/* Top Stage Bar */}
                  <div className="flex items-center justify-between gap-3 mb-4 px-1">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-violet-600/10 dark:bg-white/10 border border-violet-500/20 dark:border-white/10 text-[11px] font-bold uppercase tracking-wider text-violet-700 dark:text-cyan-300">
                      <Sparkles size={12} /> Live Spotlight · {spotlightProduct.category}
                    </div>

                    {featuredProducts.length > 1 && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSpotlightIndex((prev) => (prev - 1 + featuredProducts.length) % featuredProducts.length)}
                          aria-label="Previous featured product"
                          className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 hover:bg-violet-600 hover:text-white flex items-center justify-center transition-colors"
                        >
                          <ChevronLeft size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setSpotlightIndex((prev) => (prev + 1) % featuredProducts.length)}
                          aria-label="Next featured product"
                          className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 hover:bg-violet-600 hover:text-white flex items-center justify-center transition-colors"
                        >
                          <ChevronRight size={15} />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Interactive Stage Frame (crossfade preloaded slides so images never flash black) */}
                  <Link
                    to={`/product/${spotlightProduct.slug}`}
                    className="block relative h-[360px] sm:h-[400px] rounded-[28px] overflow-hidden bg-slate-100/70 dark:bg-black/40 border border-slate-200/70 dark:border-white/10"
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
                              src={optimizeCloudinaryUrl(item.images[0], { width: 900 })}
                              alt={item.title}
                              frame={item.studioFrame}
                              reflection={item.studioReflection ?? true}
                              shadow={item.studioShadow ?? true}
                              scale={item.studioScale ?? 100}
                            />
                          ) : (
                            <img
                              src={optimizeCloudinaryUrl(item.images[0], { width: 1000 })}
                              alt={item.title}
                              loading={idx < 2 ? 'eager' : 'lazy'}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                            />
                          )}
                        </div>
                      );
                    })}
                    <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/35 via-black/10 to-transparent pointer-events-none z-[2]" />

                    {spotlightProduct.discount ? (
                      <div className="absolute top-4 right-4 z-10 inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-purple-600 text-white text-xs font-black shadow-lg">
                        <Tag size={12} /> {spotlightProduct.discount}% OFF
                      </div>
                    ) : null}
                  </Link>

                  {/* Floating Live Product Action Dock */}
                  <div className="mt-4 p-4 sm:p-5 rounded-3xl bg-slate-900 text-white border border-white/10 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="min-w-0">
                      <Link
                        to={`/product/${spotlightProduct.slug}`}
                        className="font-bold text-base sm:text-lg text-white hover:text-cyan-300 transition-colors block truncate"
                      >
                        {spotlightProduct.title}
                      </Link>
                      <div className="flex items-baseline gap-2.5 mt-0.5">
                        <span className="text-lg font-black text-cyan-400">
                          {CURRENCY_SYMBOL}{' '}
                          {(spotlightProduct.discount
                            ? spotlightProduct.price_retail * (1 - spotlightProduct.discount / 100)
                            : spotlightProduct.price_retail
                          ).toLocaleString()}
                        </span>
                        {spotlightProduct.discount ? (
                          <span className="text-xs text-gray-400 line-through">
                            {CURRENCY_SYMBOL} {spotlightProduct.price_retail.toLocaleString()}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleSpotlightQuickAdd(spotlightProduct)}
                        className={`px-4 py-2.5 rounded-2xl text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                          spotlightAdded
                            ? 'bg-emerald-500 text-white'
                            : 'bg-white text-slate-950 hover:bg-cyan-300'
                        }`}
                      >
                        {spotlightAdded ? <Check size={15} /> : <Plus size={15} />}
                        <span>{spotlightAdded ? 'Added' : 'Add to Bag'}</span>
                      </button>
                      <Link
                        to={`/product/${spotlightProduct.slug}`}
                        className="px-4 py-2.5 rounded-2xl text-xs font-bold bg-white/10 hover:bg-white/20 text-white border border-white/15 inline-flex items-center gap-1 transition-colors"
                      >
                        <span>View</span>
                        <ArrowRight size={13} />
                      </Link>
                    </div>
                  </div>

                  {/* Pagination Dots */}
                  {featuredProducts.length > 1 && (
                    <div className="flex items-center justify-center gap-2 mt-4">
                      {featuredProducts.map((fp, idx) => (
                        <button
                          key={fp.id}
                          type="button"
                          onClick={() => setSpotlightIndex(idx)}
                          aria-label={`Show ${fp.title}`}
                          className={`h-1.5 rounded-full transition-all ${
                            idx === spotlightIndex
                              ? 'w-7 bg-gradient-to-r from-violet-500 to-cyan-400'
                              : 'w-2 bg-slate-300 dark:bg-white/20 hover:bg-slate-400'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <>
                  <img
                    src="https://images.unsplash.com/photo-1523381210434-271e8be1f52b?q=80&w=1200&auto=format&fit=crop"
                    alt="WR Smile & Supplies Featured Collection"
                    className="w-full h-[450px] object-cover rounded-[30px] filter brightness-90 group-hover:scale-105 transition-transform duration-700 ease-out"
                  />
                  <div className="absolute bottom-10 left-10 right-10 bg-black/50 backdrop-blur-2xl rounded-3xl p-6 border border-white/10 shadow-2xl">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-xs text-indigo-400 font-bold uppercase tracking-widest flex items-center gap-1">
                          <Sparkles size={12} /> Trending Collection
                        </p>
                        <h3 className="text-xl font-bold mt-1 text-white">Classic Mode Arrivals</h3>
                      </div>
                      <Link
                        to="/shop"
                        className="px-5 py-3 rounded-2xl bg-white text-black font-semibold hover:bg-neutral-200 transition-colors text-sm"
                      >
                        Buy Now
                      </Link>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </section>

        {/* LUXURY TRUST & PERKS TICKER STRIP */}
        <section className="border-y border-slate-200/80 dark:border-white/10 bg-white/60 dark:bg-white/[0.03] backdrop-blur-xl overflow-hidden py-3.5">
          <div className="animate-marquee flex items-center gap-10">
            {[...TRUST_TICKER_ITEMS, ...TRUST_TICKER_ITEMS].map(({ Icon, label }, idx) => (
              <div
                key={idx}
                className="inline-flex items-center gap-2.5 text-xs font-bold tracking-wider uppercase text-slate-600 dark:text-gray-300 shrink-0"
              >
                <span className="w-6 h-6 rounded-lg bg-violet-500/10 dark:bg-cyan-500/15 text-violet-600 dark:text-cyan-400 flex items-center justify-center">
                  <Icon size={13} />
                </span>
                <span>{label}</span>
              </div>
            ))}
          </div>
        </section>


        {/* TOP CATEGORIES SECTION */}
        <section id="categories" className="max-w-7xl mx-auto px-6 py-20 scroll-mt-24">
          <div className="flex flex-col md:flex-row items-center justify-between mb-12 gap-4">
            <div>
              <div className="text-sm font-bold tracking-widest text-violet-600 dark:text-violet-400 uppercase mb-2 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-violet-600 dark:bg-violet-400" /> Catalog Highlights
              </div>
              <h2 className="text-4xl font-extrabold text-slate-900 dark:text-white">Top Categories</h2>
              <p className="text-slate-600 dark:text-gray-400 mt-2 text-sm">
                Explore our handpicked luxury collection tailored for premium tastes
              </p>
            </div>

            <Link 
              to="/shop" 
              className="px-6 py-3 rounded-2xl border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-white/5 hover:bg-white dark:hover:bg-white/10 transition-colors text-sm font-semibold text-slate-700 dark:text-gray-200"
            >
              View Shop
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {categories.map((category) => {
              const count = categoryCounts[category.name] || 0;
              return (
                <div
                  key={category.id}
                  onClick={() => handleCategoryClick(category.name)}
                  className="group relative p-6 rounded-3xl bg-white/80 dark:bg-neutral-900/60 border border-slate-200 dark:border-white/10 hover:border-violet-400 dark:hover:border-cyan-400/40 backdrop-blur-xl hover:-translate-y-2 hover:bg-white dark:hover:bg-neutral-900 transition-all duration-300 cursor-pointer overflow-hidden shadow-sm hover:shadow-2xl"
                >
                  {/* Subtle Gradient Glow in Corner */}
                  <div className={`absolute -top-4 -right-4 w-28 h-28 bg-gradient-to-br ${category.gradient || 'from-violet-500/25 to-cyan-500/25'} blur-xl rounded-full opacity-60 group-hover:opacity-100 transition-opacity`} />
                  
                  <div className="relative flex items-start justify-between mb-5">
                    <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-violet-600 via-indigo-600 to-cyan-500 flex items-center justify-center text-white shadow-lg group-hover:scale-110 transition-transform">
                      <CategoryIcon icon={category.icon} name={category.name} size={24} className="text-white" />
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-gray-300 border border-slate-200/70 dark:border-white/10">
                      {count} {count === 1 ? 'item' : 'items'}
                    </span>
                  </div>

                  <h3 className="relative text-lg font-bold text-slate-900 dark:text-white group-hover:text-violet-600 dark:group-hover:text-cyan-300 transition-colors">
                    {category.name}
                  </h3>
                  <p className="relative text-slate-600 dark:text-gray-400 text-xs mt-1.5 leading-relaxed line-clamp-2">
                    {category.description || 'Premium quality selection'}
                  </p>
                  <div className="relative mt-4 flex items-center gap-1 text-xs font-bold text-violet-600 dark:text-cyan-400 opacity-75 group-hover:opacity-100 group-hover:translate-x-1 transition-all">
                    <span>Explore</span>
                    <ArrowRight size={13} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>


        {/* TRENDING PRODUCTS (INTERACTIVE TAB FILTERS) */}
        <section className="max-w-7xl mx-auto px-6 py-20">
          <div className="flex flex-col md:flex-row items-center justify-between mb-12 gap-4">
            <div>
              <div className="text-sm font-bold tracking-widest text-cyan-600 dark:text-cyan-400 uppercase mb-2 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-600 dark:bg-cyan-400" /> Hot Right Now
              </div>
              <h2 className="text-4xl font-extrabold text-slate-900 dark:text-white">Trending Products</h2>
              <p className="text-slate-600 dark:text-gray-400 mt-2 text-sm font-medium">
                Most popular products at WR Smile &amp; Supplies updated live. Tap any collection tab below to explore.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <Link
                to="/shop"
                className="px-6 py-3 rounded-2xl bg-gradient-to-r from-violet-600 to-cyan-500 text-white font-bold hover:scale-105 active:scale-95 transition-transform text-sm"
              >
                Flash Sale Live
              </Link>
            </div>
          </div>

          {/* INTERACTIVE CATEGORY TAPS */}
          <div className="mb-12 overflow-x-auto pb-2 no-scrollbar">
            <div className="flex gap-2 min-w-max p-2 bg-white/75 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-[2rem] backdrop-blur-3xl shadow-xl dark:shadow-2xl">
              {[{ name: 'All', icon: 'sparkles' }, ...categories].map((tab) => {
                const isActive = selectedHomeCategory === tab.name;
                return (
                  <button
                    key={tab.name}
                    onClick={() => setSelectedHomeCategory(tab.name)}
                    className={`relative px-5 py-3 rounded-2xl text-xs md:text-sm font-extrabold tracking-wider uppercase flex items-center gap-2 transition-colors duration-200 outline-none cursor-pointer ${
                      isActive
                        ? 'text-white'
                        : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-white/5'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="home-cat-pill"
                        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                        className="absolute inset-0 rounded-2xl bg-gradient-to-r from-violet-600 to-cyan-500 shadow-lg shadow-violet-500/25"
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-2">
                      <CategoryIcon icon={tab.icon} name={tab.name} size={15} />
                      <span>{tab.name}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-96 rounded-[2.5rem] bg-slate-200/70 dark:bg-neutral-900 border border-slate-200 dark:border-white/5 animate-pulse"></div>
              ))}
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
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8"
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
          <section className="max-w-7xl mx-auto px-6 pb-20">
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
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {recentlyViewedProducts.map((item) => (
                <ProductCard key={item.id} product={item} />
              ))}
            </div>
          </section>
        )}


        {/* ISLANDWIDE DELIVERY & LANKA QR PAYMENT ASSURANCE */}
        <section className="max-w-7xl mx-auto px-6 pb-24">
          <div className="relative overflow-hidden rounded-[40px] border border-slate-200 dark:border-white/10 bg-gradient-to-r from-violet-100/80 via-indigo-50/70 to-white dark:from-violet-950/30 dark:via-indigo-950/20 dark:to-neutral-900 backdrop-blur-3xl p-8 md:p-12 lg:p-16">
            <div className="absolute top-0 right-0 w-[30%] h-[30%] bg-violet-600/10 blur-[90px] rounded-full" />
            
            <div className="relative grid lg:grid-cols-2 gap-12 items-center">
              <div className="space-y-6">
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-semibold uppercase tracking-wider text-violet-700 dark:text-cyan-300">
                  <Truck size={14} /> Island-Wide Fast Delivery
                </div>

                <h2 className="text-4xl lg:text-5xl font-black leading-tight text-slate-900 dark:text-white">
                  Upgrade Your Sri Lankan Shopping Experience
                </h2>

                <p className="text-slate-600 dark:text-gray-300 text-base leading-relaxed max-w-xl">
                  WR Smile &amp; Supplies ensures premium buyer protection. Shop secure orders using PayPal, Lanka QR local deposits, or standard Cash on Delivery (COD) service directly via WhatsApp.
                </p>

                {/* Interactive Sri Lanka Delivery Speed Estimator */}
                <div className="p-4 sm:p-5 rounded-3xl bg-white/75 dark:bg-black/30 border border-slate-200/80 dark:border-white/10 space-y-3">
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
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          selectedZone === zone.id
                            ? 'bg-gradient-to-r from-violet-600 to-cyan-500 text-white shadow-md'
                            : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-gray-300 hover:bg-slate-200 dark:hover:bg-white/10'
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

                <div className="flex flex-wrap gap-4 pt-2">
                  <Link 
                    to="/shop" 
                    className="px-7 py-3.5 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-black font-semibold hover:bg-slate-800 dark:hover:bg-neutral-200 hover:scale-105 transition-all outline-none"
                  >
                    Start Shopping
                  </Link>

                  <a
                    href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent('Hi WR Smile & Supplies, I would like assistance picking a product!')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-7 py-3.5 rounded-2xl border border-slate-300 dark:border-white/15 bg-white/70 dark:bg-white/5 hover:bg-white dark:hover:bg-white/10 transition-colors font-medium text-slate-900 dark:text-white inline-flex items-center gap-2"
                  >
                    <MessageCircle size={16} className="text-[#25D366]" /> WhatsApp Concierge
                  </a>
                </div>
              </div>

              {/* Bento Grid Features Layout */}
              <div className="grid grid-cols-2 gap-4">
                <div className="p-6 rounded-3xl bg-white/80 dark:bg-neutral-900 border border-slate-200 dark:border-white/5 hover:border-violet-300 dark:hover:border-white/10 transition-colors">
                  <div className="w-10 h-10 rounded-xl bg-orange-500/10 flex items-center justify-center text-orange-500 dark:text-orange-400 mb-4">
                    <QrCode size={20} />
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">Lanka QR</h3>
                  <p className="text-slate-600 dark:text-gray-400 text-xs mt-2 leading-relaxed">
                    Scan to pay locally via central bank supported QR codes.
                  </p>
                </div>

                <div className="p-6 rounded-3xl bg-white/80 dark:bg-neutral-900 border border-slate-200 dark:border-white/5 hover:border-violet-300 dark:hover:border-white/10 transition-colors">
                  <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-500 dark:text-blue-400 mb-4">
                    <CreditCard size={20} />
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">PayPal</h3>
                  <p className="text-slate-600 dark:text-gray-400 text-xs mt-2 leading-relaxed">
                    Worry-free international online checkout gateway.
                  </p>
                </div>

                <div className="p-6 rounded-3xl bg-white/80 dark:bg-neutral-950/50 border border-slate-200 dark:border-white/5 hover:border-violet-300 dark:hover:border-white/10 transition-colors">
                  <div className="w-10 h-10 rounded-xl bg-cyan-500/10 flex items-center justify-center text-cyan-600 dark:text-cyan-400 mb-4">
                    <Banknote size={20} />
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">Cash on Delivery</h3>
                  <p className="text-slate-600 dark:text-gray-400 text-xs mt-2 leading-relaxed">
                    Verify goods and pay on doorstep arrival island-wide.
                  </p>
                </div>

                <div className="p-6 rounded-3xl bg-white/80 dark:bg-neutral-950/50 border border-slate-200 dark:border-white/5 hover:border-violet-300 dark:hover:border-white/10 transition-colors">
                  <div className="w-10 h-10 rounded-xl bg-violet-500/10 flex items-center justify-center text-violet-600 dark:text-violet-400 mb-4">
                    <Clock size={20} />
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">Active Support</h3>
                  <p className="text-slate-600 dark:text-gray-400 text-xs mt-2 leading-relaxed">
                    Responsive agent chats on WhatsApp for any order inquiries.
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
