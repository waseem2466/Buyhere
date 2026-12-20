import { metric } from '@vercel/functions';
const FIREBASE_PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID?.trim() ||
  process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
  'wr-web-fec66';

const SITE_URL = 'https://smileandsupplies.vercel.app';
const DEFAULT_IMAGE =
  'https://res.cloudinary.com/wrsmile/image/upload/f_auto,q_auto,w_1200/v1775821064/WR_s_1_1_vvwqdl.png';

const LEGACY_SLUG_ALIASES: Record<string, string> = {
  'eco-wooden-blocks-playset': 'our-national-4-burner-gas-cooker',
};

const SEARCH_CRAWLER_RE =
  /(Googlebot|AdsBot-Google|Google-InspectionTool|Storebot-Google|Bingbot|bingbot|Slurp|DuckDuckBot|Baiduspider|YandexBot)/i;
const ANY_BOT_RE =
  /(Googlebot|AdsBot-Google|Google-InspectionTool|Storebot-Google|Bingbot|bingbot|Slurp|DuckDuckBot|Baiduspider|YandexBot|WhatsApp|facebookexternalhit|Facebot|Twitterbot|TelegramBot|LinkedInBot|Discordbot|Slackbot|Pinterest|Embedly|SkypeUriPreview|Applebot|bot|crawler|spider)/i;

interface FirestoreProductDoc {
  name?: string;
  fields?: {
    title?: { stringValue?: string };
    slug?: { stringValue?: string };
    description?: { stringValue?: string };
    category?: { stringValue?: string };
    status?: { stringValue?: string };
    videoUrl?: { stringValue?: string };
    stock?: { integerValue?: string; doubleValue?: number };
    price_retail?: { integerValue?: string; doubleValue?: number };
    discount?: { integerValue?: string; doubleValue?: number };
    images?: { arrayValue?: { values?: Array<{ stringValue?: string }> } };
  };
}

interface ProductSeoRecord {
  id: string;
  title: string;
  description: string;
  images: string[];
  image: string;
  videoUrl?: string;
  canonicalSlug: string;
  priceLkr: number;
  priceRetail: number;
  discount: number;
  stock: number | null;
  category: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

function getCanonicalSlug(slug: string): string {
  const trimmed = slug.trim();
  return LEGACY_SLUG_ALIASES[trimmed] || trimmed;
}

function slugifyTitle(value: string): string {
  return (
    value
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 100)
      .replace(/-+$/g, '') || 'product'
  );
}

function readNum(field?: { integerValue?: string; doubleValue?: number }): number {
  if (!field) return 0;
  if (field.integerValue !== undefined) return Number(field.integerValue) || 0;
  if (field.doubleValue !== undefined) return Number(field.doubleValue) || 0;
  return 0;
}

function optimizeOgImage(url?: string): string {
  if (!url || !url.startsWith('http')) return DEFAULT_IMAGE;
  if (url.includes('res.cloudinary.com/') && url.includes('/image/upload/')) {
    return url.replace('/image/upload/', '/image/upload/f_jpg,q_auto:good,w_1200/');
  }
  return url;
}

function truncateMeta(value: string, maxLen = 158): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function mapProductDoc(doc: FirestoreProductDoc): ProductSeoRecord | null {
  if (doc.fields?.status?.stringValue === 'draft') return null;
  const title = doc.fields?.title?.stringValue?.trim() || 'WR Smile & Supplies';
  const rawSlug = doc.fields?.slug?.stringValue?.trim() || slugifyTitle(title);
  const canonicalSlug = getCanonicalSlug(rawSlug);
  const description =
    doc.fields?.description?.stringValue?.replace(/\s+/g, ' ').trim() ||
    'Shop quality essentials with island-wide Sri Lanka delivery.';
  const priceRetail = readNum(doc.fields?.price_retail);
  const discount = readNum(doc.fields?.discount);
  const priceLkr =
    discount > 0 ? Math.round(priceRetail * (1 - Math.min(100, discount) / 100)) : priceRetail;
  const rawImages = (doc.fields?.images?.arrayValue?.values || [])
    .map((v) => v.stringValue?.trim())
    .filter((u): u is string => Boolean(u && u.startsWith('http')));
  const images = rawImages.length > 0 ? rawImages.map(optimizeOgImage) : [DEFAULT_IMAGE];
  const rawVideoUrl = doc.fields?.videoUrl?.stringValue?.trim();
  const videoUrl = rawVideoUrl && rawVideoUrl.startsWith('https://') ? rawVideoUrl : undefined;
  const stockField = doc.fields?.stock;
  const stock = stockField !== undefined ? readNum(stockField) : null;
  const category = doc.fields?.category?.stringValue?.trim() || 'Store';
  const id = doc.name?.split('/').pop() || canonicalSlug;
  return {
    id,
    title,
    description,
    images,
    image: images[0],
    videoUrl,
    canonicalSlug,
    priceLkr,
    priceRetail,
    discount,
    stock,
    category,
  };
}

