import { describe, expect, it } from 'vitest';
import { CartItem, Product } from '../types';
import {
  clampCartItemsToLiveStock,
  computeProductStockDeductions,
  findInvalidCartOptions,
  getAvailableProductStock,
  getMaxAllowedQtyForLine,
  validateCartStock,
} from '../utils/cartStock';

const makeProduct = (overrides: Partial<Product> = {}): Product => ({
  id: 'prod-1',
  title: 'Luxury Christmas Tree',
  slug: 'luxury-christmas-tree',
  description: 'Premium holiday tree',
  price_retail: 12000,
  stock: 5,
  category: 'Home & Garden',
  images: ['https://example.com/tree.jpg'],
  featured: true,
  createdAt: '2026-12-01T00:00:00Z',
  sizes: ['4ft', '6ft'],
  ...overrides,
});

describe('cartStock helpers', () => {
  it('returns 0 when product stock is 0 or selected size is out of stock', () => {
    const product = makeProduct({ stock: 4, outOfStockSizes: ['6ft'] });
    expect(getAvailableProductStock(product, '4ft')).toBe(4);
    expect(getAvailableProductStock(product, '6ft')).toBe(0);
    expect(getAvailableProductStock(makeProduct({ stock: 0 }), '4ft')).toBe(0);
  });

  it('caps a variant line cleanly when another variant of the same product is already in cart', () => {
    const product = makeProduct({ stock: 5 });
    const cart: CartItem[] = [
      { ...product, qty: 3, selectedSize: '4ft' },
      { ...product, qty: 1, selectedSize: '6ft' },
    ];

    expect(getMaxAllowedQtyForLine(cart, product, '4ft')).toBe(4);
    expect(getMaxAllowedQtyForLine(cart, product, '6ft')).toBe(2);
  });

  it('detects combined multi-variant quantities exceeding live product stock', () => {
    const product = makeProduct({ stock: 3 });
    const cart: CartItem[] = [
      { ...product, qty: 2, selectedSize: '4ft' },
      { ...product, qty: 2, selectedSize: '6ft' },
    ];

    const result = validateCartStock(cart, [product]);
    expect(result.valid).toBe(false);
    expect(result.issues[0]).toMatchObject({
      productId: 'prod-1',
      requestedQty: 4,
      availableStock: 3,
      reason: 'insufficient_stock',
    });
  });

  it('clamps cart lines down to live stock and removes sold-out size variants', () => {
    const liveProduct = makeProduct({ stock: 3, outOfStockSizes: ['6ft'] });
    const cart: CartItem[] = [
      { ...liveProduct, qty: 5, selectedSize: '4ft' },
      { ...liveProduct, qty: 1, selectedSize: '6ft' },
    ];

    const clamped = clampCartItemsToLiveStock(cart, [liveProduct]);
    expect(clamped.adjusted).toBe(true);
    expect(clamped.items).toHaveLength(1);
    expect(clamped.items[0].selectedSize).toBe('4ft');
    expect(clamped.items[0].qty).toBe(3);
  });

  it('computes net product stock deductions across multiple variant order items without going negative', () => {
    const productA = makeProduct({ id: 'a', slug: 'tree', stock: 5 });
    const productB = makeProduct({ id: 'b', slug: 'cooker', stock: 1 });
    const orderItems: CartItem[] = [
      { ...productA, qty: 2, selectedSize: '4ft' },
      { ...productA, qty: 1, selectedSize: '6ft' },
      { ...productB, id: 'stale-id', slug: 'cooker', qty: 4 },
    ];

    const updates = computeProductStockDeductions(orderItems, [productA, productB]);
    expect(updates).toEqual([
      expect.objectContaining({ id: 'a', stock: 2 }),
      expect.objectContaining({ id: 'b', stock: 0 }),
    ]);
  });
  it('flags removed or newly required variant selections', () => {
    const product = makeProduct({ sizes: ['4ft'], colors: ['Green'] });
    const removed = { ...product, qty: 1, selectedSize: '6ft', selectedColor: 'Green' };
    const missing = { ...product, qty: 1, selectedSize: '4ft' };
    const valid = { ...product, qty: 1, selectedSize: '4ft', selectedColor: 'Green' };
    expect(findInvalidCartOptions([removed, missing, valid], [product])).toEqual([removed, missing]);
  });

});
