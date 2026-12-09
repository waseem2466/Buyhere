import { metric } from '@vercel/functions';

const SITE_URL = 'https://smileandsupplies.vercel.app';
const DEFAULT_IMAGE =
  'https://res.cloudinary.com/wrsmile/image/upload/f_auto,q_auto,w_1200/v1775821064/WR_s_1_1_vvwqdl.png';
const FIREBASE_PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID?.trim() ||
  process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
  'wr-web-fec66';

const LEGACY_SLUG_ALIASES: Record<string, string> = {
  'eco-wooden-blocks-playset': 'our-national-4-burner-gas-cooker',
};

interface FirestoreProductDoc {
  fields?: {
    title?: { stringValue?: string };
    slug?: { stringValue?: string };
    description?: { stringValue?: string };
    category?: { stringValue?: string };
    status?: { stringValue?: string };
    price_retail?: { integerValue?: string; doubleValue?: number };
    discount?: { integerValue?: string; doubleValue?: number };
    images?: { arrayValue?: { values?: Array<{ stringValue?: string }> } };
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getCanonicalSlug(slug: string): string {
  const trimmed = slug.trim();
  return LEGACY_SLUG_ALIASES[trimmed] || trimmed;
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

async function findProductBySlug(requestedSlug: string): Promise<{
  title: string;
  description: string;
  image: string;
  canonicalSlug: string;
  priceLkr: number;
  discount: number;
  category: string;
} | null> {
  const targetCanonical = getCanonicalSlug(requestedSlug);
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(FIREBASE_PROJECT_ID)}/databases/(default)/documents/products?pageSize=200`;

  const res = await fetch(url, {
    signal: AbortSignal.timeout(4000),
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Firestore products fetch failed (HTTP ${res.status})`);
  }

  const data = (await res.json()) as { documents?: FirestoreProductDoc[] };
  for (const doc of data.documents || []) {
    if (doc.fields?.status?.stringValue === 'draft') continue;
    const rawSlug = doc.fields?.slug?.stringValue?.trim();
    if (!rawSlug) continue;
    const docCanonical = getCanonicalSlug(rawSlug);
    if (rawSlug === requestedSlug || docCanonical === targetCanonical) {
      const title = doc.fields?.title?.stringValue?.trim() || 'WR Smile & Supplies';
      const description =
        doc.fields?.description?.stringValue?.replace(/\s+/g, ' ').trim() ||
        'Shop quality essentials with island-wide Sri Lanka delivery.';
      const priceRetail = readNum(doc.fields?.price_retail);
      const discount = readNum(doc.fields?.discount);
      const priceLkr =
        discount > 0 ? Math.round(priceRetail * (1 - Math.min(100, discount) / 100)) : priceRetail;
      const image = optimizeOgImage(doc.fields?.images?.arrayValue?.values?.[0]?.stringValue);
      const category = doc.fields?.category?.stringValue?.trim() || 'Store';
      return {
        title,
        description,
        image,
        canonicalSlug: docCanonical,
        priceLkr,
        discount,
        category,
      };
    }
  }
  return null;
}

export async function GET(request: Request): Promise<Response> {
  const startedAt = performance.now();
  const reqUrl = new URL(request.url);
  const rawSlug = reqUrl.searchParams.get('slug')?.trim() || '';
  const canonicalSlug = rawSlug ? getCanonicalSlug(rawSlug) : '';
  const targetUrl = canonicalSlug ? `${SITE_URL}/product/${encodeURIComponent(canonicalSlug)}` : SITE_URL;

  let product: Awaited<ReturnType<typeof findProductBySlug>> = null;
  let outcome: 'product' | 'fallback' = 'fallback';

  if (rawSlug) {
    try {
      product = await findProductBySlug(rawSlug);
      if (product) outcome = 'product';
    } catch (error) {
      console.warn('OG share fetch failed:', error instanceof Error ? error.message : String(error));
    }
  }

  const ogTitle = product
    ? `${product.title}${product.priceLkr > 0 ? ` — LKR ${product.priceLkr.toLocaleString()}` : ''}${product.discount > 0 ? ` (${product.discount}% OFF)` : ''}`
    : 'WR Smile & Supplies — Sri Lanka’s Modern Smart Marketplace';
  const ogDescription = product
    ? `${product.description} · Island-wide COD, Lanka QR & Card/PayPal at WR Smile & Supplies.`
    : 'Shop pro-grade power tools, electronics, handbags, fashion, beauty & home essentials with island-wide Sri Lanka delivery.';
  const ogImage = product?.image || DEFAULT_IMAGE;

  const priceMeta =
    product && product.priceLkr > 0
      ? `
  <meta property="product:price:amount" content="${product.priceLkr}" />
  <meta property="product:price:currency" content="LKR" />`
      : '';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(ogTitle)}</title>
  <meta name="description" content="${escapeHtml(ogDescription)}" />
  <link rel="canonical" href="${escapeHtml(targetUrl)}" />
  <meta property="og:type" content="${product ? 'product' : 'website'}" />
  <meta property="og:site_name" content="WR Smile &amp; Supplies" />
  <meta property="og:title" content="${escapeHtml(ogTitle)}" />
  <meta property="og:description" content="${escapeHtml(ogDescription)}" />
  <meta property="og:image" content="${escapeHtml(ogImage)}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="1200" />
  <meta property="og:url" content="${escapeHtml(targetUrl)}" />${priceMeta}
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(ogTitle)}" />
  <meta name="twitter:description" content="${escapeHtml(ogDescription)}" />
  <meta name="twitter:image" content="${escapeHtml(ogImage)}" />
  <meta http-equiv="refresh" content="0;url=${escapeHtml(targetUrl)}" />
</head>
<body>
  <p>Redirecting to <a href="${escapeHtml(targetUrl)}">${escapeHtml(ogTitle)}</a>...</p>
</body>
</html>`;

  metric('share.og_rendered', 1, { outcome });
  metric('share.og.duration_ms', performance.now() - startedAt, { outcome });

  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=0, s-maxage=600, stale-while-revalidate=3600',
    },
  });
}
