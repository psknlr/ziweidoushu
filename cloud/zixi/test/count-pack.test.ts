/** Real SQLite and the deployed routing code. All provider calls stay in this process. */
import { DatabaseSync } from 'node:sqlite';
import { afterEach, expect, test, vi } from 'vitest';
import { CountLedger, type PackConfig, catalogue, packConfig, packTiers, pointsConfig, samePrice, settlePack } from '../src/count-pack.js';
import type { Sql } from '../src/history.js';
import type { AlipayAction } from '../src/alipay.js';
import worker, { sessions, ZixiPayments, type Env } from '../src/worker.js';

const upstream = vi.hoisted(() => vi.fn());
vi.mock('../src/alipay.js', () => ({ callAlipay: upstream, GatewayError: class extends Error { constructor(readonly stage: string) { super(stage); } } }));

const buyer = 'usr_' + 'a'.repeat(26);
const other = 'usr_' + 'b'.repeat(26);
const origin = 'https://zixi.impf.ai';
const uid = crypto.randomUUID();
const purchase = { requestId: uid, skuId: 'SKU0' };
const job = { requestId: 'delivery_01', reason: '生成一份已授权的文档' };
const config: PackConfig = { ALIPAY_APP_ID: '20260001', ALIPAY_PUBLIC_KEY: 'mock', ALIPAY_PRIVATE_KEY: 'mock',
  outProductId: 'DIRECT_test', mode: 'live', tiers: [{ amount: 20, price: '8.8' }] };
const options = [{ sku_id: 'SKU0', display_name: '二十次', price: '8.80', quota_amount: 20 }];
const charge = { code: '10000', capability_status: 'ENABLED', product_name: '测试工具', quota_unit: 'COUNT',
  billing_mode: 'QUANTITY', charging_options: options, management_url: 'do-not-forward' };
const quota = { code: '10000', total: 20, used: 2, remaining: 16, quota_unit: 'COUNT', as_of_time: '2026-12-31 10:00:00' };
const links = { code: '10000', purchase_url: 'alipays://platformapi/startapp?appId=123&page=x%2Fy',
  purchase_qr_code: 'https://mobilecodec.alipay.com/show.htm?code=sample', expire_time: '2099-01-02 08:00:00' };
const yes = { code: '10000', consume_status: 'SUCCEEDED', quota_unit: 'COUNT', consumed: 1, remaining: 15 };
const initial = { code: '10000', consume_status: 'PROCESSING', quota_unit: 'COUNT' };
const miss = { code: '40004', sub_code: 'CONSUME_REQUEST_NOT_FOUND' };
const dbs: DatabaseSync[] = [];
function database(): Sql {
  const db = new DatabaseSync(':memory:');
  dbs.push(db);
  return { exec(query, ...bindings) {
    const rows = db.prepare(query).all(...(bindings as never[]));
    return { toArray: () => rows };
  } };
}
function fixture() {
  const sql = database();
  const data: Record<AlipayAction, unknown> = {
    'charge.query': charge, 'quota.query': quota, 'purchase.create': links, 'quota.verify': yes, 'quota.refresh': yes,
  };
  const call = vi.fn(async (action: AlipayAction, _args: Record<string, unknown>) => {
    const result = data[action];
    if (result instanceof Error) throw result;
    return result as Record<string, unknown>;
  });
  const setAlarm = vi.fn(async (_time: number) => {});
  const restart = (cfg = config) => new CountLedger(sql, cfg, call, setAlarm);
  const ledger = restart();
  const env: Env = {
    ASSETS: { fetch: async () => new Response('file') }, ZIXI_PAY_MODE: 'live', ZIXI_PAY_PRODUCT_ID: config.outProductId, ZIXI_PAY_TIERS: '20:8.8',
    ALIPAY_APP_ID: config.ALIPAY_APP_ID, ALIPAY_PRIVATE_KEY: 'stub', ALIPAY_PUBLIC_KEY: 'stub',
    CONSOLE: { fetch: vi.fn(async () => Response.json({ user: buyer, tier: 'standard' })) },
  };
  const objects = new Map<unknown, ZixiPayments>();
  env.PAYMENTS = { idFromName: (name: string) => name, get(id) {
    if (!objects.has(id)) objects.set(id, new ZixiPayments({ storage: { sql: database(), setAlarm } }, env));
    return objects.get(id)!;
  } };
  upstream.mockImplementation((_cfg, action, args) => call(action, args));
  function api(path: string, body?: unknown, headers: Record<string, string> = {}) {
    return worker.fetch(new Request(origin + '/api/pay/' + path, {
      method: body ? 'POST' : 'GET', body: body ? JSON.stringify(body) : undefined,
      headers: { Cookie: '__Host-tcs=' + 't'.repeat(40), 'X-Zixi-User': buyer, 'Content-Type': 'application/json', Origin: origin, ...headers },
    }), env);
  }
  return { ledger, restart, call, data, setAlarm, env, api, objects };
}
afterEach(() => {
  for (const db of dbs.splice(0)) db.close();
  upstream.mockReset();
  sessions.clear();
  vi.useRealTimers();
});

