import { describe, expect, it } from 'vitest';
import { ROUTE_SEO, buildProductJsonLd } from '../utils/seo';

describe('SEO helpers and route configuration', () => {
  it('marks public routes indexable and private routes noindex', () => {
    expect(ROUTE_SEO['/'].robots).toBe('index, follow');
    expect(ROUTE_SEO['/shop'].canonicalPath).toBe('/shop');
    expect(ROUTE_SEO['/admin'].robots).toBe('noindex, nofollow');
    expect(ROUTE_SEO['/checkout'].robots).toBe('noindex, nofollow');
    expect(ROUTE_SEO['/login'].robots).toBe('noindex, nofollow');
    expect(ROUTE_SEO['/profile'].robots).toBe('noindex, nofollow');
  });

  it('builds Product JSON-LD with Merchant shipping/returns policies and optional VideoObject', () => {
    const ld = buildProductJsonLd(
      {
        id: 'prod_1',
        title: 'XCORT 20V Drill',
        slug: 'xcort-20v-drill',
        description: 'Heavy-duty brushless cordless drill kit.',
        price_retail: 18500,
        discount: 10,
        stock: 12,
        category: 'Power Tools',
        featured: true,
        images: ['https://res.cloudinary.com/wrsmile/image/upload/v1/drill.jpg'],
        videoUrl: 'https://res.cloudinary.com/wrsmile/video/upload/v1/drill.mp4',
        createdAt: '2026-12-01T00:00:00.000Z',
      },
      'https://smileandsupplies.vercel.app/product/xcort-20v-drill'
    ) as Record<string, any>;

    expect(ld.offers.price).toBe(16650);
    expect(ld.offers.priceCurrency).toBe('LKR');
    expect(ld.offers.shippingDetails.shippingRate.value).toBe(450);
    expect(ld.offers.shippingDetails.shippingRate.currency).toBe('LKR');
    expect(ld.offers.shippingDetails.shippingDestination.addressCountry).toBe('LK');
    expect(ld.offers.hasMerchantReturnPolicy.merchantReturnDays).toBe(7);
    expect(ld.offers.hasMerchantReturnPolicy.returnFees).toBe('https://schema.org/FreeReturn');
    expect(ld.subjectOf['@type']).toBe('VideoObject');
    expect(ld.subjectOf.contentUrl).toBe('https://res.cloudinary.com/wrsmile/video/upload/v1/drill.mp4');
  });
});
