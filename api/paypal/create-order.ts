import { metric } from '@vercel/functions';
import { getLiveLkrPerUsd, getPayPalAccessToken, getPayPalBaseUrl, getPayPalEnvironment } from './_client.js';
import { getVerifiedCoupon, getVerifiedProducts } from './_catalog.js';
import { priceVerifiedCart, type RequestedItem } from './_pricing.js';
import { createHash, randomBytes } from 'node:crypto';
import { createPaymentIntent, getFirestoreAdminToken } from './_firestoreAdmin.js';
import type { Product } from '../../types.js';
import { assertSafePaymentEnvironment } from './_environment.js';
import { verifyOptionalFirebaseUserEmail } from './_firebaseAuth.js';
import { getVariantBasePrice } from '../../utils/pricing.js';

interface CreateOrderBody {
  totalLkr?: number;
  description?: string;
  items?: RequestedItem[];
  couponCode?: string;
  customer?: { name?: string; phone?: string; address?: string };
}

export async function POST(request: Request): Promise<Response> {
  const startedAt = performance.now();
  const env = getPayPalEnvironment();

  try {
    assertSafePaymentEnvironment();
    const body = (await request.json()) as CreateOrderBody;
    const requestedTotal = Number(body?.totalLkr);

    if (!Number.isFinite(requestedTotal) || requestedTotal <= 0 || !Array.isArray(body.items) || body.items.length === 0 || body.items.length > 100 || body.items.some(item => !item || typeof item.productId !== 'string')) {
      metric('paypal.order_created', 1, { outcome: 'invalid', env });
      return Response.json({ error: 'Invalid order total.' }, { status: 400 });
    }

    const code = typeof body.couponCode === 'string' ? body.couponCode.trim() : '';
    if (code.length > 100) return Response.json({ error: 'Invalid coupon.' }, { status: 400 });
    const customer = body.customer;
    if (!customer || typeof customer.name !== 'string' || !customer.name.trim() || customer.name.length > 200 || typeof customer.phone !== 'string' || !customer.phone.trim() || customer.phone.length > 50 || typeof customer.address !== 'string' || !customer.address.trim() || customer.address.length > 1000) return Response.json({ error: 'Valid delivery details are required.' }, { status: 400 });
    let totalLkr: number;
    let verifiedProducts: Product[];
    try {
      const [products, coupon] = await Promise.all([
        getVerifiedProducts([...new Set(body.items.map(item => item.productId))]),
        code ? getVerifiedCoupon(code) : Promise.resolve(null),
      ]);
      verifiedProducts = products;
      if (code && (!coupon || !coupon.isActive || !Number.isFinite(coupon.value) || (coupon.type !== 'percent' && coupon.type !== 'fixed'))) {
        return Response.json({ error: 'Coupon is not available.' }, { status: 400 });
      }
      totalLkr = priceVerifiedCart(body.items, products, coupon);
      if (totalLkr !== requestedTotal) return Response.json({ error: 'Prices have changed. Please refresh your cart.' }, { status: 409 });
    } catch {
      return Response.json({ error: 'Unable to verify the cart. Please refresh and try again.' }, { status: 400 });
    }

    const [{ rate: lkrPerUsd, source: fxSource }, accessToken, firestoreToken, verifiedUserEmail] = await Promise.all([
      getLiveLkrPerUsd(),
      getPayPalAccessToken(),
      getFirestoreAdminToken(),
      verifyOptionalFirebaseUserEmail(request),
    ]);
    const amountUsd = Math.max(0.01, totalLkr / lkrPerUsd).toFixed(2);

    const paypalRes = await fetch(`${getPayPalBaseUrl()}/v2/checkout/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [
          {
            amount: {
              currency_code: 'USD',
              value: amountUsd,
            },
            description: (body.description || 'WR Smile & Supplies Order').slice(0, 127),
            custom_id: `LKR-${Math.round(totalLkr)}`,
          },
        ],
      }),
    });

    const data = (await paypalRes.json()) as { id?: string; message?: string };
    if (!paypalRes.ok || !data.id) {
      console.error('PayPal create-order failed:', data);
      metric('paypal.order_created', 1, { outcome: 'error', env });
      return Response.json(
        { error: data.message || 'Unable to create PayPal order.' },
        { status: paypalRes.status || 502 }
      );
    }

    const capability = randomBytes(32).toString('base64url');
    const verifiedItems = body.items.map(item => {
      const product = verifiedProducts.find(p => p.id === item.productId)!;
      return {
        ...product,
        price_retail: getVariantBasePrice(product, item.size),
        qty: item.quantity,
        selectedSize: item.size || '',
        ...(item.color ? { selectedColor: item.color } : {}),
        ...(item.material ? { selectedMaterial: item.material } : {}),
      };
    });
    await createPaymentIntent(data.id, {
      capabilityHash: createHash('sha256').update(capability).digest('hex'),
      expectedUsd: amountUsd, totalLkr, items: verifiedItems,
      customerName: customer.name.trim(), customerPhone: customer.phone.trim(), shippingAddress: customer.address.trim(),
      ...(verifiedUserEmail ? { userEmail: verifiedUserEmail } : {}),
      couponCode: code, createdAt: new Date().toISOString(),
    }, firestoreToken);

    metric('paypal.order_created', 1, { outcome: 'success', env });
    return Response.json({
      id: data.id,
      capability,
      amountUsd,
      currency: 'USD',
      lkrPerUsd,
      fxSource,
    });
  } catch (error) {
    console.error('PayPal create-order error:', error);
    metric('paypal.order_created', 1, { outcome: 'error', env });
    const message = error instanceof Error ? error.message : 'Unexpected server error.';
    return Response.json({ error: message }, { status: 500 });
  } finally {
    metric('paypal.order_create.duration_ms', performance.now() - startedAt, { env });
  }
}