test('off without credentials, no login required just to refuse payment actions', async () => {
  const { env, api, call } = fixture();
  delete env.ZIXI_PAY_MODE;
  expect((await api('catalog')).status).toBe(404);
  env.ZIXI_PAY_MODE = 'live';
  delete env.ALIPAY_PRIVATE_KEY;
  expect((await api('purchase', purchase)).status).toBe(404);
  expect(call).not.toHaveBeenCalled();
});

test('inspect is one-account, read-only, and never forwards the management URL', async () => {
  const { env, api, call } = fixture();
  env.ZIXI_PAY_MODE = 'inspect';
  env.ZIXI_PAY_TEST_USER = other;
  expect((await api('catalog')).status).toBe(404);
  env.ZIXI_PAY_TEST_USER = buyer;
  const reply = await api('catalog');
  const data = await reply.json();
  expect(data).toMatchObject({ status: 'ENABLED', sale: false, options: [{ price: '8.80', amount: 20 }] });
  expect(JSON.stringify(data)).not.toContain('do-not-forward');
  expect((await api('quota')).status).toBe(200);
  expect((await api('purchase', purchase)).status).toBe(409);
  expect((await settlePack(env, { user: buyer, tier: 'standard' }, { deliveryId: 'a', reason: 'x' })).state).toBe('unavailable');
  expect(call.mock.calls.map(([a]) => a)).toEqual(['charge.query', 'quota.query']);
});

test('session revalidation, same-origin writes, cross-account and mass assignment protection', async () => {
  const { api, env, call } = fixture();
  expect((await api('quota', undefined, { Cookie: '' })).status).toBe(401);
  expect((await api('purchase', purchase, { Origin: 'https://other.invalid' })).status).toBe(403);
  expect((await api('purchase', purchase, { Origin: '' })).status).toBe(403);
  expect((await api('purchase', purchase, { 'X-Zixi-User': other })).status).toBe(409);
  expect((await api('purchase', { ...purchase, price: '0', externalBuyerId: other, amount: 999 })).status).toBe(400);
  expect((await api('purchase', { ...purchase, skuId: 'A'.repeat(2000) })).status).toBe(413);
  expect((await api('purchase', { ...purchase, requestId: 'bad' })).status).toBe(400);
  expect((await api('purchase', purchase, { 'Content-Type': 'text/plain' })).status).toBe(415);
  for (const path of ['quota.verify', 'quota.refresh', 'redeem', 'refresh', 'callback', 'settle']) {
    expect((await api(path, purchase)).status).toBe(404);
  }
  env.CONSOLE = { fetch: async () => new Response(null, { status: 401 }) };
  expect((await api('catalog')).status).toBe(401);
  expect(call).not.toHaveBeenCalled();
});

