import { metric } from '@vercel/functions';
import { getLiveLkrPerUsd, getPayPalAccessToken, getPayPalBaseUrl, getPayPalEnvironment } from './_client.js';

interface CreateOrderBody {
  totalLkr?: number;
  description?: string;
}

export async function POST(request: Request): Promise<Response> {
  const startedAt = performance.now();
  const env = getPayPalEnvironment();

  try {
    const body = (await request.json()) as CreateOrderBody;
    const totalLkr = Number(body?.totalLkr);

    if (!Number.isFinite(totalLkr) || totalLkr <= 0) {
      metric('paypal.order_created', 1, { outcome: 'invalid', env });
      return Response.json({ error: 'Invalid order total.' }, { status: 400 });
    }

    const [{ rate: lkrPerUsd, source: fxSource }, accessToken] = await Promise.all([
      getLiveLkrPerUsd(),
      getPayPalAccessToken(),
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

    metric('paypal.order_created', 1, { outcome: 'success', env });
    return Response.json({
      id: data.id,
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
