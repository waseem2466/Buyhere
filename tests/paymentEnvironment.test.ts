import { afterEach, expect, it, vi } from 'vitest';
import {
  assertSafePaymentEnvironment,
  getPaymentProjectId,
  getPublicFirestoreProjectId,
} from '../api/paypal/_environment';

afterEach(() => vi.unstubAllEnvs());

it('blocks unconfigured or live preview/dev payment requests cleanly', () => {
  vi.stubEnv('VERCEL_ENV', 'preview');
  expect(() => assertSafePaymentEnvironment()).toThrow();
  expect(getPublicFirestoreProjectId()).toBe('wr-smile-test');

  vi.stubEnv('VERCEL_ENV', 'development');
  expect(() => assertSafePaymentEnvironment()).toThrow();

  vi.stubEnv('VERCEL_ENV', 'production');
  expect(() => assertSafePaymentEnvironment()).not.toThrow();
});

it('isolates preview sandbox strictly to wr-smile-test with keyless OIDC configuration', () => {
  vi.stubEnv('VERCEL_ENV', 'preview');
  vi.stubEnv('PAYPAL_ENVIRONMENT', 'sandbox');
  vi.stubEnv('PAYMENT_TEST_FIREBASE_PROJECT_ID', 'wr-web-fec66');
  expect(() => getPaymentProjectId()).toThrow();

  vi.stubEnv('PAYMENT_TEST_FIREBASE_PROJECT_ID', 'wr-smile-test');
  vi.stubEnv('VITE_FIREBASE_TARGET', 'test');
  vi.stubEnv('GCP_PROJECT_NUMBER', '123456789012');
  vi.stubEnv('GCP_WORKLOAD_IDENTITY_POOL_ID', 'test');
  vi.stubEnv('GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID', 'vercel');

  // Rejects a service account belonging to the live production project
  vi.stubEnv('GCP_SERVICE_ACCOUNT_EMAIL', 'vercel-paypal@wr-web-fec66.iam.gserviceaccount.com');
  expect(() => assertSafePaymentEnvironment()).toThrow(/wr-smile-test/);

  // Rejects live PayPal mode inside preview
  vi.stubEnv('GCP_SERVICE_ACCOUNT_EMAIL', 'vercel-paypal-test@wr-smile-test.iam.gserviceaccount.com');
  vi.stubEnv('PAYPAL_ENVIRONMENT', 'live');
  expect(() => assertSafePaymentEnvironment()).toThrow(/sandbox/);

  // Accepts isolated sandbox + wr-smile-test + keyless OIDC identity
  vi.stubEnv('PAYPAL_ENVIRONMENT', 'sandbox');
  expect(getPaymentProjectId()).toBe('wr-smile-test');
  expect(getPublicFirestoreProjectId()).toBe('wr-smile-test');
  expect(() => assertSafePaymentEnvironment()).not.toThrow();
});

it('never routes production traffic to the test project', () => {
  vi.stubEnv('VERCEL_ENV', 'production');
  vi.stubEnv('PAYMENT_TEST_FIREBASE_PROJECT_ID', 'wr-smile-test');
  expect(getPaymentProjectId()).toBe('wr-web-fec66');
  expect(getPublicFirestoreProjectId()).toBe('wr-web-fec66');

  // Rejects sandbox OIDC service accounts on production
  vi.stubEnv('GCP_SERVICE_ACCOUNT_EMAIL', 'vercel-paypal-test@wr-smile-test.iam.gserviceaccount.com');
  expect(() => assertSafePaymentEnvironment()).toThrow(/Sandbox credentials are not allowed/i);

  // Allows live OIDC service accounts strictly scoped to wr-web-fec66
  vi.stubEnv('GCP_PROJECT_NUMBER', '386363692786');
  vi.stubEnv('GCP_WORKLOAD_IDENTITY_POOL_ID', 'prod-pool');
  vi.stubEnv('GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID', 'vercel');
  vi.stubEnv('GCP_SERVICE_ACCOUNT_EMAIL', 'vercel-paypal-live@wr-web-fec66.iam.gserviceaccount.com');
  expect(() => assertSafePaymentEnvironment()).not.toThrow();
});
