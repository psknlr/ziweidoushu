import { afterEach, expect, test, vi } from 'vitest';
import { packClient, pendingPack, type Intent } from '../src/lib/count-pack.js';

const user = 'usr_test';
const client = () => packClient(user, new AbortController().signal);
const intent: Intent = { requestId: crypto.randomUUID(), skuId: 'SKU-1', amount: 12, initialTotal: 10 };
const link = {
  purchaseUrl: 'alipays://platformapi/startapp?appId=001&page=page%2F1',
  qrCode: 'https://mobilecodec.alipay.com/show.htm?code=abc%2B123',
  expiresAt: Date.now() + 60_000,
};
const catalog = {
  productName: 'Tool', status: 'ENABLED', sale: true,
  options: [{ skuId: 'SKU-1', name: 'Pack', price: '12.40', amount: 12 }],
};
const balance = { remaining: 3, total: 10, used: 6, asOf: '2026-12-31 15:00:00' };
const reply = (value: unknown, status = 200) => {
  const request = vi.fn().mockResolvedValueOnce(Response.json(value, { status }));
  vi.stubGlobal('fetch', request);
  return request;
};
afterEach(() => vi.unstubAllGlobals());

test('uses only signed-in identity and the supplied remaining, which may exclude reservations', async () => {
  const request = reply(balance);
  expect(await client().quota()).toEqual(balance);
  expect(request).toHaveBeenCalledWith('/api/pay/quota', expect.objectContaining({
    credentials: 'same-origin', cache: 'no-store', redirect: 'error', method: 'GET',
    headers: expect.objectContaining({ 'X-Zixi-User': user }),
  }));
});

test('empty or failed quota is unknown and never treated as zero', async () => {
  for (const value of [{}, { ...balance, remaining: null }, { ...balance, remaining: -1 }]) {
    reply(value);
    await expect(client().quota()).rejects.toThrow('invalid');
  }
  reply({ error: 'unavailable' }, 503);
  await expect(client().quota()).rejects.toThrow('retry');
});

test('SKU availability requires both an enabled product and an open checkout', async () => {
  reply(catalog);
  expect(await client().catalog()).toEqual(catalog);
  reply({ ...catalog, status: 'DISABLED' });
  expect((await client().catalog()).sale).toBe(false);
  reply({ ...catalog, sale: false });
  expect((await client().catalog()).sale).toBe(false);
  reply({ error: 'off' }, 404);
  await expect(client().catalog()).rejects.toThrow('off');
});

test('sends one opaque SKU and the same retry key after a 202, never a price or amount', async () => {
  const request = reply({ error: 'creating' }, 202).mockResolvedValueOnce(Response.json(link));
  await expect(client().purchase(intent)).rejects.toThrow('retry');
  expect(await client().purchase(intent)).toEqual(link);
  expect(request).toHaveBeenCalledTimes(2);
  for (const [url, init] of request.mock.calls) {
    expect(url).toBe('/api/pay/purchase');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ skuId: intent.skuId, requestId: intent.requestId });
  }
});

test('never displays an untrusted payment URL, external image, or expired checkout', async () => {
  for (const purchaseUrl of ['javascript:alert(0)', 'alipays://platformapi/other', 'https://alipay.com.evil.test', 'https://abc@alipay.com', 'http://alipay.com']) {
    reply({ ...link, purchaseUrl });
    await expect(client().purchase(intent)).rejects.toThrow('invalid');
  }
  reply({ ...link, qrCode: 'https://evil.test' });
  await expect(client().purchase(intent)).rejects.toThrow('invalid');
  reply({ ...link, expiresAt: Date.now() - 1 });
  await expect(client().purchase(intent)).rejects.toThrow('unavailable');
  reply({ ...link, purchaseUrl: 'https://render.alipay.com/pay' });
  expect((await client().purchase(intent)).purchaseUrl).toBe('https://render.alipay.com/pay');
});

test('invalid user and expired SKU produce different recovery instructions', async () => {
  for (const [status, error, expected] of [[401, 'sign_in', 'session'], [409, 'user', 'session'],
    [409, 'expired', 'unavailable'], [409, 'sku_unavailable', 'unavailable'], [409, 'conflict', 'retry']] as const) {
    reply({ error }, status);
    await expect(client().purchase(intent)).rejects.toThrow(expected);
  }
});

test('pending request recovery is per account, optional and contains no checkout tokens', () => {
  const store = new Map<string, string>();
  vi.stubGlobal('sessionStorage', {
    getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  });
  const receipt = { ...intent, ...link, expiresAt: undefined };
  pendingPack(user, receipt);
  expect(pendingPack(user)).toEqual(intent);
  expect(pendingPack('usr_other')).toBeNull();
  expect([...store.values()][0]).toEqual(JSON.stringify(intent));
  pendingPack(user, null);
  expect(pendingPack(user)).toBeNull();
  vi.stubGlobal('sessionStorage', undefined);
  expect(pendingPack(user)).toBeNull();
});

test('an unmounted account cannot issue another request', async () => {
  const controller = new AbortController();
  const fetch = reply(balance);
  controller.abort();
  await expect(packClient(user, controller.signal).quota()).rejects.toThrow('aborted');
  expect(fetch).not.toHaveBeenCalled();
});

test('inspect can show provider mode and prices but cannot sell even if sale is accidentally true', async () => {
  reply({ ...catalog, inspect: true, billingMode: 'QUANTITY', quotaUnit: 'COUNT' });
  expect(await client().catalog()).toMatchObject({ inspection: 'ENABLED · QUANTITY · COUNT', sale: false });
});

test('inspections are read-only, preserve unknown balances and do not create wallet options', async () => {
  const row = { alias: 'A', name: 'Test', status: 'ENABLED', mode: 'QUANTITY', unit: 'COUNT', remaining: null,
    options: [{ price: '9.90', amount: 1 }] };
  const read = reply({ products: [{ ...row, sale: true, purchaseUrl: 'ignore', options: [{ ...row.options[0], skuId: 'unused' }] }] });
  expect(await client().inspectProducts()).toEqual([row]);
  expect(read).toHaveBeenCalledWith('/api/pay/inspect-products', expect.objectContaining({
    method: 'GET', body: undefined, cache: 'no-store', headers: expect.objectContaining({ 'X-Zixi-User': user }),
  }));
  for (const broken of [{ ...row, alias: 'B' }, { ...row, remaining: -1 }, { ...row, options: [{ price: 'bad', amount: 1 }] }]) {
    reply({ products: [broken] });
    await expect(client().inspectProducts()).rejects.toThrow('invalid');
  }
});
