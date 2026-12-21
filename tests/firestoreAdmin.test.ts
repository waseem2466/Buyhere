import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@vercel/functions/oidc', () => ({
  getVercelOidcToken: vi.fn(),
}));

import { generateKeyPairSync } from 'node:crypto';
import { getVercelOidcToken } from '@vercel/functions/oidc';
import {
  createOrderRecord,
  deductProductStockFromServer,
  getFirestoreAdminToken,
  normalizePrivateKeyPem,
  syncPaidOrderToWorkspaceFromServer,
} from '../api/paypal/_firestoreAdmin';

describe('server order storage credentials', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('VERCEL_ENV', 'production');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('fails closed in production when JSON credentials are not configured', async () => {
    vi.stubEnv('FIREBASE_SERVICE_ACCOUNT_JSON', '');
    await expect(getFirestoreAdminToken()).rejects.toThrow('Server order storage is not configured.');
  });

  it('rejects credentials for a different Firebase project', async () => {
    vi.stubEnv(
      'FIREBASE_SERVICE_ACCOUNT_JSON',
      JSON.stringify({ client_email: 'service@example.com', private_key: 'not-a-key', project_id: 'wrong-project' })
    );
    await expect(getFirestoreAdminToken()).rejects.toThrow('configuration is invalid');
  });

  it('uses the production OIDC connection when explicitly selected even if a legacy key exists', async () => {
    const vars = { PAYMENT_AUTH_MODE: 'oidc', FIREBASE_SERVICE_ACCOUNT_JSON: 'legacy-invalid-key', GCP_PROJECT_NUMBER: '386363692786', GCP_WORKLOAD_IDENTITY_POOL_ID: 'prod', GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID: 'vercel', GCP_SERVICE_ACCOUNT_EMAIL: 'vercel-paypal-prod@wr-web-fec66.iam.gserviceaccount.com' };
    for (const [key, value] of Object.entries(vars)) vi.stubEnv(key, value);
    vi.mocked(getVercelOidcToken).mockResolvedValueOnce('test-oidc');
    const fetchMock = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ access_token: 'federated' }) }).mockResolvedValueOnce({ ok: true, json: async () => ({ accessToken: 'firestore' }) });
    vi.stubGlobal('fetch', fetchMock);
    await expect(getFirestoreAdminToken()).resolves.toBe('firestore');
    expect(fetchMock.mock.calls[1][0]).toContain('vercel-paypal-prod%40wr-web-fec66.iam.gserviceaccount.com:generateAccessToken');
  });

  it('normalizes double-escaped and single-line PEM private keys for JWT signing in production', async () => {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const rawPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    const doubleEscapedPem = rawPem.replace(/\n/g, '\\n');
    const flattenedPem = rawPem.replace(/\n/g, ' ');

    expect(normalizePrivateKeyPem(flattenedPem)).toContain('-----BEGIN PRIVATE KEY-----\n');

    vi.stubEnv(
      'FIREBASE_SERVICE_ACCOUNT_JSON',
      JSON.stringify({
        client_email: 'firebase-adminsdk@wr-web-fec66.iam.gserviceaccount.com',
        private_key: doubleEscapedPem,
        project_id: 'wr-web-fec66',
      })
    );

    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ access_token: 'prod-jwt-access-token' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(getFirestoreAdminToken()).resolves.toBe('prod-jwt-access-token');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('https://oauth2.googleapis.com/token');
  });

  it('exchanges Vercel OIDC JWT for a scoped wr-smile-test access token in sandbox preview', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('PAYPAL_ENVIRONMENT', 'sandbox');
    vi.stubEnv('PAYMENT_TEST_FIREBASE_PROJECT_ID', 'wr-smile-test');
    vi.stubEnv('VITE_FIREBASE_TARGET', 'test');
    vi.stubEnv('GCP_PROJECT_NUMBER', '123456789012');
    vi.stubEnv('GCP_WORKLOAD_IDENTITY_POOL_ID', 'test');
    vi.stubEnv('GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID', 'vercel');
    vi.stubEnv('GCP_SERVICE_ACCOUNT_EMAIL', 'vercel-paypal-test@wr-smile-test.iam.gserviceaccount.com');

    vi.mocked(getVercelOidcToken).mockResolvedValueOnce('header.oidc.jwt');

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ access_token: 'sts-federated-token' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ accessToken: 'iam-scoped-datastore-token' }) });
    vi.stubGlobal('fetch', fetchMock);

    const token = await getFirestoreAdminToken();
    expect(token).toBe('iam-scoped-datastore-token');
    expect(getVercelOidcToken).toHaveBeenCalledWith({
      audience: 'https://iam.googleapis.com/projects/123456789012/locations/global/workloadIdentityPools/test/providers/vercel',
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe('https://sts.googleapis.com/v1/token');
    const stsParams = String(fetchMock.mock.calls[0][1]?.body || '');
    expect(stsParams).toContain('projects%2F123456789012%2Flocations%2Fglobal%2FworkloadIdentityPools%2Ftest%2Fproviders%2Fvercel');

    expect(fetchMock.mock.calls[1][0]).toBe(
      'https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/vercel-paypal-test%40wr-smile-test.iam.gserviceaccount.com:generateAccessToken'
    );
  });

  it('rejects sandbox keyless auth when target project or service account points to live project', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('PAYPAL_ENVIRONMENT', 'sandbox');
    vi.stubEnv('PAYMENT_TEST_FIREBASE_PROJECT_ID', 'wr-smile-test');
    vi.stubEnv('VITE_FIREBASE_TARGET', 'test');
    vi.stubEnv('GCP_PROJECT_NUMBER', '123456789012');
    vi.stubEnv('GCP_WORKLOAD_IDENTITY_POOL_ID', 'test');
    vi.stubEnv('GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID', 'vercel');
    vi.stubEnv('GCP_SERVICE_ACCOUNT_EMAIL', 'live@wr-web-fec66.iam.gserviceaccount.com');

    await expect(getFirestoreAdminToken()).rejects.toThrow(/wr-smile-test/);
  });

  it('fails closed when Vercel OIDC token is missing in sandbox preview', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('PAYPAL_ENVIRONMENT', 'sandbox');
    vi.stubEnv('PAYMENT_TEST_FIREBASE_PROJECT_ID', 'wr-smile-test');
    vi.stubEnv('VITE_FIREBASE_TARGET', 'test');
    vi.stubEnv('GCP_PROJECT_NUMBER', '123456789012');
    vi.stubEnv('GCP_WORKLOAD_IDENTITY_POOL_ID', 'test');
    vi.stubEnv('GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID', 'vercel');
    vi.stubEnv('GCP_SERVICE_ACCOUNT_EMAIL', 'vercel-paypal-test@wr-smile-test.iam.gserviceaccount.com');

    vi.mocked(getVercelOidcToken).mockRejectedValueOnce(new Error('No OIDC token'));

    await expect(getFirestoreAdminToken()).rejects.toThrow(/Vercel OIDC token is unavailable/i);
  });

  it('uses a create-only precondition to prevent overwriting an existing order', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 409 });
    vi.stubGlobal('fetch', fetchMock);
    await expect(createOrderRecord('PAYPAL123', { total: 1000 }, 'test-token')).resolves.toBe('exists');
    expect(fetchMock.mock.calls[0][0]).toContain('currentDocument.exists=false');
  });

  it('supports keyless Vercel OIDC authentication in production strictly for wr-web-fec66', async () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    vi.stubEnv('FIREBASE_SERVICE_ACCOUNT_JSON', '');
    vi.stubEnv('GCP_PROJECT_NUMBER', '386363692786');
    vi.stubEnv('GCP_WORKLOAD_IDENTITY_POOL_ID', 'prod-pool');
    vi.stubEnv('GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID', 'vercel');
    vi.stubEnv('GCP_SERVICE_ACCOUNT_EMAIL', 'vercel-paypal-live@wr-web-fec66.iam.gserviceaccount.com');

    vi.mocked(getVercelOidcToken).mockResolvedValueOnce('header.prod-oidc.jwt');
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ access_token: 'sts-prod-token' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ accessToken: 'iam-prod-datastore-token' }) });
    vi.stubGlobal('fetch', fetchMock);

    await expect(getFirestoreAdminToken()).resolves.toBe('iam-prod-datastore-token');
    expect(fetchMock.mock.calls[1][0]).toContain('vercel-paypal-live%40wr-web-fec66.iam.gserviceaccount.com:generateAccessToken');
  });

  it('deducts product stock once and marks the order stockDeducted=true', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ fields: { stock: { integerValue: '3' } } }),
      })
      .mockResolvedValueOnce({ ok: true, json: async () => ({}) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({}) });
    vi.stubGlobal('fetch', fetchMock);

    await deductProductStockFromServer(
      [
        { id: 'prod_1', qty: 2 },
        { id: 'prod_1', qty: 3 },
      ],
      'paypal_ORDER999',
      'admin-token'
    );

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(String(fetchMock.mock.calls[0][0])).toContain('/products/prod_1');
    expect(String(fetchMock.mock.calls[1][0])).toContain('/products/prod_1?updateMask.fieldPaths=stock');
    const stockBody = JSON.parse(String(fetchMock.mock.calls[1][1]?.body || '{}'));
    expect(stockBody.fields.stock.integerValue).toBe('0');
    expect(String(fetchMock.mock.calls[2][0])).toContain('/orders/paypal_ORDER999?updateMask.fieldPaths=stockDeducted');
  });

  it('syncs a captured order only to a valid Google Apps Script webhook when enabled', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          fields: {
            googleSheetsSyncEnabled: { booleanValue: true },
            googleSheetsWebhookUrl: { stringValue: 'https://script.google.com/macros/s/abc123/exec' },
          },
        }),
      })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ ok: true }) });
    vi.stubGlobal('fetch', fetchMock);

    await syncPaidOrderToWorkspaceFromServer('paypal_ORDER999', { total: 3500, paymentMethod: 'paypal' }, 'admin-token');

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toBe('https://script.google.com/macros/s/abc123/exec');
    const webhookBody = JSON.parse(String(fetchMock.mock.calls[1][1]?.body || '{}'));
    expect(webhookBody.event).toBe('order.upsert');
    expect(webhookBody.order.id).toBe('paypal_ORDER999');
  });
});
