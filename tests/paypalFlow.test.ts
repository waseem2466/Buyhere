import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';

vi.mock('../api/paypal/_firestoreAdmin', () => ({
  getFirestoreAdminToken: vi.fn(),
  getPaymentIntent: vi.fn(),
  createOrderRecord: vi.fn(),
  getOrderRecord: vi.fn(),
  createPaymentIntent: vi.fn(),
  syncOrderTrackingFromServer: vi.fn(),
  deductProductStockFromServer: vi.fn().mockResolvedValue(undefined),
  syncPaidOrderToWorkspaceFromServer: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('../api/paypal/_client', () => ({ getPayPalEnvironment: () => 'sandbox', getPayPalBaseUrl: () => 'https://api-m.sandbox.paypal.com', getPayPalAccessToken: vi.fn() }));
import { POST } from '../api/paypal/capture-order';
import {
  getFirestoreAdminToken,
  getPaymentIntent,
  createOrderRecord,
  getOrderRecord,
  syncOrderTrackingFromServer,
  deductProductStockFromServer,
  syncPaidOrderToWorkspaceFromServer,
} from '../api/paypal/_firestoreAdmin';
import { getPayPalAccessToken } from '../api/paypal/_client';

const capability = 'a'.repeat(43);
const intent = { capabilityHash: createHash('sha256').update(capability).digest('hex'), expectedUsd: '10.00', totalLkr: 3000, items: [], customerName: 'Test', customerPhone: '0000000000', shippingAddress: 'Test', createdAt: '2026-01-01' };
const completed = { id: 'ORDER123', status: 'COMPLETED', purchase_units: [{ payments: { captures: [{ id: 'CAP123', status: 'COMPLETED', amount: { currency_code: 'USD', value: '10.00' } }] } }] };
const request = (token = capability) => new Request('https://example.com/api/paypal/capture-order', { method: 'POST', body: JSON.stringify({ orderID: 'ORDER123', capability: token }) });

describe('server payment capture', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('VERCEL_ENV', 'production');
    vi.mocked(getFirestoreAdminToken).mockResolvedValue('db-token');
    vi.mocked(getPayPalAccessToken).mockResolvedValue('paypal-token');
    vi.mocked(getPaymentIntent).mockResolvedValue(intent);
    vi.mocked(createOrderRecord).mockResolvedValue('created');
    vi.mocked(deductProductStockFromServer).mockResolvedValue(undefined);
    vi.mocked(syncPaidOrderToWorkspaceFromServer).mockResolvedValue(undefined);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => completed }));
  });
  it('rejects an invalid capability before contacting PayPal', async () => {
    expect((await POST(request('b'.repeat(43)))).status).toBe(403);
    expect(getPayPalAccessToken).not.toHaveBeenCalled();
  });
  it('saves a verified capture and permits a matching retry', async () => {
    expect((await POST(request())).status).toBe(200);
    expect(deductProductStockFromServer).toHaveBeenCalledTimes(1);
    expect(syncPaidOrderToWorkspaceFromServer).toHaveBeenCalledTimes(1);
    vi.mocked(createOrderRecord).mockResolvedValue('exists');
    vi.mocked(getOrderRecord).mockResolvedValue({ paypalOrderId: 'ORDER123', paypalCaptureId: 'CAP123', total: 3000, paymentMethod: 'paypal', paymentStatus: 'paid' });
    expect((await POST(request())).status).toBe(200);
    expect(syncOrderTrackingFromServer).toHaveBeenCalledTimes(2);
    expect(deductProductStockFromServer).toHaveBeenCalledTimes(1);
    expect(syncPaidOrderToWorkspaceFromServer).toHaveBeenCalledTimes(1);
  });
  it('does not save a capture with an incorrect amount', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ...completed, purchase_units: [{ payments: { captures: [{ id: 'CAP123', status: 'COMPLETED', amount: { currency_code: 'USD', value: '1.00' } }] } }] }) }));
    expect((await POST(request())).status).toBe(500);
    expect(createOrderRecord).not.toHaveBeenCalled();
  });
});
