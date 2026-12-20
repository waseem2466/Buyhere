import { metric } from '@vercel/functions';
const FIREBASE_PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID?.trim() ||
  process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
  'wr-web-fec66';

const SITE_URL = 'https://smileandsupplies.vercel.app';
const LEGACY_SLUG_ALIASES: Record<string, string> = {
  'eco-wooden-blocks-playset': 'our-national-4-burner-gas-cooker',
};

interface StaticRoute {
  path: string;
  changefreq: 'daily' | 'weekly' | 'monthly';
  priority: string;
}

interface FirestoreDocument {
  name?: string;
  updateTime?: string;
  fields?: {
    title?: { stringValue?: string };
    slug?: { stringValue?: string };
    description?: { stringValue?: string };
    category?: { stringValue?: string };
    createdAt?: { stringValue?: string };
    status?: { stringValue?: string };
    stock?: { integerValue?: string; doubleValue?: number };
    price_retail?: { integerValue?: string; doubleValue?: number };
    discount?: { integerValue?: string; doubleValue?: number };
    images?: { arrayValue?: { values?: Array<{ stringValue?: string }> } };
  };
}

interface FirestoreListResponse {
  documents?: FirestoreDocument[];
  nextPageToken?: string;
}

interface FeedProductEntry {
  id: string;
  title: string;
  description: string;
  category: string;
  slug: string;
  lastmod: string;
  priceRetail: number;
  finalPrice: number;
  discount: number;
  stock: number | null;
  images: string[];
}

const STATIC_ROUTES: StaticRoute[] = [
  { path: '/', changefreq: 'daily', priority: '1.0' },
  { path: '/shop', changefreq: 'daily', priority: '0.9' },
  { path: '/track-order', changefreq: 'weekly', priority: '0.7' },
  { path: '/shipping-returns', changefreq: 'monthly', priority: '0.6' },
  { path: '/contact', changefreq: 'monthly', priority: '0.6' },
];

