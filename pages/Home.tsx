.map((fp, idx) => (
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
                  <img
                    src="https://images.unsplash.com/photo-1523381210434-271e8be1f52b?q=80&w=1200&auto=format&fit=crop"
                    alt="WR Smile & Supplies Featured Collection"
                    className="w-full h-full object-cover filter brightness-90 group-hover:scale-105 transition-transform duration-700 ease-out"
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
                Explore our signature collections across hardware, tech, fashion, and home essentials.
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

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            {featuredHomeCategories.map((category) => {
              const count = categoryCounts[category.name] || 0;
              return (
                <div
                  key={category.id}
                  onClick={() => handleCategoryClick(category.name)}
                  className="group relative p-6 rounded-3xl bg-white/80 dark:bg-white/[0.035] border border-slate-200/90 dark:border-white/10 hover:border-violet-400/70 dark:hover:border-white/25 backdrop-blur-xl hover:-translate-y-1.5 hover:bg-white dark:hover:bg-white/[0.06] transition-all duration-300 cursor-pointer overflow-hidden shadow-sm hover:shadow-2xl"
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

                  <h3 className="relative text-lg font-bold text-slate-900 dark:text-white group-hover:text-violet-600 dark:group-hover:text-cyan-300 transition-colors">
                    {category.name}
                  </h3>
                  <p className="relative text-slate-600 dark:text-gray-400 text-xs mt-1.5 leading-relaxed line-clamp-2">
                    {category.description || 'Premium quality selection'}
                  </p>
                  <div className="relative mt-5 pt-3.5 border-t border-slate-200/60 dark:border-white/[0.07] flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-gray-300 group-hover:text-violet-600 dark:group-hover:text-cyan-300 transition-colors">
                    <span>Explore Collection</span>
                    <ArrowRight size={13} className="group-hover:translate-x-1 transition-transform" />
                  </div>
                </div>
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

          {loading ? (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-8">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-96 rounded-[2.5rem] bg-slate-200/70 dark:bg-neutral-900 border border-slate-200 dark:border-white/5 animate-pulse"></div>
              ))}
            </div>
          ) : filteredHomeProducts.length === 0 ? (
            <div className="text-center py-20 px-6 bg-white/70 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-[32px] backdrop-blur-2xl">
              <p className="text-slate-600 dark:text-gray-400 text-lg">No products found in this category.</p>
              <Link to="/shop" className="text-violet-600 dark:text-cyan-400 hover:underline mt-2 inline-block font-semibold">
                Explore entire catalog 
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

