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
    createdAt?: { stringValue?: string };
    status?: { stringValue?: string };
  };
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

interface FirestoreListResponse {
  documents?: FirestoreDocument[];
  nextPageToken?: string;
}

const STATIC_ROUTES: StaticRoute[] = [
  { path: '/', changefreq: 'daily', priority: '1.0' },
  { path: '/shop', changefreq: 'daily', priority: '0.9' },
  { path: '/track-order', changefreq: 'weekly', priority: '0.7' },
  { path: '/shipping-returns', changefreq: 'monthly', priority: '0.6' },
  { path: '/contact', changefreq: 'monthly', priority: '0.6' },
];

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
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

async function fetchLiveProductEntries(): Promise<Array<{ slug: string; lastmod: string }>> {
  const entries: Array<{ slug: string; lastmod: string }> = [];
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
      const title = doc.fields?.title?.stringValue?.trim();
      const rawSlug = doc.fields?.slug?.stringValue?.trim() || (title ? slugifyTitle(title) : '');
      const slug = rawSlug ? LEGACY_SLUG_ALIASES[rawSlug] || rawSlug : '';
      if (!slug || seenSlugs.has(slug)) continue;
      seenSlugs.add(slug);
      entries.push({
        slug,
        lastmod: toIsoDate(doc.updateTime || doc.fields?.createdAt?.stringValue),
      });
    }

    if (!data.nextPageToken) break;
    pageToken = data.nextPageToken;
  }

  return entries;
}

export async function GET(): Promise<Response> {
  const startedAt = performance.now();
  const today = new Date().toISOString().slice(0, 10);
  let productEntries: Array<{ slug: string; lastmod: string }> = [];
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
