import * as cheerio from 'cheerio';
import { metric } from '@vercel/functions';
import {
  checkRateLimit,
  safeFetchExternal,
  validateUrlSyntax,
  verifyAdminFirebaseToken,
} from './_security.js';
import type {
  ExtractedProductData,
  ExtractionMethod,
  ImportedImageCandidate,
  ProductSpec,
  ProductVariationOption,
} from '../../types';

const SUSPICIOUS_IMAGE_PATTERNS: Array<{ regex: RegExp; reason: string }> = [
  { regex: /watermark|watermarked/i, reason: 'Possible watermarked asset' },
  { regex: /shutterstock|gettyimages|alamy|istockphoto|dreamstime|123rf|depositphotos/i, reason: 'Stock agency watermark risk' },
  { regex: /(?:^|[\/_-])(logo|favicon|sprite|badge|watermark|placeholder)(?:[\/_.-]|$)/i, reason: 'Possible third-party store logo or UI badge' },
  { regex: /trust[-_]?badge|payment[-_]?icon|verified[-_]?seal/i, reason: 'Store badge graphic' },
  { regex: /[?&](w|width)=(1\d|2\d|3\d|4\d)(?:&|$)/i, reason: 'Low-resolution thumbnail' },
];

function detectSuspiciousReason(url: string): string | undefined {
  for (const rule of SUSPICIOUS_IMAGE_PATTERNS) {
    if (rule.regex.test(url)) return rule.reason;
  }
  return undefined;
}

function cleanText(raw: string | undefined | null): string {
  if (!raw) return '';
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanDescription(raw: string | undefined | null): string {
  if (!raw) return '';
  const fragment = cheerio.load(raw, {}, false);
  fragment('script, style, iframe, noscript, svg').remove();
  fragment('br').replaceWith('\n');
  fragment('li').prepend('• ').append('\n');
  fragment('p, div, section, h1, h2, h3, h4, tr').append('\n\n');
  return fragment.root().text()
    .replace(/\r\n?/g, '\n')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function parsePriceValue(raw: unknown): { amount: number | null; currency?: string } {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return { amount: Math.round(raw * 100) / 100 };
  }
  if (typeof raw !== 'string') return { amount: null };
  const text = raw.trim();
  if (!text) return { amount: null };

  let detectedCurrency: string | undefined;
  if (/\b(LKR|Rs\.?|රු)\b/i.test(text)) detectedCurrency = 'LKR';
  else if (/\bUSD\b|\$/i.test(text)) detectedCurrency = 'USD';
  else if (/\bEUR\b|€/i.test(text)) detectedCurrency = 'EUR';
  else if (/\bGBP\b|£/i.test(text)) detectedCurrency = 'GBP';
  else if (/\bINR\b|₹/i.test(text)) detectedCurrency = 'INR';
  else if (/\bCNY\b|\bRMB\b|¥/i.test(text)) detectedCurrency = 'CNY';

  const match = text.replace(/,/g, '').match(/\d+(?:\.\d{1,2})?/);
  if (!match) return { amount: null, currency: detectedCurrency };
  const num = Number(match[0]);
  return Number.isFinite(num) && num > 0
    ? { amount: num, currency: detectedCurrency }
    : { amount: null, currency: detectedCurrency };
}

function resolveAbsoluteUrl(raw: string | undefined, baseUrl: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('data:')) return '';
  if (trimmed.startsWith('//')) {
    try {
      const base = new URL(baseUrl);
      return `${base.protocol}${trimmed}`;
    } catch {
      return `https:${trimmed}`;
    }
  }
  try {
    const resolved = new URL(trimmed, baseUrl);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return '';
    return resolved.toString();
  } catch {
    return '';
  }
}

function parseSrcsetLargest(srcset: string | undefined, baseUrl: string): string {
  if (!srcset) return '';
  const candidates = srcset
    .split(',')
    .map((part) => {
      const [urlPart, sizePart] = part.trim().split(/\s+/);
      const widthMatch = sizePart?.match(/^(\d+)w$/i);
      return {
        url: resolveAbsoluteUrl(urlPart, baseUrl),
        width: widthMatch ? Number(widthMatch[1]) : 0,
      };
    })
    .filter((c) => Boolean(c.url));
  candidates.sort((a, b) => b.width - a.width);
  return candidates[0]?.url || '';
}

