/**
 * /api/newyear… from the page's request to the stored letter (cloud/zixi/src/newyear.ts, newyear-jobs.ts and the two
 * objects in worker.ts), over SQLite, with a stand-in for the account service and the model.
 */
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { Atomic, Sql } from '../src/history.js';
import { birthOf } from '../src/newyear.js';
import { readAnswer } from '../src/newyear-jobs.js';
import worker, { ZixiNewYear, ZixiPromo, passes, sessions, type Env, type Fetcher } from '../src/worker.js';
import { SAMPLE_ASK, SAMPLE_BIRTH, SAMPLE_PRESET, SAMPLE_READING, SAMPLE_REPORT } from '../../../apps/web/src/components/newyear/sample.js';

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
  const env = { ASSETS: { fetch: async () => new Response('a file') }, CONSOLE, RELAY, NEWYEAR_CAMPAIGN: 'on', NEWYEAR_GRANTS: 'on', NEWYEAR_GENERATION: 'on', NEWYEAR_PER_REFERRAL: '2', ...settings } as Env;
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
const reportAsk = (requestId: string, more: Record<string, unknown> = {}) => ({ requestId, type: 'report', lang: 'en', input: SAMPLE_BIRTH, preset: SAMPLE_PRESET, time: 'exact', focus: 'career', ...more });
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
  sessions.clear();
  passes.clear();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('a report', () => {
  test('asked for, written, kept for its owner, charged once; none of the questions a day is used', async () => {
    const s = site();
    const id = uuid();
    const first = await s.call(ANN, 'POST', '/api/newyear/read', reportAsk(id, { context: 'I may lead a project.' }));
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

  test('an answer that does not hold is asked for once more with the reasons, and then given up at no cost', async () => {
    const s = site();
    const id = uuid();
    const invented = { ...SAMPLE_REPORT.en, areas: SAMPLE_REPORT.en.areas.map((a) => ({ ...a, refs: ['zw.hua.nothing'] })) };
    let n = 0;
    s.answers(() => (n++ ? goodReport() : stream(JSON.stringify(invented))));
    await s.call(ANN, 'POST', '/api/newyear/read', reportAsk(id));
    await s.write(ANN);
    expect(s.asked).toHaveLength(2);
    expect(s.asked[1]!.body.messages.at(-1)!.content).toContain('zw.hua.nothing');
    expect((await s.call(ANN, 'GET', `/api/newyear/jobs/${id}`)).body.state).toBe('completed');

    const t = site();
    t.answers(() => stream(JSON.stringify(invented)));
    await t.call(ANN, 'POST', '/api/newyear/read', reportAsk(id));
    await t.write(ANN);
    expect(t.asked).toHaveLength(2);
    expect((await t.call(ANN, 'GET', `/api/newyear/jobs/${id}`)).body).toMatchObject({ state: 'released', reason: 'check' });
    expect(await balance(t, ANN)).toMatchObject({ gift: 'ready', hasReport: false });
  });

  test.each([
    ['empty', () => stream(''), 'model'],
    ['cut at its length', () => stream(JSON.stringify(SAMPLE_REPORT.en), 'length'), 'model'],
    ['broken off', () => stream(JSON.stringify(SAMPLE_REPORT.en), null), 'model'],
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

  test('written after its time ran out: not delivered, not charged', async () => {
    const s = site();
    const id = uuid();
    await s.call(ANN, 'POST', '/api/newyear/read', reportAsk(id));
    s.promoStore.sql.exec('UPDATE ny_jobs SET until = 1');
    await s.write(ANN);
    expect((await s.call(ANN, 'GET', `/api/newyear/jobs/${id}`)).body).toMatchObject({ state: 'released', reason: 'timeout' });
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
    expect((await off.call(null, 'GET', '/api/newyear')).body).toEqual({ year: 2027, campaignOn: true, generationOn: false, perReferral: 2 });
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
  expect(await readAnswer(stream('<think>hm {"a":1}</think>{"b":2}'))).toBe('{"b":2}');
});
