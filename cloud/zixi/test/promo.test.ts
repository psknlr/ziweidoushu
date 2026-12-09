/**
 * Questions a day and invitations (cloud/zixi/src/promo.ts, and its routes in worker.ts): the store over SQLite
 * (node:sqlite stands in for a Durable Object's), and what the Worker does with a question — counted, or refused,
 * before it goes on to the model relay with the person's pass.
 */
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, test } from 'vitest';
import type { Atomic, Sql } from '../src/history.js';
import { CODE, PROMO_RULES, PromoCore, newCode, nextDay, promoDay, promoMonth } from '../src/promo.js';
import worker, { ZixiPromo, passes, promoRules, sessions, type Env, type Fetcher, type ObjectNamespace } from '../src/worker.js';

const SITE = 'https://zixi.impf.ai';
const ANN = 'usr_00000000000000000000000ann';
const BEN = 'usr_00000000000000000000000ben';
const CAT = 'usr_00000000000000000000000cat';
const VIP = 'usr_00000000000000000000000vip';
const DAY = 86_400_000;
/** 2026-12-09, 10:00 in Beijing */
const NOW = Date.UTC(2026, 11, 9, 2, 0, 0);

function storage(): { sql: Sql; transactionSync: Atomic } {
  const db = new DatabaseSync(':memory:');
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
      const result = change();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  };
  return { sql, transactionSync };
}

const core = () => {
  const s = storage();
  return new PromoCore(s.sql, PROMO_RULES, s.transactionSync);
};

describe('Beijing days', () => {
  test('the day turns at midnight in Beijing (16:00 UTC)', () => {
    expect(promoDay(Date.UTC(2026, 11, 9, 15, 59, 59))).toBe('2026-12-09');
    expect(promoDay(Date.UTC(2026, 11, 9, 16, 0, 0))).toBe('2026-12-10');
    expect(nextDay(Date.UTC(2026, 11, 9, 2, 0, 0))).toBe(Date.UTC(2026, 11, 9, 16, 0, 0));
    expect(nextDay(Date.UTC(2026, 11, 9, 16, 0, 0))).toBe(Date.UTC(2026, 11, 10, 16, 0, 0));
    // and so does the month: 1 January begins at 16:00 UTC on 31 December
    expect(promoMonth(Date.UTC(2026, 11, 31, 15, 59))).toBe('2026-12');
    expect(promoMonth(Date.UTC(2026, 11, 31, 16, 0))).toBe('2027-01');
  });
});

