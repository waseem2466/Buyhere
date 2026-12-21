import { createHash, createPrivateKey, createSign } from 'node:crypto';
import { getVercelOidcToken } from '@vercel/functions/oidc';
import { decodeFields } from './_catalog.js';
import {
  assertSafePaymentEnvironment,
  getPaymentFirestoreRoot,
  getPaymentProjectId,
  getProductionOidcConfig,
  getSandboxOidcConfig,
  hasOidcEnvConfigured,
  type OidcFederationConfig,
} from './_environment.js';

// Production uses a scoped Firebase service account JSON secret; sandbox previews use keyless OIDC federation.
interface ServiceAccount {
  client_email: string;
  private_key: string;
  project_id: string;
}

export function normalizePrivateKeyPem(rawKey: string): string {
  let key = rawKey.replace(/\\n/g, '\n').replace(/\r\n?/g, '\n').trim();
  const match = key.match(/^(-----BEGIN [A-Z0-9 ]+-----)([\s\S]*?)(-----END [A-Z0-9 ]+-----)$/);
  if (match && !match[2].includes('\n')) {
    const body = match[2].replace(/\s+/g, '');
    const lines = body.match(/.{1,64}/g) || [];
    key = `${match[1]}\n${lines.join('\n')}\n${match[3]}\n`;
  }
  return key.endsWith('\n') ? key : `${key}\n`;
}

function serviceAccount(): ServiceAccount {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error('Server order storage is not configured.');
  let parsed: Partial<ServiceAccount>;
  try {
    parsed = JSON.parse(raw) as Partial<ServiceAccount>;
  } catch {
    throw new Error('Server order storage configuration is invalid.');
  }
  if (
    !parsed.client_email ||
    !parsed.private_key ||
    !parsed.project_id ||
    parsed.project_id !== getPaymentProjectId()
  ) {
    throw new Error('Server order storage configuration is invalid.');
  }
  return parsed as ServiceAccount;
}

async function resolveVercelOidcJwt(audience: string): Promise<string> {
  try {
    const token = await getVercelOidcToken({ audience });
    if (!token) {
      throw new Error('Missing Vercel OIDC token.');
    }
    return token;
  } catch {
    throw new Error('Vercel OIDC token is unavailable for keyless sandbox authentication.');
  }
}

