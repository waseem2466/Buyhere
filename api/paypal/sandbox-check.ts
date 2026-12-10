import { getFirestoreAdminToken } from './_firestoreAdmin.js';
import { assertSafePaymentEnvironment, getPaymentFirestoreRoot } from './_environment.js';
import { getPayPalAccessToken } from './_client.js';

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
    await getPayPalAccessToken();
    return Response.json({ firebase: 'ok', paypal: 'ok' });
  } catch {
    return Response.json({ firebase: 'ok', paypal: 'failed' }, { status: 503 });
  }
}