describe('questions a day', () => {
  test('three a day; the fourth is refused, and nothing is counted for it', () => {
    const c = core();
    const asked = [1, 2, 3].map((n) => c.admit(ANN, `turn-000${n}`, false, NOW + n));
    expect(asked.map((a) => [a.ok, a.counted, a.used, a.left])).toEqual([
      [true, true, 1, 2],
      [true, true, 2, 1],
      [true, true, 3, 0],
    ]);
    const fourth = c.admit(ANN, 'turn-0004', false, NOW + 4);
    expect(fourth).toMatchObject({ ok: false, counted: false, used: 3, limit: 3, left: 0, base: 3, perReferral: 2, referrals: 0, day: '2026-12-09', month: '2026-12' });
    expect(fourth.resetsAt).toBe(Date.UTC(2026, 11, 9, 16, 0, 0));
    expect(c.status(ANN, false, NOW + 5)).toMatchObject({ used: 3, left: 0 });
  });

  test('a question is counted once, however many requests it takes, even once the day’s number is reached', () => {
    const c = core();
    expect(c.admit(ANN, 'turn-aaaa', false, NOW)).toMatchObject({ ok: true, counted: true, used: 1 });
    expect(c.admit(ANN, 'turn-aaaa', false, NOW + 1)).toMatchObject({ ok: true, counted: false, used: 1 });
    c.admit(ANN, 'turn-bbbb', false, NOW + 2);
    c.admit(ANN, 'turn-cccc', false, NOW + 3);
    // the number is reached: the third question's "write on" is still let through, a new question is not
    expect(c.admit(ANN, 'turn-cccc', false, NOW + 4)).toMatchObject({ ok: true, counted: false, used: 3, left: 0 });
    expect(c.admit(ANN, 'turn-dddd', false, NOW + 5)).toMatchObject({ ok: false });
  });

  test('each person has their own count, and a new Beijing day starts again', () => {
    const c = core();
    for (const n of [1, 2, 3]) c.admit(ANN, `turn-000${n}`, false, NOW);
    expect(c.admit(BEN, 'turn-0001', false, NOW)).toMatchObject({ ok: true, used: 1, left: 2 });
    const tomorrow = Date.UTC(2026, 11, 9, 16, 0, 1);
    expect(c.admit(ANN, 'turn-0004', false, tomorrow)).toMatchObject({ ok: true, counted: true, used: 1, left: 2, day: '2026-12-10' });
    // yesterday's question ids are gone: the same id asked again today is a question of today's
    expect(c.admit(ANN, 'turn-0001', false, tomorrow)).toMatchObject({ ok: true, counted: true, used: 2 });
  });

  test('a question the model did not take is given back', () => {
    const c = core();
    const a = c.admit(ANN, 'turn-0001', false, NOW);
    c.refund(ANN, 'turn-0001', a.day);
    expect(c.status(ANN, false, NOW)).toMatchObject({ used: 0, left: 3 });
  });

  test('a super VIP has no number', () => {
    const c = core();
    for (let n = 0; n < 20; n++) expect(c.admit(VIP, `turn-${String(n).padStart(4, '0')}`, true, NOW).ok).toBe(true);
    expect(c.status(VIP, true, NOW)).toMatchObject({ used: 20, limit: null, left: null });
  });
});

