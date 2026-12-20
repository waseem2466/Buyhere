import { describe, expect, it } from 'vitest';
import { findChangedCartPrices, updateCartPrices } from '../utils/pricing';
import type { CartItem, Product } from '../types';
const item = { id: 'p', price_retail: 1500, qty: 1, selectedSize: 'M', discount: 10 } as CartItem;
const product = { id: 'p', title: 'Sample', slug: 'sample', description: '', stock: 5, category: 'Fashion', images: [], featured: false, createdAt: '2026-01-01', price_retail: 1000, sizePrices: { M: 1500 }, discount: 10 } as Product;
describe('checkout price changes', () => {
  it('accepts the current selected-size price and discount', () => expect(findChangedCartPrices([item], [product])).toEqual([]));
  it('flags a changed size price', () => expect(findChangedCartPrices([item], [{ ...product, sizePrices: { M: 1700 } }])).toEqual([item]));
  it('flags a changed discount', () => expect(findChangedCartPrices([item], [{ ...product, discount: 0 }])).toEqual([item]));
  it('updates prices without changing quantity or selection', () => {
    const [updated] = updateCartPrices([item], [{ ...product, sizePrices: { M: 1800 }, discount: 0 }]);
    expect(updated).toMatchObject({ price_retail: 1800, discount: 0, qty: 1, selectedSize: 'M' });
  });

});
