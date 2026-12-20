import { CartItem, Coupon, Product } from '../types';

export function getVariantBasePrice(
  product: Pick<Product, 'price_retail' | 'sizePrices'>,
  selectedSize?: string
): number {
  if (selectedSize && product.sizePrices) {
    const custom = Number(product.sizePrices[selectedSize]);
    if (Number.isFinite(custom) && custom > 0) {
      return Math.round(custom);
    }
  }
  return Number.isFinite(product.price_retail) ? Math.max(0, Math.round(product.price_retail)) : 0;
}

export function getPriceRangeSummary(
  product: Pick<Product, 'price_retail' | 'discount' | 'sizes' | 'sizePrices'>
): { minPrice: number; maxPrice: number; hasRange: boolean } {
  const candidates: number[] = [];
  const validSizes = (product.sizes || []).map((s) => s.trim()).filter(Boolean);
  if (validSizes.length > 0 && product.sizePrices) {
    for (const sz of validSizes) {
      const p = Number(product.sizePrices[sz]);
      if (Number.isFinite(p) && p > 0) {
        candidates.push(Math.round(getDiscountedUnitPrice(p, product.discount)));
      }
    }
  }
  if (candidates.length === 0) {
    const single = Math.round(getDiscountedUnitPrice(product.price_retail, product.discount));
    return { minPrice: single, maxPrice: single, hasRange: false };
  }
  const minPrice = Math.min(...candidates);
  const maxPrice = Math.max(...candidates);
  return { minPrice, maxPrice, hasRange: maxPrice > minPrice };
}

export function getDiscountedUnitPrice(priceRetail: number, discountPercent?: number): number {
  const safePrice = Number.isFinite(priceRetail) ? Math.max(0, priceRetail) : 0;
  const safeDiscount =
    typeof discountPercent === 'number' && Number.isFinite(discountPercent)
      ? Math.min(100, Math.max(0, discountPercent))
      : 0;
  return safeDiscount > 0 ? safePrice * (1 - safeDiscount / 100) : safePrice;
}

/** Identify bag lines whose current discounted unit price differs from the catalog. */
export function findChangedCartPrices(cart: CartItem[], products: Product[]): CartItem[] {
  const byId = new Map(products.map(product => [product.id, product]));
  return cart.filter(item => {
    const product = byId.get(item.id);
    if (!product) return false;
    const current = getDiscountedUnitPrice(getVariantBasePrice(product, item.selectedSize), product.discount);
    const saved = getDiscountedUnitPrice(item.price_retail, item.discount);
    return Math.abs(current - saved) > 0.001;
  });
}

/** Refresh prices for known products while preserving the shopper's variants and quantities. */
export function updateCartPrices(cart: CartItem[], products: Product[]): CartItem[] {
  const byId = new Map(products.map(product => [product.id, product]));
  return cart.map(item => {
    const product = byId.get(item.id);
    return product ? { ...item, price_retail: getVariantBasePrice(product, item.selectedSize), discount: product.discount } : item;
  });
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

export const PAYPAL_FEE_PERCENT = 0.044;
export const PAYPAL_FIXED_FEE_USD = 0.3;

export interface PayPalFeeBreakdown {
  finalLkr: number;
  grossUsd: string;
  feeUsd: string;
  feeLkr: number;
  netUsd: string;
  netLkr: number;
}

export function estimatePayPalBreakdown(
  finalPriceLkr: number,
  lkrPerUsd: number = 300
): PayPalFeeBreakdown {
  const safeRate = Number.isFinite(lkrPerUsd) && lkrPerUsd > 0 ? lkrPerUsd : 300;
  const safeLkr = Number.isFinite(finalPriceLkr) && finalPriceLkr > 0 ? Math.round(finalPriceLkr) : 0;
  if (safeLkr <= 0) {
    return {
      finalLkr: 0,
      grossUsd: '0.00',
      feeUsd: '0.00',
      feeLkr: 0,
      netUsd: '0.00',
      netLkr: 0,
    };
  }

  const grossUsdNum = Math.max(0.01, safeLkr / safeRate);
  const feeUsdNum = grossUsdNum * PAYPAL_FEE_PERCENT + PAYPAL_FIXED_FEE_USD;
  const feeLkr = Math.round(feeUsdNum * safeRate);
  const netUsdNum = Math.max(0, grossUsdNum - feeUsdNum);
  const netLkr = Math.max(0, safeLkr - feeLkr);

  return {
    finalLkr: safeLkr,
    grossUsd: grossUsdNum.toFixed(2),
    feeUsd: feeUsdNum.toFixed(2),
    feeLkr,
    netUsd: netUsdNum.toFixed(2),
    netLkr,
  };
}

export function calculateRetailPriceForTargetNet(
  targetNetLkr: number,
  discountPercent: number = 0,
  lkrPerUsd: number = 300
): number {
  if (!Number.isFinite(targetNetLkr) || targetNetLkr <= 0) return 0;
  const safeRate = Number.isFinite(lkrPerUsd) && lkrPerUsd > 0 ? lkrPerUsd : 300;
  const safeDiscount =
    Number.isFinite(discountPercent) && discountPercent > 0
      ? Math.min(99, Math.max(0, discountPercent))
      : 0;

  const fixedFeeLkr = PAYPAL_FIXED_FEE_USD * safeRate;
  const requiredFinalLkr = (targetNetLkr + fixedFeeLkr) / (1 - PAYPAL_FEE_PERCENT);
  const requiredRetailLkr = requiredFinalLkr / (1 - safeDiscount / 100);
  return Math.ceil(requiredRetailLkr);
}

export function convertLkrToUsd(totalLkr: number, lkrPerUsd: number): string {
  const safeRate = Number.isFinite(lkrPerUsd) && lkrPerUsd > 0 ? lkrPerUsd : 300;
  return Math.max(0.01, totalLkr / safeRate).toFixed(2);
}

