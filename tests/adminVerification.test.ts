import { afterEach, describe, expect, it, vi } from 'vitest';
import { verifyAdminFirebaseToken } from '../api/importer/_security';

afterEach(() => vi.unstubAllGlobals());
describe('verified administrator email', () => {
  it('rejects an unverified allowlisted email without a UID grant', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ users: [{ localId: 'user1', email: 'admin@wrsmile.com', emailVerified: false }] }) }).mockResolvedValueOnce({ ok: false }));
    const result = await verifyAdminFirebaseToken(new Request('https://example.com', { headers: { Authorization: 'Bearer token' } }));
    expect(result).toMatchObject({ ok: false, status: 403 });
  });
  it('allows a verified allowlisted email', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ users: [{ localId: 'user1', email: 'admin@wrsmile.com', emailVerified: true }] }) }));
    const result = await verifyAdminFirebaseToken(new Request('https://example.com', { headers: { Authorization: 'Bearer token' } }));
    expect(result).toMatchObject({ ok: true, uid: 'user1' });
  });
});
