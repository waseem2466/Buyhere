import { createHash, timingSafeEqual } from 'node:crypto';
import { metric } from '@vercel/functions';

const FIREBASE_PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID?.trim() ||
  process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
  'wr-web-fec66';

interface TrackOrderBody {
  orderId?: string;
  phone?: string;
}

interface FirestoreFieldValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  arrayValue?: {
    values?: Array<{
      mapValue?: {
        fields?: Record<string, { stringValue?: string; integerValue?: string; doubleValue?: number }>;
      };
    }>;
  };
}

interface FirestoreTrackingDoc {
  fields?: Record<string, FirestoreFieldValue>;
}

function sanitizeOrderId(raw: string): string {
  return raw.trim().replace(/^#+/, '').trim();
}

function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 9 ? digits.slice(-9) : digits;
}

function readNum(field?: { integerValue?: string; doubleValue?: number }): number {
  if (!field) return 0;
  if (field.integerValue !== undefined) return Number(field.integerValue) || 0;
  if (field.doubleValue !== undefined) return Number(field.doubleValue) || 0;
  return 0;
}

function hashesMatch(expectedHex: string, storedHex: string): boolean {
  const cleanExpected = expectedHex.trim().toLowerCase();
  const cleanStored = storedHex.trim().toLowerCase();
  if (!cleanExpected || cleanExpected.length !== cleanStored.length) return false;
  return timingSafeEqual(Buffer.from(cleanExpected, 'utf8'), Buffer.from(cleanStored, 'utf8'));
}

export async function POST(request: Request): Promise<Response> {
  const startedAt = performance.now();

  try {
    const body = (await request.json().catch(() => ({}))) as TrackOrderBody;
    const orderId = sanitizeOrderId(String(body?.orderId || ''));
    const rawPhone = String(body?.phone || '');
    const phoneDigits = rawPhone.replace(/\D/g, '');
    const normalizedPhone = normalizePhone(rawPhone);

    if (!orderId || !/^[A-Za-z0-9_-]{4,64}$/.test(orderId)) {
      metric('order.tracked', 1, { outcome: 'invalid' });
      return Response.json(
        { error: 'Please enter a valid Order ID.' },
        { status: 400 }
      );
    }

    if (phoneDigits.length < 7) {
      metric('order.tracked', 1, { outcome: 'invalid' });
      return Response.json(
        { error: 'Please enter the phone number used at checkout.' },
        { status: 400 }
      );
    }

    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(FIREBASE_PROJECT_ID)}/databases/(default)/documents/orderTracking/${encodeURIComponent(orderId)}`;
    const firestoreRes = await fetch(url, {
      signal: AbortSignal.timeout(4500),
      headers: { Accept: 'application/json' },
    });

    if (firestoreRes.status === 404) {
      metric('order.tracked', 1, { outcome: 'not_found' });
      return Response.json(
        { error: 'No matching order found for that Order ID.' },
        { status: 404 }
      );
    }

    if (!firestoreRes.ok) {
      metric('order.tracked', 1, { outcome: 'error' });
      return Response.json(
        { error: 'Could not verify order right now. Please try again shortly.' },
        { status: 502 }
      );
    }

    const doc = (await firestoreRes.json()) as FirestoreTrackingDoc;
    const fields = doc.fields || {};
    const storedHash = fields.phoneHash?.stringValue || '';
    const expectedHash = createHash('sha256')
      .update(`${orderId}:${normalizedPhone}`)
      .digest('hex');

    if (!hashesMatch(expectedHash, storedHash)) {
      metric('order.tracked', 1, { outcome: 'unauthorized' });
      return Response.json(
        { error: 'Phone number does not match this Order ID.' },
        { status: 403 }
      );
    }

    const items = (fields.itemsSummary?.arrayValue?.values || []).map((entry) => {
      const itemFields = entry.mapValue?.fields || {};
      return {
        title: itemFields.title?.stringValue || 'Product',
        qty: Math.max(1, readNum(itemFields.qty)),
        price_retail: readNum(itemFields.price_retail),
        ...(itemFields.selectedSize?.stringValue ? { selectedSize: itemFields.selectedSize.stringValue } : {}),
        ...(itemFields.selectedColor?.stringValue ? { selectedColor: itemFields.selectedColor.stringValue } : {}),
        ...(itemFields.selectedMaterial?.stringValue ? { selectedMaterial: itemFields.selectedMaterial.stringValue } : {}),
      };
    });

    metric('order.tracked', 1, { outcome: 'success' });
    return Response.json({
      order: {
        id: fields.orderId?.stringValue || orderId,
        status: (fields.status?.stringValue || 'pending') as 'pending' | 'confirmed' | 'shipped' | 'delivered',
        total: readNum(fields.total),
        paymentMethod: (fields.paymentMethod?.stringValue || 'cod') as 'cod' | 'paypal',
        paymentStatus: (fields.paymentStatus?.stringValue || 'unpaid') as 'unpaid' | 'paid',
        createdAt: fields.createdAt?.stringValue || '',
        updatedAt: fields.updatedAt?.stringValue || '',
        items,
      },
    });
  } catch (error) {
    console.error('Track order API error:', error);
    metric('order.tracked', 1, { outcome: 'error' });
    return Response.json(
      { error: 'Unable to check live order status right now.' },
      { status: 500 }
    );
  } finally {
    metric('order.track.duration_ms', performance.now() - startedAt);
  }
}
