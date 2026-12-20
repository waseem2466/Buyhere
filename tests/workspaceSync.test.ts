import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST as workspaceSyncPost, assertSafeGoogleAppsScriptUrl } from '../api/workspace/sync';

describe('Google Workspace sync handler', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('validates Google Apps Script webhooks and forwards verified sync events safely', async () => {
    expect(() => assertSafeGoogleAppsScriptUrl('http://script.google.com/macros/s/abc/exec')).toThrow(/HTTPS/);
    expect(() => assertSafeGoogleAppsScriptUrl('https://evil.example/hook')).toThrow(/script\.google\.com/);

    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('identitytoolkit.googleapis.com')) {
        return {
          ok: true,
          json: async () => ({
            users: [{ localId: 'admin_1', email: 'waseemkhan2466@gmail.com', emailVerified: true }],
          }),
        };
      }
      return { ok: true, json: async () => ({ ok: true }) };
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await workspaceSyncPost(
      new Request('https://smileandsupplies.vercel.app/api/workspace/sync', {
        method: 'POST',
        headers: { Authorization: 'Bearer admin-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: 'product.upsert',
          webhookUrl: 'https://script.google.com/macros/s/test123/exec',
          product: { id: 'p1', title: 'Drill' },
        }),
      })
    );
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toBe('https://script.google.com/macros/s/test123/exec');
  });
});
