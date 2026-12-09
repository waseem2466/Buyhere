import { Order } from '../types';

export interface TrackingItemSummary {
  title: string;
  qty: number;
  price_retail: number;
  selectedSize?: string;
  selectedColor?: string;
  selectedMaterial?: string;
}

export interface OrderTrackingRecord {
  orderId: string;
  phoneHash: string;
  status: Order['status'];
  total: number;
  paymentMethod: 'cod' | 'paypal';
  paymentStatus: 'unpaid' | 'paid';
  itemsSummary: TrackingItemSummary[];
  createdAt: string;
  updatedAt: string;
}

/** Trim optional leading '#' and surrounding spaces from an Order ID input. */
export function sanitizeOrderId(raw: string): string {
  return raw.trim().replace(/^#+/, '').trim();
}

/**
 * Normalize phone numbers so local ('077 123 4567') and international ('+94 77 123 4567')
 * inputs resolve to the same canonical trailing 9-digit key.
 */
export function normalizeTrackingPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 9 ? digits.slice(-9) : digits;
}

/** Compute lowercase SHA-256 hex digest of "<orderId>:<normalizedPhone>" using Web Crypto. */
export async function computeTrackingPhoneHash(orderId: string, phone: string): Promise<string> {
  const cleanOrderId = sanitizeOrderId(orderId);
  const normalizedPhone = normalizeTrackingPhone(phone);
  if (!cleanOrderId || !normalizedPhone) {
    return '';
  }

  const encoder = new TextEncoder();
  const data = encoder.encode(`${cleanOrderId}:${normalizedPhone}`);
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API is unavailable for order tracking hash.');
  }
  const digest = await subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Build a zero-PII public tracking projection for a placed order. */
export function buildOrderTrackingRecord(order: Order, phoneHash: string): OrderTrackingRecord {
  return {
    orderId: order.id,
    phoneHash,
    status: order.status,
    total: Math.round(order.total),
    paymentMethod: order.paymentMethod || 'cod',
    paymentStatus: order.paymentStatus || 'unpaid',
    itemsSummary: (order.items || []).slice(0, 100).map((item) => ({
      title: String(item.title || 'Product').slice(0, 200),
      qty: Math.max(1, Math.floor(item.qty || 1)),
      price_retail: Math.round(item.price_retail || 0),
      ...(item.selectedSize ? { selectedSize: item.selectedSize } : {}),
      ...(item.selectedColor ? { selectedColor: item.selectedColor } : {}),
      ...(item.selectedMaterial ? { selectedMaterial: item.selectedMaterial } : {}),
    })),
    createdAt: order.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}
