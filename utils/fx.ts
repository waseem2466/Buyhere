export interface LiveFxRate {
  rate: number;
  source: 'live' | 'fallback';
}

let inFlightFx: Promise<LiveFxRate> | null = null;
let cachedClientFx: { data: LiveFxRate; expiresAt: number } | null = null;

export async function fetchLiveLkrPerUsd(fallbackRate: number): Promise<LiveFxRate> {
  const now = Date.now();
  if (cachedClientFx && cachedClientFx.expiresAt > now) {
    return cachedClientFx.data;
  }

  if (!inFlightFx) {
    inFlightFx = (async () => {
      try {
        const res = await fetch('/api/fx/rate', {
          signal: AbortSignal.timeout(3500),
          headers: { Accept: 'application/json' },
        });
        if (res.ok) {
          const json = (await res.json()) as { rate?: number; source?: 'live' | 'fallback' };
          const rate = Number(json?.rate);
          if (Number.isFinite(rate) && rate > 50) {
            const data: LiveFxRate = {
              rate,
              source: json.source === 'live' ? 'live' : 'fallback',
            };
            cachedClientFx = { data, expiresAt: Date.now() + 5 * 60 * 1000 };
            return data;
          }
        }
      } catch {
        // Fallback below
      } finally {
        inFlightFx = null;
      }
      return { rate: fallbackRate, source: 'fallback' };
    })();
  }

  return inFlightFx;
}
