/**
 * A signed-in person's conversation history (cloud/zixi/src/history.ts, and its route in worker.ts): the store over
 * SQLite (node:sqlite stands in for a Durable Object's), the API a person's store answers, and what the Worker
 * requires before a request reaches anybody's store.
 */
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { HISTORY_LIMITS, HistoryCore, historyApi, pieces, type Atomic, type HistoryLimits, type Sql } from '../src/history.js';
import worker, { UserHistory, sessions, type Env, type Fetcher, type ObjectNamespace } from '../src/worker.js';

const SITE = 'https://zixi.impf.ai';
const ANN = 'usr_00000000000000000000000ann';
const BEN = 'usr_00000000000000000000000ben';
const NOW = Date.UTC(2026, 11, 6, 8, 0, 0);

/** node:sqlite behind the calls of a Durable Object's storage the store uses: its SQL, and a change made as one. */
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
const sqlite = (): Sql => storage().sql;

const conversation = (id: string, text = 'hello') => ({ id, chartHash: 'zixi:core', chartLabel: '', title: text, createdAt: '2026-12-06T08:00:00.000Z', updatedAt: '2026-12-06T08:00:00.000Z', turns: [{ role: 'user', content: text, at: '2026-12-06T08:00:00.000Z' }] });

describe('the store', () => {
  test('keeps a conversation and gives it back as it was', () => {
    const store = new HistoryCore(sqlite());
    const body = JSON.stringify(conversation('a1', '命宫紫微'));
    expect(store.put('a1', body, 1000)).toEqual({ stored: true, updated: 1000, seq: 1 });
    expect(store.get('a1')).toEqual({ updated: 1000, body });
    expect(store.usage()).toMatchObject({ items: 1, bytes: new TextEncoder().encode(body).length });
  });

  test('the newest copy wins: an older or equal one is not kept', () => {
    const store = new HistoryCore(sqlite());
    store.put('a1', '{"v":2}', 2000);
    expect(store.put('a1', '{"v":1}', 1500)).toEqual({ stored: false, updated: 2000, deleted: false, seq: 1 });
    expect(store.put('a1', '{"v":1}', 2000)).toEqual({ stored: false, updated: 2000, deleted: false, seq: 1 });
    expect(store.get('a1')?.body).toBe('{"v":2}');
    expect(store.put('a1', '{"v":3}', 2001)).toEqual({ stored: true, updated: 2001, seq: 2 });
    expect(store.get('a1')?.body).toBe('{"v":3}');
  });

  test('a deletion leaves a tombstone, and only a newer copy brings the conversation back', () => {
    const store = new HistoryCore(sqlite());
    store.put('a1', '{"v":1}', 1000);
    expect(store.remove('a1', 2000)).toEqual({ stored: true, updated: 2000, deleted: true, seq: 2 });
    expect(store.get('a1')).toBeNull();
    expect(store.usage()).toMatchObject({ items: 0, bytes: 0 });
    // a device that had not heard of the deletion sends its older copy: refused, and told why
    expect(store.put('a1', '{"v":1}', 1500)).toEqual({ stored: false, updated: 2000, deleted: true, seq: 2 });
    // written on after the deletion: it is back
    expect(store.put('a1', '{"v":2}', 2500)).toEqual({ stored: true, updated: 2500, seq: 3 });
    expect(store.get('a1')?.body).toBe('{"v":2}');
  });

  test('every answer about a conversation says which change of the account it is, as the listing does', () => {
    const store = new HistoryCore(sqlite());
    const first = store.put('a1', '{"v":1}', 1000);
    const second = store.put('a2', '{"v":1}', 1000);
    const gone = store.remove('a1', 2000);
    expect([first, second, gone].map((r) => ('seq' in r ? r.seq : null))).toEqual([1, 2, 3]);
    // refused: the change that stands is named, so the page can tell it from one made before a listing it has
    expect(store.put('a1', '{"v":1}', 1500)).toMatchObject({ stored: false, deleted: true, seq: 3 });
    expect(store.remove('a2', 500)).toMatchObject({ stored: false, deleted: false, seq: 2 });
    expect(store.list(0).items.map((i) => [i.id, i.seq])).toEqual([['a2', 2], ['a1', 3]]);
    expect(store.list(0).cursor).toBe(3);
  });

  test('a deletion older than the copy kept changes nothing', () => {
    const store = new HistoryCore(sqlite());
    store.put('a1', '{"v":1}', 3000);
    expect(store.remove('a1', 2000)).toEqual({ stored: false, updated: 3000, deleted: false, seq: 1 });
    expect(store.get('a1')?.body).toBe('{"v":1}');
  });

  test('changes are listed in the order they reached the store, whatever the clocks said', () => {
    const store = new HistoryCore(sqlite());
    store.put('late-clock', '{}', 9000);
    store.put('early-clock', '{}', 1000); // a device whose clock is behind: still the latest change
    store.remove('late-clock', 9500);
    const all = store.list(0);
    expect(all.items.map((i) => [i.id, i.deleted])).toEqual([
      ['early-clock', false],
      ['late-clock', true],
    ]);
    expect(all.more).toBe(false);
    // from the cursor on there is nothing new, until something changes
    expect(store.list(all.cursor).items).toEqual([]);
    store.put('third', '{}', 500);
    expect(store.list(all.cursor).items.map((i) => i.id)).toEqual(['third']);
  });

  test('a long listing comes in pages', () => {
    const limits: HistoryLimits = { ...HISTORY_LIMITS, page: 3 };
    const store = new HistoryCore(sqlite(), limits);
    for (let i = 0; i < 7; i++) store.put(`c${i}`, '{}', 1000 + i);
    const seen: string[] = [];
    let since = 0;
    for (let round = 0; round < 5; round++) {
      const page = store.list(since);
      seen.push(...page.items.map((i) => i.id));
      since = page.cursor;
      if (!page.more) break;
    }
    expect(seen).toEqual(['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6']);
  });

  test('a large conversation is kept in pieces and comes back whole, astral characters intact', () => {
    const limits: HistoryLimits = { ...HISTORY_LIMITS, chunk: 7 };
    const store = new HistoryCore(sqlite(), limits);
    const body = JSON.stringify({ text: '紫微斗数😀命盘解读😀'.repeat(9) });
    store.put('big', body, 1000);
    expect(store.get('big')?.body).toBe(body);
    // written again shorter: no piece of the longer one is left behind
    store.put('big', '{"text":"短"}', 2000);
    expect(store.get('big')?.body).toBe('{"text":"短"}');
  });

  test('pieces never cut a character in two', () => {
    const text = 'a😀b😀😀c';
    for (let n = 1; n <= 6; n++) {
      const cut = pieces(text, n);
      expect(cut.join('')).toBe(text);
      // no piece holds half a character: encoding it and decoding it gives the same piece
      for (const piece of cut) expect(new TextDecoder().decode(new TextEncoder().encode(piece))).toBe(piece);
    }
    expect(pieces('', 4)).toEqual(['']);
  });

  test('one conversation, the number of them and their total are bounded', () => {
    const limits: HistoryLimits = { ...HISTORY_LIMITS, maxItem: 40, maxTotal: 100, maxItems: 3 };
    const store = new HistoryCore(sqlite(), limits);
    expect(store.put('huge', 'x'.repeat(41), 1000)).toEqual({ error: 'too_large', most: 40 });
    store.put('a', 'x'.repeat(40), 1000);
    store.put('b', 'x'.repeat(40), 1000);
    expect(store.put('c', 'x'.repeat(30), 1000)).toMatchObject({ error: 'quota' });
    // replacing a kept one counts the difference, not the sum
    expect(store.put('a', 'x'.repeat(20), 2000)).toMatchObject({ stored: true, updated: 2000 });
    expect(store.put('c', 'x'.repeat(30), 1000)).toMatchObject({ stored: true, updated: 1000 });
    expect(store.put('d', 'x', 1000)).toMatchObject({ error: 'quota' }); // the fourth
    // a deleted one makes room
    store.remove('b', 3000);
    expect(store.put('d', 'x', 1000)).toMatchObject({ stored: true, updated: 1000 });
  });

  test('deleting everything spares what was changed later elsewhere, and leaves tombstones', () => {
    const store = new HistoryCore(sqlite());
    store.put('old1', '{}', 1000);
    store.put('old2', '{}', 2000);
    store.put('newer', '{}', 6000);
    expect(store.removeAll(5000)).toEqual({ removed: 2, updated: 5000 });
    expect(store.get('old1')).toBeNull();
    expect(store.get('newer')).not.toBeNull();
    expect(store.list(0).items.filter((i) => i.deleted).map((i) => i.id).sort()).toEqual(['old1', 'old2']);
  });

  describe('a change of several statements is all kept or not at all', () => {
    /** A store whose SQL fails at the statement that matches, once it is armed. */
    function failing(at: RegExp) {
      const { sql, transactionSync } = storage();
      const armed = { on: false };
      const breaking: Sql = {
        exec(query, ...bindings) {
          if (armed.on && at.test(query)) throw new Error('storage failed');
          return sql.exec(query, ...bindings);
        },
      };
      return { store: new HistoryCore(breaking, { ...HISTORY_LIMITS, chunk: 4 }, transactionSync), armed };
    }

    test('a conversation is never left half replaced', () => {
      const { store, armed } = failing(/^INSERT INTO items/);
      store.put('a1', '{"v":"the first copy"}', 1000);
      armed.on = true;
      expect(() => store.put('a1', '{"v":"the second, longer copy"}', 2000)).toThrow('storage failed');
      armed.on = false;
      expect(store.get('a1')).toEqual({ updated: 1000, body: '{"v":"the first copy"}' });
      // and a new one that failed left nothing behind
      armed.on = true;
      expect(() => store.put('a2', '{"v":"new"}', 2000)).toThrow();
      armed.on = false;
      expect(store.get('a2')).toBeNull();
      expect(store.usage()).toMatchObject({ items: 1 });
    });

    test('nor a deletion: the text does not go without the tombstone', () => {
      const { store, armed } = failing(/^UPDATE items|^INSERT INTO items/);
      store.put('a1', '{"v":1}', 1000);
      armed.on = true;
      expect(() => store.remove('a1', 2000)).toThrow('storage failed');
      armed.on = false;
      expect(store.get('a1')).toEqual({ updated: 1000, body: '{"v":1}' });
    });

    test('“delete everything” deletes everything or nothing', () => {
      const { sql, transactionSync } = storage();
      let deletions = 0;
      const armed = { on: false };
      const breaking: Sql = {
        exec(query, ...bindings) {
          // the second conversation's text cannot be deleted
          if (armed.on && /^DELETE FROM parts/.test(query) && ++deletions === 2) throw new Error('storage failed');
          return sql.exec(query, ...bindings);
        },
      };
      const store = new HistoryCore(breaking, HISTORY_LIMITS, transactionSync);
      for (const id of ['a1', 'a2', 'a3']) store.put(id, `{"id":"${id}"}`, 1000);
      armed.on = true;
      expect(() => store.removeAll(2000)).toThrow('storage failed');
      armed.on = false;
      expect(store.usage()).toMatchObject({ items: 3 });
      expect(store.list(0).items.filter((i) => i.deleted)).toEqual([]);
      for (const id of ['a1', 'a2', 'a3']) expect(store.get(id)?.body).toBe(`{"id":"${id}"}`);
    });
  });

  test('tombstones are dropped after their time, kept conversations never', () => {
    const store = new HistoryCore(sqlite());
    const day = 86_400_000;
    store.put('kept', '{}', NOW - 400 * day);
    store.put('gone', '{}', NOW - 400 * day);
    store.remove('gone', NOW - 200 * day);
    store.put('recent', '{}', NOW - 10 * day);
    store.remove('recent', NOW - 5 * day);
    store.prune(NOW);
    expect(store.list(0).items.map((i) => i.id).sort()).toEqual(['kept', 'recent']);
  });
});

