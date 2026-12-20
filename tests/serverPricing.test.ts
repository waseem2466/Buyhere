import { describe, expect, it } from 'vitest';
import { priceVerifiedCart } from '../api/paypal/_pricing';
import type { Product } from '../types';

const product: Product = { id: 'p1', title: 'Example', slug: 'example', description: 'Example product', category: 'Example', images: [], featured: false, createdAt: '2026-01-01', price_retail: 1000, discount: 10, stock: 3, sizes: ['S', 'L'], sizePrices: { L: 1500 }, outOfStockSizes: ['S'] };

describe('server cart pricing', () => {
  it('calculates prices using catalogue values and valid variants', () => {
    expect(priceVerifiedCart([{ productId: 'p1', quantity: 2, size: 'L' }], [product])).toBe(2700);
  });
  it('rejects unavailable sizes and total quantity exceeding stock', () => {
    expect(() => priceVerifiedCart([{ productId: 'p1', quantity: 1, size: 'S' }], [product])).toThrow();
    expect(() => priceVerifiedCart([{ productId: 'p1', quantity: 2, size: 'L' }, { productId: 'p1', quantity: 2, size: 'L' }], [product])).toThrow();
  });
});
