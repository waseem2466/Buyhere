const PAYPAL_SANDBOX_API = 'https://api-m.sandbox.paypal.com';
const PAYPAL_LIVE_API = 'https://api-m.paypal.com';

export function getPayPalEnvironment(): 'sandbox' | 'live' {
  return process.env.PAYPAL_ENVIRONMENT?.toLowerCase() === 'live' ? 'live' : 'sandbox';
}

export function getPayPalBaseUrl(): string {
  return getPayPalEnvironment() === 'live' ? PAYPAL_LIVE_API : PAYPAL_SANDBOX_API;
}

export function getLkrPerUsd(): number {
  const parsed = Number(process.env.LKR_PER_USD || process.env.VITE_LKR_PER_USD || 300);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 300;
}

export async function getPayPalAccessToken(): Promise<string> {
  const clientId = process.env.PAYPAL_CLIENT_ID || process.env.VITE_PAYPAL_CLIENT_ID;
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error('Missing PAYPAL_CLIENT_ID or PAYPAL_CLIENT_SECRET environment variables.');
  }

  const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const response = await fetch(`${getPayPalBaseUrl()}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });

  const data = (await response.json()) as { access_token?: string; error_description?: string };
  if (!response.ok || !data.access_token) {
    throw new Error(data.error_description || 'Failed to authenticate with PayPal OAuth.');
  }

  return data.access_token;
}