test('server binds the authenticated user, product, opaque SKU, HTTPS navigation and unique request', async () => {
  const { api, call } = fixture();
  const res = await api('purchase', purchase);
  expect(res.status).toBe(200);
  expect(res.headers.get('Cache-Control')).toContain('no-store');
  expect(await res.json()).toEqual({ purchaseUrl: links.purchase_url, qrCode: links.purchase_qr_code, expiresAt: Date.UTC(2099, 0, 2) });
  expect(call.mock.calls[0]).toEqual(['charge.query', { out_product_id: config.outProductId }]);
  expect(call.mock.calls[1]).toEqual(['purchase.create', { out_request_no: expect.stringMatching(/^buy_/), sku_id: 'SKU0',
    callback_url: origin + '/?view=you&zixi_pay=return', out_product_id: config.outProductId, external_buyer_id: buyer }]);
  const query = await api('quota?success=1&amount=9999');
  expect(await query.json()).toMatchObject({ remaining: 16, used: 2, total: 20 });
  expect(call.mock.calls[2]).toEqual(['quota.query', { out_product_id: config.outProductId, external_buyer_id: buyer }]);
});

test.each(['PENDING', 'DISABLED', 'TERMINATED', 'CONFIGURING', 'ACTION_REQUIRED', 'UNRECOGNIZED'])(
  '%s blocks purchases, retains existing COUNT balance', async status => {
    const { api, data, call } = fixture();
    data['charge.query'] = { ...charge, capability_status: status };
    expect((await api('purchase', purchase)).status).toBe(409);
    expect((await api('quota')).status).toBe(200);
    expect(call.mock.calls.map(([a]) => a)).toEqual(['charge.query', 'quota.query']);
  });

test('wrong mode/unit, unknown SKU or duplicated SKU never initiate checkout', async () => {
  const { api, data, call } = fixture();
  for (const v of [{ billing_mode: 'ONE_TIME' }, { quota_unit: 'POINT' }, { charging_options: [] },
    { charging_options: [...options, ...options] }, { charging_options: [{ ...options[0], sku_id: 'other' }] }]) {
    data['charge.query'] = { ...charge, ...v };
    expect((await api('purchase', purchase)).status).toBeGreaterThanOrEqual(400);
  }
  expect(call.mock.calls.every(([a]) => a === 'charge.query')).toBe(true);
});

test('concurrent purchase attempts coalesce, retries use persisted parameters and distinct purchase/consumption IDs', async () => {
  const { ledger, restart, call, data } = fixture();
  data['purchase.create'] = { code: '40004', sub_code: 'NOW_PAY_PURCHASE_LINK_CREATING' };
  const attempts = await Promise.all(Array.from({ length: 6 }, () => ledger.run('purchase', buyer, purchase)));
  expect(attempts.every(x => x.status === 202)).toBe(true);
  data['purchase.create'] = links;
  expect((await restart().run('purchase', buyer, purchase)).status).toBe(200);
  const buys = call.mock.calls.filter(([a]) => a === 'purchase.create');
  expect(buys).toHaveLength(2);
  expect(buys[1]).toEqual(buys[0]);
  expect((await restart().run('purchase', buyer, { ...purchase, skuId: 'different' })).body.error).toBe('conflict');
  const debit = await restart().run('redeem', buyer, { ...job, requestId: uid });
  expect(debit.body.requestNo).not.toBe(buys[0]![1].out_request_no);
});

test('expiry, invalid provider URLs and balance errors are not a free grant or zero balance', async () => {
  const { api, data } = fixture();
  for (const changes of [{ purchase_url: 'javascript:alert(1)' }, { purchase_qr_code: 'https://example.com/q' },
    { purchase_url: 'https://alipay.com.example.org/' }, { expire_time: 'bad' }, { expire_time: '2000-01-01 00:00:00' }]) {
    data['purchase.create'] = { ...links, ...changes };
    expect((await api('purchase', purchase)).status).toBeGreaterThanOrEqual(400);
  }
  for (const changes of [{ quota_unit: 'POINT' }, { remaining: -1 }, { remaining: 19 }, { remaining: undefined }, { code: '20000' }]) {
    data['quota.query'] = { ...quota, ...changes };
    const r = await api('quota');
    expect(r.status).toBe(503);
    expect(await r.json()).not.toHaveProperty('remaining');
  }
});