async function exchangeVercelOidcForFirestoreToken(
  oidcConfig: OidcFederationConfig,
  modeLabel: 'sandbox' | 'production'
): Promise<string> {
  const audience = `//iam.googleapis.com/projects/${oidcConfig.projectNumber}/locations/global/workloadIdentityPools/${oidcConfig.poolId}/providers/${oidcConfig.providerId}`;
  const oidcToken = await resolveVercelOidcJwt(`https:${audience}`);
  const stsBody = new URLSearchParams({
    audience,
    grant_type: 'urn:ietf:params:oauth:grant-type:token-exchange',
    requested_token_type: 'urn:ietf:params:oauth:token-type:access_token',
    scope: 'https://www.googleapis.com/auth/cloud-platform',
    subject_token_type: 'urn:ietf:params:oauth:token-type:jwt',
    subject_token: oidcToken,
  });

  const stsRes = await fetch('https://sts.googleapis.com/v1/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    signal: AbortSignal.timeout(6000),
    body: stsBody,
  });

  if (!stsRes.ok) {
    throw new Error('Unable to exchange Vercel OIDC token with Google Cloud STS.');
  }
  const stsData = (await stsRes.json()) as { access_token?: string };
  if (!stsData.access_token) {
    throw new Error('Google Cloud STS returned no federated access token.');
  }

  const iamUrl = `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${encodeURIComponent(oidcConfig.serviceAccountEmail)}:generateAccessToken`;
  const iamRes = await fetch(iamUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${stsData.access_token}`,
      'Content-Type': 'application/json',
    },
    signal: AbortSignal.timeout(6000),
    body: JSON.stringify({
      scope: ['https://www.googleapis.com/auth/datastore'],
      lifetime: '3600s',
    }),
  });

  if (!iamRes.ok) {
    throw new Error(`Unable to impersonate ${modeLabel} Firestore service account.`);
  }
  const iamData = (await iamRes.json()) as { accessToken?: string };
  if (!iamData.accessToken) {
    throw new Error('IAM Credentials returned no Firestore access token.');
  }

  return iamData.accessToken;
}

export async function getFirestoreAdminToken(): Promise<string> {
  if (process.env.VERCEL_ENV !== 'production') {
    assertSafePaymentEnvironment();
    if (getPaymentProjectId() !== 'wr-smile-test') {
      throw new Error('Keyless OIDC sandbox authentication is restricted to wr-smile-test.');
    }
    return exchangeVercelOidcForFirestoreToken(getSandboxOidcConfig(), 'sandbox');
  }

  assertSafePaymentEnvironment();
  if (process.env.PAYMENT_AUTH_MODE === 'oidc') {
    return exchangeVercelOidcForFirestoreToken(getProductionOidcConfig(), 'production');
  }
  if (!process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()) {
    if (hasOidcEnvConfigured()) {
      return exchangeVercelOidcForFirestoreToken(getProductionOidcConfig(), 'production');
    }
    throw new Error('Server order storage is not configured.');
  }

  const account = serviceAccount();
  const now = Math.floor(Date.now() / 1000);
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const header = encode({ alg: 'RS256', typ: 'JWT' });
  const claim = encode({
    iss: account.client_email,
    scope: 'https://www.googleapis.com/auth/datastore',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  });
  const payload = `${header}.${claim}`;
  const signingKey = createPrivateKey({
    key: normalizePrivateKeyPem(account.private_key),
    format: 'pem',
  });
  const signature = createSign('RSA-SHA256').update(payload).end().sign(signingKey, 'base64url');
  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion: `${payload}.${signature}`,
  });
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    signal: AbortSignal.timeout(6000),
    body,
  });
  if (!response.ok) throw new Error('Unable to authorize server order storage.');
  const data = (await response.json()) as { access_token?: string };
  if (!data.access_token) throw new Error('Unable to authorize server order storage.');
  return data.access_token;
}

type FieldValue = {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  nullValue?: null;
  arrayValue?: { values: FieldValue[] };
  mapValue?: { fields: Record<string, FieldValue> };
};

function toFieldValue(value: unknown): FieldValue {
  if (value === null) return { nullValue: null };
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Number.isSafeInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  }
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toFieldValue) } };
  if (typeof value === 'object' && value !== null) {
    return { mapValue: { fields: toFields(value as Record<string, unknown>) } };
  }
  throw new Error('Unsupported order data.');
}

function toFields(data: Record<string, unknown>): Record<string, FieldValue> {
  return Object.fromEntries(
    Object.entries(data)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => [key, toFieldValue(value)])
  );
}

/** Create a server-controlled record only once; repeated requests cannot overwrite it. */
export async function createOrderRecord(
  orderId: string,
  data: Record<string, unknown>,
  accessToken: string
): Promise<'created' | 'exists'> {
  if (!/^[A-Za-z0-9_-]{6,100}$/.test(orderId)) throw new Error('Invalid order identifier.');
  const url = `${getPaymentFirestoreRoot()}/orders/${encodeURIComponent(orderId)}?currentDocument.exists=false`;
  const response = await fetch(url, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: toFields(data) }),
  });
  if (response.status === 409 || response.status === 412) return 'exists';
  if (!response.ok) throw new Error('Unable to save the order.');
  return 'created';
}

/** Create a non-PII cross-device tracking projection for server-captured orders. */
export async function syncOrderTrackingFromServer(
  orderId: string,
  order: {
    customerPhone: string;
    status: string;
    total: number;
    paymentMethod: 'cod' | 'paypal';
    paymentStatus: 'unpaid' | 'paid';
    createdAt: string;
    items: Array<Record<string, unknown>>;
  },
  accessToken: string
): Promise<void> {
  if (!/^[A-Za-z0-9_-]{6,100}$/.test(orderId)) return;
  const digits = order.customerPhone.replace(/\D/g, '');
  const normalizedPhone = digits.length >= 9 ? digits.slice(-9) : digits;
  if (!normalizedPhone) return;

  const phoneHash = createHash('sha256')
    .update(`${orderId}:${normalizedPhone}`)
    .digest('hex');

  const itemsSummary = order.items.slice(0, 100).map((item) => ({
    title: String(item.title || 'Product').slice(0, 200),
    qty: Math.max(1, Math.floor(Number(item.qty) || 1)),
    price_retail: Math.round(Number(item.price_retail) || 0),
    ...(typeof item.selectedSize === 'string' && item.selectedSize ? { selectedSize: item.selectedSize } : {}),
    ...(typeof item.selectedColor === 'string' && item.selectedColor ? { selectedColor: item.selectedColor } : {}),
    ...(typeof item.selectedMaterial === 'string' && item.selectedMaterial ? { selectedMaterial: item.selectedMaterial } : {}),
  }));

  const url = `${getPaymentFirestoreRoot()}/orderTracking/${encodeURIComponent(orderId)}?currentDocument.exists=false`;
  await fetch(url, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fields: toFields({
        orderId,
        phoneHash,
        status: order.status,
        total: Math.round(order.total),
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        itemsSummary,
        createdAt: order.createdAt,
        updatedAt: new Date().toISOString(),
      }),
    }),
  }).catch(() => {
    // Tracking projection is best-effort and must not block paid order confirmation
  });
}

export async function getOrderRecord(
  orderId: string,
  accessToken: string
): Promise<Record<string, unknown> | null> {
  if (!/^[A-Za-z0-9_-]{6,100}$/.test(orderId)) throw new Error('Invalid order identifier.');
  const response = await fetch(`${getPaymentFirestoreRoot()}/orders/${encodeURIComponent(orderId)}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Unable to verify the saved order.');
  const data = (await response.json()) as { fields?: Parameters<typeof decodeFields>[0] };
  if (!data.fields) throw new Error('Invalid saved order.');
  return decodeFields(data.fields);
}

