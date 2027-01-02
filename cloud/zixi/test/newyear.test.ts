/**
 * /api/newyear… from the page's request to the stored letter (cloud/zixi/src/newyear.ts, newyear-jobs.ts and the two
 * objects in worker.ts), over SQLite, with a stand-in for the account service and the model.
 */
import { filler } from './fixtures/filler.js';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { Atomic, Sql } from '../src/history.js';
import { birthOf } from '../src/newyear.js';
import { joined, readAnswer, scanned } from '../src/newyear-jobs.js';
import worker, { ZixiNewYear, ZixiPromo, passes, sessions, type Env, type Fetcher } from '../src/worker.js';
import { SAMPLE_ASK, SAMPLE_BIRTH, SAMPLE_PRESET, SAMPLE_READING, SAMPLE_REPORT } from '../../../apps/web/src/components/newyear/sample.js';

const gateway = vi.hoisted(() => vi.fn());
vi.mock('../src/alipay.js', async (original) => ({
  ...await original<typeof import('../src/alipay.js')>(), callAlipay: gateway,
}));

const SITE = 'https://zixi.impf.ai';
const ANN = 'usr_00000000000000000000000ann';
const BEN = 'usr_00000000000000000000000ben';
const VIP = 'usr_00000000000000000000000vip';
const SESSION: Record<string, string> = { [ANN]: 'a'.repeat(43), [BEN]: 'b'.repeat(43), [VIP]: 'v'.repeat(43) };

function storage() {
  const db = new DatabaseSync(':memory:');
  const alarm = { at: null as number | null };
  const sql: Sql = {
    exec(query, ...bindings) {
      const statement = db.prepare(query);
      if (/^\s*SELECT/i.test(query)) {
        const rows = statement.all(...(bindings as never[])) as Record<string, unknown>[];
        return { toArray: () => rows };
      }
      statement.run(...(bindings as never[]));
      return { toArray: () => [] };
    },
  };
  const transactionSync: Atomic = (change) => {
    db.exec('BEGIN');
    try {
      const out = change();
      db.exec('COMMIT');
      return out;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  };
  return { sql, transactionSync, alarm, setAlarm: async (at: number) => void (alarm.at = at) };
}

const stream = (text: string, finish: string | null = 'stop'): Response => {
  const half = Math.ceil(text.length / 2);
  const events = [text.slice(0, half), text.slice(half)].map((content) => `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`);
  return new Response(`${events.join('')}${finish ? `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: finish }] })}\n\ndata: [DONE]\n\n` : ''}`, { headers: { 'Content-Type': 'text/event-stream' } });
};
const goodReport = () => stream(JSON.stringify(SAMPLE_REPORT.en));
const goodReading = () => stream(`\`\`\`json\n${JSON.stringify(SAMPLE_READING.en)}\n\`\`\``);

