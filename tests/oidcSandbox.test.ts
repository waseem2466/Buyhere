import { afterEach, expect, it, vi } from 'vitest';

vi.mock('@vercel/functions/oidc', () => ({ getVercelOidcToken: vi.fn().mockResolvedValue('test-oidc') }));
import { getVercelOidcToken } from '@vercel/functions/oidc';
import { getFirestoreAdminToken } from '../api/paypal/_firestoreAdmin';

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

it('uses the test provider audience and exchanges credentials for the test service account', async () => {
  const vars = { VERCEL_ENV: 'preview', PAYPAL_ENVIRONMENT: 'sandbox', PAYMENT_TEST_FIREBASE_PROJECT_ID: 'wr-smile-test', VITE_FIREBASE_TARGET: 'test', GCP_PROJECT_NUMBER: '183940319383', GCP_WORKLOAD_IDENTITY_POOL_ID: 'test', GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID: 'vercel', GCP_SERVICE_ACCOUNT_EMAIL: 'vercel-paypal-test@wr-smile-test.iam.gserviceaccount.com', FIREBASE_SERVICE_ACCOUNT_JSON: '' };
  for (const [key, value] of Object.entries(vars)) vi.stubEnv(key, value);
  const fetchMock = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ access_token: 'federated-token' }) }).mockResolvedValueOnce({ ok: true, json: async () => ({ accessToken: 'firestore-token' }) });
  vi.stubGlobal('fetch', fetchMock);
  await expect(getFirestoreAdminToken()).resolves.toBe('firestore-token');
  expect(getVercelOidcToken).toHaveBeenCalledWith({ audience: 'https://iam.googleapis.com/projects/183940319383/locations/global/workloadIdentityPools/test/providers/vercel' });
  expect(fetchMock.mock.calls[0][0]).toBe('https://sts.googleapis.com/v1/token');
  expect(fetchMock.mock.calls[1][0]).toContain('vercel-paypal-test%40wr-smile-test.iam.gserviceaccount.com:generateAccessToken');
});
