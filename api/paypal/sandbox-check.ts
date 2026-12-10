import { getFirestoreAdminToken } from './_firestoreAdmin.js';
import { assertSafePaymentEnvironment, getPaymentFirestoreRoot } from './_environment.js';

// A read-only diagnostic for the protected sandbox preview; never expose tokens.
export async function GET(): Promise<Response> {
  if (process.env.VERCEL_ENV !== 'preview' || process.env.VERCEL_GIT_COMMIT_REF !== 'paypal-sandbox') {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }
  try {
    assertSafePaymentEnvironment();
    const token = await getFirestoreAdminToken();
    const response = await fetch(`${getPaymentFirestoreRoot()}/products/sandbox-test-product`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return Response.json({ firebase: 'failed' }, { status: 503 });
  } catch {
    return Response.json({ firebase: 'failed' }, { status: 503 });
  }
  try {
    const clientId = process.env.PAYPAL_CLIENT_ID;
    const secret = process.env.PAYPAL_CLIENT_SECRET;
    if (!clientId || !secret) return Response.json({ firebase: 'ok', paypal: 'missing_configuration' }, { status: 503 });
    const response = await fetch('https://api-m.sandbox.paypal.com/v1/oauth2/token', {
      method: 'POST',
      headers: { Authorization: `Basic ${Buffer.from(`${clientId}:${secret}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=client_credentials', signal: AbortSignal.timeout(6000),
    });
    const clientIdsMatch = !!process.env.VITE_PAYPAL_CLIENT_ID && clientId === process.env.VITE_PAYPAL_CLIENT_ID;
    if (!response.ok) return Response.json({ firebase: 'ok', paypal: 'rejected', paypalHttpStatus: response.status, clientIdsMatch }, { status: 503 });
    return Response.json({ firebase: 'ok', paypal: 'ok', clientIdsMatch });
  } catch {
    return Response.json({ firebase: 'ok', paypal: 'network_error' }, { status: 503 });
  }
}

