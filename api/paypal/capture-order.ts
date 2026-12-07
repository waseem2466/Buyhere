import { metric } from '@vercel/functions';
import { getPayPalAccessToken, getPayPalBaseUrl, getPayPalEnvironment } from './_client.js';

interface CaptureOrderBody {
  orderID?: string;
}

export async function POST(request: Request): Promise<Response> {
  const startedAt = performance.now();
  const env = getPayPalEnvironment();

  try {
    const body = (await request.json()) as CaptureOrderBody;
    const orderID = body?.orderID?.trim();

    if (!orderID || !/^[A-Za-z0-9_-]{6,64}$/.test(orderID)) {
      metric('paypal.order_captured', 1, { outcome: 'invalid', env });
      return Response.json({ error: 'Invalid PayPal order ID.' }, { status: 400 });
    }

    const accessToken = await getPayPalAccessToken();
    const paypalRes = await fetch(`${getPayPalBaseUrl()}/v2/checkout/orders/${orderID}/capture`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: '{}',
    });

    const data = (await paypalRes.json()) as {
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
      console.error('PayPal capture-order failed:', data);
      metric('paypal.order_captured', 1, { outcome: 'error', env });
      return Response.json(
        { error: data.message || 'PayPal capture was not completed.', status: data.status },
        { status: paypalRes.status || 400 }
      );
    }

    const capture = data.purchase_units?.[0]?.payments?.captures?.[0];
    metric('paypal.order_captured', 1, { outcome: 'success', env });

    return Response.json({
      id: data.id,
      status: data.status,
      captureId: capture?.id || '',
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
