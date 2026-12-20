const PRODUCTION_PROJECT_ID = 'wr-web-fec66';
const SANDBOX_PROJECT_ID = 'wr-smile-test';

export interface OidcFederationConfig {
  projectNumber: string;
  poolId: string;
  providerId: string;
  serviceAccountEmail: string;
}

export function isSandboxPaymentMode(): boolean {
  return process.env.VERCEL_ENV !== 'production';
}

/** Validate and return the Google Cloud Workload Identity config for sandbox previews. */
export function getSandboxOidcConfig(): OidcFederationConfig {
  const projectNumber = process.env.GCP_PROJECT_NUMBER?.trim() || '';
  const poolId = process.env.GCP_WORKLOAD_IDENTITY_POOL_ID?.trim() || '';
  const providerId = process.env.GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID?.trim() || '';
  const serviceAccountEmail = process.env.GCP_SERVICE_ACCOUNT_EMAIL?.trim() || '';

  if (!/^\d{6,20}$/.test(projectNumber)) {
    throw new Error('Test payments are unavailable until an isolated test database is configured.');
  }
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(poolId) || !/^[A-Za-z0-9_-]{1,64}$/.test(providerId)) {
    throw new Error('Test payments are unavailable until an isolated test database is configured.');
  }
  const expectedSuffix = `@${SANDBOX_PROJECT_ID}.iam.gserviceaccount.com`;
  if (!serviceAccountEmail.toLowerCase().endsWith(expectedSuffix) || serviceAccountEmail.includes('/')) {
    throw new Error('Sandbox service account must belong strictly to the isolated wr-smile-test project.');
  }

  return {
    projectNumber,
    poolId,
    providerId,
    serviceAccountEmail,
  };
}

/** Fail closed unless the active deployment uses strictly isolated credentials for its target database. */
export function assertSafePaymentEnvironment(): void {
  if (process.env.VERCEL_ENV === 'production') {
    const projectId = getPaymentProjectId();
    if (projectId !== PRODUCTION_PROJECT_ID) {
      throw new Error('Production payments must target the live Firebase project.');
    }
    return;
  }

  if (process.env.PAYPAL_ENVIRONMENT?.toLowerCase() !== 'sandbox') {
    throw new Error('Non-production payments require PAYPAL_ENVIRONMENT=sandbox.');
  }
  if (process.env.PAYMENT_TEST_FIREBASE_PROJECT_ID !== SANDBOX_PROJECT_ID) {
    throw new Error('Test payments are unavailable until an isolated test database is configured.');
  }
  if (process.env.VITE_FIREBASE_TARGET && process.env.VITE_FIREBASE_TARGET !== 'test') {
    throw new Error('Client Firebase target must be set to test for sandbox payments.');
  }
  if (process.env.VERCEL_ENV === 'preview' && process.env.VITE_FIREBASE_TARGET !== 'test') {
    throw new Error('Preview sandbox deployments must set VITE_FIREBASE_TARGET=test.');
  }

  // Enforce keyless Workload Identity OIDC config and reject live credentials in sandbox.
  if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.includes(PRODUCTION_PROJECT_ID)) {
    throw new Error('Production Firebase service account credentials are not allowed in sandbox.');
  }
  getSandboxOidcConfig();
}

/** Keep catalogue and order-storage requests scoped to the chosen Firebase project. */
export function getPaymentProjectId(): string {
  if (process.env.VERCEL_ENV === 'production') return PRODUCTION_PROJECT_ID;
  if (
    process.env.PAYMENT_TEST_FIREBASE_PROJECT_ID === SANDBOX_PROJECT_ID &&
    process.env.PAYPAL_ENVIRONMENT?.toLowerCase() === 'sandbox'
  ) {
    return SANDBOX_PROJECT_ID;
  }
  throw new Error('An isolated sandbox Firebase project is required.');
}

export function getPaymentFirestoreRoot(): string {
  return `https://firestore.googleapis.com/v1/projects/${getPaymentProjectId()}/databases/(default)/documents`;
}

/** Resolve non-payment Firestore REST routes so preview branches stay isolated from production data. */
export function getPublicFirestoreProjectId(): string {
  if (process.env.VERCEL_ENV === 'production') {
    return PRODUCTION_PROJECT_ID;
  }
  if (
    process.env.PAYMENT_TEST_FIREBASE_PROJECT_ID === SANDBOX_PROJECT_ID ||
    process.env.VERCEL_ENV === 'preview' ||
    process.env.VERCEL_GIT_COMMIT_REF === 'paypal-sandbox'
  ) {
    return SANDBOX_PROJECT_ID;
  }
  return (
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
    PRODUCTION_PROJECT_ID
  );
}
