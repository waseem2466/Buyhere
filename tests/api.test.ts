import { createHash } from 'crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST as cloudinarySignPost } from '../api/cloudinary/sign';
import { POST as paypalCreatePost } from '../api/paypal/create-order';
import { POST as paypalCapturePost } from '../api/paypal/capture-order';
import { GET as sitemapGet, HEAD as sitemapHead } from '../api/sitemap';
import { GET as fxRateGet } from '../api/fx/rate';
import { GET as shareOgGet, HEAD as shareOgHead } from '../api/share';
import { clearFxCacheForTesting } from '../api/paypal/_client';

describe('Vercel serverless API handlers', () => {
  afterEach(() => {
    clearFxCacheForTesting();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('returns 503 when Cloudinary env vars are missing and valid SHA1 signature when set', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (url: string) => {
        if (url.includes('identitytoolkit.googleapis.com')) {
          return {
            ok: true,
            json: async () => ({
              users: [{ localId: 'admin_1', email: 'waseemkhan2466@gmail.com', emailVerified: true }],
            }),
          };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      })
    );
    vi.stubEnv('CLOUDINARY_CLOUD_NAME', '');
    vi.stubEnv('CLOUDINARY_API_KEY', '');
    vi.stubEnv('CLOUDINARY_API_SECRET', '');

    const unconfiguredRes = await cloudinarySignPost(
      new Request('https://smileandsupplies.vercel.app/api/cloudinary/sign', {
        method: 'POST',
        headers: { Authorization: 'Bearer admin-token' },
        body: JSON.stringify({ folder: 'products' }),
      })
    );
    expect(unconfiguredRes.status).toBe(503);

    vi.stubEnv('CLOUDINARY_CLOUD_NAME', 'wrsmile');
    vi.stubEnv('CLOUDINARY_API_KEY', 'key_123');
    vi.stubEnv('CLOUDINARY_API_SECRET', 'secret_abc');

    const okRes = await cloudinarySignPost(
      new Request('https://smileandsupplies.vercel.app/api/cloudinary/sign', {
        method: 'POST',
        headers: { Authorization: 'Bearer admin-token' },
        body: JSON.stringify({ folder: 'categories' }),
      })
    );
    expect(okRes.status).toBe(200);
    const data = (await okRes.json()) as {
      cloudName: string;
      apiKey: string;
      timestamp: number;
      signature: string;
      folder: string;
      transformation: string;
    };
    expect(data.folder).toBe('wr-smile-supplies/categories');

    const expectedSig = createHash('sha1')
      .update(
        `folder=${data.folder}&timestamp=${data.timestamp}&transformation=${data.transformation}secret_abc`
      )
      .digest('hex');
    expect(data.signature).toBe(expectedSig);
  });

  it('rejects invalid PayPal create-order totals and malformed capture order IDs', async () => {
    const badCreate = await paypalCreatePost(
      new Request('https://smileandsupplies.vercel.app/api/paypal/create-order', {
        method: 'POST',
        body: JSON.stringify({ totalLkr: 0 }),
      })
    );
    expect(badCreate.status).toBe(400);

    const badCapture = await paypalCapturePost(
      new Request('https://smileandsupplies.vercel.app/api/paypal/capture-order', {
        method: 'POST',
        body: JSON.stringify({ orderID: '../bad-id!' }),
      })
    );
    expect(badCapture.status).toBe(400);
  });

  it('generates XML sitemap with canonical slugs and handles Firestore failure gracefully', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          documents: [
            {
              updateTime: '2026-12-08T05:00:00Z',
              fields: { slug: { stringValue: 'eco-wooden-blocks-playset' } },
            },
            {
              updateTime: '2026-12-08T05:00:00Z',
              fields: { slug: { stringValue: 'smart-watch' } },
            },
            {
              updateTime: '2026-12-08T05:00:00Z',
              fields: { slug: { stringValue: 'smart-watch' } },
            },
          ],
        }),
      })
    );

    const xmlRes = await sitemapGet();
    expect(xmlRes.status).toBe(200);
    expect(xmlRes.headers.get('Content-Type')).toContain('application/xml');
    const headRes = await sitemapHead();
    expect(headRes.status).toBe(200);
    expect(headRes.headers.get('Content-Type')).toContain('application/xml');
    const xml = await xmlRes.text();
    expect(xml).toContain('https://smileandsupplies.vercel.app/product/our-national-4-burner-gas-cooker');
    expect(xml).not.toContain('eco-wooden-blocks-playset');
    expect(xml.match(/smart-watch/g)?.length).toBe(1);

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));
    const fallbackRes = await sitemapGet();
    expect(fallbackRes.status).toBe(200);
    const fallbackXml = await fallbackRes.text();
    expect(fallbackXml).toContain('https://smileandsupplies.vercel.app/shop');
  });

  it('generates Google Merchant Center XML feed with prices, discounts, stock, and identifier_exists=false', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          documents: [
            {
              name: 'projects/wr-web-fec66/databases/(default)/documents/products/prod_watch',
              fields: {
                title: { stringValue: 'Smart Watch <Pro>' },
                slug: { stringValue: 'smart-watch-pro' },
                description: { stringValue: 'AMOLED &amp; fitness tracker' },
                category: { stringValue: 'Tech & Gadgets' },
                price_retail: { integerValue: '10000' },
                discount: { integerValue: '15' },
                stock: { integerValue: '5' },
                images: {
                  arrayValue: {
                    values: [
                      { stringValue: 'https://res.cloudinary.com/wrsmile/image/upload/f_auto,q_auto:good/v1/watch1.avif' },
                      { stringValue: 'https://res.cloudinary.com/wrsmile/image/upload/v1/watch2.jpg' },
                    ],
                  },
                },
              },
            },
            {
              name: 'projects/wr-web-fec66/databases/(default)/documents/products/prod_draft',
              fields: {
                title: { stringValue: 'Draft Hidden' },
                status: { stringValue: 'draft' },
                price_retail: { integerValue: '5000' },
                images: { arrayValue: { values: [{ stringValue: 'https://res.cloudinary.com/wrsmile/image/upload/v1/d.jpg' }] } },
              },
            },
          ],
        }),
      })
    );

    const res = await sitemapGet(
      new Request('https://smileandsupplies.vercel.app/api/sitemap?format=merchant')
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toContain('application/xml');
    const xml = await res.text();
    expect(xml).toContain('xmlns:g="http://base.google.com/ns/1.0"');
    expect(xml).toContain('<g:id>prod_watch</g:id>');
    expect(xml).toContain('<g:price>10000.00 LKR</g:price>');
    expect(xml).toContain('<g:sale_price>8500.00 LKR</g:sale_price>');
    expect(xml).toContain('<g:availability>in_stock</g:availability>');
    expect(xml).toContain('<g:identifier_exists>false</g:identifier_exists>');
    expect(xml).toContain('<g:image_link>https://res.cloudinary.com/wrsmile/image/upload/f_jpg,q_auto:good,w_1200/v1/watch1.jpg</g:image_link>');
    expect(xml).toContain('<g:additional_image_link>https://res.cloudinary.com/wrsmile/image/upload/f_jpg,q_auto:good,w_1200/v1/watch2.jpg</g:additional_image_link>');
    expect(xml).not.toContain('&amp;amp;');
    expect(xml).not.toContain('.avif');
    expect(xml).not.toContain('Draft Hidden');
  });

  it('fetches live USD/LKR FX rate, tries secondary provider on error, and falls back cleanly', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ rates: { LKR: 332.94 } }),
      })
    );
    const liveRes = await fxRateGet();
    expect(liveRes.status).toBe(200);
    const liveJson = (await liveRes.json()) as { rate: number; source: string };
    expect(liveJson.rate).toBe(332.94);
    expect(liveJson.source).toBe('live');

    clearFxCacheForTesting();
    vi.stubEnv('LKR_PER_USD', '334');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('fx down')));
    const fbRes = await fxRateGet();
    const fbJson = (await fbRes.json()) as { rate: number; source: string };
    expect(fbJson.rate).toBe(334);
    expect(fbJson.source).toBe('fallback');
  });

  it('renders product OpenGraph metadata for social preview crawlers', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          documents: [
            {
              fields: {
                title: { stringValue: 'Smart Watch <Pro>' },
                slug: { stringValue: 'smart-watch' },
                description: { stringValue: 'AMOLED display & health sensors' },
                category: { stringValue: 'Electrical' },
                videoUrl: { stringValue: 'https://res.cloudinary.com/wrsmile/video/upload/v1/watch.mp4' },
                price_retail: { integerValue: '8500' },
                discount: { integerValue: '10' },
                images: {
                  arrayValue: {
                    values: [
                      {
                        stringValue:
                          'https://res.cloudinary.com/wrsmile/image/upload/v1/wr-smile-supplies/products/watch.png',
                      },
                    ],
                  },
                },
              },
            },
          ],
        }),
      })
    );

    const res = await shareOgGet(
      new Request('https://smileandsupplies.vercel.app/api/share?slug=smart-watch')
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toContain('text/html');
    const html = await res.text();
    expect(html).toContain('Smart Watch &lt;Pro&gt; — LKR 7,650 (10% OFF)');
    expect(html).toContain('property="og:image" content="https://res.cloudinary.com/wrsmile/image/upload/f_jpg,q_auto:good,w_1200/v1/wr-smile-supplies/products/watch.png"');
    expect(html).toContain('property="product:price:amount" content="7650"');
    expect(html).toContain('application/ld+json');
    expect(html).toContain('"@type":"Product"');

    const botRes = await shareOgGet(
      new Request('https://smileandsupplies.vercel.app/api/share?slug=smart-watch', {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
        },
      })
    );
    expect(botRes.status).toBe(200);
    expect(botRes.headers.get('Vary')).toBe('User-Agent');
    const botHtml = await botRes.text();
    expect(botHtml).toContain('<h1>Smart Watch &lt;Pro&gt;</h1>');
    expect(botHtml).toContain('https://schema.org/InStock');
    expect(botHtml).toContain('OfferShippingDetails');
    expect(botHtml).toContain('MerchantReturnPolicy');
    expect(botHtml).toContain('VideoObject');
    expect(botHtml).not.toContain('http-equiv="refresh"');

    const shopBotRes = await shareOgGet(
      new Request('https://smileandsupplies.vercel.app/api/share?page=shop&category=Electrical', {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
        },
      })
    );
    expect(shopBotRes.status).toBe(200);
    const shopHtml = await shopBotRes.text();
    expect(shopHtml).toContain('"@type":"ItemList"');
    expect(shopHtml).toContain('/product/smart-watch');
    expect(shopHtml).not.toContain('http-equiv="refresh"');

    const botHeadRes = await shareOgHead(
      new Request('https://smileandsupplies.vercel.app/api/share?slug=smart-watch', {
        method: 'HEAD',
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
        },
      })
    );
    expect(botHeadRes.status).toBe(200);

    const missingBotRes = await shareOgGet(
      new Request('https://smileandsupplies.vercel.app/api/share?slug=does-not-exist', {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
        },
      })
    );
    expect(missingBotRes.status).toBe(404);
    expect(await missingBotRes.text()).toContain('noindex, nofollow');
  });
});