function escapeXml(value: string): string {
  const unescaped = value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
  return unescaped
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function normalizeMerchantImageUrl(url: string): string {
  if (!url.includes('res.cloudinary.com/') || !url.includes('/image/upload/')) {
    return url;
  }
  const [prefix, rest] = url.split('/image/upload/');
  const withoutTransform = rest.replace(/^[^/]*,[^/]*\//, '');
  const jpgRest = withoutTransform.replace(/\.avif(\?.*)?$/i, '.jpg$1');
  return `${prefix}/image/upload/f_jpg,q_auto:good,w_1200/${jpgRest}`;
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

function toIsoDate(raw?: string): string {
  if (raw) {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
  }
  return new Date().toISOString().slice(0, 10);
}

async function fetchLiveProductEntries(): Promise<FeedProductEntry[]> {
  const entries: FeedProductEntry[] = [];
  const seenSlugs = new Set<string>();
  let pageToken = '';

  for (let page = 0; page < 10; page++) {
    const url = new URL(
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(FIREBASE_PROJECT_ID)}/databases/(default)/documents/products`
    );
    url.searchParams.set('pageSize', '200');
    if (pageToken) {
      url.searchParams.set('pageToken', pageToken);
    }

    const res = await fetch(url.toString(), {
      signal: AbortSignal.timeout(4000),
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`Firestore products fetch failed (HTTP ${res.status})`);
    }

    const data = (await res.json()) as FirestoreListResponse;
    for (const doc of data.documents || []) {
      if (doc.fields?.status?.stringValue === 'draft') continue;
      const title = doc.fields?.title?.stringValue?.trim() || '';
      const rawSlug = doc.fields?.slug?.stringValue?.trim() || (title ? slugifyTitle(title) : '');
      const slug = rawSlug ? LEGACY_SLUG_ALIASES[rawSlug] || rawSlug : '';
      if (!slug || seenSlugs.has(slug)) continue;
      seenSlugs.add(slug);

      const priceRetail = readNum(doc.fields?.price_retail);
      const discount = readNum(doc.fields?.discount);
      const finalPrice =
        discount > 0 ? Math.round(priceRetail * (1 - Math.min(100, discount) / 100)) : priceRetail;
      const images = (doc.fields?.images?.arrayValue?.values || [])
        .map((v) => v.stringValue?.trim())
        .filter((u): u is string => Boolean(u && u.startsWith('https://')))
        .map(normalizeMerchantImageUrl);
      const stockField = doc.fields?.stock;
      const stock = stockField !== undefined ? readNum(stockField) : null;
      const id = doc.name?.split('/').pop() || slug;

      entries.push({
        id,
        title: title || slug,
        description:
          doc.fields?.description?.stringValue?.replace(/\s+/g, ' ').trim() ||
          `${title || 'Product'} from WR Smile & Supplies Sri Lanka.`,
        category: doc.fields?.category?.stringValue?.trim() || 'General',
        slug,
        lastmod: toIsoDate(doc.updateTime || doc.fields?.createdAt?.stringValue),
        priceRetail,
        finalPrice,
        discount,
        stock,
        images,
      });
    }

    if (!data.nextPageToken) break;
    pageToken = data.nextPageToken;
  }

  return entries;
}

function buildMerchantFeedXml(entries: FeedProductEntry[]): string {
  const itemsXml = entries
    .filter((item) => item.priceRetail > 0 && item.images.length > 0)
    .map((item) => {
      const link = `${SITE_URL}/product/${encodeURIComponent(item.slug)}`;
      const availability = item.stock === null || item.stock > 0 ? 'in_stock' : 'out_of_stock';
      const extraImages = item.images
        .slice(1, 10)
        .map((img) => `      <g:additional_image_link>${escapeXml(img)}</g:additional_image_link>`)
        .join('\n');
      const salePriceLine =
        item.discount > 0 && item.finalPrice > 0 && item.finalPrice < item.priceRetail
          ? `\n      <g:sale_price>${item.finalPrice.toFixed(2)} LKR</g:sale_price>`
          : '';

      return `    <item>
      <g:id>${escapeXml(item.id)}</g:id>
      <g:title>${escapeXml(item.title.slice(0, 150))}</g:title>
      <g:description>${escapeXml(item.description.slice(0, 5000))}</g:description>
      <g:link>${escapeXml(link)}</g:link>
      <g:image_link>${escapeXml(item.images[0])}</g:image_link>${extraImages ? `\n${extraImages}` : ''}
      <g:availability>${availability}</g:availability>
      <g:price>${item.priceRetail.toFixed(2)} LKR</g:price>${salePriceLine}
      <g:condition>new</g:condition>
      <g:brand>WR Smile &amp; Supplies</g:brand>
      <g:identifier_exists>false</g:identifier_exists>
      <g:product_type>${escapeXml(item.category)}</g:product_type>
    </item>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>WR Smile &amp; Supplies — Google Shopping Product Feed</title>
    <link>${SITE_URL}/</link>
    <description>Live LKR product catalog from WR Smile &amp; Supplies Sri Lanka.</description>
${itemsXml}
  </channel>
</rss>`;
}

export async function GET(request?: Request): Promise<Response> {
  const startedAt = performance.now();
  const today = new Date().toISOString().slice(0, 10);
  const reqUrl = request ? new URL(request.url) : null;
  const isMerchantFeed = reqUrl?.searchParams.get('format') === 'merchant';

  let productEntries: FeedProductEntry[] = [];
  let outcome: 'success' | 'fallback' = 'success';

  try {
    productEntries = await fetchLiveProductEntries();
  } catch (error) {
    outcome = 'fallback';
    console.warn(
      'Dynamic sitemap Firestore fetch failed, serving static routes:',
      error instanceof Error ? error.message : String(error)
    );
  }

  if (isMerchantFeed) {
    const merchantXml = buildMerchantFeedXml(productEntries);
    metric('merchant_feed.generated', 1, { outcome });
    metric('merchant_feed.duration_ms', performance.now() - startedAt, { outcome });

    return new Response(merchantXml, {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=0, s-maxage=900, stale-while-revalidate=3600',
      },
    });
  }

  const staticXml = STATIC_ROUTES.map(
    (route) => `  <url>
    <loc>${escapeXml(`${SITE_URL}${route.path}`)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${route.changefreq}</changefreq>
    <priority>${route.priority}</priority>
  </url>`
  );

  const productXml = productEntries.map(
    (item) => `  <url>
    <loc>${escapeXml(`${SITE_URL}/product/${encodeURIComponent(item.slug)}`)}</loc>
    <lastmod>${item.lastmod}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`
  );

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...staticXml, ...productXml].join('\n')}
</urlset>`;

  metric('sitemap.generated', 1, { outcome });
  metric('sitemap.duration_ms', performance.now() - startedAt, { outcome });

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
}

export async function HEAD(): Promise<Response> {
  return new Response(null, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
}
