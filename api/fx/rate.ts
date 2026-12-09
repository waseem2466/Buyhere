import { metric } from '@vercel/functions';
import { getLiveLkrPerUsd } from '../paypal/_client.js';

export async function GET(): Promise<Response> {
  const startedAt = performance.now();
  const fx = await getLiveLkrPerUsd();

  metric('fx.rate_fetched', 1, { source: fx.source });
  metric('fx.rate_duration_ms', performance.now() - startedAt, { source: fx.source });

  return Response.json(
    {
      base: 'USD',
      currency: 'LKR',
      rate: fx.rate,
      source: fx.source,
      updatedAt: fx.updatedAt,
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'public, max-age=300, s-maxage=900, stale-while-revalidate=3600',
      },
    }
  );
}