function normalizeAvailability(raw?: string): { stock: number | null; text: string } {
  const clean = (raw || '').toLowerCase();
  if (!clean) return { stock: null, text: '' };
  if (clean.includes('outofstock') || clean.includes('out of stock') || clean.includes('sold out')) {
    return { stock: 0, text: 'Out of Stock' };
  }
  if (clean.includes('instock') || clean.includes('in stock') || clean.includes('available')) {
    const qtyMatch = clean.match(/(\d+)\s*(?:left|available|in stock|units|pcs)/i);
    return {
      stock: qtyMatch ? Math.max(0, Number(qtyMatch[1])) : null,
      text: qtyMatch ? `In Stock (${qtyMatch[1]} available)` : 'In Stock',
    };
  }
  return { stock: null, text: cleanText(raw) };
}

function collectJsonLdProducts(node: unknown, out: Array<Record<string, unknown>>): void {
  if (!node) return;
  if (Array.isArray(node)) {
    for (const item of node) collectJsonLdProducts(item, out);
    return;
  }
  if (typeof node !== 'object') return;
  const record = node as Record<string, unknown>;
  const rawType = record['@type'];
  const types = Array.isArray(rawType) ? rawType : [rawType];
  const isProduct = types.some(
    (t) =>
      typeof t === 'string' &&
      (t.toLowerCase() === 'product' || t.toLowerCase() === 'productgroup')
  );
  if (isProduct) {
    out.push(record);
  }
  if (record['@graph']) collectJsonLdProducts(record['@graph'], out);
  if (record['mainEntity']) collectJsonLdProducts(record['mainEntity'], out);
}

function addUniqueValues(target: string[], incoming: Array<string | undefined | null>, maxLen = 60): void {
  const seen = new Set(target.map((v) => v.toLowerCase()));
  for (const val of incoming) {
    const clean = cleanText(val);
    if (!clean || clean.length > maxLen) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      target.push(clean);
    }
  }
}

export function detectBlockedResponse(
  status: number,
  headers: Headers | Record<string, string>,
  html: string
): string | null {
  const headerGet = (name: string): string => {
    if (headers instanceof Headers) return headers.get(name) || '';
    const foundKey = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
    return foundKey ? headers[foundKey] : '';
  };

  const cfMitigated = headerGet('cf-mitigated').toLowerCase();
  const sample = html.slice(0, 20000).toLowerCase();

  if (cfMitigated === 'challenge' || sample.includes('cf-turnstile') || sample.includes('attention required! | cloudflare')) {
    return 'Blocked by Cloudflare anti-bot challenge. This store restricts automated scraping — enter details manually or upload screenshots.';
  }
  if (sample.includes('g-recaptcha') || sample.includes('hcaptcha') || sample.includes('verify you are human') || sample.includes('px-captcha')) {
    return 'This website requires human CAPTCHA verification and does not permit automated reading.';
  }
  if (status === 401 || status === 403) {
    return `Access denied by target website (HTTP ${status}). The site blocks automated requests or requires sign-in.`;
  }
  if (status === 429) {
    const retryAfter = headerGet('retry-after').trim();
    const waitHint = /^\d+$/.test(retryAfter) ? ` (retry after ~${retryAfter}s)` : '';
    return `Target website rate-limited automated requests (HTTP 429)${waitHint}. Wait a moment, paste the page HTML source from your browser, or fill product details manually below.`;
  }
  if (status >= 400) {
    return `Target website returned HTTP ${status} while loading the product page.`;
  }
  return null;
}

