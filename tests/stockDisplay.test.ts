import { describe, expect, it } from 'vitest';
import { buildProductInquiryWhatsAppUrl, getProductStockSummary } from '../utils/stockDisplay';
import type { Product } from '../types';

const baseProduct: Product = {
  id: 'p1',
  title: 'Cordless Hammer Drill',
  slug: 'cordless-hammer-drill',
  description: '20V brushless drill',
  price_retail: 18500,
  stock: 12,
  category: 'Power Tools',
  images: ['https://example.com/drill.jpg'],
  featured: true,
  createdAt: '2026-12-01T00:00:00.000Z',
};

describe('product stock summary and WhatsApp inquiry helpers', () => {
  it('accurately differentiates out-of-stock, sold-out size, low stock, and healthy stock', () => {
    expect(getProductStockSummary({ ...baseProduct, stock: 0 })).toMatchObject({
      available: false,
      tone: 'out',
      badgeText: 'Out of Stock',
      remainingQty: 0,
    });

    expect(
      getProductStockSummary({
        ...baseProduct,
        stock: 8,
        sizes: ['S', 'M'],
        outOfStockSizes: ['M'],
      }, 'M')
    ).toMatchObject({
      available: false,
      isSizeOut: true,
      tone: 'out',
      badgeText: 'Size M Sold Out',
      remainingQty: 0,
    });

    expect(getProductStockSummary({ ...baseProduct, stock: 3 })).toMatchObject({
      available: true,
      tone: 'low',
      badgeText: 'Only 3 left',
      remainingQty: 3,
    });

    expect(getProductStockSummary({ ...baseProduct, stock: 30 })).toMatchObject({
      available: true,
      tone: 'ok',
      badgeText: 'In Stock (30)',
      remainingQty: 30,
    });
  });

  it('builds pre-filled WhatsApp restock and product inquiry links', () => {
    const restockUrl = buildProductInquiryWhatsAppUrl('+94 71 933 6848', baseProduct, {
      mode: 'restock',
      selectedSize: '20V',
    });
    expect(restockUrl).toContain('https://wa.me/94719336848?text=');
    expect(decodeURIComponent(restockUrl)).toContain('notify me when "Cordless Hammer Drill" (Size: 20V) is back in stock');
  });
});
