import { beforeEach, describe, expect, it, vi } from 'vitest';

const firestore = vi.hoisted(() => ({ getDocs: vi.fn(), collection: vi.fn(() => ({})) }));
vi.mock('firebase/firestore', () => firestore);
vi.mock('../firebase', () => ({ db: {}, auth: { currentUser: null } }));
import { storeService } from '../services/storeService';

const product = { id: 'p1', slug: 'test-product', title: 'Test product', status: 'active' };
const snapshot = (products: typeof product[], fromCache = false) => ({
  metadata: { fromCache },
  forEach: (visit: (doc: { id: string; data: () => typeof product }) => void) =>
    products.forEach((item) => visit({ id: item.id, data: () => item })),
});

describe('catalog availability', () => {
  let storage: Record<string, string>;
  beforeEach(() => {
    storage = {};
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage[key] ?? null,
      setItem: (key: string, value: string) => { storage[key] = value; },
    });
    firestore.getDocs.mockReset();
  });

  it('reports a live empty catalog without inserting demo products', async () => {
    firestore.getDocs.mockResolvedValue(snapshot([]));
    expect(await storeService.getProductsWithStatus()).toEqual({ products: [], source: 'live' });
  });

  it('reports a saved catalog when the live request fails', async () => {
    storage.cached_products = JSON.stringify([product]);
    firestore.getDocs.mockRejectedValue(new Error('offline'));
    const result = await storeService.getProductsWithStatus();
    expect(result.source).toBe('cache');
    expect(result.products).toHaveLength(1);
  });

  it('does not substitute demo products when there is no saved catalog', async () => {
    firestore.getDocs.mockRejectedValue(new Error('offline'));
    expect(await storeService.getProductsWithStatus()).toEqual({ products: [], source: 'unavailable' });
  });

  it('identifies Firestore cached results as saved data', async () => {
    firestore.getDocs.mockResolvedValue(snapshot([product], true));
    expect((await storeService.getProductsWithStatus()).source).toBe('cache');
  });
  it('uses saved products when Firestore returns an empty cache', async () => {
    storage.cached_products = JSON.stringify([product]);
    firestore.getDocs.mockResolvedValue(snapshot([], true));
    const result = await storeService.getProductsWithStatus();
    expect(result.source).toBe('cache');
    expect(result.products).toHaveLength(1);
  });

});