describe('the API of a person’s store', () => {
  const api = (store: HistoryCore, method: string, path: string, body?: unknown, limits?: HistoryLimits) =>
    historyApi(new Request(`https://history.internal${path}`, { method, ...(body !== undefined ? { body: typeof body === 'string' ? body : JSON.stringify(body), headers: { 'Content-Type': 'application/json' } } : {}) }), new URL(`https://history.internal${path}`), store, NOW, limits);

  test('a conversation is put, listed, read and deleted', async () => {
    const store = new HistoryCore(sqlite());
    const put = await api(store, 'PUT', '/api/me/conversation?id=a1', { updated: NOW - 5, conversation: conversation('a1') });
    expect(put.status).toBe(200);
    // every write says how much the account holds now
    expect(await put.json()).toEqual({ stored: true, updated: NOW - 5, seq: 1, usage: store.usage() });
    expect(store.usage().items).toBe(1);
    expect(put.headers.get('Cache-Control')).toBe('no-store');

    const list = (await (await api(store, 'GET', '/api/me/sync')).json()) as { items: { id: string; updated: number; deleted: boolean }[]; cursor: number; more: boolean; usage: { items: number } };
    expect(list.items).toMatchObject([{ id: 'a1', updated: NOW - 5, deleted: false }]);
    expect(list.usage.items).toBe(1);
    // the listing carries no text of any conversation
    expect(JSON.stringify(list)).not.toContain('hello');

    const got = await api(store, 'GET', '/api/me/conversation?id=a1');
    expect(await got.json()).toEqual({ updated: NOW - 5, conversation: conversation('a1') });

    const gone = await api(store, 'DELETE', `/api/me/conversation?id=a1&updated=${NOW}`);
    expect(await gone.json()).toMatchObject({ stored: true, updated: NOW, deleted: true, usage: { items: 0, bytes: 0 } });
    expect((await api(store, 'GET', '/api/me/conversation?id=a1')).status).toBe(404);
    const after = (await (await api(store, 'GET', `/api/me/sync?since=${list.cursor}`)).json()) as { items: { id: string; deleted: boolean }[] };
    expect(after.items).toMatchObject([{ id: 'a1', deleted: true }]);
  });

  test('what is not a conversation of that id is refused', async () => {
    const store = new HistoryCore(sqlite());
    const bad = async (body: unknown) => {
      const res = await api(store, 'PUT', '/api/me/conversation?id=a1', body);
      return [res.status, ((await res.json()) as { error: string }).error];
    };
    expect(await bad('not json')).toEqual([400, 'json']);
    expect(await bad({ updated: NOW, conversation: conversation('another') })).toEqual([400, 'conversation']); // another id
    expect(await bad({ updated: NOW, conversation: { id: 'a1' } })).toEqual([400, 'conversation']); // no turns
    expect(await bad({ updated: NOW, conversation: [1] })).toEqual([400, 'conversation']);
    expect(await bad({ updated: 0, conversation: conversation('a1') })).toEqual([400, 'updated']);
    expect(await bad({ updated: 1.5, conversation: conversation('a1') })).toEqual([400, 'updated']);
    // a clock more than a day ahead would win every exchange from then on
    expect(await bad({ updated: NOW + 2 * 86_400_000, conversation: conversation('a1') })).toEqual([400, 'updated']);
    // a time that is refused is answered with this clock's, so that a device whose own clock is wrong can tell
    const ahead = NOW + 2 * 86_400_000;
    expect(await (await api(store, 'PUT', '/api/me/conversation?id=a1', { updated: ahead, conversation: conversation('a1') })).json()).toEqual({ error: 'updated', now: NOW });
    expect(await (await api(store, 'DELETE', `/api/me/conversation?id=a1&updated=${ahead}`)).json()).toEqual({ error: 'updated', now: NOW });
    expect(await (await api(store, 'DELETE', `/api/me/conversations?updated=${ahead}`)).json()).toEqual({ error: 'updated', now: NOW });
    expect(store.list(0).items).toEqual([]);
  });

  test('too large a conversation is refused with the limit', async () => {
    const limits: HistoryLimits = { ...HISTORY_LIMITS, maxItem: 300 };
    const store = new HistoryCore(sqlite(), limits);
    const res = await api(store, 'PUT', '/api/me/conversation?id=a1', { updated: NOW, conversation: conversation('a1', 'x'.repeat(5000)) }, limits);
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: 'too_large', most: 300 });
  });

  test('a full account answers 507, and says how full it is', async () => {
    const limits: HistoryLimits = { ...HISTORY_LIMITS, maxItems: 1 };
    const store = new HistoryCore(sqlite(), limits);
    await api(store, 'PUT', '/api/me/conversation?id=a1', { updated: NOW, conversation: conversation('a1') }, limits);
    const res = await api(store, 'PUT', '/api/me/conversation?id=a2', { updated: NOW, conversation: conversation('a2') }, limits);
    expect(res.status).toBe(507);
    expect(await res.json()).toMatchObject({ error: 'quota', usage: { items: 1, most_items: 1 } });
  });

  test('everything is deleted at once, and only with a time', async () => {
    const store = new HistoryCore(sqlite());
    await api(store, 'PUT', '/api/me/conversation?id=a1', { updated: NOW - 10, conversation: conversation('a1') });
    await api(store, 'PUT', '/api/me/conversation?id=a2', { updated: NOW - 10, conversation: conversation('a2') });
    expect((await api(store, 'DELETE', '/api/me/conversations')).status).toBe(400);
    const res = await api(store, 'DELETE', `/api/me/conversations?updated=${NOW}`);
    expect(await res.json()).toMatchObject({ removed: 2, updated: NOW, usage: { items: 0, bytes: 0 } });
    expect(store.usage().items).toBe(0);
  });

  test('one list of conversations is cleared and the others are left', async () => {
    const store = new HistoryCore(sqlite());
    const reading = { ...conversation('r1'), chartHash: 'chart:9f2c' };
    await api(store, 'PUT', '/api/me/conversation?id=a1', { updated: NOW - 10, conversation: conversation('a1') });
    await api(store, 'PUT', '/api/me/conversation?id=a2', { updated: NOW - 10, conversation: conversation('a2') });
    await api(store, 'PUT', '/api/me/conversation?id=r1', { updated: NOW - 10, conversation: reading });
    const res = await api(store, 'DELETE', `/api/me/conversations?updated=${NOW}&scope=${encodeURIComponent('zixi:core')}`);
    expect(await res.json()).toMatchObject({ removed: 2, updated: NOW, usage: { items: 1 } });
    expect(store.list(0).items.filter((i) => !i.deleted).map((i) => i.id)).toEqual(['r1']);
    // a list nobody has: nothing is removed
    expect(await (await api(store, 'DELETE', `/api/me/conversations?updated=${NOW}&scope=nobody`)).json()).toMatchObject({ removed: 0 });
    expect((await api(store, 'DELETE', `/api/me/conversations?updated=${NOW}&scope=${'x'.repeat(601)}`)).status).toBe(400);
  });

  test('a deleted conversation comes back only when newer, or when the person adds it again', async () => {
    const store = new HistoryCore(sqlite());
    await api(store, 'PUT', '/api/me/conversation?id=a1', { updated: NOW - 100, conversation: conversation('a1') });
    await api(store, 'DELETE', `/api/me/conversation?id=a1&updated=${NOW - 50}`);
    // a device that had not heard of the deletion: its older copy is refused, and it is told the copy is deleted
    const stale = await api(store, 'PUT', '/api/me/conversation?id=a1', { updated: NOW - 80, conversation: conversation('a1') });
    expect(await stale.json()).toMatchObject({ stored: false, updated: NOW - 50, deleted: true });
    expect((await api(store, 'GET', '/api/me/conversation?id=a1')).status).toBe(404);
    // the person turns history on again on a device that still holds it: `revive` puts it back
    const back = await api(store, 'PUT', '/api/me/conversation?id=a1', { updated: NOW - 80, conversation: conversation('a1'), revive: true });
    expect(await back.json()).toMatchObject({ stored: true, usage: { items: 1 } });
    // it keeps its own time, and is listed as a change made after the deletion: the other devices take it back
    expect(await (await api(store, 'GET', '/api/me/conversation?id=a1')).json()).toMatchObject({ updated: NOW - 80 });
    const changes = store.list(0).items;
    expect(changes).toMatchObject([{ id: 'a1', deleted: false, updated: NOW - 80 }]);
    expect(changes[0]!.seq).toBe(3);
    // `revive` is for tombstones only: an older copy never replaces a kept one
    const older = await api(store, 'PUT', '/api/me/conversation?id=a1', { updated: 5, conversation: conversation('a1', 'older'), revive: true });
    expect(await older.json()).toMatchObject({ stored: false, deleted: false });
  });

  test('other paths and methods are not there', async () => {
    const store = new HistoryCore(sqlite());
    expect((await api(store, 'GET', '/api/me/settings')).status).toBe(404);
    // an id the store does not take, or none: refused, and "one" without an id never means "all"
    expect((await api(store, 'GET', '/api/me/conversation?id=has%20space')).status).toBe(400);
    expect((await api(store, 'GET', `/api/me/conversation?id=${'x'.repeat(81)}`)).status).toBe(400);
    expect((await api(store, 'DELETE', `/api/me/conversation?updated=${NOW}`)).status).toBe(400);
    expect((await api(store, 'GET', '/api/me/conversation')).status).toBe(400);
    // the old shape, an id in the path, is not there
    expect((await api(store, 'GET', '/api/me/conversations/a1')).status).toBe(404);
    expect((await api(store, 'GET', '/api/me/conversation/a1')).status).toBe(404);
    expect((await api(store, 'POST', '/api/me/sync', {})).status).toBe(405);
    expect((await api(store, 'GET', '/api/me/conversations')).status).toBe(405);
    expect((await api(store, 'POST', '/api/me/conversation?id=a1', {})).status).toBe(405);
  });
});