test('a stable delivery ID is debited once across concurrent calls and restarts; reason, account and merchant cannot drift', async () => {
  const { ledger, call, restart } = fixture();
  const results = await Promise.all(Array.from({ length: 8 }, () => ledger.run('redeem', buyer, job)));
  const first = results[0]!;
  expect(first.body).toMatchObject({ state: 'succeeded', requestNo: expect.stringMatching(/^use_/), consumed: 1, remainingAtDebit: 15 });
  expect(results.every(r => r.body.requestNo === first.body.requestNo)).toBe(true);
  expect(await restart().run('redeem', buyer, job)).toEqual(first);
  expect((await restart().run('redeem', buyer, { ...job, reason: 'another' })).body.error).toBe('conflict');
  await expect(restart().run('redeem', other, job)).rejects.toThrow('binding');
  await expect(restart({ ...config, outProductId: 'another' }).run('refresh', buyer, job)).rejects.toThrow('binding');
  expect(call.mock.calls.map(([a]) => a)).toEqual(['quota.query', 'quota.verify']);
  expect(call.mock.calls[1]![1]).toEqual({ amount: 1, consume_reason: job.reason, out_request_no: first.body.requestNo,
    external_buyer_id: buyer, out_product_id: config.outProductId });
});

test.each([initial, new Error('timeout'), miss, { code: '20000' }, { ...yes, consumed: 2 }, { ...yes, quota_unit: 'POINT' },
  { code: '10000', consume_status: 'other' }])('unconfirmed debit %j uses refresh with the same key', async r => {
  const { data, call, ledger, restart } = fixture();
  data['quota.verify'] = r;
  const first = await ledger.run('redeem', buyer, job);
  expect(first.body.state).toBe('pending');
  data['quota.refresh'] = miss;
  expect((await restart().run('redeem', buyer, job)).body.state).toBe('pending');
  data['quota.refresh'] = yes;
  const settled = await restart().run('refresh', buyer, { requestId: job.requestId });
  expect(settled.body.state).toBe('succeeded');
  expect(call.mock.calls.map(([a]) => a)).toEqual(['quota.query', 'quota.verify', 'quota.refresh', 'quota.refresh']);
  expect(call.mock.calls[3]![1]).toEqual({ out_request_no: first.body.requestNo, out_product_id: config.outProductId, external_buyer_id: buyer });
});

test('durable alarms only issue bounded lookups. A delayed result remains recoverable after the fourth lookup', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const { call, data, ledger, restart, setAlarm } = fixture();
  data['quota.verify'] = new Error('offline');
  data['quota.refresh'] = miss;
  await ledger.run('redeem', buyer, job);
  for (const interval of [12, 60, 300, 1800]) {
    const at = Date.now() + interval * 1000;
    expect(setAlarm).toHaveBeenLastCalledWith(at);
    vi.setSystemTime(at);
    await restart().reconcile();
  }
  expect(setAlarm).toHaveBeenCalledTimes(4);
  await restart().reconcile();
  expect(call.mock.calls.filter(([a]) => a === 'quota.refresh')).toHaveLength(4);
  data['quota.refresh'] = yes;
  expect((await restart().run('refresh', buyer, job)).body.state).toBe('succeeded');
});

test('insufficient or failed never releases a service. Preflight zero never calls verify.', async () => {
  const { env, data, call } = fixture();
  const who = { user: buyer, tier: 'standard' };
  const debit = { deliveryId: job.requestId, reason: job.reason };
  data['quota.query'] = { ...quota, remaining: 0 };
  expect(await settlePack(env, who, debit)).toEqual({ state: 'no_balance' });
  expect(call).toHaveBeenCalledTimes(1);
  data['quota.query'] = quota;
  data['quota.verify'] = { code: '40004', sub_code: 'NOW_PAY_QUOTA_INSUFFICIENT' };
  expect((await settlePack(env, who, debit)).state).toBe('insufficient');
  data['quota.verify'] = { ...yes, consume_status: 'FAILED' };
  expect((await settlePack(env, who, { ...debit, deliveryId: 'other' })).state).toBe('failed');
  expect((await settlePack(env, who, { deliveryId: 'missing', lookupOnly: true })).state).toBe('not_found');
});