async function fetchPublishedProducts(): Promise<ProductSeoRecord[]> {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(FIREBASE_PROJECT_ID)}/databases/(default)/documents/products?pageSize=200`;
  const res = await fetch(url, {
    signal: AbortSignal.timeout(4000),
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Firestore products fetch failed (HTTP ${res.status})`);
  }

  const data = (await res.json()) as { documents?: FirestoreProductDoc[] };
  return (data.documents || [])
    .map(mapProductDoc)
    .filter((p): p is ProductSeoRecord => Boolean(p));
}

function renderShopCatalogResponse(
  products: ProductSeoRecord[],
  categoryFilter: string,
  isAnyBot: boolean,
  startedAt: number
): Response {
  const cleanCategory = categoryFilter.trim();
  const filtered = cleanCategory
    ? products.filter(
        (p) => p.category.toLocaleLowerCase() === cleanCategory.toLocaleLowerCase()
      )
    : products;
  const categories = Array.from(new Set(products.map((p) => p.category).filter(Boolean))).sort();

  const targetUrl = cleanCategory
    ? `${SITE_URL}/shop?category=${encodeURIComponent(cleanCategory)}`
    : `${SITE_URL}/shop`;
  const pageTitle = cleanCategory
    ? `${cleanCategory} Collection — WR Smile & Supplies Sri Lanka`
    : 'Shop Catalog — WR Smile & Supplies Sri Lanka';
  const pageDescription = cleanCategory
    ? `Shop ${filtered.length} ${cleanCategory} products at WR Smile & Supplies with island-wide Sri Lanka delivery.`
    : `Browse ${products.length} products at WR Smile & Supplies Sri Lanka across power tools, tech gadgets, kitchenware, home living & baby essentials.`;

  const itemListJsonLd = safeJsonLd({
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: pageTitle,
    description: pageDescription,
    url: targetUrl,
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: filtered.length,
      itemListElement: filtered.slice(0, 50).map((item, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        url: `${SITE_URL}/product/${encodeURIComponent(item.canonicalSlug)}`,
        name: item.title,
      })),
    },
  });

  const redirectMeta = !isAnyBot
    ? `\n  <meta http-equiv="refresh" content="0;url=${escapeHtml(targetUrl)}" />`
    : '';

  const productCardsHtml = filtered
    .map((item) => {
      const productUrl = `${SITE_URL}/product/${encodeURIComponent(item.canonicalSlug)}`;
      const inStock = item.stock === null || item.stock > 0;
      return `      <article>
        <h2><a href="${escapeHtml(productUrl)}">${escapeHtml(item.title)}</a></h2>
        <p>${escapeHtml(item.category)} · LKR ${item.priceLkr.toLocaleString()} · ${inStock ? 'In Stock' : 'Out of Stock'}</p>
        <p>${escapeHtml(truncateMeta(item.description, 200))}</p>
      </article>`;
    })
    .join('\n');

  const categoryLinksHtml = categories
    .map(
      (cat) =>
        `<a href="${SITE_URL}/shop?category=${encodeURIComponent(cat)}">${escapeHtml(cat)}</a>`
    )
    .join(' · ');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(pageTitle)}</title>
  <meta name="description" content="${escapeHtml(truncateMeta(pageDescription))}" />
  <meta name="robots" content="index, follow" />
  <link rel="canonical" href="${escapeHtml(targetUrl)}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="WR Smile &amp; Supplies" />
  <meta property="og:title" content="${escapeHtml(pageTitle)}" />
  <meta property="og:description" content="${escapeHtml(pageDescription)}" />
  <meta property="og:image" content="${escapeHtml(filtered[0]?.image || DEFAULT_IMAGE)}" />
  <meta property="og:url" content="${escapeHtml(targetUrl)}" />
  <script type="application/ld+json">${itemListJsonLd}</script>${redirectMeta}
</head>
<body>
  <main>
    <header>
      <p><a href="${SITE_URL}/">Home</a> · <a href="${SITE_URL}/shop">All Products</a></p>
      <h1>${escapeHtml(cleanCategory ? `${cleanCategory} — WR Smile & Supplies` : 'WR Smile & Supplies — Full Product Catalog')}</h1>
      <p>${escapeHtml(pageDescription)}</p>
      <nav aria-label="Categories">${categoryLinksHtml}</nav>
    </header>
    <section>