export function extractProductFromHtml(html: string, sourceUrl: string): ExtractedProductData {
  const $ = cheerio.load(html);
  const parsedUrl = new URL(sourceUrl);
  const methodsAttempted: ExtractionMethod[] = [];
  const warnings: string[] = [];

  let primaryMethod: ExtractionMethod = 'html-selectors';
  let title = '';
  let description = '';
  const rawImages: string[] = [];
  let originalPrice: number | null = null;
  let discountPrice: number | null = null;
  let currency = '';
  let sku = '';
  let brand = '';
  let category = '';
  const specs: ProductSpec[] = [];
  const specSeen = new Set<string>();
  const colors: string[] = [];
  const sizes: string[] = [];
  const variations: ProductVariationOption[] = [];
  let stock: number | null = null;
  let stockText = '';
  let rating: number | null = null;
  let reviewCount: number | null = null;

  const pushSpec = (label: string, value: string) => {
    const cleanLabel = cleanText(label);
    const cleanVal = cleanText(value);
    if (!cleanLabel || !cleanVal || cleanLabel.length > 80 || cleanVal.length > 240) return;
    const key = cleanLabel.toLowerCase();
    if (specSeen.has(key)) return;
    specSeen.add(key);
    specs.push({ label: cleanLabel, value: cleanVal });
  };

  const pushImage = (candidateUrl: string | undefined) => {
    const abs = resolveAbsoluteUrl(candidateUrl, sourceUrl);
    if (!abs) return;
    if (!rawImages.includes(abs) && rawImages.length < 20) {
      rawImages.push(abs);
    }
  };

  let videoUrl = '';
  const pushVideoUrl = (candidate?: string | null) => {
    if (videoUrl || !candidate) return;
    const abs = resolveAbsoluteUrl(candidate, sourceUrl);
    if (!abs) return;
    const lower = abs.toLowerCase();
    if (
      /\.(mp4|webm|mov|m4v|ogg)(\?|#|$)/i.test(lower) ||
      lower.includes('youtube.com/') ||
      lower.includes('youtube-nocookie.com/') ||
      lower.includes('youtu.be/') ||
      lower.includes('/video/upload/')
    ) {
      videoUrl = abs;
    }
  };

  // 1. JSON-LD Structured Product Data
  const jsonLdProducts: Array<Record<string, unknown>> = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    const text = $(el).contents().text().trim();
    if (!text) return;
    try {
      const parsed = JSON.parse(text);
      collectJsonLdProducts(parsed, jsonLdProducts);
    } catch {
      // Ignore malformed third-party JSON-LD script blocks
    }
  });

  if (jsonLdProducts.length > 0) {
    methodsAttempted.push('json-ld');
    primaryMethod = 'json-ld';
    const prod = jsonLdProducts[0];
    if (typeof prod.name === 'string') title = cleanText(prod.name);
    if (typeof prod.description === 'string') description = cleanDescription(prod.description);
    if (typeof prod.sku === 'string') sku = cleanText(prod.sku);
    else if (typeof prod.mpn === 'string') sku = cleanText(prod.mpn);
    else if (typeof prod.productID === 'string') sku = cleanText(prod.productID);

    if (typeof prod.brand === 'string') brand = cleanText(prod.brand);
    else if (prod.brand && typeof prod.brand === 'object') {
      brand = cleanText((prod.brand as Record<string, unknown>).name as string);
    }

    if (typeof prod.category === 'string') category = cleanText(prod.category);

    const extractImgNode = (imgVal: unknown) => {
      if (typeof imgVal === 'string') pushImage(imgVal);
      else if (Array.isArray(imgVal)) imgVal.forEach(extractImgNode);
      else if (imgVal && typeof imgVal === 'object') {
        const obj = imgVal as Record<string, unknown>;
        pushImage((obj.url as string) || (obj.contentUrl as string));
      }
    };
    extractImgNode(prod.image);

    const extractVideoNode = (vidVal: unknown) => {
      if (typeof vidVal === 'string') pushVideoUrl(vidVal);
      else if (Array.isArray(vidVal)) vidVal.forEach(extractVideoNode);
      else if (vidVal && typeof vidVal === 'object') {
        const obj = vidVal as Record<string, unknown>;
        pushVideoUrl((obj.contentUrl as string) || (obj.embedUrl as string) || (obj.url as string));
      }
    };
    extractVideoNode(prod.video);
    extractVideoNode(prod.subjectOf);

    const offersRaw = prod.offers;
    const offerList = Array.isArray(offersRaw) ? offersRaw : offersRaw ? [offersRaw] : [];
    for (const offerItem of offerList) {
      if (!offerItem || typeof offerItem !== 'object') continue;
      const offer = offerItem as Record<string, unknown>;
      if (!currency && typeof offer.priceCurrency === 'string') {
        currency = offer.priceCurrency.trim().toUpperCase();
      }
      const p = parsePriceValue(offer.price);
      const lowP = parsePriceValue(offer.lowPrice);
      const highP = parsePriceValue(offer.highPrice);

      if (highP.amount && lowP.amount && highP.amount > lowP.amount) {
        originalPrice = originalPrice ?? highP.amount;
        discountPrice = discountPrice ?? lowP.amount;
      } else if (p.amount) {
        if (originalPrice === null) originalPrice = p.amount;
        else if (p.amount < originalPrice) {
          discountPrice = discountPrice === null ? p.amount : Math.min(discountPrice, p.amount);
        }
      } else if (lowP.amount && originalPrice === null) {
        originalPrice = lowP.amount;
      }

      if (typeof offer.availability === 'string' && stock === null) {
        const avail = normalizeAvailability(offer.availability);
        stock = avail.stock;
        stockText = avail.text;
      }
    }

    if (prod.aggregateRating && typeof prod.aggregateRating === 'object') {
      const ar = prod.aggregateRating as Record<string, unknown>;
      const rv = Number(ar.ratingValue);
      const rc = Number(ar.reviewCount ?? ar.ratingCount);
      if (Number.isFinite(rv) && rv > 0 && rv <= 5) rating = Math.round(rv * 10) / 10;
      if (Number.isFinite(rc) && rc >= 0) reviewCount = Math.round(rc);
    }

    if (typeof prod.color === 'string') addUniqueValues(colors, prod.color.split(','));
    if (Array.isArray(prod.color)) addUniqueValues(colors, prod.color.map(String));
    if (typeof prod.size === 'string') addUniqueValues(sizes, prod.size.split(','));
    if (Array.isArray(prod.size)) addUniqueValues(sizes, prod.size.map(String));

    if (Array.isArray(prod.additionalProperty)) {
      for (const prop of prod.additionalProperty) {
        if (prop && typeof prop === 'object') {
          const p = prop as Record<string, unknown>;
          pushSpec(String(p.name || ''), String(p.value || ''));
        }
      }
    }

    if (Array.isArray(prod.hasVariant)) {
      for (const variant of prod.hasVariant) {
        if (!variant || typeof variant !== 'object') continue;
        const v = variant as Record<string, unknown>;
        const vSize = typeof v.size === 'string' ? cleanText(v.size) : undefined;
        const vColor = typeof v.color === 'string' ? cleanText(v.color) : undefined;
        if (vSize) addUniqueValues(sizes, [vSize]);
        if (vColor) addUniqueValues(colors, [vColor]);
        const vOffer = (Array.isArray(v.offers) ? v.offers[0] : v.offers) as Record<string, unknown> | undefined;
        const vPrice = parsePriceValue(vOffer?.price).amount ?? undefined;
        variations.push({
          name: typeof v.name === 'string' ? cleanText(v.name) : undefined,
          size: vSize,
          color: vColor,
          sku: typeof v.sku === 'string' ? cleanText(v.sku) : undefined,
          price: vPrice,
        });
      }
    }
  }

  // 2. Open Graph & Meta Tags
  const ogTitle =
    $('meta[property="og:title"]').attr('content') ||
    $('meta[name="twitter:title"]').attr('content') ||
    '';
  const ogDesc =
    $('meta[property="og:description"]').attr('content') ||
    $('meta[name="description"]').attr('content') ||
    $('meta[name="twitter:description"]').attr('content') ||
    '';
  const ogPrice = parsePriceValue(
    $('meta[property="product:price:amount"]').attr('content') ||
      $('meta[property="og:price:amount"]').attr('content')
  );
  const ogSalePrice = parsePriceValue(
    $('meta[property="product:sale_price:amount"]').attr('content')
  );
  const ogCurrency =
    $('meta[property="product:price:currency"]').attr('content') ||
    $('meta[property="og:price:currency"]').attr('content') ||
    '';
  const ogBrand = $('meta[property="product:brand"]').attr('content') || '';
  const ogCategory = $('meta[property="product:category"]').attr('content') || '';
  const ogSku = $('meta[property="product:retailer_item_id"]').attr('content') || '';
  const ogAvail = $('meta[property="product:availability"]').attr('content') || '';

  const ogImgs: string[] = [];
  $('meta[property="og:image"], meta[property="og:image:secure_url"], meta[name="twitter:image"]').each((_, el) => {
    const c = $(el).attr('content');
    if (c) ogImgs.push(c);
  });
  $(
    'meta[property="og:video:secure_url"], meta[property="og:video:url"], meta[property="og:video"], meta[name="twitter:player:stream"]'
  ).each((_, el) => {
    pushVideoUrl($(el).attr('content'));
  });

  if (ogTitle || ogPrice.amount || ogImgs.length > 0) {
    methodsAttempted.push('open-graph');
    if (!title && ogTitle) {
      title = cleanText(ogTitle);
      if (methodsAttempted.length === 1) primaryMethod = 'open-graph';
    }
    if (!description && ogDesc) description = cleanText(ogDesc);
    ogImgs.forEach(pushImage);
    if (originalPrice === null && ogPrice.amount) {
      originalPrice = ogPrice.amount;
    }
    if (discountPrice === null && ogSalePrice.amount && originalPrice && ogSalePrice.amount < originalPrice) {
      discountPrice = ogSalePrice.amount;
    }
    if (!currency && (ogCurrency || ogPrice.currency)) {
      currency = (ogCurrency || ogPrice.currency || '').toUpperCase();
    }
    if (!brand && ogBrand) brand = cleanText(ogBrand);
    if (!category && ogCategory) category = cleanText(ogCategory);
    if (!sku && ogSku) sku = cleanText(ogSku);
    if (stock === null && ogAvail) {
      const avail = normalizeAvailability(ogAvail);
      stock = avail.stock;
      stockText = avail.text;
    }
  }

  // 3. Schema.org Microdata
  const microScope = $('[itemscope][itemtype*="schema.org/Product"]').first();
  if (microScope.length > 0 || $('[itemprop="price"]').length > 0) {
    methodsAttempted.push('schema-org');
    if (!title) {
      title = cleanText(microScope.find('[itemprop="name"]').first().text() || $('[itemprop="name"]').first().attr('content'));
      if (title && !methodsAttempted.includes('json-ld')) primaryMethod = 'schema-org';
    }
    if (!description) {
      description = cleanText(
        microScope.find('[itemprop="description"]').first().text() ||
          $('[itemprop="description"]').first().attr('content')
      );
    }
    $('[itemprop="image"]').each((_, el) => {
      pushImage($(el).attr('src') || $(el).attr('content') || $(el).attr('href'));
    });
    if (originalPrice === null) {
      const microPrice = parsePriceValue(
        $('[itemprop="price"]').first().attr('content') || $('[itemprop="price"]').first().text()
      );
      if (microPrice.amount) originalPrice = microPrice.amount;
      if (!currency && microPrice.currency) currency = microPrice.currency;
    }
    if (!currency) {
      const c = $('[itemprop="priceCurrency"]').first().attr('content') || $('[itemprop="priceCurrency"]').first().text();
      if (c) currency = cleanText(c).toUpperCase();
    }
    if (!sku) {
      sku = cleanText($('[itemprop="sku"]').first().attr('content') || $('[itemprop="sku"]').first().text());
    }
    if (!brand) {
      brand = cleanText(
        $('[itemprop="brand"] [itemprop="name"]').first().text() ||
          $('[itemprop="brand"]').first().attr('content') ||
          $('[itemprop="brand"]').first().text()
      );
    }
  }

  // 4. Standard HTML Selectors & WooCommerce / Shopify E-commerce Attributes
  methodsAttempted.push('html-selectors');
  if (!title) {
    title = cleanText(
      $('h1.product_title').first().text() ||
        $('h1[class*="product"]').first().text() ||
        $('h1').first().text() ||
        $('title').first().text()
    );
    if (title && methodsAttempted.length === 1) primaryMethod = 'html-selectors';
  }

  if (!description || description.length < 25) {
    const descCandidates = [
      $('.woocommerce-product-details__short-description').first().html(),
      $('#product_description').next('p').html(),
      $('.full-description').first().html(),
      $('.short-description').first().html(),
      $('[class*="product-description"]').first().html(),
      $('[id*="description"]:not(h1,h2,h3,h4)').first().html(),
    ];
    for (const candidate of descCandidates) {
      const cleaned = cleanDescription(candidate);
      if (cleaned.length >= 25 && !/^product description$/i.test(cleaned)) {
        description = cleaned.slice(0, 3000);
        break;
      }
    }
  }

  if (originalPrice === null) {
    const saleEl = $('ins .woocommerce-Price-amount, [class*="sale-price"], [class*="special-price"], .pdp-price_type_normal').first().text();
    const origEl = $('del .woocommerce-Price-amount, [class*="compare-at"], [class*="original-price"], .pdp-price_type_deleted').first().text();
    const parsedSale = parsePriceValue(saleEl);
    const parsedOrig = parsePriceValue(origEl);

    if (parsedOrig.amount && parsedSale.amount && parsedOrig.amount > parsedSale.amount) {
      originalPrice = parsedOrig.amount;
      discountPrice = parsedSale.amount;
      currency = currency || parsedSale.currency || parsedOrig.currency || '';
    } else {
      $(
        '.woocommerce-Price-amount, [data-product-price], [data-price], .price_color, [class*="product-price"], [class*="price-current"], .price, [class*="price"]'
      ).each((_, el) => {
        if (originalPrice !== null) return false;
        const candidateText = $(el).attr('data-price') || $(el).attr('data-product-price') || $(el).text();
        const parsedGen = parsePriceValue(candidateText);
        if (parsedGen.amount) {
          originalPrice = parsedGen.amount;
          currency = currency || parsedGen.currency || '';
          return false;
        }
      });
    }
  }

  if (stock === null) {
    const availElText = cleanText($('.instock.availability, .availability, [class*="availability"], .stock').first().text());
    if (availElText) {
      const avail = normalizeAvailability(availElText);
      stock = avail.stock;
      stockText = avail.text;
    }
  }

  if (!sku) {
    sku = cleanText($('.sku, [data-sku], [class*="product-sku"]').first().text().replace(/^sku\s*:?\s*/i, ''));
  }

  if (!category) {
    const crumbs: string[] = [];
    $('.woocommerce-breadcrumb a, .breadcrumb a, nav[aria-label*="breadcrumb" i] a').each((_, el) => {
      const txt = cleanText($(el).text());
      if (txt && txt.toLowerCase() !== 'home') crumbs.push(txt);
    });
    if (crumbs.length > 0) {
      category = crumbs[crumbs.length - 1];
    }
  }

  // Extract gallery & product images
  $(
    '.woocommerce-product-gallery img, [class*="gallery"] img, [class*="product-image"] img, main img, article img, img'
  ).each((_, el) => {
    const src =
      $(el).attr('data-large_image') ||
      $(el).attr('data-zoom-image') ||
      $(el).attr('data-src') ||
      parseSrcsetLargest($(el).attr('srcset'), sourceUrl) ||
      $(el).attr('src');
    pushImage(src);
  });

  // Extract product video (<video>, <source>, or embedded YouTube product demos)
  $('video, video source').each((_, el) => {
    const src = $(el).attr('src') || $(el).attr('data-src');
    pushVideoUrl(src);
  });
  $('iframe[src]').each((_, el) => {
    const src = $(el).attr('src') || $(el).attr('data-src');
    if (src && /youtube\.com|youtube-nocookie\.com|youtu\.be/i.test(src)) {
      pushVideoUrl(src);
    }
  });

  // Specifications tables / lists
  $(
    '.woocommerce-product-attributes tr, table[class*="spec"] tr, #productDetails_techSpec_section_1 tr, [class*="specification"] tr, table.table-striped tr, table.data-table tr, article table tr, main table tr'
  ).each((_, row) => {
    const th = $(row).find('th').first().text();
    const td = $(row).find('td').first().text();
    if (th && td) {
      pushSpec(th, td);
    } else {
      const cells = $(row).find('td');
      if (cells.length >= 2) {
        pushSpec($(cells[0]).text(), $(cells[1]).text());
      }
    }
  });
  $('dl dt').each((_, dt) => {
    const dd = $(dt).next('dd');
    if (dd.length > 0) pushSpec($(dt).text(), dd.text());
  });

  if (!sku) {
    const skuSpec = specs.find((s) => /^(upc|sku|code|item model|mpn)$/i.test(s.label));
    if (skuSpec) sku = skuSpec.value;
  }

  // Variations from WooCommerce JSON attribute
  const wooVarRaw = $('form.variations_form').attr('data-product_variations');
  if (wooVarRaw) {
    try {
      const parsedVars = JSON.parse(wooVarRaw) as Array<Record<string, unknown>>;
      for (const v of parsedVars.slice(0, 40)) {
        const attrs = (v.attributes || {}) as Record<string, string>;
        const sizeVal = attrs.attribute_pa_size || attrs.attribute_size;
        const colorVal = attrs.attribute_pa_color || attrs.attribute_color || attrs.attribute_colour;
        if (sizeVal) addUniqueValues(sizes, [sizeVal]);
        if (colorVal) addUniqueValues(colors, [colorVal]);
        const priceNum = parsePriceValue(v.display_price).amount ?? undefined;
        variations.push({
          size: sizeVal ? cleanText(sizeVal) : undefined,
          color: colorVal ? cleanText(colorVal) : undefined,
          sku: typeof v.sku === 'string' ? cleanText(v.sku) : undefined,
          price: priceNum,
          stock: typeof v.max_qty === 'number' ? v.max_qty : undefined,
        });
      }
    } catch {
      // Ignore malformed variation JSON
    }
  }

  // Color & size select options
  $('select[name*="size" i] option, select[id*="size" i] option').each((_, el) => {
    const val = $(el).attr('value');
    const txt = $(el).text();
    if (val && !/choose|select/i.test(txt)) addUniqueValues(sizes, [txt]);
  });
  $('select[name*="col" i] option, select[id*="col" i] option').each((_, el) => {
    const val = $(el).attr('value');
    const txt = $(el).text();
    if (val && !/choose|select/i.test(txt)) addUniqueValues(colors, [txt]);
  });

  // 5. JS Hydration Script Fallback (__NEXT_DATA__ or embedded product JSON)
  const nextDataText = $('script#__NEXT_DATA__').contents().text().trim();
  if (nextDataText && (!title || originalPrice === null)) {
    methodsAttempted.push('js-hydration');
    try {
      const nextJson = JSON.parse(nextDataText);
      const stack: unknown[] = [nextJson];
      let visited = 0;
      while (stack.length > 0 && visited < 400) {
        const cur = stack.pop();
        visited++;
        if (!cur || typeof cur !== 'object') continue;
        if (Array.isArray(cur)) {
          cur.slice(0, 30).forEach((item) => stack.push(item));
          continue;
        }
        const rec = cur as Record<string, unknown>;
        const candidateTitle = typeof rec.title === 'string' ? rec.title : typeof rec.name === 'string' ? rec.name : '';
        const candidatePrice = parsePriceValue(rec.price ?? rec.salePrice ?? rec.finalPrice);
        if (!title && candidateTitle && (candidatePrice.amount || rec.sku || rec.images)) {
          title = cleanText(candidateTitle);
          primaryMethod = 'js-hydration';
        }
        if (originalPrice === null && candidatePrice.amount) {
          originalPrice = candidatePrice.amount;
          currency = currency || candidatePrice.currency || '';
        }
        if (Array.isArray(rec.images)) {
          rec.images.slice(0, 10).forEach((img) => {
            if (typeof img === 'string') pushImage(img);
          });
        }
        for (const v of Object.values(rec)) {
          if (v && typeof v === 'object') stack.push(v);
        }
      }
    } catch {
      // Ignore malformed hydration blobs
    }
  }

  // Detect sparse JS SPA shell if critical fields remain missing
  const visibleBodyLen = cleanText($('body').text()).length;
  const requiresJsRendering = !title && (visibleBodyLen < 250 || Boolean($('#root, #app, #__next').length));
  if (requiresJsRendering) {
    warnings.push(
      'This webpage appears to be client-side JavaScript rendered with minimal static metadata. Edit any missing fields below before saving.'
    );
  }

  if (!currency) {
    currency = parsedUrl.hostname.endsWith('.lk') ? 'LKR' : 'USD';
  }

  const imageCandidates: ImportedImageCandidate[] = rawImages.map((url) => ({
    url,
    suspiciousReason: detectSuspiciousReason(url),
  }));

  // Keep non-suspicious images prioritized in initial images array
  const cleanImages = imageCandidates.filter((c) => !c.suspiciousReason).map((c) => c.url);
  const flaggedCount = imageCandidates.length - cleanImages.length;
  if (flaggedCount > 0) {
    warnings.push(
      `Excluded ${flaggedCount} image${flaggedCount === 1 ? '' : 's'} flagged as possible store logos, badges, or watermarked stock by default.`
    );
  }

  if (originalPrice === null) {
    warnings.push('Could not automatically detect a product price on this page — please enter Supplier Price manually.');
  }

  return {
    sourceUrl,
    domain: parsedUrl.hostname,
    title: title || cleanText(parsedUrl.pathname.split('/').filter(Boolean).pop()?.replace(/[-_]+/g, ' ') || ''),
    description,
    images: cleanImages.length > 0 ? cleanImages : imageCandidates.map((c) => c.url).slice(0, 6),
    imageCandidates,
    ...(videoUrl ? { videoUrl } : {}),
    originalPrice,
    discountPrice,
    currency,
    sku,
    brand,
    category,
    specs: specs.slice(0, 25),
    colors: colors.slice(0, 15),
    sizes: sizes.slice(0, 20),
    variations: variations.slice(0, 40),
    stock,
    stockText,
    rating,
    reviewCount,
    extractionMethod: primaryMethod,
    methodsAttempted: Array.from(new Set(methodsAttempted)),
    warnings,
    requiresJsRendering,
  };
}