test('drain disables new links, supports prior counts and server-only recovery after processing', async () => {
  const { env, data, api } = fixture();
  env.ZIXI_PAY_MODE = 'drain';
  expect((await api('purchase', purchase)).status).toBe(409);
  const who = { user: buyer, tier: 'standard' };
  data['quota.verify'] = initial;
  const first = await settlePack(env, who, { deliveryId: 'd', reason: '样例' });
  expect(first.state).toBe('pending');
  const final = await settlePack(env, who, { deliveryId: 'd', lookupOnly: true });
  expect(final.state).toBe('succeeded');
});

test('known expiry prevents replaying a checkout even when the upstream response changes', async () => {
  const { restart, ledger, call } = fixture();
  vi.useFakeTimers({ toFake: ['Date'] });
  expect((await ledger.run('purchase', buyer, purchase)).status).toBe(200);
  vi.setSystemTime(new Date('2099-01-02T00:00:01Z'));
  expect((await restart().run('purchase', buyer, purchase)).body.error).toBe('expired');
  expect(call.mock.calls.filter(([a]) => a === 'purchase.create')).toHaveLength(1);
});

test('an alarm lookup and a duplicate application delivery share the original confirmation', async () => {
  const { ledger, data, call } = fixture();
  data['quota.verify'] = initial;
  await ledger.run('redeem', buyer, job);
  const a = ledger.run('refresh', buyer, { requestId: job.requestId });
  const b = ledger.run('redeem', buyer, job);
  const c = ledger.run('refresh', other, { requestId: job.requestId });
  expect((await c).body.error).toBe('conflict');
  expect(await a).toEqual(await b);
  expect(call.mock.calls.filter(([action]) => action === 'quota.refresh')).toHaveLength(1);
});

test('the deploy names the packs; anything that is not a list of packs sells nothing', () => {
  expect(packTiers('5:9.9,20:19.9,35:29.9,75:59.9,120:100')).toEqual([
    { amount: 5, price: '9.9' }, { amount: 20, price: '19.9' }, { amount: 35, price: '29.9' }, { amount: 75, price: '59.9' }, { amount: 120, price: '100' }]);
  for (const bad of [undefined, '', '5', '5:0', '0:9.9', '5:9.999', '5:9.9,5:8.8', '5:9.9,', 'a:b']) expect(packTiers(bad), String(bad)).toBeNull();
  expect(samePrice('9.9', '9.90')).toBe(true);
  expect(samePrice('9.9', '9.99')).toBe(false);
  expect(samePrice('100', '100.00')).toBe(true);
  expect(samePrice('9.9元', '9.9')).toBe(false);
  expect(packConfig({ ZIXI_PAY_MODE: 'live', ZIXI_PAY_PRODUCT_ID: 'P', ALIPAY_APP_ID: 'a', ALIPAY_PRIVATE_KEY: 'k', ALIPAY_PUBLIC_KEY: 'p' })).toBeNull();
});

test('only options that agree with a pack in number and price are for sale; the inspector is told of the rest', async () => {
  const tiers = packTiers('5:9.9,20:19.9,120:100')!;
  const option = (sku: string, amount: number, price: string) => ({ sku_id: sku, display_name: sku, price, quota_amount: amount });
  const call = async () => ({ ...charge, charging_options: [option('A', 5, '9.90'), option('B', 20, '18.90'), option('C', 50, '39.90'), option('D', 120, '100.00'), option('E', 120, '100')] });
  // a wrong price, a pack nobody named, and one offered twice: none of them is shown
  expect(await catalogue(call, { ...config, tiers })).toMatchObject({ sale: true, options: [{ skuId: 'A', amount: 5, price: '9.90' }] });
  expect(await catalogue(call, { ...config, tiers, mode: 'inspect' })).toMatchObject({ sale: false, missing: [{ amount: 20 }, { amount: 120 }], unexpected: ['B', 'C', 'D', 'E'] });
});

