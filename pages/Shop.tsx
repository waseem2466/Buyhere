import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { Search, Filter, X, Sparkles, Zap, CheckCircle2, SlidersHorizontal } from 'lucide-react';
import { storeService } from '../services/storeService';
import { Product, CategoryItem } from '../types';
import { DEFAULT_CATEGORIES } from '../constants';
import ProductCard from '../components/ProductCard';
import CategoryIcon from '../components/CategoryIcon';
import { categoryKey, uniqueCategories } from '../utils/categories';

const Shop: React.FC = () => {
  const location = useLocation();
  const initialProducts = storeService.getStoredProductsSync();
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [categories, setCategories] = useState<CategoryItem[]>(() => uniqueCategories(storeService.getCachedCategoriesSync()));
  const [loading, setLoading] = useState(initialProducts.length === 0);
  const [catalogSource, setCatalogSource] = useState<'live' | 'cache' | 'unavailable'>('live');
  const [retry, setRetry] = useState(0);

  const { queryCategory, querySearch } = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return {
      queryCategory: params.get('category') || 'All',
      querySearch: params.get('q') || '',
    };
  }, [location.search]);

  const [searchQuery, setSearchQuery] = useState<string>(querySearch);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [showOnlyOffers, setShowOnlyOffers] = useState<boolean>(false);
  const [showOnlyInStock, setShowOnlyInStock] = useState<boolean>(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<'featured' | 'newest' | 'price-asc' | 'price-desc'>('featured');

  useEffect(() => {
    setSelectedCategory(queryCategory);
    setSearchQuery(querySearch);
  }, [queryCategory, querySearch]);

  const maxCatalogPrice = useMemo(() => {
    if (products.length === 0) return 50000;
    const highest = Math.max(...products.map(p => p.price_retail));
    return Math.max(10000, Math.ceil(highest / 5000) * 5000);
  }, [products]);

  const priceTouched = useRef(false);
  const [priceRange, setPriceRange] = useState<number>(() => {
    if (initialProducts.length === 0) return 50000;
    const highest = Math.max(...initialProducts.map(p => p.price_retail));
    return Math.max(10000, Math.ceil(highest / 5000) * 5000);
  });

  useEffect(() => {
    let active = true;
    if (products.length === 0) setLoading(true);
    Promise.all([storeService.getProductsWithStatus(), storeService.getCategories()])
      .then(([result, cats]) => {
        if (!active) return;
        setCatalogSource(result.source);
        setProducts(result.products);
        setCategories(uniqueCategories(cats));
        const highest = result.products.length > 0 ? Math.max(...result.products.map(p => p.price_retail)) : 50000;
        if (!priceTouched.current) setPriceRange(Math.max(10000, Math.ceil(highest / 5000) * 5000));
      })
      .catch(err => {
        if (!active) return;
        console.error('Shop: failed to load products:', err instanceof Error ? err.message : String(err));
        setCatalogSource('unavailable');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [retry]);

  const clearFilters = () => {
    setSelectedCategory('All');
    setSearchQuery('');
    setShowOnlyOffers(false);
    setShowOnlyInStock(false);
    setPriceRange(maxCatalogPrice);
    setSortBy('featured');
  };

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    products.forEach((p) => {
      const key = categoryKey(p.category);
      counts[key] = (counts[key] || 0) + 1;
    });
    return counts;
  }, [products]);

  const filteredProducts = useMemo(() => {
    const filtered = products.filter(product => {
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch = !q ||
        product.title.toLowerCase().includes(q) ||
        product.category.toLowerCase().includes(q) ||
        product.description.toLowerCase().includes(q);
      const matchesCategory = selectedCategory === 'All' || categoryKey(product.category) === categoryKey(selectedCategory);
      const matchesPrice = product.price_retail <= priceRange;
      const matchesOffers = !showOnlyOffers || (product.discount && product.discount > 0);
      const validSizes = product.sizes?.filter((s) => s.trim() !== '') || [];
      const allSizesOut = validSizes.length > 0 && validSizes.every((s) => product.outOfStockSizes?.includes(s));
      const inStock = product.stock > 0 && !allSizesOut;
      const matchesStock = !showOnlyInStock || inStock;
      return matchesSearch && matchesCategory && matchesPrice && matchesOffers && matchesStock;
    });

    return [...filtered].sort((a, b) => {
      const priceA = a.price_retail * (1 - (a.discount || 0) / 100);
      const priceB = b.price_retail * (1 - (b.discount || 0) / 100);
      if (sortBy === 'price-asc') return priceA - priceB;
      if (sortBy === 'price-desc') return priceB - priceA;
      if (sortBy === 'newest') return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      return Number(b.featured) - Number(a.featured);
    });
    }, [products, searchQuery, selectedCategory, priceRange, showOnlyOffers, showOnlyInStock, sortBy]);

  return (
    <div className="pt-6 md:pt-8 pb-20 px-4 sm:px-6 max-w-7xl mx-auto min-h-screen">
      <header className="mb-6 sm:mb-8">
        <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-violet-600 dark:text-cyan-300">Explore the collection</p>
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">Shop all products</h1>
        <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300">Find something for every day, all in one place.</p>
      </header>
      <div className="flex flex-col md:flex-row gap-6 md:gap-8">
        
        {/* Sidebar Filters */}
        <aside className="w-full md:w-64 space-y-6">
          {/* Search + Mobile Filter Trigger */}
          <div className="flex items-center gap-2.5">
            <div className="relative flex-1 min-w-0">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
              <input 
                type="text" 
                placeholder="Search products..." 
                aria-label="Search products"
                autoComplete="off"
                list="shop-product-suggestions"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-12 py-3 rounded-xl bg-white/50 dark:bg-white/10 dark:text-white dark:border-gray-600 border border-white/60 focus:outline-none focus:ring-2 focus:ring-purple-500 shadow-sm transition-all"
              />
              {searchQuery && <button type="button" onClick={() => setSearchQuery('')} aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-white/10"><X size={16} /></button>}
              <datalist id="shop-product-suggestions">
                {Array.from(new Set(products.map(product => product.title))).slice(0, 100).map(title => <option key={title} value={title} />)}
              </datalist>
            </div>
            <button
              type="button"
              onClick={() => setMobileFiltersOpen((prev) => !prev)}
              className="md:hidden inline-flex items-center gap-1.5 px-4 py-3 rounded-xl bg-white/70 dark:bg-white/10 border border-gray-200 dark:border-white/15 text-xs font-bold text-gray-800 dark:text-white shrink-0"
              aria-expanded={mobileFiltersOpen}
              aria-controls="shop-filters"
            >
              <SlidersHorizontal size={15} />
              <span>Filters</span>
              {(selectedCategory !== 'All' || showOnlyOffers || showOnlyInStock || priceRange < maxCatalogPrice) && (
                <span className="w-2 h-2 rounded-full bg-purple-500" />
              )}
            </button>
          </div>

          <div id="shop-filters" className={`${mobileFiltersOpen ? 'block' : 'hidden'} md:block space-y-4 md:space-y-6`}>
          <div className="md:hidden flex items-center justify-between rounded-2xl border border-slate-200 bg-white/70 p-3 dark:border-white/10 dark:bg-white/5">
            <span aria-live="polite" className="text-sm font-semibold text-slate-700 dark:text-slate-200">{filteredProducts.length} {filteredProducts.length === 1 ? 'result' : 'results'}</span>
            <button type="button" onClick={() => setMobileFiltersOpen(false)} className="rounded-xl bg-violet-600 px-4 py-2.5 text-xs font-bold text-white">Show results</button>
          </div>

          {/* Categories */}
          <div className="glass-card p-6 rounded-2xl">
            <h3 className="font-bold text-gray-800 dark:text-gray-100 mb-4 flex items-center gap-2">
              <Filter size={18} /> Categories
            </h3>
            <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1 custom-scrollbar">
              <button 
                type="button"
                aria-pressed={selectedCategory === 'All'}
                onClick={() => setSelectedCategory('All')}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm transition-colors ${selectedCategory === 'All' ? 'bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300 font-medium' : 'text-gray-600 dark:text-gray-300 hover:bg-white/50 dark:hover:bg-white/10'}`}
              >
                <span className="flex items-center gap-2"><Sparkles size={15} /> All Categories</span>
                <span className="text-[11px] opacity-70">{products.length}</span>
              </button>
              {categories.map(cat => (
                <button 
                  key={cat.id}
                  type="button"
                  aria-pressed={categoryKey(selectedCategory) === categoryKey(cat.name)}
                  onClick={() => setSelectedCategory(cat.name)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm transition-colors ${selectedCategory === cat.name ? 'bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300 font-medium' : 'text-gray-600 dark:text-gray-300 hover:bg-white/50 dark:hover:bg-white/10'}`}
                >
                  <span className="flex items-center gap-2 truncate">
                    <CategoryIcon icon={cat.icon} name={cat.name} size={15} className="shrink-0" />
                    <span className="truncate">{cat.name}</span>
                  </span>
                  <span className="text-[11px] opacity-70 ml-2">{categoryCounts[categoryKey(cat.name)] || 0}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Price Filter */}
          <div className="glass-card p-6 rounded-2xl">
              <h3 className="font-bold text-gray-800 dark:text-gray-100 mb-4">Max Price</h3>
              <input 
                type="range" 
                aria-label="Maximum price in Sri Lankan rupees"
                min="0" 
                max={maxCatalogPrice} 
                step="1000"
                value={priceRange}
                onChange={(e) => { priceTouched.current = true; setPriceRange(Number(e.target.value)); }}
                className="w-full h-2 bg-gray-200 dark:bg-gray-700 rounded-lg appearance-none cursor-pointer accent-purple-600"
              />
              <div className="flex justify-between mt-2 text-sm text-gray-600 dark:text-gray-400">
                <span>0</span>
                <span>{priceRange.toLocaleString()} LKR</span>
              </div>
          </div>

          {/* Special Offers Promotional Filter Toggle */}
          <div className="glass-card p-6 rounded-2xl flex items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-sm flex items-center gap-1.5 text-purple-600 dark:text-purple-400">
                <Zap size={15} /> Special Offers
              </h3>
              <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-1">Discounted and sale items</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input 
                type="checkbox" 
                className="sr-only peer"
                aria-label="Show special offers only"
                checked={showOnlyOffers}
                onChange={(e) => setShowOnlyOffers(e.target.checked)}
              />
              <div className="w-10 h-[22px] bg-zinc-200 dark:bg-zinc-800 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-[18px] after:w-[18px] after:transition-all peer-checked:bg-purple-600"></div>
            </label>
          </div>

          {/* In-Stock Filter Toggle */}
          <div className="glass-card p-6 rounded-2xl flex items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-sm flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 size={15} /> In Stock Only
              </h3>
              <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-1">Hide sold-out items</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                className="sr-only peer"
                aria-label="Show in-stock products only"
                checked={showOnlyInStock}
                onChange={(e) => setShowOnlyInStock(e.target.checked)}
              />
              <div className="w-10 h-[22px] bg-zinc-200 dark:bg-zinc-800 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-[18px] after:w-[18px] after:transition-all peer-checked:bg-emerald-600"></div>
            </label>
          </div>
          </div>
        </aside>

        {/* Product Grid */}
        <div className="flex-1">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-xl sm:text-2xl font-bold text-gray-800 dark:text-gray-100">
              {selectedCategory} <span aria-live="polite" className="text-gray-400 font-normal text-lg">{loading ? '(Loading...)' : `(${filteredProducts.length} ${filteredProducts.length === 1 ? 'item' : 'items'})`}</span>
            </h2>

            <div className="flex items-center gap-3">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'featured' | 'newest' | 'price-asc' | 'price-desc')}
                aria-label="Sort products"
                className="px-3.5 py-2 rounded-xl bg-white/60 dark:bg-white/10 text-gray-800 dark:text-gray-100 border border-gray-200 dark:border-white/10 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-purple-500"
              >
                <option value="featured" className="bg-white dark:bg-slate-900">Sort: Featured</option>
                <option value="newest" className="bg-white dark:bg-slate-900">Sort: Newest</option>
                <option value="price-asc" className="bg-white dark:bg-slate-900">Price: Low to High</option>
                <option value="price-desc" className="bg-white dark:bg-slate-900">Price: High to Low</option>
              </select>

              {/* Active Filters Tags */}
              {(selectedCategory !== 'All' || searchQuery || showOnlyOffers || showOnlyInStock || priceRange < maxCatalogPrice) && (
                <button 
                  onClick={clearFilters}
                  className="text-sm text-red-500 hover:text-red-700 dark:hover:text-red-400 flex items-center gap-1 font-bold"
                >
                  Clear All <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* Removable Active Filter Chips */}
          {(selectedCategory !== 'All' || searchQuery || showOnlyOffers || showOnlyInStock || priceRange < maxCatalogPrice) && (
            <div className="flex flex-wrap gap-2 mb-6">
              {selectedCategory !== 'All' && (
                <button
                  type="button"
                  onClick={() => setSelectedCategory('All')}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-purple-500/15 text-purple-600 dark:text-purple-300 border border-purple-500/25 hover:bg-purple-500/25"
                >
                  Category: {selectedCategory} <X size={12} />
                </button>
              )}
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border border-cyan-500/25 hover:bg-cyan-500/25"
                >
                  Search: &ldquo;{searchQuery}&rdquo; <X size={12} />
                </button>
              )}
              {showOnlyOffers && (
                <button
                  type="button"
                  onClick={() => setShowOnlyOffers(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/25 hover:bg-amber-500/25"
                >
                  Special Offers <X size={12} />
                </button>
              )}
              {showOnlyInStock && (
                <button
                  type="button"
                  onClick={() => setShowOnlyInStock(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/25 hover:bg-emerald-500/25"
                >
                  In Stock Only <X size={12} />
                </button>
              )}
              {priceRange < maxCatalogPrice && (
                <button
                  type="button"
                  onClick={() => setPriceRange(maxCatalogPrice)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-500/15 text-slate-700 dark:text-gray-200 border border-slate-500/25"
                >
                  Max {priceRange.toLocaleString()} LKR <X size={12} />
                </button>
              )}
            </div>
          )}

          {!loading && catalogSource === 'cache' && (
            <div role="status" className="mb-5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">Showing saved products because the latest catalog is unavailable. Prices and availability may have changed. <button type="button" onClick={() => setRetry(n => n + 1)} className="font-bold underline">Try again</button></div>
          )}
          {loading ? (
             <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6">
               {[1,2,3,4,5,6].map(n => (
                 <div key={n} className="h-80 glass-card rounded-2xl animate-pulse"></div>
               ))}
             </div>
          ) : catalogSource === 'unavailable' ? (
            <div role="alert" className="glass-panel rounded-2xl p-12 text-center text-gray-600 dark:text-gray-300">
              <p className="text-xl font-bold">We couldn't load the catalog.</p>
              <p className="mt-2 text-sm">Please check your connection and try again.</p>
              <button type="button" onClick={() => setRetry(n => n + 1)} className="mt-5 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-bold text-white">Try again</button>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="glass-panel rounded-2xl p-12 text-center text-gray-500 dark:text-gray-400">
              <p className="text-xl">No products found.</p>
              <p className="mt-2 text-sm">Try adjusting your search or filters.</p>
              {(selectedCategory !== 'All' || searchQuery || showOnlyOffers || showOnlyInStock || priceRange < maxCatalogPrice) && <button type="button" onClick={clearFilters} className="mt-5 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-violet-700">Clear filters</button>}
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6">
              {filteredProducts.map(product => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Shop;
