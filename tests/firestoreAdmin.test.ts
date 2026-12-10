import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createOrderRecord, getFirestoreAdminToken } from '../api/paypal/_firestoreAdmin';

describe('server order storage credentials', () => {
  beforeEach(() => vi.stubEnv('VERCEL_ENV', 'production'));
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  it('fails closed when credentials are not configured', async () => {
    vi.stubEnv('FIREBASE_SERVICE_ACCOUNT_JSON', '');
    await expect(getFirestoreAdminToken()).rejects.toThrow('Server order storage is not configured.');
  });
  it('rejects credentials for a different Firebase project', async () => {
    vi.stubEnv('FIREBASE_SERVICE_ACCOUNT_JSON', JSON.stringify({ client_email: 'service@example.com', private_key: 'not-a-key', project_id: 'wrong-project' }));
    await expect(getFirestoreAdminToken()).rejects.toThrow('configuration is invalid');
  });
  it('uses a create-only precondition to prevent overwriting an existing order', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 409 });
    vi.stubGlobal('fetch', fetchMock);
    await expect(createOrderRecord('PAYPAL123', { total: 1000 }, 'test-token')).resolves.toBe('exists');
    expect(fetchMock.mock.calls[0][0]).toContain('currentDocument.exists=false');
  });
});