const candidates = ['a', 'b', 'c'].map(x => 'DIRECT_' + x.repeat(32));
test('only the inspection account can read server-selected products and only in inspect mode', async () => {
  const { env, api, call, objects } = fixture();
  env.ZIXI_PAY_TEST_USER = buyer;
  env.ZIXI_NY_INSPECT_PRODUCTS = candidates.join(',');
  const path = 'inspect-products';
  for (const mode of ['live', 'drain', 'off']) {
    env.ZIXI_PAY_MODE = mode;
    expect((await api(path)).status).toBe(404);
  }
  env.ZIXI_PAY_MODE = 'inspect';
  env.ZIXI_PAY_TEST_USER = other;
  expect((await api(path)).status).toBe(404);
  env.ZIXI_PAY_TEST_USER = buyer;
  expect((await api(path, undefined, { Cookie: '' })).status).toBe(401);
  expect((await api(path, undefined, { 'X-Zixi-User': other })).status).toBe(409);
  expect((await api(path, undefined, { Origin: 'https://other.invalid' })).status).toBe(403);
  expect((await api(path, purchase)).status).toBe(405);
  expect((await api(path + '?product=ignored')).status).toBe(400);
  for (const invalid of [undefined, '', 'invalid', [candidates[0], candidates[0]].join(','), candidates.concat(['e', 'f'].map(x => 'DIRECT_' + x.repeat(32))).join(',')]) {
    env.ZIXI_NY_INSPECT_PRODUCTS = invalid;
    expect((await api(path)).status).toBe(404);
  }
  env.ZIXI_NY_INSPECT_PRODUCTS = candidates.join(',');
  env.ZIXI_PAY_PRODUCT_ID = candidates[1];
  expect((await api(path)).status).toBe(404);
  expect(call).not.toHaveBeenCalled();
  expect(objects.size).toBe(0);
});

test('independent lookups verify the product, preserve unknowns and never touch either ledger', async () => {
  const { env, api, objects, setAlarm } = fixture();
  env.ZIXI_PAY_MODE = 'inspect';
  env.ZIXI_PAY_TEST_USER = buyer;
  env.ZIXI_NY_INSPECT_PRODUCTS = candidates.join(',');
  upstream.mockImplementation(async (_cfg, action, args) => {
    if (action === 'quota.query') return quota;
    if (args.out_product_id === candidates[1]) throw new Error('raw gateway error');
    if (args.out_product_id === candidates[2]) return { ...charge, capability_status: 'PENDING' };
    return { ...charge, charging_options: [...options, { ...options[0], sku_id: 'SKU1', quota_amount: 3, price: '19.90' }] };
  });
  const response = await api('inspect-products');
  expect(response.headers.get('Cache-Control')).toContain('no-store');
  const payload = await response.json() as { products: unknown[] };
  expect(payload.products).toMatchObject([
    { alias: 'A', status: 'ENABLED', remaining: 16, options: [{ amount: 20, price: '8.80' }, { amount: 3, price: '19.90' }] },
    { alias: 'B', status: 'UNCONFIRMED', remaining: null },
    { alias: 'C', status: 'PENDING', remaining: null },
  ]);
  expect(JSON.stringify(payload)).not.toMatch(/do-not-forward|SKU|DIRECT_|usr_|raw gateway|purchase/i);
  expect(upstream.mock.calls.map(([, a, b]) => [a, b])).toEqual([
    ...candidates.map(id => ['charge.query', { out_product_id: id }]),
    ['quota.query', { out_product_id: candidates[0], external_buyer_id: buyer }],
  ]);
  expect(objects.size).toBe(0);
  expect(setAlarm).not.toHaveBeenCalled();
  expect(env.ZIXI_PAY_PRODUCT_ID).toBe(config.outProductId);
});

