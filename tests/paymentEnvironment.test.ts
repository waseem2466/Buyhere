import { afterEach, expect, it, vi } from 'vitest';
import { assertSafePaymentEnvironment, getPaymentProjectId } from '../api/paypal/_environment';

afterEach(() => vi.unstubAllEnvs());
it('blocks non-production payment requests without sandbox configuration', () => {
  vi.stubEnv('VERCEL_ENV', 'preview');
  vi.stubEnv('PAYPAL_ENVIRONMENT', 'live');
  expect(() => assertSafePaymentEnvironment()).toThrow('PAYPAL_ENVIRONMENT=sandbox');
  vi.stubEnv('VERCEL_ENV', 'development');
  expect(() => assertSafePaymentEnvironment()).toThrow('PAYPAL_ENVIRONMENT=sandbox');
  vi.stubEnv('VERCEL_ENV', 'production');
  expect(() => assertSafePaymentEnvironment()).not.toThrow();
});
it('selects only the explicitly configured sandbox project for non-production', () => {
  vi.stubEnv('VERCEL_ENV', 'preview');
  vi.stubEnv('PAYPAL_ENVIRONMENT', 'sandbox');
  vi.stubEnv('PAYMENT_TEST_FIREBASE_PROJECT_ID', 'wr-web-fec66');
  expect(() => getPaymentProjectId()).toThrow();
  vi.stubEnv('PAYMENT_TEST_FIREBASE_PROJECT_ID', 'wr-smile-test');
  expect(getPaymentProjectId()).toBe('wr-smile-test');
  expect(() => assertSafePaymentEnvironment()).toThrow();
});
