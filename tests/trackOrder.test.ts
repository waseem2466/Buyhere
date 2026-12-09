import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST as trackOrderPost } from '../api/track-order';
import {
  buildOrderTrackingRecord,
  computeTrackingPhoneHash,
  normalizeTrackingPhone,
} from '../utils/orderTracking';
import { Order } from '../types';

describe('guest cross-device order tracking', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('normalizes Sri Lankan local and international phone formats consistently', async () => {
    expect(normalizeTrackingPhone('071 933 6848')).toBe('719336848');
    expect(normalizeTrackingPhone('+94 71 933 6848')).toBe('719336848');
    expect(normalizeTrackingPhone('94719336848')).toBe('719336848');

    const localHash = await computeTrackingPhoneHash('#ORD_9912', '071 933 6848');
    const intlHash = await computeTrackingPhoneHash('ORD_9912', '+94719336848');
    expect(localHash).toHaveLength(64);
    expect(localHash).toBe(intlHash);
  });

  it('builds a zero-PII tracking projection without address, name, phone, or email', async () => {
    const order: Order = {
      id: 'ORD_12345',
      userEmail: 'buyer@example.com',
      customerName: 'Nimal Perera',
      customerPhone: '077 555 1234',
      shippingAddress: '12 Galle Road, Colombo 03',
      status: 'confirmed',
      total: 14500,
      paymentMethod: 'paypal',
      paymentStatus: 'paid',
      createdAt: '2026-12-09T09:00:00Z',
      items: [
        {
          id: 'p1',
          title: '6ft Christmas Tree',
          slug: 'christmas-tree',
          description: 'Holiday decor',
          price_retail: 14500,
          stock: 4,
          category: 'Home & Garden',
          images: ['https://example.com/tree.jpg'],
          featured: false,
          createdAt: '2026-12-01T00:00:00Z',
          qty: 1,
          selectedSize: '6ft',
        },
      ],
    };

    const hash = await computeTrackingPhoneHash(order.id, order.customerPhone);
    const record = buildOrderTrackingRecord(order, hash);
    const serialized = JSON.stringify(record);

    expect(serialized).not.toContain('Nimal Perera');
    expect(serialized).not.toContain('Galle Road');
    expect(serialized).not.toContain('buyer@example.com');
    expect(serialized).not.toContain('555 1234');
    expect(record.itemsSummary[0]).toMatchObject({
      title: '6ft Christmas Tree',
      qty: 1,
      selectedSize: '6ft',
    });
  });

  it('validates input, rejects mismatched phones (403), and returns verified live tracking (200)', async () => {
    const badRes = await trackOrderPost(
      new Request('https://smileandsupplies.vercel.app/api/track-order', {
        method: 'POST',
        body: JSON.stringify({ orderId: '../bad!', phone: '123' }),
      })
    );
    expect(badRes.status).toBe(400);

    const matchingHash = await computeTrackingPhoneHash('ORDER_XYZ99', '0771234567');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          fields: {
            orderId: { stringValue: 'ORDER_XYZ99' },
            phoneHash: { stringValue: matchingHash },
            status: { stringValue: 'shipped' },
            total: { integerValue: '18500' },
            paymentMethod: { stringValue: 'paypal' },
            paymentStatus: { stringValue: 'paid' },
            createdAt: { stringValue: '2026-12-08T10:00:00Z' },
            updatedAt: { stringValue: '2026-12-09T09:30:00Z' },
            itemsSummary: {
              arrayValue: {
                values: [
                  {
                    mapValue: {
                      fields: {
                        title: { stringValue: 'Gas Cooker' },
                        qty: { integerValue: '1' },
                        price_retail: { integerValue: '18500' },
                        selectedSize: { stringValue: 'Standard' },
                      },
                    },
                  },
                ],
              },
            },
          },
        }),
      })
    );

    const wrongPhoneRes = await trackOrderPost(
      new Request('https://smileandsupplies.vercel.app/api/track-order', {
        method: 'POST',
        body: JSON.stringify({ orderId: 'ORDER_XYZ99', phone: '0779999999' }),
      })
    );
    expect(wrongPhoneRes.status).toBe(403);

    const okRes = await trackOrderPost(
      new Request('https://smileandsupplies.vercel.app/api/track-order', {
        method: 'POST',
        body: JSON.stringify({ orderId: '#ORDER_XYZ99', phone: '+94 77 123 4567' }),
      })
    );
    expect(okRes.status).toBe(200);
    const payload = (await okRes.json()) as {
      order: { id: string; status: string; total: number; items: Array<{ title: string }> };
    };
    expect(payload.order.id).toBe('ORDER_XYZ99');
    expect(payload.order.status).toBe('shipped');
    expect(payload.order.total).toBe(18500);
    expect(payload.order.items[0].title).toBe('Gas Cooker');
  });
});