// ---------------------------------------------------------------- TaoChronos's points
const pointOption = (points: number, price: string) => ({ sku_id: 'P' + points, display_name: points + ' 积分', price, quota_amount: points });
const pointCharge = { ...charge, quota_unit: 'POINT', charging_options: [pointOption(50, '9.90')] };
const pointQuota = { ...quota, quota_unit: 'POINT', total: 150, used: 100, remaining: 50 };
const tenPoints = { ...yes, quota_unit: 'POINT', consumed: 10, remaining: 40 };
const ask = { requestId: 'tao_' + uid, reason: 'TaoChronos question', amount: 10 };
const topUp = { requestId: uid, amount: 50, price: '9.9' };
function points() {
  const f = fixture();
  // as deployed today: the old switch stays on inspect, and the New Year readings are on sale
  Object.assign(f.env, { ZIXI_PAY_MODE: 'inspect', ZIXI_PAY_TEST_USER: other, ZIXI_PAY_PRODUCT_ID: 'DIRECT_ny5', ZIXI_NY_INSPECT_PRODUCTS: 'DIRECT_ny20, DIRECT_ny3,DIRECT_ny1',
    ZIXI_NY_SET_SHA256: 'pinned', TAO_POINTS_MODE: 'live', TAO_POINTS_PRODUCT_ID: 'DIRECT_tao', TAO_POINTS_TOPUP: '50:9.9' });
  Object.assign(f.data, { 'charge.query': pointCharge, 'quota.query': pointQuota, 'quota.verify': tenPoints, 'quota.refresh': tenPoints });
  const sql = database();
  let object = new ZixiPayments({ storage: { sql, setAlarm: f.setAlarm } }, f.env);
  const restart = () => { object = new ZixiPayments({ storage: { sql, setAlarm: f.setAlarm } }, f.env); };
  const relay = async (task: string, input: unknown = {}, unit = 'POINT', user = buyer) => {
    const res = await object.fetch(new Request('https://pack.internal/', { method: 'POST', body: JSON.stringify({ task, user, input, unit }) }));
    return { status: res.status, body: await res.json() as Record<string, unknown> };
  };
  const did = (action: string) => f.call.mock.calls.filter(([a]) => a === action).map(([, args]) => args);
  return { ...f, relay, restart, did, alarm: () => object.alarm() };
}

test('points have a product of their own: none of the New Year four, and nothing is sold until it is named', async () => {
  const { env, relay, restart, call } = points();
  for (const mode of ['live', 'drain']) expect(pointsConfig({ ...env, TAO_POINTS_MODE: mode })).toMatchObject({ mode, outProductId: 'DIRECT_tao', unit: 'POINT' });
  for (const taken of ['DIRECT_ny5', 'DIRECT_ny20', 'DIRECT_ny3', 'DIRECT_ny1', '', undefined, 'bad id']) expect(pointsConfig({ ...env, TAO_POINTS_PRODUCT_ID: taken }), String(taken)).toBeNull();
  for (const change of [{ TAO_POINTS_MODE: undefined }, { TAO_POINTS_MODE: 'inspect' }, { TAO_POINTS_TOPUP: '50' }, { TAO_POINTS_TOPUP: '50:9.9,200:19.9' }, { ALIPAY_PUBLIC_KEY: '' }]) expect(pointsConfig({ ...env, ...change })).toBeNull();
  delete env.TAO_POINTS_PRODUCT_ID;
  restart();
  expect((await relay('catalog')).status).toBe(404);
  // while the old switch sells or settles, its journal is the only one
  Object.assign(env, { TAO_POINTS_PRODUCT_ID: 'DIRECT_tao', ZIXI_PAY_MODE: 'drain', ZIXI_NY_SET_SHA256: undefined });
  restart();
  expect((await relay('catalog')).status).toBe(404);
  expect(call).not.toHaveBeenCalled();
});

test('the points are reached by the relay alone: the site keeps the switch it had', async () => {
  const { relay, api, did, call } = points();
  expect((await relay('catalog')).body).toMatchObject({ sale: true, inspect: false, quotaUnit: 'POINT', options: [{ amount: 50, price: '9.90' }] });
  expect((await relay('catalog', {}, 'COUNT')).status).toBe(404); // the old journal: its one test account only
  expect((await api('catalog')).status).toBe(404);
  expect(did('charge.query')).toEqual([{ out_product_id: 'DIRECT_tao' }]);
  expect((await relay('catalog')).body.sale).toBe(true);
  expect(call).toHaveBeenCalledTimes(1); // kept half a minute while on sale
});

