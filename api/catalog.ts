interface FirestoreFieldValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  nullValue?: null;
  arrayValue?: { values?: FirestoreFieldValue[] };
  mapValue?: { fields?: Record<string, FirestoreFieldValue> };
}

interface FirestoreListResponse {
  documents?: Array<{
    name?: string;
    fields?: Record<string, FirestoreFieldValue>;
  }>;
}

const FIREBASE_PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID?.trim() ||
  process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
  'wr-web-fec66';

function decodeField(value: FirestoreFieldValue): unknown {
  if ('stringValue' in value) return value.stringValue ?? '';
  if ('integerValue' in value) return Number(value.integerValue ?? 0);
  if ('doubleValue' in value) return Number(value.doubleValue ?? 0);
  if ('booleanValue' in value) return Boolean(value.booleanValue);
  if ('nullValue' in value) return null;
  if ('arrayValue' in value) return (value.arrayValue?.values || []).map(decodeField);
  if ('mapValue' in value) return decodeFields(value.mapValue?.fields || {});
  return undefined;
}

function decodeFields(fields: Record<string, FirestoreFieldValue>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    result[key] = decodeField(value);
  }
  return result;
}

async function fetchCollectionDocs(collectionName: string, pageSize: number): Promise<Array<Record<string, unknown>>> {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(FIREBASE_PROJECT_ID)}/databases/(default)/documents/${encodeURIComponent(collectionName)}?pageSize=${pageSize}`;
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

    const seenCategories = new Set<string>();
    const categories = [...rawCategories]
      .filter((cat) => {
        const normalized = String(cat.name || '')
          .normalize('NFKC')
          .trim()
          .replace(/\s+/g, ' ')
          .toLocaleLowerCase();
        if (!normalized || seenCategories.has(normalized)) return false;
        seenCategories.add(normalized);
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
