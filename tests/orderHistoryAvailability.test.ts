import { beforeEach, describe, expect, it, vi } from 'vitest';
const firestore = vi.hoisted(() => ({ getDocs: vi.fn(), collection: vi.fn(), query: vi.fn(), where: vi.fn() }));
vi.mock('firebase/firestore', () => firestore);
vi.mock('../firebase', () => ({ db: {}, auth: { currentUser: null } }));
import { storeService } from '../services/storeService';

describe('order history availability', () => {
  let saved: Record<string, string>;
  beforeEach(() => {
    saved = {};
    vi.stubGlobal('localStorage', { getItem: (key: string) => saved[key] ?? null, setItem: (key: string, value: string) => { saved[key] = value; } });
    firestore.getDocs.mockReset();
  });
  it('recognizes an empty live history', async () => {
    firestore.getDocs.mockResolvedValue({ metadata: { fromCache: false }, forEach: () => {} });
    expect(await storeService.getUserOrdersWithStatus('a@example.com')).toEqual({ orders: [], source: 'live' });
  });
  it('returns only this account’s saved orders when offline', async () => {
    saved.cached_orders = JSON.stringify([{ id: 'a', userEmail: 'a@example.com' }, { id: 'b', userEmail: 'b@example.com' }]);
    firestore.getDocs.mockRejectedValue(new Error('offline'));
    const result = await storeService.getUserOrdersWithStatus('a@example.com');
    expect(result.source).toBe('cache');
    expect(result.orders.map(order => order.id)).toEqual(['a']);
  });
  it('reports unavailable rather than a false empty history', async () => {
    firestore.getDocs.mockRejectedValue(new Error('offline'));
    expect(await storeService.getUserOrdersWithStatus('a@example.com')).toEqual({ orders: [], source: 'unavailable' });
  });
});
