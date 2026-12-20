import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  assertSafeExternalUrl,
  checkRateLimit,
  clearRateLimitsForTesting,
  isBlockedIpAddress,
  validateUrlSyntax,
} from '../api/importer/_security';
import { detectBlockedResponse, extractProductFromHtml, POST as importerReadPost } from '../api/importer/read';
import { POST as importerUploadPost } from '../api/importer/upload-image';
import {
  calculateImportedPricing,
  computeDiscountPercentFromSalePrice,
  convertSupplierCurrencyToLkr,
  detectSuspiciousImageUrl,
  findDuplicateProduct,
  mapToStoreCategory,
} from '../utils/importer';
import { DEFAULT_CATEGORIES } from '../constants';
import { Product } from '../types';

describe('Universal Product Importer security & SSRF protection', () => {
  afterEach(() => {
    clearRateLimitsForTesting();
    vi.unstubAllGlobals();
  });

  it('blocks localhost, private IPs, metadata endpoints, embedded credentials, and non-HTTP protocols', async () => {
    const blockedUrls = [
      'http://localhost:3000/admin',
      'http://127.0.0.1/secret',
      'http://169.254.169.254/latest/meta-data/',
      'http://10.0.0.5/internal',
      'http://172.16.4.2/db',
      'http://192.168.1.10/router',
      'http://[::1]/admin',
      'file:///etc/passwd',
      'ftp://example.com/file',
      'https://user:pass@example.com/product',
      'https://example.com:6379/redis',
    ];

    for (const u of blockedUrls) {
      expect(() => validateUrlSyntax(u)).toThrow();
    }

    expect(isBlockedIpAddress('127.0.0.1')).toBe(true);
    expect(isBlockedIpAddress('::ffff:127.0.0.1')).toBe(true);
    expect(isBlockedIpAddress('169.254.169.254')).toBe(true);
    expect(isBlockedIpAddress('8.8.8.8')).toBe(false);

    // DNS rebinding guard: domain resolves to private LAN IP
    await expect(
      assertSafeExternalUrl('https://rebind.attacker.example/item', async () => [
        { address: '192.168.0.42' },
      ])
    ).rejects.toThrow(/restricted network address/i);

    await expect(
      assertSafeExternalUrl('https://shop.example.com/product/lamp', async () => [
        { address: '93.184.216.34' },
      ])
    ).resolves.toBeInstanceOf(URL);
  });

  it('enforces admin authentication and per-user rate limits on importer endpoints', async () => {
    const unauthRead = await importerReadPost(
      new Request('https://smileandsupplies.vercel.app/api/importer/read', {
        method: 'POST',
        body: JSON.stringify({ url: 'https://example.com/p/1' }),
      })
    );
    expect(unauthRead.status).toBe(401);

    const unauthUpload = await importerUploadPost(
      new Request('https://smileandsupplies.vercel.app/api/importer/upload-image', {
        method: 'POST',
        body: JSON.stringify({ imageUrl: 'https://example.com/img.jpg' }),
      })
    );
    expect(unauthUpload.status).toBe(401);

    expect(checkRateLimit('admin-1', 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit('admin-1', 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit('admin-1', 2, 60_000).allowed).toBe(false);
  });
});

describe('Universal Product Importer extraction cascade & helpers', () => {
  it('suggests existing store categories without matching partial words', () => {
    const categories = DEFAULT_CATEGORIES.map(category => category.name);
    expect(mapToStoreCategory('', categories, 'Leather wallet')).toBe('Wallets');
    expect(mapToStoreCategory('', categories, 'Cordless drill')).toBe('Power Tools');
    expect(mapToStoreCategory('', categories, 'Baby stroller')).toBe('Baby Items');
    expect(mapToStoreCategory('', categories, 'Kitchen pan')).toBe('Kitchen');
    expect(mapToStoreCategory('', categories, 'Wireless headphones')).toBe('Tech & Gadgets');
  });
  it('keeps imported description paragraphs and list items as safe text', () => {
    const result = extractProductFromHtml(`
      <h1>Sample product</h1>
      <div class="full-description"><p>Made for everyday use with a comfortable fit.</p>
      <ul><li>Lightweight material</li><li>Easy to clean</li></ul>
      <script>unwanted content</script></div>
    `, 'https://example.com/product');
    expect(result.description).toContain('comfortable fit.\n\n');
    expect(result.description).toContain('• Lightweight material\n• Easy to clean');
    expect(result.description).not.toContain('unwanted content');
    expect(result.description).not.toContain('<');
  });
  it('extracts full structured product data from JSON-LD and excludes watermark/logo images by default', () => {
    const html = `
      <!doctype html>
      <html>
        <head>
          <script type="application/ld+json">
            {
              "@context": "https://schema.org",
              "@type": "Product",
              "name": "Nordic Espresso Maker Pro",
              "description": "20-bar stainless espresso machine with milk frother.",
              "sku": "WR-ESP-200",
              "brand": { "@type": "Brand", "name": "NordicBrew" },
              "category": "Home & Garden",
              "image": [
                "https://cdn.example.com/images/espresso-main.jpg",
                "https://cdn.example.com/images/espresso-side.jpg",
                "https://cdn.example.com/assets/store-logo.png"
              ],
              "color": "Matte Black, Brushed Steel",
              "size": ["Compact", "Pro"],
              "aggregateRating": { "@type": "AggregateRating", "ratingValue": 4.8, "reviewCount": 64 },
              "additionalProperty": [
                { "@type": "PropertyValue", "name": "Pressure", "value": "20 Bar" },
                { "@type": "PropertyValue", "name": "Power", "value": "1350W" }
              ],
              "offers": {
                "@type": "AggregateOffer",
                "priceCurrency": "LKR",
                "lowPrice": "24500",
                "highPrice": "29500",
                "availability": "https://schema.org/InStock"
              }
            }
          </script>
        </head>
        <body><h1>Nordic Espresso Maker Pro</h1></body>
      </html>
    `;

    const extracted = extractProductFromHtml(html, 'https://supplier.example.lk/products/espresso');
    expect(extracted.extractionMethod).toBe('json-ld');
    expect(extracted.title).toBe('Nordic Espresso Maker Pro');
    expect(extracted.sku).toBe('WR-ESP-200');
    expect(extracted.brand).toBe('NordicBrew');
    expect(extracted.originalPrice).toBe(29500);
    expect(extracted.discountPrice).toBe(24500);
    expect(extracted.currency).toBe('LKR');
    expect(extracted.stock).toBeNull();
    expect(extracted.stockText).toBe('In Stock');
    expect(extracted.rating).toBe(4.8);
    expect(extracted.reviewCount).toBe(64);
    expect(extracted.colors).toEqual(['Matte Black', 'Brushed Steel']);
    expect(extracted.sizes).toEqual(['Compact', 'Pro']);
    expect(extracted.specs).toEqual([
      { label: 'Pressure', value: '20 Bar' },
      { label: 'Power', value: '1350W' },
    ]);
    // Auto-excluded logo image from default clean images
    expect(extracted.images).toEqual([
      'https://cdn.example.com/images/espresso-main.jpg',
      'https://cdn.example.com/images/espresso-side.jpg',
    ]);
    expect(detectSuspiciousImageUrl('https://cdn.example.com/assets/shutterstock-watermark.jpg')).toBeTruthy();
  });

  it('falls back cleanly through Open Graph and standard HTML selectors + tables', () => {
    const html = `
      <!doctype html>
      <html>
        <head>
          <meta property="og:title" content="Luxury Ceramic Knife Set" />
          <meta property="og:description" content="6-piece titanium-coated kitchen knives." />
          <meta property="og:image" content="/media/knives-hero.webp" />
          <meta property="product:price:amount" content="45.00" />
          <meta property="product:price:currency" content="USD" />
        </head>
        <body>
          <nav aria-label="breadcrumb"><a href="/">Home</a><a href="/kitchen">Kitchen</a></nav>
          <span class="sku">SKU: KNF-600</span>
          <table class="specs">
            <tr><th>Blade</th><td>Zirconia Ceramic</td></tr>
            <tr><th>Pieces</th><td>6 Pieces</td></tr>
          </table>
          <select name="attribute_color">
            <option value="">Choose color</option>
            <option value="obsidian">Obsidian</option>
            <option value="pearl">Pearl</option>
          </select>
        </body>
      </html>
    `;

    const extracted = extractProductFromHtml(html, 'https://globalshop.example.com/item/knives');
    expect(extracted.extractionMethod).toBe('open-graph');
    expect(extracted.title).toBe('Luxury Ceramic Knife Set');
    expect(extracted.originalPrice).toBe(45);
    expect(extracted.currency).toBe('USD');
    expect(extracted.sku).toBe('KNF-600');
    expect(extracted.category).toBe('Kitchen');
    expect(extracted.images[0]).toBe('https://globalshop.example.com/media/knives-hero.webp');
    expect(extracted.colors).toEqual(['Obsidian', 'Pearl']);
    expect(extracted.specs).toEqual([
      { label: 'Blade', value: 'Zirconia Ceramic' },
      { label: 'Pieces', value: '6 Pieces' },
    ]);
  });

  it('detects Cloudflare / CAPTCHA / 403 security blocks cleanly instead of bypassing them', () => {
    expect(detectBlockedResponse(403, { 'cf-mitigated': 'challenge' }, 'cf-turnstile')).toMatch(/Cloudflare/i);
    expect(detectBlockedResponse(200, {}, '<div class="g-recaptcha">Verify you are human</div>')).toMatch(/CAPTCHA/i);
    expect(detectBlockedResponse(429, { 'retry-after': '45' }, 'Too Many Requests')).toMatch(/rate-limited.*45s/i);
  });

  it('supports browser-pasted HTML fallback in POST /api/importer/read for rate-limited hosts', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          users: [{ localId: 'admin_uid', email: 'admin@wrsmile.com', emailVerified: true }],
        }),
      })
    );

    const res = await importerReadPost(
      new Request('https://smileandsupplies.vercel.app/api/importer/read', {
        method: 'POST',
        headers: { Authorization: 'Bearer fake-valid-token' },
        body: JSON.stringify({
          url: 'https://ratelimited-shop.example/product/mixer',
          html: '<html><head><meta property="og:title" content="Heavy Duty Mixer"/><meta property="product:price:amount" content="8900"/><meta property="product:price:currency" content="LKR"/></head><body></body></html>',
        }),
      })
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { product: { title: string; originalPrice: number } };
    expect(body.product.title).toBe('Heavy Duty Mixer');
    expect(body.product.originalPrice).toBe(8900);
  });

  it('calculates fixed/percent profit margins, currency conversions, and duplicate products', () => {
    const fixedCalc = calculateImportedPricing({
      supplierPrice: 2500,
      profitMode: 'fixed',
      fixedProfit: 500,
      percentMargin: 0,
      manualSellingPrice: 0,
      discountPercent: 0,
    });
    expect(fixedCalc.sellingPrice).toBe(3000);
    expect(fixedCalc.netProfitLkr).toBe(500);

    const pctCalc = calculateImportedPricing({
      supplierPrice: 2000,
      profitMode: 'percent',
      fixedProfit: 0,
      percentMargin: 25,
      manualSellingPrice: 0,
      discountPercent: computeDiscountPercentFromSalePrice(2500, 2250),
    });
    expect(pctCalc.sellingPrice).toBe(2500);
    expect(pctCalc.discountPercent).toBe(10);
    expect(pctCalc.customerPayPrice).toBe(2250);

    expect(convertSupplierCurrencyToLkr(10, 'USD', 310)).toBe(3100);

    const existing: Product[] = [
      {
        id: 'p1',
        title: 'National 4 Burner Gas Cooker',
        slug: 'national-4-burner-gas-cooker',
        description: 'Glass top cooker',
        price_retail: 18500,
        stock: 5,
        category: 'Home & Garden',
        images: ['https://example.com/a.jpg'],
        featured: false,
        createdAt: '2026-12-01T00:00:00Z',
        sku: 'NAT-4B',
        sourceUrl: 'https://supplier.lk/p/cooker?ref=home',
      },
    ];

    expect(
      findDuplicateProduct({ sourceUrl: 'https://supplier.lk/p/cooker?utm_source=fb' }, existing)
    ).toMatchObject({ isDuplicate: true, matchType: 'sourceUrl' });

    expect(findDuplicateProduct({ sku: 'nat-4b' }, existing)).toMatchObject({
      isDuplicate: true,
      matchType: 'sku',
    });

    expect(
      findDuplicateProduct({ title: 'National 4 Burner Gas Cooker' }, existing)
    ).toMatchObject({ isDuplicate: true, matchType: 'slug' });
  });

  it('extracts product video URLs from JSON-LD, Open Graph, video tags, and YouTube embeds', () => {
    const fromOg = extractProductFromHtml(
      `<html><head>
        <meta property="og:title" content="Cordless Blender" />
        <meta property="og:video:secure_url" content="https://cdn.example.com/media/blender.mp4" />
      </head><body></body></html>`,
      'https://example.com/product'
    );
    expect(fromOg.videoUrl).toBe('https://cdn.example.com/media/blender.mp4');

    const fromYoutube = extractProductFromHtml(
      `<html><body>
        <h1>Smart Drone</h1>
        <iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ"></iframe>
      </body></html>`,
      'https://example.com/drone'
    );
    expect(fromYoutube.videoUrl).toBe('https://www.youtube.com/embed/dQw4w9WgXcQ');
  });
});