export async function POST(request: Request): Promise<Response> {
  const startedAt = performance.now();

  try {
    const authResult = await verifyAdminFirebaseToken(request);
    if (!authResult.ok) {
      metric('importer.read', 1, { outcome: 'unauthorized' });
      return Response.json({ error: authResult.error }, { status: authResult.status });
    }

    const rate = checkRateLimit(`importer-read:${authResult.uid}`, 25, 60_000);
    if (!rate.allowed) {
      metric('importer.read', 1, { outcome: 'rate_limited' });
      return Response.json(
        { error: `Rate limit reached. Please wait ${rate.retryAfterSeconds}s before reading another URL.` },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
      );
    }

    const body = (await request.json().catch(() => ({}))) as { url?: string; html?: string };
    const rawUrl = String(body?.url || '').trim();
    const pastedHtml = typeof body?.html === 'string' ? body.html.trim() : '';

    if (!rawUrl) {
      return Response.json({ error: 'Please paste a product URL.' }, { status: 400 });
    }

    if (pastedHtml) {
      if (pastedHtml.length > 4 * 1024 * 1024) {
        return Response.json({ error: 'Pasted HTML exceeds 4 MB limit.' }, { status: 400 });
      }
      let safeSourceUrl: string;
      try {
        safeSourceUrl = validateUrlSyntax(rawUrl).toString();
      } catch (urlErr) {
        return Response.json(
          { error: urlErr instanceof Error ? urlErr.message : 'Invalid product URL.' },
          { status: 400 }
        );
      }
      const parsedFromPaste = extractProductFromHtml(pastedHtml, safeSourceUrl);
      metric('importer.read', 1, { outcome: 'success_pasted_html', method: parsedFromPaste.extractionMethod });
      return Response.json({ product: parsedFromPaste });
    }

    let fetched: { finalUrl: string; status: number; headers: Headers; buffer: Buffer };
    try {
      fetched = await safeFetchExternal(rawUrl, {
        timeoutMs: 12000,
        maxBytes: 6 * 1024 * 1024,
      });
    } catch (fetchErr) {
      metric('importer.read', 1, { outcome: 'ssrf_or_fetch_error' });
      return Response.json(
        { error: fetchErr instanceof Error ? fetchErr.message : 'Unable to fetch target website.' },
        { status: 400 }
      );
    }

    let html = fetched.buffer.toString('utf8');
    const blockReason = detectBlockedResponse(fetched.status, fetched.headers, html);
    if (blockReason) {
      metric('importer.read', 1, { outcome: 'blocked' });
      return Response.json({ error: blockReason, blocked: true }, { status: 422 });
    }

    let extracted = extractProductFromHtml(html, fetched.finalUrl);

    // Tier 5 optional remote browser renderer ONLY if explicitly configured and permitted
    const renderEndpoint = process.env.BROWSER_RENDER_ENDPOINT?.trim();
    if (
      extracted.requiresJsRendering &&
      renderEndpoint &&
      !renderEndpoint.includes('localhost')
    ) {
      try {
        const renderRes = await fetch(renderEndpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(process.env.BROWSER_RENDER_TOKEN
              ? { Authorization: `Bearer ${process.env.BROWSER_RENDER_TOKEN}` }
              : {}),
          },
          signal: AbortSignal.timeout(15000),
          body: JSON.stringify({ url: fetched.finalUrl }),
        });
        if (renderRes.ok) {
          const renderedHtml = await renderRes.text();
          const renderBlock = detectBlockedResponse(renderRes.status, renderRes.headers, renderedHtml);
          if (!renderBlock && renderedHtml.length > html.length) {
            html = renderedHtml;
            extracted = extractProductFromHtml(html, fetched.finalUrl);
            extracted.extractionMethod = 'browser-render';
            extracted.methodsAttempted = Array.from(
              new Set([...extracted.methodsAttempted, 'browser-render'])
            );
          }
        }
      } catch {
        // Keep static HTML/OpenGraph fallback cleanly
      }
    }

    metric('importer.read', 1, { outcome: 'success', method: extracted.extractionMethod });
    return Response.json({ product: extracted });
  } catch (error) {
    console.error('Universal importer read error:', error);
    metric('importer.read', 1, { outcome: 'error' });
    return Response.json(
      { error: 'Unexpected error while analyzing product page.' },
      { status: 500 }
    );
  } finally {
    metric('importer.read.duration_ms', performance.now() - startedAt);
  }
}