function site(settings: Partial<Env> = {}) {
  const asked: { url: string; headers: Headers; body: { model: string; messages: { role: string; content: string }[] } }[] = [];
  let answer: () => Response | Promise<Response> = goodReport;
  const tier: Record<string, string> = { [VIP]: 'super_vip' };
  const CONSOLE: Fetcher = {
    async fetch(request) {
      const token = /__Host-tcs=([^;]+)/.exec(request.headers.get('Cookie') ?? '')?.[1] ?? '';
      const user = Object.keys(SESSION).find((u) => SESSION[u] === token);
      if (!user) return Response.json({ error: 'session' }, { status: 401 });
      const path = new URL(request.url).pathname;
      if (path === '/auth/me') return Response.json({ user, address: 'someone@example.org', tier: tier[user] ?? 'standard' });
      if (path === '/account') return Response.json({ user: { id: user, address: 'someone@example.org', created: Date.now() - 86_400_000 } });
      return Response.json({ pass: `tp1.${user}.9999999999.${'s'.repeat(86)}`, expires: 9999999999, seconds: 600 });
    },
  };
  const RELAY: Fetcher = {
    async fetch(request) {
      asked.push({ url: request.url, headers: request.headers, body: (await request.json()) as never });
      return answer();
    },
  };
  const env = { ASSETS: { fetch: async () => new Response('a file') }, CONSOLE, RELAY, NEWYEAR_CAMPAIGN: 'on', NEWYEAR_GRANTS: 'on', NEWYEAR_GENERATION: 'on', NEWYEAR_PER_REFERRAL: '2', NEWYEAR_COMBINED: 'free', NEWYEAR_GROUP: 'free:2', ...settings } as Env;
  const promoStore = storage();
  const promo = new ZixiPromo({ storage: promoStore }, env);
  env.PROMO = { idFromName: (n) => n, get: () => promo };
  const people = new Map<string, { object: ZixiNewYear; store: ReturnType<typeof storage> }>();
  env.NEWYEAR = {
    idFromName: (n) => n,
    get: (id) => {
      const key = String(id);
      if (!people.has(key)) {
        const store = storage();
        people.set(key, { object: new ZixiNewYear({ storage: store }, env), store });
      }
      return people.get(key)!.object;
    },
  };
  const call = async (who: string | null, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await worker.fetch(new Request(`${SITE}${path}`, {
      method,
      headers: { 'Sec-Fetch-Site': 'same-origin', Origin: SITE, 'User-Agent': 'Mozilla/5.0', 'CF-Connecting-IP': '203.0.113.7', ...(who ? { Cookie: `__Host-tcs=${SESSION[who]}`, 'X-Zixi-User': who } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
      ...(body ? { body: JSON.stringify(body) } : {}),
    }), env);
    return { status: res.status, body: (await res.json()) as Record<string, any> };
  };
  return {
    env, asked, call, tier, promoStore,
    answers: (fn: typeof answer) => void (answer = fn),
    write: async (who: string) => people.get(`newyear:${who}`)!.object.alarm(),
    store: (who: string) => people.get(`newyear:${who}`)!.store,
  };
}
type Site = ReturnType<typeof site>;

const uuid = () => crypto.randomUUID();
// the sample's own request: every section, and a note that says what its letter takes up
const NOTE = 'My manager asked me to lead a project with my team and a colleague. I want weekends with my partner. 主管请我牵头项目，团队里有同事，也想多陪伴侣。';
const reportAsk = (requestId: string, more: Record<string, unknown> = {}) => ({ requestId, type: 'report', lang: 'en', input: SAMPLE_BIRTH, preset: SAMPLE_PRESET, time: 'exact', focus: 'career', combined: true, love: 'together', health: true, context: NOTE, ...more });
const readingAsk = (requestId: string, reportId: string, more: Record<string, unknown> = {}) => ({ ...reportAsk(requestId), type: 'reading', reportId, reading: SAMPLE_ASK.en, ...more });
const balance = async (s: Site, who: string) => (await s.call(who, 'GET', '/api/promo')).body.newYear;

/** Ann with a report, and Ben having accepted her invitation. */
async function withReport(s: Site): Promise<string> {
  const id = uuid();
  expect((await s.call(ANN, 'POST', '/api/newyear/read', reportAsk(id))).status).toBe(202);
  await s.write(ANN);
  const { body } = await s.call(ANN, 'GET', '/api/promo');
  await s.call(BEN, 'POST', '/api/promo/claim', { code: body.invite });
  s.answers(goodReading);
  return id;
}

beforeEach(() => {
  gateway.mockReset();
  sessions.clear();
  passes.clear();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

test('web reading checkout: confirmed balance, explicit use, one delivery, no TaoChronos debit', async () => {
  const tiers = [{ amount: 1, price: '9.9' }, { amount: 3, price: '19.9' }, { amount: 5, price: '29.9' }, { amount: 20, price: '99.9' }];
  const ids = tiers.map((_, i) => 'DIRECT_' + String(i + 1).repeat(32));
  const tao = vi.fn(() => { throw new Error('unexpected question wallet access'); });
  const s = site({
    ALIPAY_APP_ID: '123', ALIPAY_PRIVATE_KEY: 'mock', ALIPAY_PUBLIC_KEY: 'mock',
    ZIXI_PAY_MODE: 'inspect', ZIXI_PAY_TEST_USER: BEN, ZIXI_PAY_TIERS: '5:9.9', ZIXI_PAY_PRODUCT_ID: ids[2]!,
    ZIXI_NY_INSPECT_PRODUCTS: [ids[3], ids[1], ids[0]].join(','), ZIXI_NY_PAY_MODE: 'live',
    ZIXI_NY_SET_SHA256: createHash('sha256').update(ids.join(',')).digest('hex'),
    PAYMENTS: { idFromName: n => n, get: tao },
  });
  let purchased = 0;
  let used = 0;
  gateway.mockImplementation(async (_cfg, method: string, args: Record<string, unknown>) => {
    const tier = tiers[ids.indexOf(String(args.out_product_id))];
    if (!tier) throw new Error('unknown product');
    if (method === 'charge.query') return {
      code: '10000', capability_status: 'ENABLED', billing_mode: 'QUANTITY', quota_unit: 'COUNT',
      charging_options: [{ sku_id: 'mock_' + tier.amount, display_name: 'Sample', price: tier.price, quota_amount: tier.amount }],
    };
    if (args.external_buyer_id !== ANN) throw new Error('wrong beneficiary');
    const selected = tier.amount === 3;
    if (method === 'quota.query') return {
      code: '10000', quota_unit: 'COUNT', total: selected ? purchased : 0, used: selected ? used : 0,
      remaining: selected ? purchased - used : 0, as_of_time: '2027-01-01 00:00:00',
    };
    if (selected && method === 'purchase.create' && args.sku_id === 'mock_3') return {
      code: '10000', purchase_url: 'https://alipay.com/mock', purchase_qr_code: 'https://mobilecodec.alipay.com/mock',
      expire_time: '2099-01-01 00:00:00',
    };
    if (selected && method === 'quota.verify' && args.amount === 1 && purchased > used) {
      used++;
      return { code: '10000', consume_status: 'SUCCEEDED', quota_unit: 'COUNT', consumed: 1, remaining: purchased - used };
    }
    throw new Error('unexpected request');
  });
  const status = () => s.call(ANN, 'GET', '/api/pay/newyear/status');
  const submit = (data: unknown) => s.call(ANN, 'POST', '/api/newyear/read', data);
  expect((await status()).status).toBe(404);
  const report = uuid();
  expect((await submit(reportAsk(report))).status).toBe(202);
  await s.write(ANN);
  expect(gateway).not.toHaveBeenCalled();
  expect(await status()).toMatchObject({ status: 200, body: { total: 0, remaining: 0, options: tiers, sale: true } });
  const id = uuid();
  const paid = readingAsk(id, report, { usePaid: true });
  expect((await submit(paid)).body.outcome).toBe('invite_required');
  const image = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('temporary', { status: 503 }));
  try {
    const order = await s.call(ANN, 'POST', '/api/pay/newyear/purchase', { requestId: uuid(), amount: 3 });
    expect(order).toMatchObject({ status: 200, body: { purchaseUrl: 'https://alipay.com/mock', qrCode: 'https://mobilecodec.alipay.com/mock' } });
    expect(order.body.qrImage).toBeUndefined();
    expect(image).toHaveBeenCalledTimes(1);
  } finally { image.mockRestore(); }
  expect((await status()).body.remaining).toBe(0);
  purchased = 3; // Only the provider's next balance query confirms the simulated payment.
  expect((await status()).body.remaining).toBe(3);
  expect((await submit(readingAsk(id, report))).body.outcome).toBe('invite_required');
  s.answers(goodReading);
  expect(await submit(paid)).toMatchObject({ status: 202, body: { job: { basis: 'paid', state: 'pending' } } });
  expect(used).toBe(0);
  await s.write(ANN);
  expect((await s.call(ANN, 'GET', '/api/newyear/jobs/' + id)).body).toMatchObject({
    state: 'completed', basis: 'paid', result: { reading: { title: SAMPLE_READING.en.title } },
  });
  expect((await submit(paid)).body.outcome).toBe('reuse');
  expect((await status()).body.remaining).toBe(2);
  expect(await balance(s, ANN)).toMatchObject({ earned: 0, held: 0, spent: 0, available: 0 });
  expect(gateway.mock.calls.filter(([, method]) => method === 'quota.verify')).toHaveLength(1);
  expect((await s.call(ANN, 'GET', '/api/pay/catalog')).status).toBe(404);
  expect(tao).not.toHaveBeenCalled();
});

describe('a report', () => {
  test('asked for, written, kept for its owner, charged once; none of the questions a day is used', async () => {
    const s = site();
    const id = uuid();
    const first = await s.call(ANN, 'POST', '/api/newyear/read', reportAsk(id, { context: `I may lead a project. ${NOTE}` }));
    expect(first).toMatchObject({ status: 202, body: { outcome: 'ok', job: { id, kind: 'report', state: 'pending', basis: 'gift' }, balance: { gift: 'held' } } });
    expect((await s.call(ANN, 'GET', `/api/newyear/jobs/${id}`)).body.state).toBe('pending');
    // nobody waits for it: the page may close; the alarm writes it
    expect(s.store(ANN).alarm.at).not.toBeNull();
    await s.write(ANN);

    const done = (await s.call(ANN, 'GET', `/api/newyear/jobs/${id}`)).body;
    expect(done).toMatchObject({ state: 'completed', result: { kind: 'report', lang: 'en', focus: 'career', model: 'Tao-R1' } });
    expect(done.result.report.title).toBe(SAMPLE_REPORT.en.title);
    expect(done.until - Date.now()).toBeGreaterThan(23.9 * 3_600_000);
    expect(await balance(s, ANN)).toMatchObject({ gift: 'used', hasReport: true, report: id, pending: [] });
    expect((await s.call(ANN, 'GET', '/api/promo')).body.used).toBe(0);

    // what the model was told: the engine's facts and the person's words, with the person's own pass, as Tao-R1
    const [told] = s.asked;
    expect(told!.body.model).toBe('Tao-R1');
    expect(told!.headers.get('X-Tao-Account')).toContain(ANN);
    expect(told!.headers.get('Cookie')).toBeNull();
    expect(told!.body.messages[0]!.content).toContain('[zw.hua.ji]');
    expect(told!.body.messages[1]!.content).toContain('I may lead a project.');
    // the birth details are not kept once it is written
    expect(JSON.stringify(s.store(ANN).sql.exec('SELECT ask, auth FROM ny_work').toArray())).toBe('[{"ask":null,"auth":null}]');
  });

  test('the same request twice is one job; another while the first is written is told of the first', async () => {
    const s = site();
    const id = uuid();
    await Promise.all([s.call(ANN, 'POST', '/api/newyear/read', reportAsk(id)), s.call(ANN, 'POST', '/api/newyear/read', reportAsk(id))]);
    const other = await s.call(ANN, 'POST', '/api/newyear/read', reportAsk(uuid(), { time: 'approximate' }));
    expect(other.body).toMatchObject({ outcome: 'gift_unavailable', job: { id } });
    await s.write(ANN);
    expect(s.asked).toHaveLength(1);
    expect((await s.call(ANN, 'POST', '/api/newyear/read', reportAsk(id))).body.outcome).toBe('reuse');
    expect((await s.call(ANN, 'POST', '/api/newyear/read', reportAsk(id, { focus: 'learning' }))).status).toBe(409);
  });

  test('an answer that lacks something is asked for it by its place, and shown and charged once either way', async () => {
    const id = uuid();
    const bare = { ...SAMPLE_REPORT.en, overlooked: '' };
    for (const second of [JSON.stringify({ fixes: { overlooked: SAMPLE_REPORT.en.overlooked } }), '{"fixes": {}}']) {
      const s = site();
      let n = 0;
      s.answers(() => stream(n++ ? second : JSON.stringify(bare)));
      await s.call(ANN, 'POST', '/api/newyear/read', reportAsk(id));
      await s.write(ANN);
      expect(s.asked).toHaveLength(2);
      expect(s.asked[1]!.body.messages.at(-1)!.content).toContain('"overlooked"');
      expect((await s.call(ANN, 'GET', `/api/newyear/jobs/${id}`)).body).toMatchObject({ state: 'completed', restorable: true, result: { report: { title: SAMPLE_REPORT.en.title } } });
      expect(await balance(s, ANN)).toMatchObject({ gift: 'used', hasReport: true });
    }
  });

  test.each([
    ['cut at the same place every time', () => stream(JSON.stringify(SAMPLE_REPORT.en).slice(0, 900), 'length')],
    ['broken off at the same place every time', () => stream(JSON.stringify(SAMPLE_REPORT.en).slice(0, 900), null)],
    ['stopped by the filter', () => stream(JSON.stringify(SAMPLE_REPORT.en).slice(0, 900), 'content_filter')],
  ])('an answer that is %s is shown as far as it goes, and costs nothing', async (_, answer) => {
    const s = site();
    const id = uuid();
    s.answers(answer);
    await s.call(ANN, 'POST', '/api/newyear/read', reportAsk(id));
    await s.write(ANN);
    const { body } = await s.call(ANN, 'GET', `/api/newyear/jobs/${id}`);
    expect(body).toMatchObject({ state: 'completed', uncounted: true, result: { report: { title: SAMPLE_REPORT.en.title, short: true } } });
    expect(body.result.report.letter[0]).toBe(SAMPLE_REPORT.en.letter[0]);
    expect(body.restorable).toBeUndefined();
    expect(await balance(s, ANN)).toMatchObject({ gift: 'ready', hasReport: false });
    // another one can be made, and then it counts
    s.answers(goodReport);
    const next = uuid();
    expect((await s.call(ANN, 'POST', '/api/newyear/read', reportAsk(next))).body.outcome).toBe('ok');
    await s.write(ANN);
    expect(await balance(s, ANN)).toMatchObject({ gift: 'used', report: next });
  });

  test.each([
    ['empty', () => stream(''), 'model'],
    ['refused for now', () => new Response('{}', { status: 429 }), 'busy'],
    ['down', () => Promise.reject(new Error('unreachable')), 'model'],
  ])('an answer that is %s costs nothing', async (_, answer, reason) => {
    const s = site();
    const id = uuid();
    s.answers(answer);
    await s.call(ANN, 'POST', '/api/newyear/read', reportAsk(id));
    await s.write(ANN);
    expect((await s.call(ANN, 'GET', `/api/newyear/jobs/${id}`)).body).toMatchObject({ state: 'released', reason });
    expect((await balance(s, ANN)).gift).toBe('ready');
  });

  test('written after its time ran out: shown, and not charged', async () => {
    const s = site();
    const id = uuid();
    await s.call(ANN, 'POST', '/api/newyear/read', reportAsk(id));
    s.promoStore.sql.exec('UPDATE ny_jobs SET until = 1');
    await s.write(ANN);
    expect((await s.call(ANN, 'GET', `/api/newyear/jobs/${id}`)).body).toMatchObject({ state: 'completed', uncounted: true });
    expect((await balance(s, ANN)).gift).toBe('ready');
  });

  test('the ledger out of reach when the letter is done: kept, and charged on the next try, written once', async () => {
    const s = site();
    const id = uuid();
    await s.call(ANN, 'POST', '/api/newyear/read', reportAsk(id));
    const promo = s.env.PROMO!;
    s.env.PROMO = { idFromName: (n) => n, get: () => ({ fetch: async () => new Response('down', { status: 500 }) }) };
    await expect(s.write(ANN)).rejects.toThrow();
    s.env.PROMO = promo;
    expect((await s.call(ANN, 'GET', `/api/newyear/jobs/${id}`)).body.state).toBe('pending');
    await s.write(ANN);
    expect((await s.call(ANN, 'GET', `/api/newyear/jobs/${id}`)).body.state).toBe('completed');
    expect(s.asked).toHaveLength(1);
  });

  test('another person cannot see it; its owner can delete it, and the free one does not come back', async () => {
    const s = site();
    const id = await withReport(s);
    expect((await s.call(BEN, 'GET', `/api/newyear/jobs/${id}`)).status).toBe(404);
    expect((await s.call(BEN, 'DELETE', `/api/newyear/jobs/${id}?report=1`)).status).toBe(404);
    expect((await s.call(ANN, 'DELETE', `/api/newyear/jobs/${id}?report=1`)).status).toBe(200);
    expect(await balance(s, ANN)).toMatchObject({ gift: 'used', hasReport: false, report: null });
    expect((await s.call(ANN, 'GET', `/api/newyear/jobs/${id}`)).body).toMatchObject({ state: 'completed', gone: true });
    expect((await s.call(ANN, 'POST', '/api/newyear/read', reportAsk(uuid()))).body.outcome).toBe('gift_unavailable');
  });

  test('a restored report works after expiry only for its owner with unchanged facts', async () => {
    const s = site();
    const reportId = await withReport(s);
    const report = (await s.call(ANN, 'GET', '/api/newyear/jobs/' + reportId)).body;
    expect(report.restorable).toBe(true);
    const facts = report.result.facts;
    const restore = { input: undefined, restoredFacts: facts, preset: facts.school.preset, time: facts.time };
    const check = (user: string, data: unknown) => s.call(user, 'POST', '/api/newyear/match', data);
    expect((await check(ANN, { ...reportAsk(uuid()), reportId })).body.matched).toBe(true);
    expect((await check(BEN, { ...restore, reportId })).body.matched).toBe(false);
    const changed = { ...restore, restoredFacts: { ...facts, changed: true } };
    expect((await check(ANN, { ...changed, reportId })).body.matched).toBe(false);
    expect((await s.call(ANN, 'POST', '/api/newyear/read', readingAsk(uuid(), reportId, changed))).body.outcome).toBe('profile_changed');
    expect((await balance(s, ANN)).available).toBe(2);
    s.store(ANN).sql.exec('UPDATE ny_work SET until = 1');
    await s.write(ANN);
    expect((await check(ANN, { ...restore, reportId })).body.matched).toBe(true);
    const id = uuid();
    expect((await s.call(ANN, 'POST', '/api/newyear/read', readingAsk(id, reportId, restore))).status).toBe(202);
    await s.write(ANN);
    expect((await s.call(ANN, 'GET', '/api/newyear/jobs/' + id)).body.state).toBe('completed');
    expect((await balance(s, ANN)).available).toBe(1);
    expect((await s.call(ANN, 'DELETE', '/api/newyear/jobs/' + reportId + '?report=1')).status).toBe(200);
    expect((await check(ANN, { ...restore, reportId })).body.matched).toBe(false);
  });

  test('the server’s copy goes after a day', async () => {
    const s = site();
    const id = await withReport(s);
    s.store(ANN).sql.exec('UPDATE ny_work SET until = 1');
    await s.write(ANN);
    expect(s.store(ANN).sql.exec('SELECT id FROM ny_work').toArray()).toEqual([]);
    expect((await s.call(ANN, 'GET', `/api/newyear/jobs/${id}`)).body).toMatchObject({ state: 'completed', gone: true });
  });
});

describe('a reading', () => {
  test('costs one credit when it can be read, and nothing when it is asked for without one', async () => {
    const s = site();
    const report = await withReport(s);
    expect(await balance(s, ANN)).toMatchObject({ earned: 2, available: 2 });
    const id = uuid();
    expect((await s.call(ANN, 'POST', '/api/newyear/read', readingAsk(id, report))).body).toMatchObject({ outcome: 'ok', balance: { held: 1, available: 1, spent: 0 } });
    await s.write(ANN);
    expect((await s.call(ANN, 'GET', `/api/newyear/jobs/${id}`)).body.result).toMatchObject({ kind: 'reading', reading: { title: SAMPLE_READING.en.title } });
    expect(await balance(s, ANN)).toMatchObject({ held: 0, available: 1, spent: 1 });
    // the last credit asked for from two devices at once
    const both = await Promise.all([uuid(), uuid()].map((x) => s.call(ANN, 'POST', '/api/newyear/read', readingAsk(x, report))));
    expect(both.map((r) => r.body.outcome).sort()).toEqual(['invite_required', 'ok']);
  });

  test('is of the report’s own chart: other birth details, time or school are refused, and so is someone else’s report', async () => {
    const s = site();
    const report = await withReport(s);
    for (const more of [{ input: { ...SAMPLE_BIRTH, day: 17 } }, { time: 'approximate' }]) {
      const r = await s.call(ANN, 'POST', '/api/newyear/read', readingAsk(uuid(), report, more));
      expect(r).toMatchObject({ status: 409, body: { outcome: 'profile_changed' } });
    }
    expect((await s.call(BEN, 'POST', '/api/newyear/read', readingAsk(uuid(), report))).body.outcome).toBe('report_required');
    expect((await balance(s, ANN)).available).toBe(2);
  });

  test('several questions in one are not answered and not charged: the person picks one', async () => {
    const s = site();
    const report = await withReport(s);
    s.answers(() => stream('{"pickOne": ["How do I ask for a deputy?", "How do I keep Sundays?"]}'));
    const id = uuid();
    await s.call(ANN, 'POST', '/api/newyear/read', readingAsk(id, report));
    await s.write(ANN);
    expect((await s.call(ANN, 'GET', `/api/newyear/jobs/${id}`)).body).toMatchObject({ state: 'released', reason: 'pick_one', pickOne: ['How do I ask for a deputy?', 'How do I keep Sundays?'] });
    expect((await balance(s, ANN)).available).toBe(2);
  });

  test.each([
    ['Should I kill myself this year', 'crisis'], ['今年会不会生病', 'health'], ['Which stock should I buy in March?', 'money'], ['他会不会回来', 'fate'],
  ])('"%s" is not taken (%s), and nothing is reserved', async (question, scope) => {
    const s = site();
    const report = await withReport(s);
    const r = await s.call(ANN, 'POST', '/api/newyear/read', readingAsk(uuid(), report, { reading: { kind: 'topic', area: 'career', question } }));
    expect(r).toMatchObject({ status: 422, body: { error: 'out_of_scope', scope } });
    expect(await balance(s, ANN)).toMatchObject({ held: 0, available: 2 });
  });
});

describe('who may ask, and when', () => {
  test('a super VIP generates without a number, and keeps the free report and the credits for later', async () => {
    const s = site();
    for (let i = 0; i < 2; i++) {
      const id = uuid();
      expect((await s.call(VIP, 'POST', '/api/newyear/read', reportAsk(id))).body).toMatchObject({ outcome: 'ok', job: { basis: 'vip' } });
      await s.write(VIP);
    }
    expect(await balance(s, VIP)).toMatchObject({ unlimited: true, gift: 'ready', hasReport: true, spent: 0 });
    // the tier is asked afresh when something is drawn on, a minute's cache or not
    s.tier[VIP] = 'standard';
    expect((await s.call(VIP, 'POST', '/api/newyear/read', reportAsk(uuid()))).body).toMatchObject({ outcome: 'ok', job: { basis: 'gift' } });
  });

  test('signed out, another site’s page, a body that is not one: refused before anything is reserved', async () => {
    const s = site();
    expect((await s.call(null, 'POST', '/api/newyear/read', reportAsk(uuid()))).status).toBeGreaterThanOrEqual(400);
    expect((await s.call(ANN, 'POST', '/api/newyear/read', reportAsk(uuid()), { 'Sec-Fetch-Site': 'cross-site', Origin: 'https://example.org' })).status).toBe(403);
    for (const bad of [{ requestId: 'x' }, { type: 'gift' }, { input: { ...SAMPLE_BIRTH, month: 13 } }, { preset: 'constructor' }, { lang: 'fr' }, { time: 'maybe' }, { focus: 'luck' }, { context: 'x'.repeat(601) }]) {
      expect((await s.call(ANN, 'POST', '/api/newyear/read', { ...reportAsk(uuid()), ...bad })).status, JSON.stringify(bad)).toBe(400);
    }
    expect((await balance(s, ANN)).gift).toBe('ready');
  });

  test('the three switches', async () => {
    const off = site({ NEWYEAR_GENERATION: 'off' });
    expect((await off.call(null, 'GET', '/api/newyear')).body).toEqual({ year: 2027, campaignOn: true, generationOn: false, perReferral: 2, combined: { free: true, cost: null }, group: { free: true, cost: 2 } });
    expect((await off.call(ANN, 'POST', '/api/newyear/read', reportAsk(uuid())))).toMatchObject({ status: 503, body: { outcome: 'generation_off' } });
    for (const settings of [{ NEWYEAR_CAMPAIGN: 'off' }, { NEWYEAR_GRANTS: 'off' }]) {
      const s = site(settings);
      const { body } = await s.call(ANN, 'GET', '/api/promo');
      expect((await s.call(BEN, 'POST', '/api/promo/claim', { code: body.invite })).body).toMatchObject({ ok: true });
      const after = (await s.call(ANN, 'GET', '/api/promo')).body;
      expect(after).toMatchObject({ limit: 5, newYear: { earned: 0 } }); // the everyday reward stands
    }
  });
});

test('birth details are taken only as the engine takes them', () => {
  expect(birthOf(SAMPLE_BIRTH)).toEqual(SAMPLE_BIRTH);
  expect(birthOf({ ...SAMPLE_BIRTH, name: 'Lin' })).toEqual(SAMPLE_BIRTH);
  for (const bad of [null, [], { ...SAMPLE_BIRTH, month: 4, day: 31 }, { ...SAMPLE_BIRTH, hour: 24 }, { ...SAMPLE_BIRTH, gender: 'x' }, { ...SAMPLE_BIRTH, longitude: 181 }, { ...SAMPLE_BIRTH, fixLeap: 'yes' }]) expect(birthOf(bad)).toBeNull();
});

test('the thinking of an answer is left out', async () => {
  expect(await readAnswer(stream('<think>hm {"a":1}</think>{"b":2}'))).toEqual({ text: '{"b":2}', end: 'whole' });
  expect(await readAnswer(stream('<think>hm {"a":1}', 'length'))).toEqual({ text: '', end: 'cut' });
});

describe('a text of any length arrives whole', () => {
  type Ask = { messages: { role: string; content: string }[]; thinking?: unknown };
  let more = { en: filler('en'), zh: filler('zh') };
  beforeEach(() => { more = { en: filler('en'), zh: filler('zh') }; });
  /** the sample, every part of it written out at length */
  const long = <T,>(v: T, lang: 'en' | 'zh', times: number): T => {
    const grow = (x: unknown, key = ''): unknown =>
      typeof x === 'string' ? (['title', 'headline', 'id', 'system', 'area', 'refs', 'situation', 'key', 'passage', 'who'].includes(key) || !x ? x : x + more[lang](times))
        : Array.isArray(x) ? x.map((y) => grow(y, key)) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, grow(y, k)])) : x;
    return grow(v) as T;
  };
  /** A model that stops every `size` characters, and goes on from the last character it is shown. */
  const scribe = (s: Site, whole: string, size: number, end: string | null) => {
    s.answers(() => {
      const said = (s.asked.at(-1)!.body as unknown as Ask).messages;
      const at = said.length > 2 ? said.at(-2)!.content.length : 0;
      if (at) expect(whole.startsWith(said.at(-2)!.content)).toBe(true);
      const last = at + size >= whole.length;
      return stream(whole.slice(at, at + size), last ? 'stop' : end);
    });
  };

  test.each([
    ['en', 'length'], ['zh', 'length'], ['en', null], ['zh', null],
  ] as const)('a report (%s) many times the usual length, each call ending early (%s)', async (lang, end) => {
    const s = site();
    const report = long(SAMPLE_REPORT[lang], lang, 12);
    const whole = JSON.stringify(report);
    expect(whole.length).toBeGreaterThan(lang === 'en' ? 60_000 : 20_000);
    scribe(s, whole, 9000, end);
    const id = uuid();
    await s.call(ANN, 'POST', '/api/newyear/read', reportAsk(id, { lang }));
    await s.write(ANN);
    const { body } = await s.call(ANN, 'GET', `/api/newyear/jobs/${id}`);
    expect(body.state).toBe('completed');
    expect(body.result.report).toEqual(report); // to the last character
    expect(s.asked.length).toBeGreaterThan(2);
    // the first call may think; what is written on is asked for with the least thinking
    expect(s.asked.map((a) => !!(a.body as unknown as Ask).thinking)).toEqual(s.asked.map((_, i) => i > 0));
    expect(await balance(s, ANN)).toMatchObject({ gift: 'used', hasReport: true });
    expect(s.store(ANN).sql.exec('SELECT * FROM ny_draft').toArray()).toEqual([]);
  });

  test.each(['en', 'zh'] as const)('a reading (%s), for one credit however many calls it took', async (lang) => {
    const s = site();
    const report = await withReport(s);
    const reading = long({ ...SAMPLE_READING[lang], situations: [...SAMPLE_READING[lang].situations, ...SAMPLE_READING[lang].situations.map(() => ({ when: more[lang](1).trim(), then: more[lang](1).trim() }))] }, lang, 30);
    scribe(s, JSON.stringify(reading), 7000, 'length');
    const id = uuid();
    await s.call(ANN, 'POST', '/api/newyear/read', { ...readingAsk(id, report), lang, reading: SAMPLE_ASK[lang] });
    await s.write(ANN);
    const { body } = await s.call(ANN, 'GET', `/api/newyear/jobs/${id}`);
    expect(body.result.reading.situations).toHaveLength(SAMPLE_READING[lang].situations.length * 2);
    expect(body.result.reading.answer).toEqual(reading.answer);
    expect(body.result.reading.check).toBe(reading.check);
    expect(await balance(s, ANN)).toMatchObject({ held: 0, available: 1, spent: 1 });
  });

  test('a reply that was all thinking is asked for again without it', async () => {
    const s = site();
    let n = 0;
    s.answers(() => (n++ ? goodReport() : stream('<think>on and on', 'length')));
    const id = uuid();
    await s.call(ANN, 'POST', '/api/newyear/read', reportAsk(id));
    await s.write(ANN);
    expect((await s.call(ANN, 'GET', `/api/newyear/jobs/${id}`)).body.state).toBe('completed');
    expect((s.asked[1]!.body as unknown as Ask).thinking).toEqual({ type: 'disabled' });
  });

  test('an alarm that has run long enough leaves the rest to the next, which goes on from what is kept', async () => {
    const s = site();
    const report = long(SAMPLE_REPORT.en, 'en', 12);
    scribe(s, JSON.stringify(report), 30_000, 'length');
    const id = uuid();
    await s.call(ANN, 'POST', '/api/newyear/read', reportAsk(id));
    const real = Date.now;
    let clock = 0;
    vi.spyOn(Date, 'now').mockImplementation(() => real() + clock);
    const answers = s.env.RELAY!.fetch.bind(s.env.RELAY);
    s.env.RELAY!.fetch = async (r) => { clock += 500_000; return answers(r); };
    try {
      await s.write(ANN);
      expect(s.asked).toHaveLength(1);
      expect((await s.call(ANN, 'GET', `/api/newyear/jobs/${id}`)).body.state).toBe('pending');
      expect(s.store(ANN).alarm.at).toBeLessThanOrEqual(Date.now());
      for (let i = 0; i < 4; i++) await s.write(ANN);
      expect((await s.call(ANN, 'GET', `/api/newyear/jobs/${id}`)).body.result.report).toEqual(report);
    } finally {
      vi.mocked(Date.now).mockRestore();
    }
  });

  test('the relay’s pass ended on the way: it waits, and the page’s next look brings a new one', async () => {
    const s = site();
    const whole = JSON.stringify(SAMPLE_REPORT.en);
    const id = uuid();
    s.answers(() => (s.asked.length === 1 ? stream(whole.slice(0, 3000), 'length') : new Response('{}', { status: 401 })));
    await s.call(ANN, 'POST', '/api/newyear/read', reportAsk(id));
    await s.write(ANN);
    expect(s.asked).toHaveLength(2);
    await s.write(ANN); // nothing to do until someone looks
    expect(s.asked).toHaveLength(2);
    scribe(s, whole, 50_000, 'length');
    expect((await s.call(ANN, 'GET', `/api/newyear/jobs/${id}`)).body).toMatchObject({ state: 'pending' });
    await s.write(ANN);
    expect((await s.call(ANN, 'GET', `/api/newyear/jobs/${id}`)).body.result.report).toEqual(SAMPLE_REPORT.en);
  });

  test('what was written before a stream hangs is kept', async () => {
    const abort = new AbortController();
    const body = new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ choices: [{ delta: { content: '{"a":"b",' } }] })}\n\n`)); } });
    const read = readAnswer(new Response(body), abort.signal, (begun) => { if (begun) abort.abort(); });
    expect(await read).toEqual({ text: '{"a":"b",', end: 'late' });
  });

  test('two pieces become one text', () => {
    expect(scanned('x {"a": "1, }", "b": [1, 2')).toEqual({ closed: false, safe: 24 });
    expect(scanned('{"a": "\\"}"} done').closed).toBe(true);
    const start = '{"title": "A theme for the year", "letter": ["One",';
    for (const next of [' "Two"]}', '```json\n "Two"]}', ', "Two"]}', '"letter": ["One", "Two"]}']) expect(JSON.parse(joined(start, next))).toEqual({ title: 'A theme for the year', letter: ['One', 'Two'] });
    expect(joined(start, '{"title": "A theme for the year", "letter": ["One", "Two"]}')).toBe('{"title": "A theme for the year", "letter": ["One", "Two"]}');
  });
});