export async function createPaymentIntent(
  orderId: string,
  data: Record<string, unknown>,
  accessToken: string
): Promise<void> {
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(orderId)) throw new Error('Invalid payment identifier.');
  const url = `${getPaymentFirestoreRoot()}/paymentIntents/${encodeURIComponent(orderId)}?currentDocument.exists=false`;
  const response = await fetch(url, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: toFields(data) }),
  });
  if (!response.ok) throw new Error('Unable to save payment details.');
}

export async function getPaymentIntent(
  orderId: string,
  accessToken: string
): Promise<Record<string, unknown> | null> {
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(orderId)) throw new Error('Invalid payment identifier.');
  const response = await fetch(`${getPaymentFirestoreRoot()}/paymentIntents/${encodeURIComponent(orderId)}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Unable to retrieve payment details.');
  const data = (await response.json()) as { fields?: Parameters<typeof decodeFields>[0] };
  if (!data.fields) throw new Error('Invalid payment details.');
  return decodeFields(data.fields);
}

/**
 * Best-effort server-side stock decrement on first idempotent PayPal capture.
 * Clamps stock at 0 and marks the saved order with stockDeducted=true when updated.
 */
export async function deductProductStockFromServer(
  items: unknown,
  orderId: string,
  accessToken: string
): Promise<void> {
  if (!Array.isArray(items) || items.length === 0) return;
  const qtyByProductId = new Map<string, number>();
  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const productId = typeof item.id === 'string' ? item.id.trim() : '';
    const qty = typeof item.qty === 'number' && Number.isFinite(item.qty) ? Math.floor(item.qty) : 0;
    if (!/^[A-Za-z0-9_-]{2,100}$/.test(productId) || qty <= 0) continue;
    qtyByProductId.set(productId, (qtyByProductId.get(productId) || 0) + qty);
  }
  if (qtyByProductId.size === 0) return;

  const root = getPaymentFirestoreRoot();
  let anyUpdated = false;
  for (const [productId, qtyToDeduct] of qtyByProductId.entries()) {
    try {
      const productUrl = `${root}/products/${encodeURIComponent(productId)}`;
      const readRes = await fetch(productUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(4000),
      });
      if (!readRes.ok) continue;
      const docData = (await readRes.json()) as { fields?: Parameters<typeof decodeFields>[0] };
      if (!docData.fields) continue;
      const decoded = decodeFields(docData.fields);
      if (typeof decoded.stock !== 'number' || !Number.isFinite(decoded.stock)) continue;
      const nextStock = Math.max(0, Math.round(decoded.stock) - qtyToDeduct);
      const patchRes = await fetch(
        `${productUrl}?updateMask.fieldPaths=stock&updateMask.fieldPaths=updatedAt`,
        {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(4000),
          body: JSON.stringify({
            fields: toFields({
              stock: nextStock,
              updatedAt: new Date().toISOString(),
            }),
          }),
        }
      );
      if (patchRes.ok) anyUpdated = true;
    } catch {
      // Stock sync is best-effort and must never block confirmed PayPal order completion
    }
  }

  if (anyUpdated && /^[A-Za-z0-9_-]{6,100}$/.test(orderId)) {
    await fetch(`${root}/orders/${encodeURIComponent(orderId)}?updateMask.fieldPaths=stockDeducted`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(3000),
      body: JSON.stringify({ fields: toFields({ stockDeducted: true }) }),
    }).catch(() => {
      // Best-effort marker update
    });
  }
}

/**
 * Best-effort server-side Google Workspace Sheet order sync on first PayPal capture.
 */
export async function syncPaidOrderToWorkspaceFromServer(
  orderId: string,
  order: Record<string, unknown>,
  accessToken: string
): Promise<void> {
  try {
    const settingsRes = await fetch(`${getPaymentFirestoreRoot()}/settings/whatsapp`, {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(4000),
    });
    if (!settingsRes.ok) return;
    const settingsDoc = (await settingsRes.json()) as { fields?: Parameters<typeof decodeFields>[0] };
    if (!settingsDoc.fields) return;
    const settings = decodeFields(settingsDoc.fields);
    if (settings.googleSheetsSyncEnabled !== true) return;
    const rawWebhook = typeof settings.googleSheetsWebhookUrl === 'string' ? settings.googleSheetsWebhookUrl.trim() : '';
    if (!rawWebhook) return;
    const parsed = new URL(rawWebhook);
    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol !== 'https:' || (host !== 'script.google.com' && host !== 'script.googleusercontent.com')) {
      return;
    }
    await fetch(parsed.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      redirect: 'follow',
      signal: AbortSignal.timeout(6000),
      body: JSON.stringify({
        source: 'wr-smile-supplies',
        event: 'order.upsert',
        timestamp: new Date().toISOString(),
        order: { id: orderId, ...order },
      }),
    });
  } catch {
    // Google Workspace sync is best-effort and must never fail confirmed PayPal capture
  }
}
