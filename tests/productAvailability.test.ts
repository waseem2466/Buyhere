import { beforeEach, describe, expect, it, vi } from 'vitest';
const firestore = vi.hoisted(() => ({ getDocs: vi.fn(), collection: vi.fn(), query: vi.fn(), where: vi.fn() }));
vi.mock('firebase/firestore', () => firestore);
vi.mock('../firebase', () => ({ db: {}, auth: { currentUser: null } }));
import { storeService } from '../services/storeService';
const cached = { id: 'p', slug: 'sample', title: 'Sample', status: 'active' };
describe('product lookup', () => {
  let stored: Record<string, string>;
  beforeEach(() => {
    stored = { cached_products: JSON.stringify([cached]) };
    vi.stubGlobal('localStorage', { getItem: (key: string) => stored[key] ?? null, setItem: (key: string, value: string) => { stored[key] = value; } });
    firestore.getDocs.mockReset();
  });
  it('does not revive a deleted product when the live catalog says it is missing', async () => {
    firestore.getDocs.mockResolvedValue({ docs: [], metadata: { fromCache: false } });
    expect(await storeService.getProductBySlug('sample')).toBeUndefined();
  });
  it('uses stored product details when offline', async () => {
    firestore.getDocs.mockRejectedValue(new Error('offline'));
    expect(await storeService.getProductBySlug('sample')).toMatchObject({ id: 'p' });
  });
  it('reports an unavailable product when offline without saved data', async () => {
    stored = {};
    firestore.getDocs.mockRejectedValue(new Error('offline'));
    await expect(storeService.getProductBySlug('sample')).rejects.toThrow('Unable to load this product');
  });
});