describe('what the Worker requires before a request reaches a store', () => {
  /** The site with a console that knows two sessions, and one store per person, each with its own database. */
  function site(options: { console?: boolean; history?: boolean; limit?: (key: string) => boolean } = {}) {
    const asked: Request[] = [];
    const console_: Fetcher = {
      async fetch(request) {
        asked.push(request);
        const token = /__Host-tcs=([^;]+)/.exec(request.headers.get('Cookie') ?? '')?.[1];
        if (token === 'a'.repeat(43)) return Response.json({ user: ANN, address: 'ann@example.org' });
        if (token === 'b'.repeat(43)) return Response.json({ user: BEN, address: 'ben@example.org' });
        if (token === 'x'.repeat(43)) return new Response('down', { status: 500 });
        return Response.json({ error: 'session' }, { status: 401 });
      },
    };
    const stores = new Map<string, UserHistory>();
    const reached: { name: string; request: Request }[] = [];
    const namespace: ObjectNamespace = {
      idFromName: (name) => name,
      get: (id) => ({
        async fetch(request) {
          const name = String(id);
          reached.push({ name, request });
          let store = stores.get(name);
          if (!store) {
            store = new UserHistory({ storage: storage() });
            stores.set(name, store);
          }
          return store.fetch(request);
        },
      }),
    };
    const assets: Fetcher = { fetch: async () => new Response('a file', { status: 200 }) };
    const env: Env = {
      ASSETS: assets,
      ...(options.console === false ? {} : { CONSOLE: console_ }),
      ...(options.history === false ? {} : { HISTORY: namespace }),
      ...(options.limit ? { HISTORY_LIMIT: { limit: async ({ key }) => ({ success: options.limit!(key) }) } } : {}),
    };
    return { env, asked, reached };
  }

  const ask = (env: Env, method: string, path: string, options: { session?: string; user?: string | null; body?: unknown; headers?: Record<string, string> } = {}) => {
    const headers: Record<string, string> = { 'Sec-Fetch-Site': 'same-origin', ...(options.headers ?? {}) };
    if (options.session) headers.Cookie = `other=1; __Host-tcs=${options.session}; theme=dark`;
    if (options.user !== null) headers['X-Zixi-User'] = options.user ?? ANN;
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    return worker.fetch(new Request(`${SITE}${path}`, { method, headers, ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}) }), env);
  };
  const error = async (res: Response) => [res.status, ((await res.json()) as { error?: string }).error];
  const annSession = 'a'.repeat(43);
  const benSession = 'b'.repeat(43);

  beforeEach(() => sessions.clear());

  test('a signed-in person reaches their own store, and only theirs', async () => {
    const { env, reached, asked } = site();
    const now = Date.now();
    const put = await ask(env, 'PUT', '/api/me/conversation?id=a1', { session: annSession, body: { updated: now, conversation: conversation('a1', 'ann’s question') } });
    expect(await put.json()).toMatchObject({ stored: true, updated: now, usage: { items: 1 } });
    expect(reached.map((r) => r.name)).toEqual([`history:${ANN}`]);
    // the store is given the path and the body: no cookie, no address, nothing of the browser's
    const passed = reached[0]!.request;
    expect([...passed.headers.keys()].sort()).toEqual(['content-type']);
    // the console was asked whose session it is, with that cookie alone
    expect(asked).toHaveLength(1);
    expect(asked[0]!.headers.get('Cookie')).toBe(`__Host-tcs=${annSession}`);

    // Ben signs in on his own device: his history is empty, and Ann's conversation is not in it
    const bens = await ask(env, 'GET', '/api/me/sync', { session: benSession, user: BEN });
    expect(((await bens.json()) as { items: unknown[] }).items).toEqual([]);
    expect((await ask(env, 'GET', '/api/me/conversation?id=a1', { session: benSession, user: BEN })).status).toBe(404);
    // and Ann still has hers
    const anns = await ask(env, 'GET', '/api/me/conversation?id=a1', { session: annSession });
    expect(((await anns.json()) as { conversation: { title: string } }).conversation.title).toBe('ann’s question');
    expect(anns.headers.get('Cache-Control')).toBe('no-store');
  });

  test('nobody signed in: 401, and no store is reached', async () => {
    const { env, reached } = site();
    expect(await error(await ask(env, 'GET', '/api/me/sync'))).toEqual([401, 'sign_in']);
    expect(await error(await ask(env, 'GET', '/api/me/sync', { session: 'z'.repeat(43) }))).toEqual([401, 'sign_in']);
    expect(await error(await ask(env, 'GET', '/api/me/sync', { session: 'not a token' }))).toEqual([401, 'sign_in']);
    expect(reached).toEqual([]);
  });

  test('the page names the person it means: a session that has become someone else’s is refused', async () => {
    const { env, reached } = site();
    // the page still holds Ann's history, and the browser's session is now Ben's
    expect(await error(await ask(env, 'PUT', '/api/me/conversation?id=a1', { session: benSession, user: ANN, body: { updated: Date.now(), conversation: conversation('a1') } }))).toEqual([409, 'user']);
    expect(await error(await ask(env, 'GET', '/api/me/sync', { session: annSession, user: null }))).toEqual([400, 'user']);
    expect(await error(await ask(env, 'GET', '/api/me/sync', { session: annSession, user: 'ann' }))).toEqual([400, 'user']);
    expect(reached).toEqual([]);
  });

  test('another site’s page is refused before the console is asked', async () => {
    const { env, asked, reached } = site();
    expect(await error(await ask(env, 'GET', '/api/me/sync', { session: annSession, headers: { 'Sec-Fetch-Site': 'cross-site' } }))).toEqual([403, 'origin']);
    expect(await error(await ask(env, 'GET', '/api/me/sync', { session: annSession, headers: { 'Sec-Fetch-Site': 'same-site' } }))).toEqual([403, 'origin']);
    expect(await error(await ask(env, 'DELETE', `/api/me/conversations?updated=${Date.now()}`, { session: annSession, headers: { Origin: 'https://evil.example' } }))).toEqual([403, 'origin']);
    expect(asked).toEqual([]);
    expect(reached).toEqual([]);
    // the page's own origin is accepted
    expect((await ask(env, 'GET', '/api/me/sync', { session: annSession, headers: { Origin: SITE } })).status).toBe(200);
  });

  test('a session is asked about once a minute, and forgotten when the person signs out here', async () => {
    const { env, asked } = site();
    await ask(env, 'GET', '/api/me/sync', { session: annSession });
    await ask(env, 'GET', '/api/me/sync', { session: annSession });
    expect(asked).toHaveLength(1);
    // the sign-out passes through this Worker: the next request asks again
    await worker.fetch(new Request(`${SITE}/auth/signout`, { method: 'POST', headers: { Cookie: `__Host-tcs=${annSession}`, Origin: SITE, 'Content-Type': 'application/json' }, body: '{}' }), env);
    await ask(env, 'GET', '/api/me/sync', { session: annSession });
    expect(asked.filter((r) => new URL(r.url).pathname === '/auth/me')).toHaveLength(2);
  });

  test('the console failing is the site’s failure, not a sign-out', async () => {
    const { env } = site();
    const res = await ask(env, 'GET', '/api/me/sync', { session: 'x'.repeat(43) });
    expect(await error(res)).toEqual([503, 'unavailable']);
    expect(res.headers.get('Retry-After')).toBe('10');
  });

  test('without the console or the store there is no history here', async () => {
    expect(await error(await ask(site({ console: false }).env, 'GET', '/api/me/sync', { session: annSession }))).toEqual([404, 'history_off']);
    expect(await error(await ask(site({ history: false }).env, 'GET', '/api/me/sync', { session: annSession }))).toEqual([404, 'history_off']);
  });

  test('an address over its limit is refused before the console is asked', async () => {
    const { env, asked } = site({ limit: (key) => key !== '203.0.113.9' });
    const res = await ask(env, 'GET', '/api/me/sync', { session: annSession, headers: { 'CF-Connecting-IP': '203.0.113.9' } });
    expect(await error(res)).toEqual([429, 'rate_limited']);
    expect(asked).toEqual([]);
    expect((await ask(env, 'GET', '/api/me/sync', { session: annSession, headers: { 'CF-Connecting-IP': '203.0.113.10' } })).status).toBe(200);
  });

  test('the limiter failing is not the person’s failure: the request goes on, and the failure is logged', async () => {
    const { env } = site({
      limit: () => {
        throw new Error('limiter unreachable');
      },
    });
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      expect((await ask(env, 'GET', '/api/me/sync', { session: annSession })).status).toBe(200);
      expect(logged).toHaveBeenCalledWith('history limit', 'Error');
    } finally {
      logged.mockRestore();
    }
  });

  test('a person’s store writes each change as one transaction', async () => {
    const { sql } = storage();
    let transactions = 0;
    const history = new UserHistory({
      storage: {
        sql,
        transactionSync: (change) => {
          transactions += 1;
          return change();
        },
      },
    });
    const put = await history.fetch(new Request('https://history.internal/api/me/conversation?id=a1', { method: 'PUT', body: JSON.stringify({ updated: Date.now(), conversation: conversation('a1') }), headers: { 'Content-Type': 'application/json' } }));
    expect(put.status).toBe(200);
    expect(transactions).toBe(1);
    expect((await history.fetch(new Request(`https://history.internal/api/me/conversation?id=a1&updated=${Date.now() + 5}`, { method: 'DELETE' }))).status).toBe(200);
    expect(transactions).toBe(2);
  });

  test('other methods, other /api paths and an oversized body go nowhere', async () => {
    const { env, reached, asked } = site();
    expect(await error(await ask(env, 'POST', '/api/me/sync', { session: annSession, body: {} }))).toEqual([405, 'method']);
    expect(await error(await ask(env, 'GET', '/api/other', { session: annSession }))).toEqual([404, 'not_found']);
    expect(await error(await ask(env, 'PUT', '/api/me/conversation?id=a1', { session: annSession, headers: { 'Content-Length': String(HISTORY_LIMITS.maxItem + 5000) }, body: {} }))).toEqual([413, 'too_large']);
    expect(reached).toEqual([]);
    expect(asked).toEqual([]);
  });
});
