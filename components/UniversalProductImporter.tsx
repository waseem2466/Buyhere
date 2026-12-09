Images : ['https://res.cloudinary.com/wrsmile/image/upload/f_auto,q_auto,w_800/v1775821064/WR_s_1_1_vvwqdl.png'],
          featured: false,
          status: publishStatus,
          ...(row.sku ? { sku: row.sku } : {}),
          ...(row.extracted?.brand ? { brand: row.extracted.brand } : {}),
          sourceUrl: row.url,
          ...(row.supplierPriceLkr > 0 ? { supplierPrice: row.supplierPriceLkr } : {}),
          ...(row.extracted?.specs?.length ? { specs: row.extracted.specs } : {}),
        });

        await storeService.addImportLog({
          url: row.url,
          domain: row.extracted?.domain || '',
          status: publishStatus,
          extractionMethod: row.extracted?.extractionMethod,
          productTitle: saved.title,
          productId: saved.id,
          sku: saved.sku,
          supplierPrice: row.supplierPriceLkr || undefined,
          sellingPrice: saved.price_retail,
          message: `Bulk ${publishStatus} completed.`,
        });

        setBulkRows((prev) =>
          prev.map((r) =>
            r.id === row.id ? { ...r, status: publishStatus, selectedForPublish: false } : r
          )
        );
      } catch (err) {
        setBulkRows((prev) =>
          prev.map((r) =>
            r.id === row.id
              ? { ...r, status: 'failed', error: err instanceof Error ? err.message : 'Save failed' }
              : r
          )
        );
      }
    }

    await onCatalogUpdated();
    setBulkSaving(false);
  };

  return (
    <div className="p-3 sm:p-8 space-y-6 animate-fade-in-up">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-gray-200/70 dark:border-white/10">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-violet-500/15 border border-violet-500/25 text-violet-700 dark:text-violet-300 text-[11px] font-bold uppercase tracking-wider mb-2">
            <Globe size={13} /> WR Smile &amp; Supplies � Simplifying life, one smile at a time.
          </div>
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
            Universal Product Importer
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Import product details from a supplier link, review them, and set your own selling price. Some websites may block automatic import.
          </p>
        </div>

        {/* Sub-mode Switcher */}
        <div className="flex flex-wrap gap-2 bg-white/60 dark:bg-white/5 p-1.5 rounded-2xl border border-gray-200 dark:border-white/10 w-fit">
          {[
            { id: 'single' as const, label: 'Single URL', Icon: LinkIcon },
            { id: 'bulk' as const, label: 'Bulk Import', Icon: Layers },
            { id: 'history' as const, label: 'Import History', Icon: History },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubMode(id)}
              className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                subMode === id
                  ? 'bg-gradient-to-r from-violet-600 to-cyan-500 text-white shadow-md'
                  : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/10'
              }`}
            >
              <Icon size={14} /> {label}
            </button>
          ))}
        </div>
      </div>

      {subMode === 'single' && (
        <div className="rounded-2xl border border-violet-200/70 dark:border-violet-400/20 bg-violet-50/70 dark:bg-violet-500/10 p-4 text-sm text-slate-700 dark:text-slate-200">
          <p className="font-bold text-slate-900 dark:text-white">Import in three steps</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>Paste the product link and read the product details.</li>
            <li>Review the details and images, then choose Manual Price to enter your selling price.</li>
            <li>Save a draft or publish the product to your store.</li>
          </ol>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">If the website blocks the link, use the HTML paste or manual entry option. Check duplicate warnings before publishing.</p>
        </div>
      )}

      {/* Global Action Banner */}
      {actionBanner && (
        <div
          className={`p-4 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-3 ${
            actionBanner.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {actionBanner.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
            {actionBanner.text}
          </span>
          <button type="button" onClick={() => setActionBanner(null)} className="opacity-70 hover:opacity-100">
            <X size={14} />
          </button>
        </div>
      )}

      {/* ==================== MODE 1: SINGLE URL IMPORT ==================== */}
      {subMode === 'single' && (
        <div className="space-y-6">
          <form onSubmit={handleReadSingleProduct} className="glass-card p-5 rounded-2xl space-y-3">
            <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              Supplier / External Product URL
            </label>
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Globe className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={17} />
                <input
                  type="url"
                  required
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://example-store.com/product/wireless-smart-watch"
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-white/80 dark:bg-white/10 text-gray-900 dark:text-white border border-gray-200 dark:border-white/15 focus:ring-2 focus:ring-violet-500 outline-none text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={readingUrl}
                className="px-6 py-3 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 text-white font-bold text-sm hover:opacity-95 transition-opacity inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {readingUrl ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
                {readingUrl ? 'Reading Product...' : 'Read Product'}
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                Extraction order: JSON-LD  Open Graph  Schema.org  HTML Selectors  JS Hydration. SSRF-protected &amp; blocks private/internal IPs.
              </p>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowHtmlPaste((prev) => !prev)}
                  className="text-xs font-bold text-violet-600 dark:text-cyan-400 hover:underline cursor-pointer"
                >
                  {showHtmlPaste ? 'Hide Page HTML Box' : 'Or Paste Page HTML Source'}
                </button>
                <button
                  type="button"
                  onClick={handleOpenManualReview}
                  className="text-xs font-bold text-slate-600 dark:text-gray-300 hover:underline cursor-pointer"
                >
                  Fill Manually
                </button>
              </div>
            </div>

            {showHtmlPaste && (
              <div className="pt-3 border-t border-gray-200/70 dark:border-white/10 space-y-2.5">
                <p className="text-xs text-gray-600 dark:text-gray-300">
                  If a store rate-limits cloud servers (HTTP 429), open the product page in your browser, press <kbd className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-white/10 font-mono text-[10px]">Ctrl+U</kbd>  <kbd className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-white/10 font-mono text-[10px]">Ctrl+A</kbd>  <kbd className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-white/10 font-mono text-[10px]">Ctrl+C</kbd>, paste the HTML here, and extract instantly:
                </p>
                <textarea
                  rows={4}
                  value={pastedHtmlInput}
                  onChange={(e) => setPastedHtmlInput(e.target.value)}
                  placeholder="Paste full HTML source from your browser (<!doctype html>...)..."
                  className="w-full p-3 rounded-xl bg-white/80 dark:bg-white/10 border border-gray-200 dark:border-white/15 text-xs font-mono text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-violet-500"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={readingUrl || !pastedHtmlInput.trim()}
                    onClick={handleParsePastedHtml}
                    className="px-5 py-2 rounded-xl bg-violet-600 text-white text-xs font-bold hover:bg-violet-700 disabled:opacity-50 cursor-pointer"
                  >
                    {readingUrl ? 'Parsing HTML...' : 'Parse Pasted HTML'}
                  </button>
                </div>
              </div>
            )}
          </form>

          {readError && (
            <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-sm text-red-700 dark:text-red-300 space-y-3">
              <div className="flex items-start gap-3">
                <ShieldAlert size={18} className="shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Could not read product URL</p>
                  <p className="text-xs mt-1">{readError}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pl-7">
                <button
                  type="button"
                  onClick={() => setShowHtmlPaste(true)}
                  className="px-3.5 py-1.5 rounded-xl bg-violet-600 text-white text-xs font-bold hover:bg-violet-700 cursor-pointer"
                >
                  Paste Browser HTML Source
                </button>
                <button
                  type="button"
                  onClick={handleOpenManualReview}
                  className="px-3.5 py-1.5 rounded-xl border border-red-300 dark:border-red-500/40 bg-white/70 dark:bg-white/5 text-red-700 dark:text-red-200 text-xs font-bold hover:bg-white cursor-pointer"
                >
                  Import Manually with Price Calculator
                </button>
              </div>
            </div>
          )}

          {extracted && (
            <div className="space-y-6">
              {/* Extraction Diagnostics & Duplicate Detection */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold uppercase">
                    Method: {extracted.extractionMethod}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-slate-200/70 dark:bg-white/10 text-slate-700 dark:text-gray-300 font-semibold">
                    Source: {extracted.domain}
                  </span>
                  {extracted.rating && (
                    <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold">
                      ? {extracted.rating} {extracted.reviewCount ? `(${extracted.reviewCount})` : ''}
                    </span>
                  )}
                </div>
                <a
                  href={extracted.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-bold text-violet-600 dark:text-cyan-400 inline-flex items-center gap-1 hover:underline"
                >
                  Open Source Page <ExternalLink size={12} />
                </a>
              </div>

              {extracted.warnings.length > 0 && (
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-200 space-y-1">
                  {extracted.warnings.map((w, i) => (
                    <p key={i} className="flex items-start gap-2">
                      <AlertTriangle size={14} className="shrink-0 mt-0.5 text-amber-500" />
                      <span>{w}</span>
                    </p>
                  ))}
                </div>
              )}

              {duplicateMatch.isDuplicate && duplicateMatch.existingProduct && (
                <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300 flex items-start gap-2.5">
                  <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">
                      Duplicate Product Warning ({duplicateMatch.matchType} match)
                    </p>
                    <p className="mt-0.5">
                      Matches existing catalog product: <strong>{duplicateMatch.existingProduct.title}</strong> ({CURRENCY_SYMBOL} {duplicateMatch.existingProduct.price_retail.toLocaleString()}). Publishing will create a new listing with a unique slug unless you cancel.
                    </p>
                  </div>
                </div>
              )}

              <div className="grid lg:grid-cols-12 gap-6">
                {/* Left Column: Image Importer & Gallery Editor */}
                <div className="lg:col-span-5 space-y-4">
                  <div className="p-5 rounded-2xl bg-white/70 dark:bg-white/5 border border-gray-200 dark:border-white/10 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
                        <ImageIcon size={16} className="text-violet-500" />
                        Image Importer ({galleryItems.filter((g) => g.selected).length}/{galleryItems.length})
                      </h3>
                      <button
                        type="button"
                        disabled={importingAllImages || galleryItems.every((g) => !g.selected || g.hostedInStorage)}
                        onClick={handleImportAllSelectedImages}
                        className="px-3 py-1.5 rounded-lg bg-violet-600 text-white text-[11px] font-bold hover:bg-violet-700 disabled:opacity-45 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Download size={12} /> {importingAllImages ? 'Saving...' : 'Import to CDN'}
                      </button>
                    </div>

                    {/* Main Image Preview */}
                    <div className="relative aspect-square rounded-2xl overflow-hidden bg-slate-100 dark:bg-black/30 border border-slate-200 dark:border-white/10 flex items-center justify-center">
                      {galleryItems.find((g) => g.selected)?.url ? (
                        <img
                          src={galleryItems.find((g) => g.selected)?.url}
                          alt={reviewTitle || 'Imported preview'}
                          className="w-full h-full object-contain"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <p className="text-xs text-gray-400">No clean image selected</p>
                      )}
                    </div>

                    {/* Replace Main Image Quick Controls */}
                    <input
                      ref={replaceFileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => handleManualFileReplace(e.target.files)}
                    />

                    <div className="flex gap-2">
                      <input
                        type="url"
                        value={customReplaceUrl}
                        onChange={(e) => setCustomReplaceUrl(e.target.value)}
                        placeholder="Paste clean image URL to add/replace..."
                        className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-white/10 border border-gray-200 dark:border-white/15 text-xs text-gray-900 dark:text-white outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const clean = customReplaceUrl.trim();
                          if (!clean.startsWith('http')) return;
                          setGalleryItems((prev) => [
                            { url: clean, selected: true, hostedInStorage: clean.includes('res.cloudinary.com/'), importing: false },
                            ...prev,
                          ]);
                          setCustomReplaceUrl('');
                        }}
                        className="px-3 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold cursor-pointer"
                      >
                        Add URL
                      </button>
                    </div>

                    {/* Gallery Thumbnails List */}
                    <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                      {galleryItems.map((img, idx) => (
                        <div
                          key={`${img.url}-${idx}`}
                          className={`p-2.5 rounded-xl border flex items-center gap-3 ${
                            img.suspiciousReason
                              ? 'bg-amber-500/5 border-amber-500/30'
                              : img.selected
                                ? 'bg-white dark:bg-white/5 border-violet-500/30'
                                : 'bg-gray-50 dark:bg-white/[0.02] border-gray-200 dark:border-white/10 opacity-60'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={img.selected}
                            onChange={(e) =>
                              setGalleryItems((prev) =>
                                prev.map((g, i) => (i === idx ? { ...g, selected: e.target.checked } : g))
                              )
                            }
                            className="accent-violet-600 rounded"
                          />
                          <img
                            src={img.url}
                            alt=""
                            className="w-12 h-12 rounded-lg object-cover shrink-0 bg-white"
                            referrerPolicy="no-referrer"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-1">
                              {idx === 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-violet-600 text-white text-[9px] font-bold">
                                  MAIN
                                </span>
                              )}
                              {img.hostedInStorage ? (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[9px] font-bold">
                                  CDN Hosted
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-gray-300 text-[9px] font-bold">
                                  External
                                </span>
                              )}
                              {img.suspiciousReason && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[9px] font-bold">
                                  {img.suspiciousReason}
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-1.5 mt-1.5">
                              {idx !== 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setGalleryItems((prev) => {
                                      const picked = prev[idx];
                                      return [picked, ...prev.filter((_, i) => i !== idx)];
                                    })
                                  }
                                  className="text-[10px] font-bold text-violet-600 dark:text-cyan-400 hover:underline"
                                >
                                  Make Main
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={img.importing}
                                onClick={() => setCroppingIndex(idx)}
                                className="text-[10px] font-bold text-slate-600 dark:text-gray-300 hover:underline inline-flex items-center gap-0.5"
                              >
                                <Crop size={10} /> Crop
                              </button>
                              <button
                                type="button"
                                disabled={img.importing}
                                onClick={() => uploadSingleImageToCloudinary(idx, { removeBackground: true })}
                                className="text-[10px] font-bold text-fuchsia-600 dark:text-fuchsia-400 hover:underline inline-flex items-center gap-0.5"
                              >
                                <Wand2 size={10} /> {img.importing ? 'Working...' : 'Remove BG'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setReplaceTargetIdx(idx);
                                  replaceFileInputRef.current?.click();
                                }}
                                className="text-[10px] font-bold text-slate-600 dark:text-gray-300 hover:underline inline-flex items-center gap-0.5"
                              >
                                <Upload size={10} /> Replace
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Automatic Price Calculator */}
                  <div className="p-5 rounded-2xl bg-gradient-to-br from-violet-500/10 via-white/80 to-cyan-500/10 dark:from-violet-950/30 dark:via-white/5 dark:to-cyan-950/20 border border-violet-500/25 space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
                        <Tag size={15} className="text-violet-500" /> Automatic Price Calculator
                      </h3>
                      <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400">
                        Source: {extracted.currency} {extracted.originalPrice ?? 'N/A'}
                      </span>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold uppercase text-gray-500 dark:text-gray-400 mb-1">
                        Supplier Price ({CURRENCY_SYMBOL})
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={supplierPriceLkr}
                        onChange={(e) => setSupplierPriceLkr(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-white/10 border border-gray-200 dark:border-white/15 text-sm font-bold text-gray-900 dark:text-white outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        { id: 'fixed' as const, label: '+ Fixed LKR' },
                        { id: 'percent' as const, label: '+ Margin %' },
                        { id: 'manual' as const, label: 'Manual Price' },
                      ].map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            if (m.id === 'manual') setManualSellingPrice(pricing.sellingPrice);
                            setProfitMode(m.id);
                          }}
                          className={`py-2 rounded-xl text-[11px] font-bold border cursor-pointer ${
                            profitMode === m.id
                              ? 'bg-violet-600 text-white border-violet-600'
                              : 'bg-white/70 dark:bg-white/5 border-gray-200 dark:border-white/15 text-gray-700 dark:text-gray-300'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      {profitMode === 'fixed' && (
                        <div>
                          <label className="block text-[11px] font-bold text-gray-500 dark:text-gray-400 mb-1">
                            Additional Profit ({CURRENCY_SYMBOL})
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={fixedProfit}
                            onChange={(e) => setFixedProfit(Math.max(0, Number(e.target.value) || 0))}
                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-white/10 border border-gray-200 dark:border-white/15 text-sm font-bold text-gray-900 dark:text-white"
                          />
                        </div>
                      )}
                      {profitMode === 'percent' && (
                        <div>
                          <label className="block text-[11px] font-bold text-gray-500 dark:text-gray-400 mb-1">
                            Profit Margin (%)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={percentMargin}
                            onChange={(e) => setPercentMargin(Math.max(0, Number(e.target.value) || 0))}
                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-white/10 border border-gray-200 dark:border-white/15 text-sm font-bold text-gray-900 dark:text-white"
                          />
                        </div>
                      )}
                      {profitMode === 'manual' && (
                        <div>
                          <label className="block text-[11px] font-bold text-gray-500 dark:text-gray-400 mb-1">
                            Manual Selling ({CURRENCY_SYMBOL})
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={manualSellingPrice}
                            onChange={(e) => setManualSellingPrice(Math.max(0, Number(e.target.value) || 0))}
                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-white/10 border border-gray-200 dark:border-white/15 text-sm font-bold text-gray-900 dark:text-white"
                          />
                        </div>
                      )}

                      <div>
                        <label className="block text-[11px] font-bold text-gray-500 dark:text-gray-400 mb-1">
                          Discount Price ({CURRENCY_SYMBOL})
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={pricing.sellingPrice}
                          value={pricing.customerPayPrice}
                          onChange={(e) => {
                            const targetSale = Math.max(0, Number(e.target.value) || 0);
                            setDiscountPercent(
                              computeDiscountPercentFromSalePrice(pricing.sellingPrice, targetSale)
                            );
                          }}
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-white/10 border border-gray-200 dark:border-white/15 text-sm font-bold text-gray-900 dark:text-white"
                        />
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-white/80 dark:bg-black/30 border border-gray-200/70 dark:border-white/10 text-xs space-y-1">
                      <div className="flex justify-between">
                        <span className="text-gray-500">My Selling Price:</span>
                        <span className="font-extrabold text-gray-900 dark:text-white">
                          {CURRENCY_SYMBOL} {pricing.sellingPrice.toLocaleString()}
                          {pricing.discountPercent > 0 ? ` (${pricing.discountPercent}% OFF  ${CURRENCY_SYMBOL} ${pricing.customerPayPrice.toLocaleString()})` : ''}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">Net Profit:</span>
                        <span className={`font-bold ${pricing.netProfitLkr >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}`}>
                          {CURRENCY_SYMBOL} {pricing.netProfitLkr.toLocaleString()} ({pricing.effectiveMarginPercent}%)
                        </span>
                      </div>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-gray-400">Est. PayPal Net (@ {Math.round(liveLkrPerUsd)} LKR/USD):</span>
                        <span className="text-gray-600 dark:text-gray-300 font-semibold">
                          {CURRENCY_SYMBOL} {paypalEstimate.netLkr.toLocaleString()} (${paypalEstimate.netUsd})
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right Column: Editable Admin Product Review */}
                <div className="lg:col-span-7 p-6 rounded-2xl bg-white/75 dark:bg-white/5 border border-gray-200 dark:border-white/10 space-y-5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
                      <FileText size={16} className="text-violet-500" /> Admin Product Review
                    </h3>
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                      {isEditingReview ? 'Editing Enabled' : 'Preview Locked'}
                    </span>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold uppercase text-gray-500 dark:text-gray-400 mb-1">
                        Product Name
                      </label>
                      <input
                        ref={titleInputRef}
                        disabled={!isEditingReview}
                        type="text"
                        value={reviewTitle}
                        onChange={(e) => {
                          setReviewTitle(e.target.value);
                          setReviewSlug(slugifyProductTitle(e.target.value));
                        }}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-white/10 border border-gray-200 dark:border-white/15 text-sm font-semibold text-gray-900 dark:text-white outline-none disabled:opacity-70"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase text-gray-500 dark:text-gray-400 mb-1">
                        Category
                      </label>
                      <select
                        disabled={!isEditingReview}
                        value={reviewCategory}
                        onChange={(e) => setReviewCategory(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-white/15 text-sm text-gray-900 dark:text-white outline-none disabled:opacity-70"
                      >
                        {(categoryNames.length > 0 ? categoryNames : ['Electronics']).map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase text-gray-500 dark:text-gray-400 mb-1">
                        Product Code / SKU
                      </label>
                      <input
                        disabled={!isEditingReview}
                        type="text"
                        value={reviewSku}
                        onChange={(e) => setReviewSku(e.target.value)}
                        placeholder="SKU-001"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-white/10 border border-gray-200 dark:border-white/15 text-sm font-mono text-gray-900 dark:text-white outline-none disabled:opacity-70"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase text-gray-500 dark:text-gray-400 mb-1">
                        Brand
                      </label>
                      <input
                        disabled={!isEditingReview}
                        type="text"
                        value={reviewBrand}
                        onChange={(e) => setReviewBrand(e.target.value)}
                        placeholder="Optional brand"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-white/10 border border-gray-200 dark:border-white/15 text-sm text-gray-900 dark:text-white outline-none disabled:opacity-70"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase text-gray-500 dark:text-gray-400 mb-1">
                        Stock Quantity
                      </label>
                      <input
                        disabled={!isEditingReview}
                        type="number"
                        min={0}
                        value={reviewStock}
                        onChange={(e) => setReviewStock(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-white/10 border border-gray-200 dark:border-white/15 text-sm text-gray-900 dark:text-white outline-none disabled:opacity-70"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold uppercase text-gray-500 dark:text-gray-400 mb-1">
                        URL Slug
                      </label>
                      <input
                        disabled={!isEditingReview}
                        type="text"
                        value={reviewSlug}
                        onChange={(e) => setReviewSlug(slugifyProductTitle(e.target.value))}
                        className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-white/10 border border-gray-200 dark:border-white/15 text-xs font-mono text-gray-900 dark:text-white outline-none disabled:opacity-70"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold uppercase text-gray-500 dark:text-gray-400 mb-1">
                        Description
                      </label>
                      <textarea
                        disabled={!isEditingReview}
                        rows={4}
                        value={reviewDescription}
                        onChange={(e) => setReviewDescription(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-white/10 border border-gray-200 dark:border-white/15 text-sm text-gray-900 dark:text-white outline-none disabled:opacity-70"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase text-gray-500 dark:text-gray-400 mb-1">
                        Sizes (comma separated)
                      </label>
                      <input
                        disabled={!isEditingReview}
                        type="text"
                        value={reviewSizes}
                        onChange={(e) => setReviewSizes(e.target.value)}
                        placeholder="e.g. 4ft, 6ft, 7ft"
                        className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-white/10 border border-gray-200 dark:border-white/15 text-xs text-gray-900 dark:text-white outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase text-gray-500 dark:text-gray-400 mb-1">
                        Colors (comma separated)
                      </label>
                      <input
                        disabled={!isEditingReview}
                        type="text"
                        value={reviewColors}
                        onChange={(e) => setReviewColors(e.target.value)}
                        placeholder="e.g. Black, Silver, Gold"
                        className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-white/10 border border-gray-200 dark:border-white/15 text-xs text-gray-900 dark:text-white outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2 flex items-center justify-between gap-4 pt-1">
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-gray-700 dark:text-gray-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={reviewFeatured}
                          onChange={(e) => setReviewFeatured(e.target.checked)}
                          className="accent-violet-600 rounded"
                        />
                        Feature on Storefront Hero Spotlight
                      </label>
                    </div>
                  </div>

                  {/* Extracted Specifications */}
                  <div className="space-y-2 pt-2 border-t border-gray-200/70 dark:border-white/10">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold uppercase text-gray-500 dark:text-gray-400">
                        Product Specifications ({reviewSpecs.length})
                      </label>
                      <button
                        type="button"
                        onClick={() => setReviewSpecs((prev) => [...prev, { label: '', value: '' }])}
                        className="text-xs font-bold text-violet-600 dark:text-cyan-400 inline-flex items-center gap-1"
                      >
                        <Plus size={12} /> Add Spec
                      </button>
                    </div>
                    {reviewSpecs.length > 0 && (
                      <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                        {reviewSpecs.map((sp, i) => (
                          <div key={i} className="grid grid-cols-11 gap-2 items-center">
                            <input
                              type="text"
                              value={sp.label}
                              placeholder="Spec name"
                              onChange={(e) =>
                                setReviewSpecs((prev) =>
                                  prev.map((row, idx) => (idx === i ? { ...row, label: e.target.value } : row))
                                )
                              }
                              className="col-span-4 px-2.5 py-1.5 rounded-lg bg-white dark:bg-white/10 border border-gray-200 dark:border-white/15 text-xs"
                            />
                            <input
                              type="text"
                              value={sp.value}
                              placeholder="Spec value"
                              onChange={(e) =>
                                setReviewSpecs((prev) =>
                                  prev.map((row, idx) => (idx === i ? { ...row, value: e.target.value } : row))
                                )
                              }
                              className="col-span-6 px-2.5 py-1.5 rounded-lg bg-white dark:bg-white/10 border border-gray-200 dark:border-white/15 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => setReviewSpecs((prev) => prev.filter((_, idx) => idx !== i))}
                              className="col-span-1 text-red-400 hover:text-red-600 flex justify-center"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Required Review Action Buttons */}
                  <div className="pt-4 border-t border-gray-200/70 dark:border-white/10 flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      disabled={importingAllImages || savingProduct}
                      onClick={handleImportAllSelectedImages}
                      className="px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      <Download size={14} /> Import Product
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsEditingReview(true);
                        titleInputRef.current?.focus();
                      }}
                      className="px-4 py-2.5 rounded-xl border border-gray-200 dark:border-white/15 bg-white/70 dark:bg-white/5 text-gray-800 dark:text-gray-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Edit3 size={14} /> Edit Product
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setReplaceTargetIdx(0);
                        replaceFileInputRef.current?.click();
                      }}
                      className="px-4 py-2.5 rounded-xl border border-gray-200 dark:border-white/15 bg-white/70 dark:bg-white/5 text-gray-800 dark:text-gray-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload size={14} /> Replace Image
                    </button>

                    <button
                      type="button"
                      disabled={savingProduct}
                      onClick={() => handleSaveSingleProduct('draft')}
                      className="px-4 py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-800 dark:text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      <Save size={14} /> {savingProduct ? 'Saving...' : 'Save as Draft'}
                    </button>

                    <button
                      type="button"
                      disabled={savingProduct}
                      onClick={() => handleSaveSingleProduct('published')}
                      className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-lg shadow-violet-500/20 disabled:opacity-50 cursor-pointer"
                    >
                      <Send size={14} /> {savingProduct ? 'Publishing...' : 'Publish Product'}
                    </button>

                    <button
                      type="button"
                      onClick={handleCancelReview}
                      className="px-4 py-2.5 rounded-xl border border-red-200 dark:border-red-500/30 text-red-600 dark:text-red-400 text-xs font-bold cursor-pointer ml-auto"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== MODE 2: BULK PRODUCT IMPORT ==================== */}
      {subMode === 'bulk' && (
        <div className="space-y-6">
          <div className="glass-card p-6 rounded-2xl space-y-4">
            <div className="grid md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-bold uppercase text-gray-500 dark:text-gray-400 mb-1.5">
                  Paste Multiple Product URLs (One URL per line, max 25)
                </label>
                <textarea
                  rows={5}
                  value={bulkUrlsText}
                  onChange={(e) => setBulkUrlsText(e.target.value)}
                  placeholder={'https://store-a.com/product/smart-watch\nhttps://store-b.com/item/kitchen-blender'}
                  className="w-full p-3.5 rounded-xl bg-white/80 dark:bg-white/10 border border-gray-200 dark:border-white/15 text-xs font-mono text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-gray-500 dark:text-gray-400 mb-1">
                    Bulk Category Assignment
                  </label>
                  <select
                    value={bulkCategory}
                    onChange={(e) => setBulkCategory(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-white/15 text-xs font-semibold text-gray-900 dark:text-white"
                  >
                    {(categoryNames.length > 0 ? categoryNames : ['Electronics']).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-gray-500 dark:text-gray-400 mb-1">
                      Profit Rule
                    </label>
                    <select
                      value={bulkProfitMode}
                      onChange={(e) => setBulkProfitMode(e.target.value as 'fixed' | 'percent')}
                      className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-white/15 text-xs"
                    >
                      <option value="fixed">+ Fixed LKR</option>
                      <option value="percent">+ Margin %</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-gray-500 dark:text-gray-400 mb-1">
                      Value ({bulkProfitMode === 'fixed' ? CURRENCY_SYMBOL : '%'})
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={bulkProfitValue}
                      onChange={(e) => setBulkProfitValue(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-white/10 border border-gray-200 dark:border-white/15 text-xs font-bold"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  disabled={bulkProcessing || !bulkUrlsText.trim()}
                  onClick={handleProcessBulkQueue}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 text-white text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  {bulkProcessing ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
                  {bulkProcessing
                    ? `Processing ${bulkProgress.done}/${bulkProgress.total}...`
                    : 'Process URL Queue'}
                </button>
              </div>
            </div>

            {bulkProgress.total > 0 && (
              <div className="space-y-1.5 pt-2">
                <div className="flex justify-between text-xs font-semibold text-gray-600 dark:text-gray-300">
                  <span>Import Queue Progress</span>
                  <span>
                    {bulkProgress.done} / {bulkProgress.total} processed
                  </span>
                </div>
                <div className="h-2 rounded-full bg-gray-200 dark:bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-violet-600 to-cyan-500 transition-all duration-300"
                    style={{ width: `${Math.round((bulkProgress.done / bulkProgress.total) * 100)}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {bulkRows.length > 0 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs font-bold text-gray-600 dark:text-gray-300">
                  {bulkRows.filter((r) => r.selectedForPublish).length} product(s) selected for import
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={bulkSaving || bulkRows.filter((r) => r.selectedForPublish).length === 0}
                    onClick={() => handleBulkSaveSelected('draft')}
                    className="px-4 py-2 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-800 dark:text-amber-300 text-xs font-bold disabled:opacity-50 cursor-pointer"
                  >
                    Save Selected as Drafts
                  </button>
                  <button
                    type="button"
                    disabled={bulkSaving || bulkRows.filter((r) => r.selectedForPublish).length === 0}
                    onClick={() => handleBulkSaveSelected('published')}
                    className="px-5 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                  >
                    {bulkSaving ? 'Uploading Images & Publishing...' : 'Publish Selected'}
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-gray-200 dark:border-white/10">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50 dark:bg-white/5 text-gray-500 dark:text-gray-400 uppercase text-[10px]">
                    <tr>
                      <th className="p-3">Select</th>
                      <th className="p-3">Product</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Category</th>
                      <th className="p-3">Supplier LKR</th>
                      <th className="p-3">My Selling LKR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200/70 dark:divide-white/10">
                    {bulkRows.map((row) => (
                      <tr key={row.id} className="bg-white/60 dark:bg-transparent">
                        <td className="p-3">
                          <input
                            type="checkbox"
                            disabled={row.status !== 'ready' && row.status !== 'duplicate'}
                            checked={row.selectedForPublish}
                            onChange={(e) =>
                              setBulkRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, selectedForPublish: e.target.checked } : r
                                )
                              )
                            }
                            className="accent-violet-600 rounded"
                          />
                        </td>
                        <td className="p-3 max-w-xs">
                          <div className="flex items-center gap-2.5">
                            {row.images[0] && (
                              <img
                                src={row.images[0]}
                                alt=""
                                className="w-9 h-9 rounded-lg object-cover shrink-0"
                                referrerPolicy="no-referrer"
                              />
                            )}
                            <div className="min-w-0">
                              <input
                                type="text"
                                value={row.title}
                                onChange={(e) =>
                                  setBulkRows((prev) =>
                                    prev.map((r) => (r.id === row.id ? { ...r, title: e.target.value } : r))
                                  )
                                }
                                className="font-semibold text-gray-900 dark:text-white bg-transparent border-b border-transparent focus:border-violet-500 outline-none w-full"
                              />
                              <p className="text-[10px] text-gray-400 truncate">{row.url}</p>
                              {row.duplicateInfo && (
                                <p className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                                  {row.duplicateInfo}
                                </p>
                              )}
                              {row.error && (
                                <p className="text-[10px] text-red-500">{row.error}</p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              row.status === 'published' || row.status === 'ready'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : row.status === 'duplicate' || row.status === 'draft'
                                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                  : row.status === 'blocked' || row.status === 'failed'
                                    ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                                    : 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-gray-300'
                            }`}
                          >
                            {row.status}
                          </span>
                        </td>
                        <td className="p-3">
                          <select
                            value={row.category}
                            onChange={(e) =>
                              setBulkRows((prev) =>
                                prev.map((r) => (r.id === row.id ? { ...r, category: e.target.value } : r))
                              )
                            }
                            className="px-2 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-gray-200 dark:border-white/15 text-xs"
                          >
                            {(categoryNames.length > 0 ? categoryNames : ['Electronics']).map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="p-3 font-mono">{row.supplierPriceLkr.toLocaleString()}</td>
                        <td className="p-3">
                          <input
                            type="number"
                            min={0}
                            value={row.sellingPriceLkr}
                            onChange={(e) =>
                              setBulkRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id
                                    ? { ...r, sellingPriceLkr: Math.max(0, Number(e.target.value) || 0) }
                                    : r
                                )
                              )
                            }
                            className="w-24 px-2 py-1 rounded-lg bg-white dark:bg-white/10 border border-gray-200 dark:border-white/15 font-bold"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== MODE 3: IMPORT HISTORY & LOGS ==================== */}
      {subMode === 'history' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-gray-800 dark:text-gray-200">
              Recent Import Logs ({importLogs.length})
            </h3>
            <button
              type="button"
              onClick={loadImportLogs}
              className="px-3.5 py-1.5 rounded-xl border border-gray-200 dark:border-white/15 text-xs font-bold inline-flex items-center gap-1.5 text-gray-700 dark:text-gray-200 cursor-pointer"
            >
              <RefreshCw size={13} className={loadingLogs ? 'animate-spin' : ''} /> Refresh
            </button>
          </div>

          {importLogs.length === 0 ? (
            <div className="p-12 text-center rounded-2xl bg-white/50 dark:bg-white/5 border border-gray-200/70 dark:border-white/10 text-sm text-gray-500">
              No product import logs recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-gray-200 dark:border-white/10">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 dark:bg-white/5 text-gray-500 dark:text-gray-400 uppercase text-[10px]">
                  <tr>
                    <th className="p-3">Time</th>
                    <th className="p-3">Product / URL</th>
                    <th className="p-3">Method</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Selling Price</th>
                    <th className="p-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200/70 dark:divide-white/10">
                  {importLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="p-3 whitespace-nowrap text-gray-500 dark:text-gray-400">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td className="p-3 max-w-xs">
                        <p className="font-semibold text-gray-900 dark:text-white truncate">
                          {log.productTitle || log.domain}
                        </p>
                        <p className="text-[10px] text-gray-400 truncate">{log.url}</p>
                      </td>
                      <td className="p-3 font-mono uppercase text-[10px] text-gray-600 dark:text-gray-300">
                        {log.extractionMethod || '-'}
                      </td>
                      <td className="p-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            log.status === 'published' || log.status === 'extracted'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : log.status === 'draft' || log.status === 'duplicate'
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                : 'bg-red-500/15 text-red-600 dark:text-red-400'
                          }`}
                        >
                          {log.status}
                        </span>
                      </td>
                      <td className="p-3 font-semibold text-gray-900 dark:text-white">
                        {log.sellingPrice ? `${CURRENCY_SYMBOL} ${log.sellingPrice.toLocaleString()}` : '-'}
                      </td>
                      <td className="p-3 text-gray-600 dark:text-gray-300 max-w-sm">
                        {log.message || '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Crop & Polish Modal */}
      {croppingIndex !== null && galleryItems[croppingIndex] && (
        <ImageCropModal
          imageUrl={galleryItems[croppingIndex].url}
          onClose={() => setCroppingIndex(null)}
          getAuthHeaders={getAdminAuthHeaders}
          onSaveCropped={(croppedUrl) => {
            const idx = croppingIndex;
            setGalleryItems((prev) =>
              prev.map((g, i) =>
                i === idx
                  ? {
                      ...g,
                      url: croppedUrl,
                      hostedInStorage: true,
                      suspiciousReason: undefined,
                      selected: true,
                    }
                  : g
              )
            );
            setCroppingIndex(null);
            setActionBanner({ type: 'success', text: 'Cropped photo saved to Cloudinary CDN storage.' });
          }}
        />
      )}
    </div>
  );
};

export default UniversalProductImporter;

