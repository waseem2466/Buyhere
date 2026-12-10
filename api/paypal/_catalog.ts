import type { Coupon, Product } from '../../types.js';
import { getPaymentFirestoreRoot } from './_environment.js';

type FirestoreValue = { stringValue?: string; integerValue?: string; doubleValue?: number; booleanValue?: boolean; arrayValue?: { values?: FirestoreValue[] }; mapValue?: { fields?: Record<string, FirestoreValue> } };

function decode(value: FirestoreValue): unknown {
  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return value.doubleValue;
  if ('booleanValue' in value) return value.booleanValue;
  if (value.arrayValue) return (value.arrayValue.values || []).map(decode);
  if (value.mapValue) return Object.fromEntries(Object.entries(value.mapValue.fields || {}).map(([k, v]) => [k, decode(v)]));
  return null;
}

export function decodeFields(fields: Record<string, FirestoreValue>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, decode(value)]));
}

export async function getVerifiedProducts(ids: string[]): Promise<Product[]> {
  return Promise.all(ids.map(async id => {
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw new Error('Invalid product identifier.');
    const response = await fetch(`${getPaymentFirestoreRoot()}/products/${encodeURIComponent(id)}`);
    if (!response.ok) throw new Error('Unable to verify product.');
    const doc = await response.json() as { fields?: Record<string, FirestoreValue> };
    if (!doc.fields) throw new Error('Unable to verify product.');
    return { ...decodeFields(doc.fields), id } as unknown as Product;
  }));
}

export async function getVerifiedCoupon(code: string): Promise<Coupon | null> {
  const normalizedCode = code.trim().toUpperCase();
  if (!normalizedCode) return null;
  const response = await fetch(`${getPaymentFirestoreRoot()}:runQuery`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'coupons' }], where: { fieldFilter: { field: { fieldPath: 'code' }, op: 'EQUAL', value: { stringValue: normalizedCode } } }, limit: 2 } }),
  });
  if (!response.ok) throw new Error('Unable to verify coupon.');
  const rows = await response.json() as Array<{ document?: { fields?: Record<string, FirestoreValue> } }>;
  const matches = rows.filter(row => row.document?.fields);
  if (matches.length !== 1) return null;
  return decodeFields(matches[0].document!.fields!) as unknown as Coupon;
}