describe('invitations', () => {
  test('a person’s code is made once and stays', () => {
    const c = core();
    const code = c.invite(ANN, NOW);
    expect(code).toMatch(CODE);
    expect(c.invite(ANN, NOW + DAY)).toBe(code);
    expect(c.invite(BEN, NOW)).not.toBe(code);
  });

  test('codes use 31 letters and digits, none of 0, o, 1, l, i', () => {
    const seen = new Set<string>();
    for (let n = 0; n < 300; n++) for (const ch of newCode()) seen.add(ch);
    expect([...seen].sort().join('')).toBe('23456789abcdefghjkmnpqrstuvwxyz');
    // a byte of 248 or more is skipped, so that no letter is likelier than another
    const bytes = [255, 248, 0, 30, 31, 247, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect(newCode(() => Uint8Array.from(bytes))).toBe('2z2z3456');
  });

  test('each new person who accepts adds two a day, for the rest of this month', () => {
    const c = core();
    const code = c.invite(ANN, NOW);
    expect(c.claim(BEN, code, NOW - DAY, NOW)).toEqual({ ok: true, month: '2026-12' });
    expect(c.status(ANN, false, NOW)).toMatchObject({ referrals: 1, limit: 5, left: 5 });
    expect(c.claim(CAT, code.toLowerCase(), NOW - 2 * DAY, NOW)).toEqual({ ok: true, month: '2026-12' });
    expect(c.status(ANN, false, NOW)).toMatchObject({ referrals: 2, limit: 7 });
    for (let n = 0; n < 7; n++) expect(c.admit(ANN, `turn-000${n}`, false, NOW).ok).toBe(true);
    expect(c.admit(ANN, 'turn-0007', false, NOW).ok).toBe(false);
    // the people invited have the usual three
    expect(c.status(BEN, false, NOW)).toMatchObject({ referrals: 0, limit: 3 });
    // January: back to three, until someone accepts in January
    const january = Date.UTC(2026, 11, 31, 16, 0, 0);
    expect(c.status(ANN, false, january)).toMatchObject({ month: '2027-01', referrals: 0, limit: 3 });
  });

  test('refused: an unknown code, one’s own, a second invitation, an account that is not new', () => {
    const c = core();
    const anns = c.invite(ANN, NOW);
    const bens = c.invite(BEN, NOW);
    expect(c.claim(CAT, 'zzzzzzzz', NOW, NOW)).toEqual({ ok: false, error: 'unknown_code' });
    expect(c.claim(ANN, anns, NOW, NOW)).toEqual({ ok: false, error: 'self' });
    expect(c.claim(CAT, anns, NOW - DAY, NOW)).toMatchObject({ ok: true });
    expect(c.claim(CAT, bens, NOW - DAY, NOW)).toEqual({ ok: false, error: 'already' });
    expect(c.claim(CAT, anns, NOW - DAY, NOW)).toEqual({ ok: false, error: 'already' });
    // seven days old is still new; a minute more is not; an unknown age is not
    const dan = 'usr_00000000000000000000000dan';
    const eve = 'usr_00000000000000000000000eve';
    expect(c.claim(dan, anns, NOW - 7 * DAY - 60_000, NOW)).toEqual({ ok: false, error: 'not_new' });
    expect(c.claim(dan, anns, Number.NaN, NOW)).toEqual({ ok: false, error: 'not_new' });
    expect(c.claim(eve, anns, NOW - 7 * DAY, NOW)).toMatchObject({ ok: true });
    expect(c.status(ANN, false, NOW).referrals).toBe(2);
    expect(c.status(BEN, false, NOW).referrals).toBe(0);
  });

  test('the numbers come from the deploy’s settings, and an odd one keeps its default', () => {
    expect(promoRules({})).toEqual({ base: 3, perReferral: 2, newDays: 7 });
    expect(promoRules({ PROMO_BASE: '5', PROMO_PER_REFERRAL: '1', PROMO_NEW_DAYS: '3' })).toEqual({ base: 5, perReferral: 1, newDays: 3 });
    expect(promoRules({ PROMO_BASE: '-1', PROMO_PER_REFERRAL: 'two', PROMO_NEW_DAYS: '2.5' })).toEqual({ base: 3, perReferral: 2, newDays: 7 });
  });
});

// ---------------------------------------------------------------- the Worker's routes

const SESSIONS: Record<string, { user: string; tier: string; created: number }> = {
  ['a'.repeat(43)]: { user: ANN, tier: 'standard', created: Date.now() - 400 * DAY },
  ['b'.repeat(43)]: { user: BEN, tier: 'standard', created: Date.now() - DAY },
  ['c'.repeat(43)]: { user: CAT, tier: 'standard', created: Date.now() - 30 * DAY },
  ['v'.repeat(43)]: { user: VIP, tier: 'super_vip', created: Date.now() - 400 * DAY },
};
const SESSION_OF = Object.fromEntries(Object.entries(SESSIONS).map(([token, s]) => [s.user, token]));

function site(options: { relay?: (request: Request) => Response | Promise<Response>; relayBound?: boolean } = {}) {
  const console_: Request[] = [];
  const relay: Request[] = [];
  const CONSOLE: Fetcher = {
    async fetch(request) {
      console_.push(request);
      const token = /__Host-tcs=([^;]+)/.exec(request.headers.get('Cookie') ?? '')?.[1] ?? '';
      const s = SESSIONS[token];
      if (token === 'x'.repeat(43)) return new Response('down', { status: 500 });
      if (!s) return Response.json({ error: 'session' }, { status: 401 });
      const path = new URL(request.url).pathname;
      if (path === '/auth/me') return Response.json({ user: s.user, address: 'someone@example.org', tier: s.tier });
      if (path === '/account') return Response.json({ user: { id: s.user, address: 'someone@example.org', created: s.created } });
      if (path === '/auth/pass' && request.method === 'POST') return Response.json({ pass: `tp1.${s.user}.9999999999.${'s'.repeat(86)}`, expires: 9999999999, seconds: 600 });
      return Response.json({ error: 'not_found' }, { status: 404 });
    },
  };
  const RELAY: Fetcher = {
    async fetch(request) {
      relay.push(request);
      return options.relay ? options.relay(request) : new Response('data: {"choices":[]}\n\ndata: [DONE]\n\n', { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
    },
  };
  let promo: ZixiPromo | null = null;
  const PROMO: ObjectNamespace = {
    idFromName: (name) => name,
    get: (id) => {
      expect(id).toBe('promo');
      promo ??= new ZixiPromo({ storage: storage() }, {});
      return promo;
    },
  };
  const env: Env = { ASSETS: { fetch: async () => new Response('a file') }, CONSOLE, PROMO, ...(options.relayBound === false ? {} : { RELAY }) };
  return { env, console: console_, relay };
}

const BROWSER = {
  'Sec-Fetch-Site': 'same-origin',
  'Sec-Fetch-Mode': 'cors',
  'Sec-Fetch-Dest': 'empty',
  Origin: SITE,
  'User-Agent': 'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',
  'Accept-Language': 'zh-CN,zh;q=0.9',
  'CF-Connecting-IP': '203.0.113.7',
  'CF-IPCountry': 'CN',
};

function ask(env: Env, who: string | null, turn: string | null, options: { headers?: Record<string, string>; body?: string } = {}) {
  const headers: Record<string, string> = { ...BROWSER, 'Content-Type': 'application/json', Accept: 'text/event-stream' };
  if (who) {
    headers.Cookie = `theme=dark; __Host-tcs=${SESSION_OF[who] ?? who}`;
    headers['X-Zixi-User'] = who.startsWith('usr_') ? who : ANN;
  }
  if (turn) headers['X-Tao-Turn'] = turn;
  Object.assign(headers, options.headers ?? {});
  return worker.fetch(new Request(`${SITE}/api/chat`, { method: 'POST', headers, body: options.body ?? JSON.stringify({ model: 'Tao-R1', messages: [{ role: 'user', content: '今天吃什么?' }], stream: true }) }), env);
}

const promoOf = (env: Env, who: string) =>
  worker.fetch(new Request(`${SITE}/api/promo`, { headers: { 'Sec-Fetch-Site': 'same-origin', Cookie: `__Host-tcs=${SESSION_OF[who]}`, 'X-Zixi-User': who } }), env);
const claim = (env: Env, who: string, code: unknown) =>
  worker.fetch(
    new Request(`${SITE}/api/promo/claim`, {
      method: 'POST',
      headers: { 'Sec-Fetch-Site': 'same-origin', Origin: SITE, 'Content-Type': 'application/json', Cookie: `__Host-tcs=${SESSION_OF[who]}`, 'X-Zixi-User': who },
      body: JSON.stringify({ code }),
    }),
    env,
  );

describe('POST /api/chat', () => {
  beforeEach(() => {
    sessions.clear();
    passes.clear();
  });

  test('three questions go on to the relay with the person’s pass; the fourth is refused before it', async () => {
    const s = site();
    const left: (string | null)[] = [];
    for (const n of [1, 2, 3]) {
      const res = await ask(s.env, ANN, `turn-000${n}`);
      expect(res.status).toBe(200);
      expect(res.headers.get('Content-Type')).toBe('text/event-stream');
      expect(await res.text()).toContain('[DONE]');
      left.push(res.headers.get('X-Zixi-Left'));
      expect(res.headers.get('X-Zixi-Limit')).toBe('3');
    }
    expect(left).toEqual(['2', '1', '0']);
    expect(s.relay).toHaveLength(3);

    const fourth = await ask(s.env, ANN, 'turn-0004');
    expect(fourth.status).toBe(429);
    const body = (await fourth.json()) as { error: { type: string }; quota: { used: number; limit: number; left: number; referrals: number; perReferral: number } };
    expect(body.error.type).toBe('zixi_quota');
    expect(body.quota).toMatchObject({ used: 3, limit: 3, left: 0, referrals: 0, perReferral: 2 });
    expect(Number(fourth.headers.get('Retry-After'))).toBeGreaterThanOrEqual(60);
    expect(s.relay).toHaveLength(3);

    // a request of a question already counted (an answer written on) still goes through
    expect((await ask(s.env, ANN, 'turn-0003')).status).toBe(200);
    expect(s.relay).toHaveLength(4);
  });

  test('what reaches the relay: the request, the pass, the turn and the browser’s own headers — no cookie, no account id of the page’s', async () => {
    const s = site();
    const body = JSON.stringify({ model: 'Tao-R1', messages: [{ role: 'user', content: '你好' }], stream: true, max_completion_tokens: 32768 });
    await ask(s.env, ANN, 'turn-0001', { body });
    const passed = s.relay[0]!;
    expect(passed.url).toBe('https://chat-api.impf.ai/v1/chat/completions');
    expect(passed.method).toBe('POST');
    expect(await passed.text()).toBe(body);
    expect(passed.headers.get('X-Tao-Account')).toBe(`tp1.${ANN}.9999999999.${'s'.repeat(86)}`);
    expect(passed.headers.get('X-Tao-Turn')).toBe('turn-0001');
    for (const [name, value] of Object.entries(BROWSER)) expect(passed.headers.get(name)).toBe(value);
    expect(passed.headers.get('Cookie')).toBeNull();
    expect(passed.headers.get('X-Zixi-User')).toBeNull();
  });

  test('the pass is asked of the console once, as the page asked it, and kept for the next questions', async () => {
    const s = site();
    for (const n of [1, 2, 3]) await ask(s.env, ANN, `turn-000${n}`);
    const passAsks = s.console.filter((r) => new URL(r.url).pathname === '/auth/pass');
    expect(passAsks).toHaveLength(1);
    const p = passAsks[0]!;
    expect(p.method).toBe('POST');
    expect(p.url).toBe(`${SITE}/auth/pass`);
    expect(p.headers.get('Origin')).toBe(SITE);
    expect(p.headers.get('Content-Type')).toBe('application/json');
    expect(p.headers.get('Cookie')).toBe(`__Host-tcs=${'a'.repeat(43)}`);
  });

  test('a question the relay refused or never answered is not counted', async () => {
    let status = 503;
    const s = site({ relay: () => Response.json({ error: { message: 'busy', type: 'upstream_rate' } }, { status, headers: { 'Retry-After': '30' } }) });
    const refused = await ask(s.env, ANN, 'turn-0001');
    expect(refused.status).toBe(503);
    expect(refused.headers.get('Retry-After')).toBe('30');
    expect(refused.headers.get('X-Zixi-Left')).toBe('3');
    status = 429;
    expect((await ask(s.env, ANN, 'turn-0002')).headers.get('X-Zixi-Left')).toBe('3');
    const down = site({ relay: () => Promise.reject(new Error('unreachable')) });
    const unreachable = await ask(down.env, ANN, 'turn-0003');
    expect(unreachable.status).toBe(502);
    const status_ = (await (await promoOf(down.env, ANN)).json()) as { used: number };
    expect(status_.used).toBe(0);
  });

  test('nobody signed in, another site’s page, no turn: refused, nothing counted, the relay not reached', async () => {
    const s = site();
    expect((await ask(s.env, null, 'turn-0001')).status).toBe(400); // no X-Zixi-User
    expect((await ask(s.env, 'z'.repeat(43), 'turn-0001')).status).toBe(401);
    expect((await ask(s.env, ANN, 'turn-0001', { headers: { 'Sec-Fetch-Site': 'cross-site', Origin: 'https://example.org' } })).status).toBe(403);
    expect((await ask(s.env, ANN, null)).status).toBe(400);
    expect((await ask(s.env, ANN, 'a b c')).status).toBe(400);
    expect((await ask(s.env, 'x'.repeat(43), 'turn-0001')).status).toBe(503); // the console is down
    expect(s.relay).toHaveLength(0);
    expect(((await (await promoOf(s.env, ANN)).json()) as { used: number }).used).toBe(0);
  });

  test('a session that is someone else’s now is refused', async () => {
    const s = site();
    const res = await ask(s.env, ANN, 'turn-0001', { headers: { 'X-Zixi-User': BEN } });
    expect(res.status).toBe(409);
    expect(s.relay).toHaveLength(0);
  });

  test('a super VIP is not counted against a number', async () => {
    const s = site();
    for (let n = 0; n < 6; n++) {
      const res = await ask(s.env, VIP, `turn-000${n}`);
      expect(res.status).toBe(200);
      expect(res.headers.get('X-Zixi-Limit')).toBe('none');
      expect(res.headers.get('X-Zixi-Left')).toBe('none');
    }
  });

  test('without the relay bound, the relay is asked at its address', async () => {
    const s = site({ relayBound: false });
    const original = globalThis.fetch;
    const seen: Request[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      seen.push(input as Request);
      return new Response('data: [DONE]\n\n', { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
    }) as typeof fetch;
    try {
      expect((await ask(s.env, ANN, 'turn-0001')).status).toBe(200);
      expect(seen[0]!.url).toBe('https://chat-api.impf.ai/v1/chat/completions');
    } finally {
      globalThis.fetch = original;
    }
  });
});

describe('/api/promo', () => {
  beforeEach(() => {
    sessions.clear();
    passes.clear();
  });

  test('the person’s day and their own code; a new person who accepts it gives them two more a day', async () => {
    const s = site();
    const first = (await (await promoOf(s.env, ANN)).json()) as { invite: string; limit: number; used: number; left: number; referrals: number; base: number; perReferral: number; tier: string; resetsAt: number };
    expect(first).toMatchObject({ limit: 3, used: 0, left: 3, referrals: 0, base: 3, perReferral: 2, tier: 'standard' });
    expect(first.invite).toMatch(CODE);
    expect(((await (await promoOf(s.env, ANN)).json()) as { invite: string }).invite).toBe(first.invite);

    // Ben's account is a day old: he accepts Ann's invitation
    expect(await (await claim(s.env, BEN, first.invite.toUpperCase())).json()).toMatchObject({ ok: true });
    const after = (await (await promoOf(s.env, ANN)).json()) as { limit: number; referrals: number };
    expect(after).toMatchObject({ limit: 5, referrals: 1 });
    for (let n = 0; n < 5; n++) expect((await ask(s.env, ANN, `turn-000${n}`)).status).toBe(200);
    expect((await ask(s.env, ANN, 'turn-0005')).status).toBe(429);

    // once only; Cat's account is a month old; Ann cannot invite herself
    expect(await (await claim(s.env, BEN, first.invite)).json()).toEqual({ ok: false, error: 'already' });
    expect(await (await claim(s.env, CAT, first.invite)).json()).toEqual({ ok: false, error: 'not_new' });
    expect(await (await claim(s.env, ANN, first.invite)).json()).toEqual({ ok: false, error: 'self' });
    expect(await (await claim(s.env, BEN, 'not a code')).json()).toEqual({ ok: false, error: 'unknown_code' });
    // the account's age is the console's own record, asked with the session alone
    const asked = s.console.filter((r) => new URL(r.url).pathname === '/account');
    expect(asked.length).toBeGreaterThan(0);
    expect(asked[0]!.headers.get('Cookie')).toBe(`__Host-tcs=${'b'.repeat(43)}`);
  });

  test('a super VIP has no number', async () => {
    const s = site();
    expect(await (await promoOf(s.env, VIP)).json()).toMatchObject({ limit: null, left: null, tier: 'super_vip' });
  });

  test('only GET for the day and POST for an invitation; signed in, from this site', async () => {
    const s = site();
    expect((await worker.fetch(new Request(`${SITE}/api/promo`, { method: 'POST', headers: { 'Sec-Fetch-Site': 'same-origin' } }), s.env)).status).toBe(405);
    expect((await worker.fetch(new Request(`${SITE}/api/promo/claim`), s.env)).status).toBe(405);
    expect((await worker.fetch(new Request(`${SITE}/api/promo`, { headers: { 'Sec-Fetch-Site': 'same-origin', 'X-Zixi-User': ANN } }), s.env)).status).toBe(401);
    expect((await worker.fetch(new Request(`${SITE}/api/promo`, { headers: { 'Sec-Fetch-Site': 'cross-site', Cookie: `__Host-tcs=${'a'.repeat(43)}`, 'X-Zixi-User': ANN } }), s.env)).status).toBe(403);
  });
});
