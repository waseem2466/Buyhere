import { describe, expect, it } from 'vitest';
import { Coupon } from '../types';
import {
  calculateCartTotal,
  calculateCouponDiscount,
  calculateFinalTotalLkr,
  calculateRetailPriceForTargetNet,
  convertLkrToUsd,
  estimatePayPalBreakdown,
  getDiscountedUnitPrice,
  getPriceRangeSummary,
  getVariantBasePrice,
} from '../utils/pricing';

describe('pricing and coupon helpers', () => {
  it('computes discounted unit prices and cart totals accurately', () => {
    expect(getDiscountedUnitPrice(26000, 10)).toBe(23400);
    expect(getDiscountedUnitPrice(4000, 0)).toBe(4000);
    expect(getDiscountedUnitPrice(1000, 150)).toBe(0);

    const total = calculateCartTotal([
      { price_retail: 26000, discount: 10, qty: 1 },
      { price_retail: 4000, discount: 0, qty: 2 },
    ]);
    expect(total).toBe(31400);
  });

  it('validates percent/fixed coupons, minSpend, and inactive state', () => {
    const percentCoupon: Coupon = {
      id: 'c1',
      code: 'WELCOME10',
      type: 'percent',
      value: 10,
      minSpend: 5000,
      isActive: true,
      createdAt: '2026-12-08T00:00:00.000Z',
    };

    expect(calculateCouponDiscount(4000, percentCoupon)).toBe(0);
    expect(calculateCouponDiscount(12345, percentCoupon)).toBe(1235);
    expect(calculateCouponDiscount(12345, { ...percentCoupon, isActive: false })).toBe(0);

    const fixedCoupon: Coupon = {
      id: 'c2',
      code: 'FLAT5000',
      type: 'fixed',
      value: 5000,
      isActive: true,
      createdAt: '2026-12-08T00:00:00.000Z',
    };

    expect(calculateCouponDiscount(3200, fixedCoupon)).toBe(3200);
    expect(calculateFinalTotalLkr(3200, 3200)).toBe(0);
  });

  it('rounds LKR totals to integers for Firestore rules and converts to USD safely', () => {
    expect(calculateFinalTotalLkr(12345.4, 1235)).toBe(11110);
    expect(convertLkrToUsd(3500, 300)).toBe('11.67');
    expect(convertLkrToUsd(1, 300)).toBe('0.01');
  });

  it('estimates PayPal fees and calculates gross retail price to hit target net LKR', () => {
    const breakdown = estimatePayPalBreakdown(8500, 300);
    expect(breakdown.grossUsd).toBe('28.33');
    expect(breakdown.feeLkr).toBeGreaterThan(400);
    expect(breakdown.netLkr).toBe(8500 - breakdown.feeLkr);

    const requiredRetail = calculateRetailPriceForTargetNet(8500, 10, 300);
    expect(Number.isInteger(requiredRetail)).toBe(true);
    const discountedCheckout = Math.round(getDiscountedUnitPrice(requiredRetail, 10));
    const afterFees = estimatePayPalBreakdown(discountedCheckout, 300);
    expect(afterFees.netLkr).toBeGreaterThanOrEqual(8500);

    expect(estimatePayPalBreakdown(0, 300).netLkr).toBe(0);
    expect(calculateRetailPriceForTargetNet(0, 10, 300)).toBe(0);
  });

  it('resolves per-size prices and min/max ranges for multi-size items like Christmas trees', () => {
    const tree = {
      price_retail: 8500,
      discount: 10,
      sizes: ['4ft', '5ft', '6ft'],
      sizePrices: { '4ft': 8500, '5ft': 12500, '6ft': 18500 },
    };

    expect(getVariantBasePrice(tree, '4ft')).toBe(8500);
    expect(getVariantBasePrice(tree, '6ft')).toBe(18500);
    expect(getVariantBasePrice(tree, '8ft')).toBe(8500);

    const summary = getPriceRangeSummary(tree);
    expect(summary.hasRange).toBe(true);
    expect(summary.minPrice).toBe(7650);
    expect(summary.maxPrice).toBe(16650);
  });
});