${productCardsHtml}
    </section>
  </main>
</body>
</html>`;

  metric('share.og_rendered', 1, { outcome: 'shop' });
  metric('share.og.duration_ms', performance.now() - startedAt, { outcome: 'shop' });

  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=1800',
      Vary: 'User-Agent',
    },
  });
}

export async function GET(request: Request): Promise<Response> {
  const startedAt = performance.now();
  const reqUrl = new URL(request.url);
  const userAgent = request.headers.get('user-agent') || '';
  const isSearchCrawler = SEARCH_CRAWLER_RE.test(userAgent);
  const isAnyBot = ANY_BOT_RE.test(userAgent);
  const pageParam = reqUrl.searchParams.get('page')?.trim() || '';
  const categoryParam = reqUrl.searchParams.get('category')?.trim() || '';
  const rawSlug = reqUrl.searchParams.get('slug')?.trim() || '';

  if (pageParam === 'shop' && !rawSlug) {
    let products: ProductSeoRecord[] = [];
    try {
      products = await fetchPublishedProducts();
    } catch (error) {
      console.warn('Shop SEO fetch failed:', error instanceof Error ? error.message : String(error));
    }
    return renderShopCatalogResponse(products, categoryParam, isAnyBot, startedAt);
  }

  const canonicalSlug = rawSlug ? getCanonicalSlug(rawSlug) : '';
  let product: ProductSeoRecord | null = null;
  let fetchFailed = false;
  let outcome: 'product' | 'fallback' | 'not_found' = 'fallback';

  if (rawSlug) {
    try {
      const products = await fetchPublishedProducts();
      product =
        products.find((p) => p.canonicalSlug === canonicalSlug) ||
        null;
      outcome = product ? 'product' : 'not_found';
    } catch (error) {
      fetchFailed = true;
      console.warn('OG share fetch failed:', error instanceof Error ? error.message : String(error));
    }
  }

  const resolvedSlug = product?.canonicalSlug || canonicalSlug;
  const targetUrl = resolvedSlug
    ? `${SITE_URL}/product/${encodeURIComponent(resolvedSlug)}`
    : SITE_URL;

  const isNotFoundForSearch = Boolean(rawSlug && !product && !fetchFailed && isSearchCrawler);
  const statusCode = isNotFoundForSearch ? 404 : 200;

  const ogTitle = product
    ? `${product.title}${product.priceLkr > 0 ? ` — LKR ${product.priceLkr.toLocaleString()}` : ''}${product.discount > 0 ? ` (${product.discount}% OFF)` : ''}`
    : isNotFoundForSearch
      ? 'Product Not Found — WR Smile & Supplies'
      : 'WR Smile & Supplies — Sri Lanka’s Modern Smart Marketplace';

  const fullDescription = product
    ? `${product.description} · Island-wide COD, Lanka QR & Card/PayPal at WR Smile & Supplies.`
    : 'Shop pro-grade power tools, electronics, handbags, fashion, beauty & home essentials with island-wide Sri Lanka delivery.';
  const metaDescription = truncateMeta(fullDescription);
  const ogImage = product?.image || DEFAULT_IMAGE;
  const inStock = product ? product.stock === null || product.stock > 0 : true;

  const priceMeta =
    product && product.priceLkr > 0
      ? `
  <meta property="product:price:amount" content="${product.priceLkr}" />
  <meta property="product:price:currency" content="LKR" />`
      : '';

  const productSchema: Record<string, unknown> | null = product
    ? {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: product.title,
        image: product.images,
        description: product.description,
        sku: product.id,
        category: product.category,
        url: targetUrl,
        brand: {
          '@type': 'Brand',
          name: 'WR Smile & Supplies',
        },
        offers: {
          '@type': 'Offer',
          url: targetUrl,
          priceCurrency: 'LKR',
          price: product.priceLkr,
          priceValidUntil: `${new Date().getFullYear() + 1}-12-31`,
          itemCondition: 'https://schema.org/NewCondition',
          availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
          seller: {
            '@type': 'Organization',
            name: 'WR Smile & Supplies',
          },
          shippingDetails: {
            '@type': 'OfferShippingDetails',
            shippingRate: {
              '@type': 'MonetaryAmount',
              value: 450,
              currency: 'LKR',
            },
            shippingDestination: {
              '@type': 'DefinedRegion',
              addressCountry: 'LK',
            },
            deliveryTime: {
              '@type': 'ShippingDeliveryTime',
              handlingTime: {
                '@type': 'QuantitativeValue',
                minValue: 0,
                maxValue: 0,
                unitCode: 'DAY',
              },
              transitTime: {
                '@type': 'QuantitativeValue',
                minValue: 1,
                maxValue: 4,
                unitCode: 'DAY',
              },
            },
          },
          hasMerchantReturnPolicy: {
            '@type': 'MerchantReturnPolicy',
            applicableCountry: 'LK',
            returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
            merchantReturnDays: 7,
            itemCondition: 'https://schema.org/NewCondition',
            returnMethod: 'https://schema.org/ReturnInStore',
            returnFees: 'https://schema.org/FreeReturn',
          },
        },
      }
    : null;

  if (productSchema && product?.videoUrl) {
    productSchema.subjectOf = {
      '@type': 'VideoObject',
      name: `${product.title} — Product Video`,
      description: metaDescription,
      contentUrl: product.videoUrl,
      thumbnailUrl: ogImage,
    };
  }

  const productJsonLd = productSchema
    ? `
  <script type="application/ld+json">${safeJsonLd(productSchema)}</script>
  <script type="application/ld+json">${safeJsonLd({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_URL },
      { '@type': 'ListItem', position: 2, name: 'Shop', item: `${SITE_URL}/shop` },
      {
        '@type': 'ListItem',
        position: 3,
        name: product!.category,
        item: `${SITE_URL}/shop?category=${encodeURIComponent(product!.category)}`,
      },
      { '@type': 'ListItem', position: 4, name: product!.title, item: targetUrl },
    ],
  })}</script>`
    : '';

  const redirectMeta = !isAnyBot
    ? `\n  <meta http-equiv="refresh" content="0;url=${escapeHtml(targetUrl)}" />`
    : '';

  const robotsContent = isNotFoundForSearch ? 'noindex, nofollow' : 'index, follow';

  const bodyHtml = product
    ? `<main>
    <article>
      <p>${escapeHtml(product.category)} · WR Smile &amp; Supplies Sri Lanka</p>
      <h1>${escapeHtml(product.title)}</h1>
      <img src="${escapeHtml(ogImage)}" alt="${escapeHtml(product.title)}" width="1200" height="1200" />
      <p><strong>Price:</strong> LKR ${product.priceLkr.toLocaleString()}${product.discount > 0 ? ` (${product.discount}% OFF)` : ''}</p>
      <p><strong>Availability:</strong> ${inStock ? (product.stock !== null ? `In Stock (${product.stock} available)` : 'In Stock') : 'Out of Stock'}</p>
      <p>${escapeHtml(product.description)}</p>
      <p>Island-wide delivery across Sri Lanka (Flat rate LKR 450, 1–4 business days) · 7-day returns · Cash on Delivery (COD), LankaQR, Card &amp; PayPal · Kanthale 31306 Dispatch</p>
      <p><a href="${escapeHtml(targetUrl)}">View ${escapeHtml(product.title)}</a> · <a href="${SITE_URL}/shop">Browse Full Catalog</a></p>
    </article>
  </main>`
    : `<main>
    <h1>${escapeHtml(ogTitle)}</h1>
    <p>${escapeHtml(fullDescription)}</p>
    <p><a href="${SITE_URL}/shop">Browse WR Smile &amp; Supplies Shop</a></p>
  </main>`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(ogTitle)}</title>
  <meta name="description" content="${escapeHtml(metaDescription)}" />
  <meta name="robots" content="${robotsContent}" />
  <link rel="canonical" href="${escapeHtml(targetUrl)}" />
  <meta property="og:type" content="${product ? 'product' : 'website'}" />
  <meta property="og:site_name" content="WR Smile &amp; Supplies" />
  <meta property="og:title" content="${escapeHtml(ogTitle)}" />
  <meta property="og:description" content="${escapeHtml(fullDescription)}" />
  <meta property="og:image" content="${escapeHtml(ogImage)}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="1200" />
  <meta property="og:url" content="${escapeHtml(targetUrl)}" />${priceMeta}
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(ogTitle)}" />
  <meta name="twitter:description" content="${escapeHtml(fullDescription)}" />
  <meta name="twitter:image" content="${escapeHtml(ogImage)}" />${productJsonLd}${redirectMeta}
</head>
<body>
  ${bodyHtml}
</body>
</html>`;

  metric('share.og_rendered', 1, { outcome });
  metric('share.og.duration_ms', performance.now() - startedAt, { outcome });

  return new Response(html, {
    status: statusCode,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': isNotFoundForSearch
        ? 'public, max-age=0, s-maxage=60'
        : 'public, max-age=0, s-maxage=600, stale-while-revalidate=3600',
      Vary: 'User-Agent',
    },
  });
}

export async function HEAD(request: Request): Promise<Response> {
  const res = await GET(request);
  return new Response(null, {
    status: res.status,
    headers: res.headers,
  });
}
