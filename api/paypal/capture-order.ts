import { metric } from '@vercel/functions';
import { getPayPalAccessToken, getPayPalBaseUrl, getPayPalEnvironment } from './_client.js';
import { createHash, timingSafeEqual } from 'node:crypto';
import {
  createOrderRecord,
  deductProductStockFromServer,
  getFirestoreAdminToken,
  getOrderRecord,
  getPaymentIntent,
  syncOrderTrackingFromServer,
  syncPaidOrderToWorkspaceFromServer,
} from './_firestoreAdmin.js';
import { validateCapturedPayment } from './_captureValidation.js';
import { assertSafePaymentEnvironment } from './_environment.js';

interface CaptureOrderBody {
  orderID?: string;
  capability?: string;
}

export async function POST(request: Request): Promise<Response> {
  const startedAt = performance.now();
  const env = getPayPalEnvironment();

  try {
    assertSafePaymentEnvironment();
    const body = (await request.json()) as CaptureOrderBody;
    const orderID = body?.orderID?.trim();

    if (!orderID || !/^[A-Za-z0-9_-]{6,64}$/.test(orderID)) {
      metric('paypal.order_captured', 1, { outcome: 'invalid', env });
      return Response.json({ error: 'Invalid PayPal order ID.' }, { status: 400 });
    }

    if (typeof body.capability !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(body.capability)) return Response.json({ error: 'Invalid payment authorization.' }, { status: 400 });
    const firestoreToken = await getFirestoreAdminToken();
    const intent = await getPaymentIntent(orderID, firestoreToken);
    const expectedHash = typeof intent?.capabilityHash === 'string' && /^[a-f0-9]{64}$/.test(intent.capabilityHash) ? Buffer.from(intent.capabilityHash, 'hex') : null;
    const actualHash = createHash('sha256').update(body.capability).digest();
    if (!expectedHash || !timingSafeEqual(expectedHash, actualHash)) return Response.json({ error: 'Invalid payment authorization.' }, { status: 403 });
    if (typeof intent?.expectedUsd !== 'string' || typeof intent.totalLkr !== 'number' || !Array.isArray(intent.items)) throw new Error('Invalid saved payment details.');

    const accessToken = await getPayPalAccessToken();
    let paypalRes = await fetch(`${getPayPalBaseUrl()}/v2/checkout/orders/${orderID}/capture`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
        'PayPal-Request-Id': `capture-${orderID}`,
      },
      body: '{}',
    });

    let data = (await paypalRes.json()) as {
      id?: string;
      status?: string;
      message?: string;
      payer?: { email_address?: string; name?: { given_name?: string; surname?: string } };
      purchase_units?: Array<{
        payments?: {
          captures?: Array<{ id?: string; status?: string; amount?: { value?: string; currency_code?: string } }>;
        };
      }>;
    };

    if (!paypalRes.ok || data.status !== 'COMPLETED') {
      paypalRes = await fetch(`${getPayPalBaseUrl()}/v2/checkout/orders/${orderID}`, { headers: { Authorization: `Bearer ${accessToken}` } });
      data = await paypalRes.json() as typeof data;
    }

    if (!paypalRes.ok || data.status !== 'COMPLETED') {
      console.error('PayPal capture-order failed:', data);
      metric('paypal.order_captured', 1, { outcome: 'error', env });
      return Response.json(
        { error: data.message || 'PayPal capture was not completed.', status: data.status },
        { status: paypalRes.status || 400 }
      );
    }

    const capture = validateCapturedPayment(data, { orderId: orderID, currency: 'USD', amount: intent.expectedUsd });
    const storeOrderId = `paypal_${orderID}`;
    const orderData = {
      items: intent.items, total: intent.totalLkr, customerName: intent.customerName, customerPhone: intent.customerPhone,
      shippingAddress: intent.shippingAddress, status: 'confirmed', createdAt: intent.createdAt,
      ...(typeof intent.userEmail === 'string' && intent.userEmail ? { userEmail: intent.userEmail } : {}),
      couponCode: intent.couponCode || undefined, paymentMethod: 'paypal', paymentStatus: 'paid',
      paypalOrderId: orderID, paypalCaptureId: capture.id,
    };
    const saved = await createOrderRecord(storeOrderId, orderData, firestoreToken);
    if (saved === 'exists') {
      const existing = await getOrderRecord(storeOrderId, firestoreToken);
      if (!existing || existing.paypalOrderId !== orderID || existing.paypalCaptureId !== capture.id || existing.total !== intent.totalLkr || existing.paymentMethod !== 'paypal' || existing.paymentStatus !== 'paid') {
        throw new Error('Unable to verify the existing order.');
      }
    } else {
      await Promise.allSettled([
        deductProductStockFromServer(intent.items, storeOrderId, firestoreToken),
        syncPaidOrderToWorkspaceFromServer(storeOrderId, orderData, firestoreToken),
      ]);
    }
    // Create-only tracking can be retried if an earlier projection failed without overwriting later status updates.
    await syncOrderTrackingFromServer(
        storeOrderId,
        {
          customerPhone: String(intent.customerPhone || ''),
          status: 'confirmed',
          total: intent.totalLkr,
          paymentMethod: 'paypal',
          paymentStatus: 'paid',
          createdAt: String(intent.createdAt || new Date().toISOString()),
          items: intent.items as Array<Record<string, unknown>>,
        },
        firestoreToken
      );
    metric('paypal.order_captured', 1, { outcome: 'success', env });

    return Response.json({
      id: data.id,
      status: data.status,
      captureId: capture?.id || '',
      storeOrderId: `paypal_${orderID}`,
      payerEmail: data.payer?.email_address || '',
      amount: capture?.amount || null,
    });
  } catch (error) {
    console.error('PayPal capture-order error:', error);
    metric('paypal.order_captured', 1, { outcome: 'error', env });
    const message = error instanceof Error ? error.message : 'Unexpected server error.';
    return Response.json({ error: message }, { status: 500 });
  } finally {
    metric('paypal.order_capture.duration_ms', performance.now() - startedAt, { env });
  }
}
