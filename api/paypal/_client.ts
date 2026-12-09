const PAYPAL_SANDBOX_API = 'https://api-m.sandbox.paypal.com';
const PAYPAL_LIVE_API = 'https://api-m.paypal.com';
const FX_CACHE_TTL_MS = 15 * 60 * 1000;

let cachedFxRate: { rate: number; source: 'live' | 'fallback'; updatedAt: string; expiresAt: number } | null = null;

export function getPayPalEnvironment(): 'sandbox' | 'live' {
  return process.env.PAYPAL_ENVIRONMENT?.toLowerCase() === 'live' ? 'live' : 'sandbox';
}

export function getPayPalBaseUrl(): string {
  return getPayPalEnvironment() === 'live' ? PAYPAL_LIVE_API : PAYPAL_SANDBOX_API;
}

export function getLkrPerUsd(): number {
  const parsed = Number(process.env.LKR_PER_USD || process.env.VITE_LKR_PER_USD || 332);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 332;
}

export function clearFxCacheForTesting(): void {
  cachedFxRate = null;
}

export async function getLiveLkrPerUsd(): Promise<{
  rate: number;
  source: 'live' | 'fallback';
  updatedAt: string;
}> {
  if (process.env.LKR_PER_USD_STATIC === 'true') {
    return {
      rate: getLkrPerUsd(),
      source: 'fallback',
      updatedAt: new Date().toISOString(),
    };
  }

  const now = Date.now();
  if (cachedFxRate && cachedFxRate.expiresAt > now) {
    return {
      rate: cachedFxRate.rate,
      source: cachedFxRate.source,
      updatedAt: cachedFxRate.updatedAt,
    };
  }

  const providers: Array<() => Promise<number | null>> = [
    async () => {
      const res = await fetch('https://open.er-api.com/v6/latest/USD', {
        signal: AbortSignal.timeout(3000),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { rates?: { LKR?: number } };
      const val = Number(data?.rates?.LKR);
      return Number.isFinite(val) && val > 50 ? val : null;
    },
    async () => {
      const res = await fetch(
        'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json',
        { signal: AbortSignal.timeout(3000) }
      );
      if (!res.ok) return null;
      const data = (await res.json()) as { usd?: { lkr?: number } };
      const val = Number(data?.usd?.lkr);
      return Number.isFinite(val) && val > 50 ? val : null;
    },
  ];

  for (const fetchRate of providers) {
    try {
      const val = await fetchRate();
      if (val !== null) {
        const rounded = Number(val.toFixed(2));
        const updatedAt = new Date().toISOString();
        cachedFxRate = {
          rate: rounded,
          source: 'live',
          updatedAt,
          expiresAt: now + FX_CACHE_TTL_MS,
        };
        return { rate: rounded, source: 'live', updatedAt };
      }
    } catch {
      // Try next FX feed
    }
  }

  const fallback = getLkrPerUsd();
  return {
    rate: fallback,
    source: 'fallback',
    updatedAt: new Date().toISOString(),
  };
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
