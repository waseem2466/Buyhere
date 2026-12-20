import { decodeFields } from './paypal/_catalog.js';
import { getPublicFirestoreProjectId } from './paypal/_environment.js';

interface FirestoreListResponse {
  documents?: Array<{
    name?: string;
    fields?: Parameters<typeof decodeFields>[0];
  }>;
}

async function fetchCollectionDocs(collectionName: string, pageSize: number): Promise<Array<Record<string, unknown>>> {
  const projectId = getPublicFirestoreProjectId();
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/${encodeURIComponent(collectionName)}?pageSize=${pageSize}`;
  const res = await fetch(url, {
    signal: AbortSignal.timeout(3500),
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Firestore ${collectionName} fetch failed (HTTP ${res.status})`);
  }
  const data = (await res.json()) as FirestoreListResponse;
  return (data.documents || [])
    .filter((doc) => Boolean(doc.name && doc.fields))
    .map((doc) => ({
      id: doc.name!.split('/').pop() || '',
      ...decodeFields(doc.fields!),
    }));
}

/** Edge-cached public catalog endpoint so initial storefront load avoids WebChannel latency. */
export async function GET(): Promise<Response> {
  try {
    const [rawProducts, rawCategories] = await Promise.all([
      fetchCollectionDocs('products', 200),
      fetchCollectionDocs('categories', 100),
    ]);

    const products = rawProducts
      .filter((p) => p.status !== 'draft')
      .map(({ supplierPrice: _sp, sourceUrl: _su, ...publicFields }) => publicFields);

    const categorySeen = new Set<string>();
    const categories = [...rawCategories]
      .filter((cat) => {
        const key = String(cat.name || '')
          .normalize('NFKC')
          .trim()
          .replace(/\s+/g, ' ')
          .toLocaleLowerCase();
        if (!key || categorySeen.has(key)) return false;
        categorySeen.add(key);
        return true;
      })
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));

    return Response.json(
      { products, categories },
      {
        headers: {
          'Cache-Control': 'public, max-age=0, s-maxage=15, stale-while-revalidate=60',
        },
      }
    );
  } catch (error) {
    console.warn('Edge catalog endpoint unavailable:', error instanceof Error ? error.message : String(error));
    return Response.json({ error: 'Catalog temporarily unavailable.' }, { status: 503 });
  }
}