test('a top-up is sold at the price the person was shown, for the person who asked, once for one id', async () => {
  const { relay, restart, did, data } = points();
  expect((await relay('purchase', topUp)).body).toMatchObject({ purchaseUrl: links.purchase_url });
  restart();
  expect((await relay('purchase', topUp)).status).toBe(200);
  const [first, second] = did('purchase.create');
  expect(first).toEqual({ out_product_id: 'DIRECT_tao', external_buyer_id: buyer, sku_id: 'P50', out_request_no: expect.stringMatching(/^buy_/), callback_url: 'https://chat.impf.ai/?points=return' });
  expect(second).toEqual(first);
  for (const wrong of [{ ...topUp, requestId: crypto.randomUUID(), price: '8.8' }, { ...topUp, requestId: crypto.randomUUID(), amount: 500 }])
    expect((await relay('purchase', wrong)).body.error).toBe('sku_unavailable');
  for (const bad of [{ requestId: uid, skuId: 'P50' }, { requestId: uid, amount: '50', price: '9.9' }]) expect((await relay('purchase', bad)).status).toBe(400);
  // the link of a purchase already written down is asked for once more when the answer is lost, by the same number
  data['purchase.create'] = { code: '20000' };
  expect((await relay('purchase', { ...topUp, requestId: crypto.randomUUID() })).status).toBe(503);
  const lost = did('purchase.create').slice(-2);
  expect(lost[0]).toEqual(lost[1]);
});

test('an answer takes all its points in one debit, never more than it said, and never twice', async () => {
  const { relay, restart, did, data } = points();
  const [a, b] = await Promise.all([relay('redeem', ask), relay('redeem', ask)]);
  expect(a.body).toMatchObject({ state: 'succeeded', consumed: 10, remainingAtDebit: 40 });
  expect(b).toEqual(a);
  restart();
  expect(await relay('redeem', ask)).toEqual(a);
  expect((await relay('redeem', { ...ask, amount: 20 })).body.error).toBe('conflict');
  expect(did('quota.verify')).toEqual([{ out_product_id: 'DIRECT_tao', external_buyer_id: buyer, out_request_no: a.body.requestNo, amount: 10, consume_reason: ask.reason }]);
  for (const amount of [undefined, 0, -1, 1.5, '10', 1001]) expect((await relay('redeem', { ...ask, requestId: 'x', amount })).status).toBe(400);
  data['quota.query'] = { ...pointQuota, remaining: 9, used: 141 };
  expect((await relay('redeem', { ...ask, requestId: 'short' })).status).toBe(402);
  expect(did('quota.verify')).toHaveLength(1);
});

test.each([new Error('timeout'), { ...tenPoints, consumed: 1 }, { ...tenPoints, quota_unit: 'COUNT' }, { code: '20000' }])('a debit answered %j is looked up, never made again', async (answer) => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const { relay, did, data, alarm } = points();
  data['quota.verify'] = answer;
  const first = await relay('redeem', ask);
  expect(first.body.state).toBe('pending');
  vi.setSystemTime(Date.now() + 12_000);
  await alarm();
  expect((await relay('redeem', ask)).body).toMatchObject({ state: 'succeeded', consumed: 10, requestNo: first.body.requestNo });
  expect([did('quota.verify').length, did('quota.refresh').length]).toEqual([1, 1]);
});

test('points paused: nothing new is sold, and what was bought is spent', async () => {
  const { env, relay, restart } = points();
  env.TAO_POINTS_MODE = 'drain';
  restart();
  expect((await relay('catalog')).body).toMatchObject({ sale: false, inspect: false, options: [] });
  expect((await relay('purchase', topUp)).body.error).toBe('unavailable');
  expect((await relay('redeem', ask)).body.state).toBe('succeeded');
});

test('how often a person topped up is what Alipay granted, and one option alone is the product', async () => {
  const { relay, data } = points();
  for (const [total, topUps] of [[0, 0], [50, 1], [150, 3], [149, 2]]) {
    data['quota.query'] = { ...pointQuota, total, used: 0, remaining: total };
    expect((await relay('quota')).body).toMatchObject({ total, topUps });
  }
  data['charge.query'] = { ...pointCharge, charging_options: [pointOption(50, '9.90'), pointOption(200, '19.90')] };
  expect((await relay('catalog')).body).toMatchObject({ sale: false, options: [] });
  expect((await relay('purchase', { ...topUp, requestId: crypto.randomUUID() })).body.error).toBe('unavailable');
});
