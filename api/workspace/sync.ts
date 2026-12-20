import { verifyAdminFirebaseToken } from '../importer/_security.js';

const ALLOWED_EVENTS = new Set([
  'full.sync',
  'product.upsert',
  'product.delete',
  'order.upsert',
  'category.sync',
  'test.ping',
]);

const ALLOWED_SCRIPT_HOSTS = new Set([
  'script.google.com',
  'script.googleusercontent.com',
]);

function resolveFirestoreProjectId(): string {
  if (process.env.VERCEL_ENV === 'production') {
    return 'wr-web-fec66';
  }
  if (
    process.env.PAYMENT_TEST_FIREBASE_PROJECT_ID === 'wr-smile-test' ||
    process.env.VERCEL_ENV === 'preview' ||
    process.env.VERCEL_GIT_COMMIT_REF === 'paypal-sandbox'
  ) {
    return 'wr-smile-test';
  }
  return (
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
    'wr-web-fec66'
  );
}

/** Validate that the destination URL is an HTTPS Google Apps Script endpoint. */
export function assertSafeGoogleAppsScriptUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid Google Apps Script URL.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Google Apps Script webhook must use HTTPS.');
  }
  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_SCRIPT_HOSTS.has(host)) {
    throw new Error('Google Workspace webhook URL must belong to script.google.com.');
  }
  return parsed;
}

interface WorkspaceSettingsDoc {
  fields?: {
    googleSheetsSyncEnabled?: { booleanValue?: boolean };
    googleSheetsWebhookUrl?: { stringValue?: string };
  };
}

async function readSavedWorkspaceWebhook(): Promise<{ enabled: boolean; url: string }> {
  const projectId = resolveFirestoreProjectId();
  const res = await fetch(
    `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/settings/whatsapp`,
    { signal: AbortSignal.timeout(4000), headers: { Accept: 'application/json' } }
  );
  if (!res.ok) return { enabled: false, url: '' };
  const doc = (await res.json()) as WorkspaceSettingsDoc;
  return {
    enabled: doc.fields?.googleSheetsSyncEnabled?.booleanValue === true,
    url: doc.fields?.googleSheetsWebhookUrl?.stringValue?.trim() || '',
  };
}

interface WorkspaceSyncBody {
  event?: string;
  webhookUrl?: string;
  product?: Record<string, unknown>;
  productId?: string;
  products?: Array<Record<string, unknown>>;
  categories?: Array<Record<string, unknown>>;
  order?: Record<string, unknown>;
  orders?: Array<Record<string, unknown>>;
}

export async function POST(request: Request): Promise<Response> {
  try {
    const body = (await request.json().catch(() => ({}))) as WorkspaceSyncBody;
    const event = typeof body?.event === 'string' ? body.event.trim() : '';
    if (!ALLOWED_EVENTS.has(event)) {
      return Response.json({ error: 'Unsupported Google Workspace sync event.' }, { status: 400 });
    }

    let targetUrl = '';
    const customWebhook = typeof body?.webhookUrl === 'string' ? body.webhookUrl.trim() : '';

    if (customWebhook || event === 'full.sync' || event === 'test.ping' || event.startsWith('product.') || event === 'category.sync') {
      const admin = await verifyAdminFirebaseToken(request);
      if (!admin.ok && customWebhook) {
        return Response.json({ error: admin.error }, { status: admin.status });
      }
      if (!admin.ok && event !== 'order.upsert') {
        return Response.json({ error: admin.error }, { status: admin.status });
      }
    }

    if (customWebhook) {
      targetUrl = assertSafeGoogleAppsScriptUrl(customWebhook).toString();
    } else {
      const saved = await readSavedWorkspaceWebhook();
      if (!saved.enabled || !saved.url) {
        return Response.json({ ok: true, skipped: true });
      }
      targetUrl = assertSafeGoogleAppsScriptUrl(saved.url).toString();
    }

    const forwardPayload = {
      source: 'wr-smile-supplies',
      event,
      timestamp: new Date().toISOString(),
      ...(body.product ? { product: body.product } : {}),
      ...(body.productId ? { productId: body.productId } : {}),
      ...(Array.isArray(body.products) ? { products: body.products } : {}),
      ...(Array.isArray(body.categories) ? { categories: body.categories } : {}),
      ...(body.order ? { order: body.order } : {}),
      ...(Array.isArray(body.orders) ? { orders: body.orders } : {}),
    };

    const upstream = await fetch(targetUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      redirect: 'follow',
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify(forwardPayload),
    });

    if (!upstream.ok) {
      return Response.json(
        { error: `Google Workspace script returned HTTP ${upstream.status}.` },
        { status: 502 }
      );
    }

    return Response.json({ ok: true, syncedEvent: event });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Google Workspace sync failed.';
    const status = message.includes('Apps Script') ? 400 : 500;
    return Response.json({ error: message }, { status });
  }
}
