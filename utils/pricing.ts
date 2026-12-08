import { CartItem, Coupon } from '../types';

export function getDiscountedUnitPrice(priceRetail: number, discountPercent?: number): number {
  const safePrice = Number.isFinite(priceRetail) ? Math.max(0, priceRetail) : 0;
  const safeDiscount =
    typeof discountPercent === 'number' && Number.isFinite(discountPercent)
      ? Math.min(100, Math.max(0, discountPercent))
      : 0;
  return safeDiscount > 0 ? safePrice * (1 - safeDiscount / 100) : safePrice;
}

export function calculateCartTotal(items: Array<Pick<CartItem, 'price_retail' | 'discount' | 'qty'>>): number {
  return items.reduce((sum, item) => {
    const qty = Number.isFinite(item.qty) ? Math.max(0, item.qty) : 0;
    return sum + getDiscountedUnitPrice(item.price_retail, item.discount) * qty;
  }, 0);
}

export function calculateCouponDiscount(cartTotal: number, coupon: Coupon | null | undefined): number {
  if (!coupon || !coupon.isActive || cartTotal <= 0) return 0;
  if (coupon.minSpend && cartTotal < coupon.minSpend) return 0;
  if (coupon.type === 'percent') {
    const pct = Math.min(100, Math.max(0, coupon.value));
    return Math.round((cartTotal * pct) / 100);
  }
  return Math.min(Math.round(cartTotal), Math.max(0, Math.round(coupon.value)));
}

export function calculateFinalTotalLkr(cartTotal: number, discountAmount: number): number {
  return Math.max(0, Math.round(cartTotal - Math.max(0, discountAmount)));
}

export function convertLkrToUsd(totalLkr: number, lkrPerUsd: number): string {
  const safeRate = Number.isFinite(lkrPerUsd) && lkrPerUsd > 0 ? lkrPerUsd : 300;
  return Math.max(0.01, totalLkr / safeRate).toFixed(2);
}

