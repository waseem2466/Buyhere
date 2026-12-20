import type { Coupon, Product } from '../../types.js';
import { calculateCouponDiscount, calculateFinalTotalLkr, getDiscountedUnitPrice, getVariantBasePrice } from '../../utils/pricing.js';

export interface RequestedItem {
  productId: string;
  quantity: number;
  size?: string;
  color?: string;
  material?: string;
}

// Products and coupons must be loaded by the server from a trusted catalogue.
export function priceVerifiedCart(items: RequestedItem[], products: Product[], coupon?: Coupon | null): number {
  if (!Array.isArray(items) || items.length === 0 || items.length > 100) throw new Error('Invalid cart.');
  const quantities = new Map<string, number>();
  let subtotal = 0;
  for (const item of items) {
    if (!item || typeof item.productId !== 'string' || !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 100) throw new Error('Invalid cart item.');
    const product = products.find(p => p.id === item.productId);
    if (!product || product.status === 'draft' || !Number.isFinite(product.price_retail) || product.price_retail < 0 || !Number.isInteger(product.stock) || product.stock < 0) throw new Error('Product unavailable.');
    const sizes = (product.sizes || []).filter(s => s.trim());
    if ((sizes.length && (!item.size || !sizes.includes(item.size) || product.outOfStockSizes?.includes(item.size))) || (!sizes.length && item.size)) throw new Error('Invalid product size.');
    const colors = (product.colors || []).filter(c => c.trim());
    if (item.color && (!colors.length || !colors.includes(item.color))) throw new Error('Invalid product color.');
    const materials = (product.materials || []).filter(m => m.trim());
    if (item.material && (!materials.length || !materials.includes(item.material))) throw new Error('Invalid product material.');
    const quantity = (quantities.get(product.id) || 0) + item.quantity;
    if (quantity > product.stock) throw new Error('Insufficient stock.');
    quantities.set(product.id, quantity);
    subtotal += getDiscountedUnitPrice(getVariantBasePrice(product, item.size), product.discount) * item.quantity;
  }
  const total = calculateFinalTotalLkr(subtotal, calculateCouponDiscount(subtotal, coupon));
  if (total <= 0) throw new Error('Invalid order total.');
  return total;
}
