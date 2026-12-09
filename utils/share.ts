import { Product } from '../types';
import { getCanonicalProductSlug } from './slug';
import { getDiscountedUnitPrice } from './pricing';

export const PUBLIC_STORE_URL = 'https://smileandsupplies.vercel.app';

export function buildProductShareUrl(slug: string): string {
  const canonical = getCanonicalProductSlug(slug);
  return `${PUBLIC_STORE_URL}/product/${encodeURIComponent(canonical)}`;
}

export function buildProductSocialCaption(product: Pick<Product, 'title' | 'slug' | 'price_retail' | 'discount' | 'category' | 'stock'>): string {
  const finalPrice = Math.round(getDiscountedUnitPrice(product.price_retail, product.discount));
  const url = buildProductShareUrl(product.slug);
  const lines = [
    `${product.title} — LKR ${finalPrice.toLocaleString()}${product.discount ? ` (${product.discount}% OFF, was LKR ${product.price_retail.toLocaleString()})` : ''}`,
    `Category: ${product.category} | ${product.stock > 0 ? 'In Stock · Island-Wide Delivery' : 'Restocking Soon'}`,
    `Cash on Delivery · Lanka QR · Card / PayPal Accepted`,
    `Order online: ${url}`,
  ];
  return lines.join('\n');
}

export function buildWhatsAppShareUrl(product: Pick<Product, 'title' | 'slug' | 'price_retail' | 'discount' | 'category' | 'stock'>): string {
  return `https://wa.me/?text=${encodeURIComponent(buildProductSocialCaption(product))}`;
}

export function buildFacebookShareUrl(slug: string): string {
  return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(buildProductShareUrl(slug))}`;
}

export function buildTelegramShareUrl(product: Pick<Product, 'title' | 'slug' | 'price_retail' | 'discount'>): string {
  const finalPrice = Math.round(getDiscountedUnitPrice(product.price_retail, product.discount));
  const url = buildProductShareUrl(product.slug);
  const text = `${product.title} — LKR ${finalPrice.toLocaleString()} at WR Smile & Supplies`;
  return `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
}
