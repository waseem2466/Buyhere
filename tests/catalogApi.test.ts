import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET as catalogGet } from '../api/catalog';

describe('edge catalog endpoint', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('serves published products without drafts or supplier secrets', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (input: string) => {
        if (input.includes('/documents/products')) {
          return {
            ok: true,
            json: async () => ({
              documents: [
                {
                  name: 'projects/wr-web-fec66/databases/(default)/documents/products/prod_pub',
                  fields: {
                    title: { stringValue: 'Steel Kettle' },
                    slug: { stringValue: 'steel-kettle' },
                    price_retail: { integerValue: '4900' },
                    stock: { integerValue: '5' },
                    status: { stringValue: 'published' },
                    supplierPrice: { integerValue: '3100' },
                    sourceUrl: { stringValue: 'https://supplier.example/kettle' },
                  },
                },
                {
                  name: 'projects/wr-web-fec66/databases/(default)/documents/products/prod_draft',
                  fields: {
                    title: { stringValue: 'Hidden Draft' },
                    status: { stringValue: 'draft' },
                  },
                },
              ],
            }),
          };
        }
        return {
          ok: true,
          json: async () => ({
            documents: [
              {
                name: 'projects/wr-web-fec66/databases/(default)/documents/categories/cat_2',
                fields: { name: { stringValue: 'Kitchen' } },
              },
              {
                name: 'projects/wr-web-fec66/databases/(default)/documents/categories/cat_dup',
                fields: { name: { stringValue: 'kitchen ' } },
              },
              {
                name: 'projects/wr-web-fec66/databases/(default)/documents/categories/cat_1',
                fields: { name: { stringValue: 'Electronics' } },
              },
            ],
          }),
        };
      })
    );

    const res = await catalogGet();
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toContain('s-maxage=15');
    const body = (await res.json()) as {
      products: Array<Record<string, unknown>>;
      categories: Array<Record<string, unknown>>;
    };
    expect(body.products).toHaveLength(1);
    expect(body.products[0]).toMatchObject({ id: 'prod_pub', title: 'Steel Kettle' });
    expect(body.products[0]).not.toHaveProperty('supplierPrice');
    expect(body.products[0]).not.toHaveProperty('sourceUrl');
    expect(body.categories.map((c) => c.name)).toEqual(['Electronics', 'Kitchen']);
  });
});
