ow-sm"
              />
            )}
          </div>
          <div className="flex gap-4 overflow-x-auto pb-2">
            {(product.images || []).map((img, idx) => (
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

          <h1 className="text-3xl md:text-4xl font-bold text-gray-900 dark:text-white mb-3">{product.title}</h1>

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
          
          <div className="flex flex-wrap items-center gap-3 mb-6">
            <span className="text-3xl sm:text-4xl font-extrabold text-purple-600 dark:text-purple-400">
              {CURRENCY_SYMBOL} {Math.round(discountPrice).toLocaleString()}
            </span>
            {product.discount ? (
              <>
                <span className="text-lg sm:text-xl text-gray-400 line-through">
                  {CURRENCY_SYMBOL} {activeBasePrice.toLocaleString()}
                </span>
                <span className="px-2.5 py-1 rounded-full text-xs font-extrabold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
                  Save {product.discount}% � {CURRENCY_SYMBOL} {savingsAmount.toLocaleString()}
                </span>
              </>
            ) : null}
          </div>

          <p className="text-gray-600 dark:text-gray-300 leading-relaxed mb-8 text-base sm:text-lg whitespace-pre-line break-words">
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
                    : 'bg-gray-900 dark:bg-white/10 dark:border dark:border-white/20 text-white hover:bg-gray-800 dark:hover:bg-white/20 hover:shadow-2xl hover:-translate-y-0.5'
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

            {/* Store Assurance Bar */}
            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-gray-200/50 dark:border-white/10 text-[11px] font-semibold text-gray-600 dark:text-gray-300">
              <div className="flex items-center gap-1.5 rounded-xl bg-white/50 dark:bg-white/5 px-2.5 py-2 border border-gray-200/60 dark:border-white/10">
                <Truck size={14} className="text-cyan-500 shrink-0" />
                <span className="truncate">1-4 Day Courier</span>
              </div>
              <div className="flex items-center gap-1.5 rounded-xl bg-white/50 dark:bg-white/5 px-2.5 py-2 border border-gray-200/60 dark:border-white/10">
                <ShieldCheck size={14} className="text-emerald-500 shrink-0" />
                <span className="truncate">Quality Verified</span>
              </div>
              <div className="flex items-center gap-1.5 rounded-xl bg-white/50 dark:bg-white/5 px-2.5 py-2 border border-gray-200/60 dark:border-white/10">
                <Banknote size={14} className="text-violet-500 shrink-0" />
                <span className="truncate">COD &amp; PayPal</span>
              </div>
            </div>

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
              View All 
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
                Browse Catalog 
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
      <div className="md:hidden fixed bottom-0 inset-x-0 z-40 px-4 py-3 bg-white/90 dark:bg-slate-950/90 backdrop-blur-xl border-t border-slate-200 dark:border-white/10 shadow-[0_-10px_30px_rgba(0,0,0,0.2)] flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{product.title}</p>
          <p className="text-sm font-black text-purple-600 dark:text-cyan-400">
            {CURRENCY_SYMBOL} {discountPrice.toLocaleString()}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={isVariantUnavailable}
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

