import type { Product } from '../types';

export interface ProductStockSummary {
  available: boolean;
  isProductOut: boolean;
  isSizeOut: boolean;
  remainingQty: number;
  tone: 'out' | 'low' | 'medium' | 'ok';
  badgeText: string;
  detailText: string;
  urgencyPercent: number;
}

/** Compute consistent, variant-aware customer stock messaging across cards, quick-view, and product details. */
export function getProductStockSummary(product: Product, selectedSize?: string): ProductStockSummary {
  const validSizes = (product.sizes || []).filter((s) => s.trim() !== '');
  const isAllSizesOut = validSizes.length > 0 && validSizes.every((s) => product.outOfStockSizes?.includes(s));
  const isProductOut = product.stock <= 0 || isAllSizesOut;
  const isSizeOut = Boolean(!isProductOut && selectedSize && product.outOfStockSizes?.includes(selectedSize));
  const remainingQty = isProductOut || isSizeOut ? 0 : Math.max(0, Math.floor(product.stock));

  if (isProductOut) {
    return {
      available: false,
      isProductOut: true,
      isSizeOut: false,
      remainingQty: 0,
      tone: 'out',
      badgeText: 'Out of Stock',
      detailText: 'Currently out of stock (0 available)',
      urgencyPercent: 0,
    };
  }

  if (isSizeOut) {
    return {
      available: false,
      isProductOut: false,
      isSizeOut: true,
      remainingQty: 0,
      tone: 'out',
      badgeText: `Size ${selectedSize} Sold Out`,
      detailText: `Selected size (${selectedSize}) is currently out of stock`,
      urgencyPercent: 0,
    };
  }

  if (remainingQty <= 5) {
    return {
      available: true,
      isProductOut: false,
      isSizeOut: false,
      remainingQty,
      tone: 'low',
      badgeText: `Only ${remainingQty} left`,
      detailText: `Hurry! Only ${remainingQty} ${remainingQty === 1 ? 'unit' : 'units'} left in stock`,
      urgencyPercent: Math.max(12, Math.round((remainingQty / 15) * 100)),
    };
  }

  if (remainingQty <= 15) {
    return {
      available: true,
      isProductOut: false,
      isSizeOut: false,
      remainingQty,
      tone: 'medium',
      badgeText: `${remainingQty} left in stock`,
      detailText: `${remainingQty} units available in stock`,
      urgencyPercent: Math.min(100, Math.round((remainingQty / 15) * 100)),
    };
  }

  return {
    available: true,
    isProductOut: false,
    isSizeOut: false,
    remainingQty,
    tone: 'ok',
    badgeText: `In Stock (${remainingQty})`,
    detailText: `${remainingQty} pieces ready to ship`,
    urgencyPercent: 100,
  };
}

/** Build a pre-filled WhatsApp URL for restock alerts or quick pre-purchase product questions. */
export function buildProductInquiryWhatsAppUrl(
  whatsappNumber: string,
  product: Pick<Product, 'title' | 'slug'>,
  options?: { mode?: 'restock' | 'question'; selectedSize?: string; selectedColor?: string }
): string {
  const cleanNumber = whatsappNumber.replace(/[^0-9]/g, '');
  const specs = [
    options?.selectedSize ? `Size: ${options.selectedSize}` : '',
    options?.selectedColor ? `Color: ${options.selectedColor}` : '',
  ]
    .filter(Boolean)
    .join(', ');
  const variantLabel = specs ? ` (${specs})` : '';
  const productUrl = `https://smileandsupplies.vercel.app/product/${encodeURIComponent(product.slug)}`;
  const msg =
    options?.mode === 'restock'
      ? `Hi! Please notify me when "${product.title}"${variantLabel} is back in stock.\n${productUrl}`
      : `Hi! I have a question about "${product.title}"${variantLabel}.\n${productUrl}`;
  return `https://wa.me/${cleanNumber}?text=${encodeURIComponent(msg)}`;
}
