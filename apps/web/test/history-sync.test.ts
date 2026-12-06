/**
 * Conversation history kept in the account and synchronised with the device (src/lib/history-sync.ts), exercised
 * against the site's real history API (cloud/zixi/src/history.ts over node:sqlite): several devices of one person,
 * each with its own store and its own notes, and one account between them.
 */
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { HISTORY_LIMITS, HistoryCore, historyApi, type HistoryLimits, type Sql } from '../../../cloud/zixi/src/history.js';
import { ChatStore, createMemoryStorage, laterIso, type Conversation, type KeyValueStorage } from '../src/lib/chat-store.js';
import { HistorySync, SYNC_KEY, cleanConversation, stamp } from '../src/lib/history-sync.js';

const ANN = 'usr_00000000000000000000000ann';
const BEN = 'usr_00000000000000000000000ben';
const T0 = Date.UTC(2026, 11, 6, 8, 0, 0);
const CORE = 'zixi:core';

function sqlite(): Sql {
  const db = new DatabaseSync(':memory:');
  return {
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
}

/** The site: one history store per account, behind the same checks the Worker makes of who is asking. */
function site(limits: HistoryLimits = HISTORY_LIMITS) {
  const stores = new Map<string, HistoryCore>();
  const world = {
    now: T0,
    session: ANN as string | null,
    down: false,
    off: false,
    calls: [] as { method: string; path: string; user: string }[],
    /** runs as a request arrives, before it is answered: what happens meanwhile, on the device or elsewhere */
    hook: null as null | ((call: { method: string; path: string }) => void | Promise<void>),
    /** the connection is lost: before the `request` reaches the account, or after it did, before its `answer` */
    lose: null as null | ((call: { method: string; path: string }) => 'request' | 'answer' | false),
  };
  const core = (user: string) => {
    let c = stores.get(user);
    if (!c) {
      c = new HistoryCore(sqlite(), limits);
      stores.set(user, c);
    }
    return c;
  };
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    const headers = new Headers(init?.headers);
    const named = headers.get('X-Zixi-User') ?? '';
    world.calls.push({ method: init?.method ?? 'GET', path, user: named });
    if (world.hook) await world.hook({ method: init?.method ?? 'GET', path });
    if (world.down) throw new TypeError('network');
    // the zone's edge rule, which stands before the Worker: a path with what scanners ask for is refused there
    if (/wp-|\/\.|xmlrpc|\.php$/i.test(path.split('?')[0]!)) return new Response('<html>blocked</html>', { status: 403 });
    if (world.off) return Response.json({ error: 'history_off' }, { status: 404 });
    if (!world.session) return Response.json({ error: 'sign_in' }, { status: 401 });
    if (named !== world.session) return Response.json({ error: 'user' }, { status: 409 });
    const lost = world.lose?.({ method: init?.method ?? 'GET', path }) ?? false;
    if (lost === 'request') throw new TypeError('network');
    const url = new URL(`https://zixi.example${path}`);
    const answer = await historyApi(new Request(url, { method: init?.method, headers, body: init?.body as string | undefined }), url, core(world.session), world.now, limits);
    if (lost === 'answer') throw new TypeError('network');
    return answer;
  }) as typeof fetch;
  return { world, core, fetch: fetcher };
}

/** A tab of a browser: `storage` and `notes` given, it is another tab of the same browser; `now` is its own clock. */
function device(server: ReturnType<typeof site>, options: { cap?: number; storage?: KeyValueStorage; notes?: KeyValueStorage; wait?: (ms: number) => Promise<void>; now?: () => number } = {}) {
  const store = new ChatStore(options.storage ?? createMemoryStorage(), options.cap ?? 200);
  const notes = options.notes ?? createMemoryStorage();
  const busy = new Set<string>();
  let sessionLost = 0;
  const applied: string[] = [];
  const sync = new HistorySync({ store, storage: notes, fetch: server.fetch, now: options.now ?? (() => server.world.now), busy: (id) => busy.has(id), onSession: () => void sessionLost++, ...(options.wait ? { wait: options.wait } : {}), onApplied: (id, gone) => void applied.push(`${gone ? 'gone' : 'newer'} ${id}`) });
  return { store, sync, notes, busy, applied, lost: () => sessionLost };
}

let n = 0;
function chat(text: string, at: number, scope = CORE): Conversation {
  const iso = new Date(at).toISOString();
  return { id: `c${++n}-${text.replace(/\W+/g, '')}`, chartHash: scope, chartLabel: '', title: text, createdAt: iso, updatedAt: iso, turns: [{ role: 'user', content: text, at: iso }, { role: 'assistant', content: `answer to ${text}`, at: iso, label: 'TaoChronos · Tao-R1' }] };
}
const titles = (store: ChatStore) => store.list().map((c) => c.title).sort();
const kept = (server: ReturnType<typeof site>, user = ANN) => server.core(user).list(0).items.filter((i) => !i.deleted).map((i) => i.id).sort();
/** The titles of what an account holds. */
const keptTitles = (server: ReturnType<typeof site>, user = ANN) =>
  kept(server, user)
    .map((id) => (JSON.parse(server.core(user).get(id)!.body) as Conversation).title)
    .sort();
const notesOf = (d: { notes: KeyValueStorage }) =>
  JSON.parse(d.notes.getItem(SYNC_KEY) ?? '{}') as {
    choice?: string;
    linked?: string;
    merge?: { asked: number; through: number | null };
    deleted: Record<string, number>;
    sweeps: { scope: string | null; at: number }[];
    owed?: Record<string, { deleted: Record<string, number>; sweeps: unknown[] }>;
  };
const DAY = 86_400_000;
/** Lets what is already due run: the engine's own steps between two requests. */
const settle = async (turns = 20) => {
  for (let i = 0; i < turns; i++) await new Promise((resolve) => setTimeout(resolve, 0));
};
/** The notes of a browser with no room: the next `failNext` writes fail, or all of them while `failAll`. `inner` is what another tab sees. */
function flakyNotes() {
  const inner = createMemoryStorage();
  const state = { failNext: 0, failAll: false };
  const storage: KeyValueStorage = {
    getItem: (k) => inner.getItem(k),
    removeItem: (k) => inner.removeItem(k),
    setItem: (k, v) => {
      if (state.failAll || state.failNext > 0) {
        if (state.failNext > 0) state.failNext -= 1;
        throw new Error('QuotaExceededError');
      }
      inner.setItem(k, v);
    },
  };
  return { storage, inner, state };
}
/** A browser whose storage takes this many conversations and no more. */
function tightStorage(most: number): KeyValueStorage {
  const inner = createMemoryStorage();
  return {
    getItem: (k) => inner.getItem(k),
    removeItem: (k) => inner.removeItem(k),
    setItem: (k, v) => {
      if ((JSON.parse(v) as unknown[]).length > most) throw new Error('QuotaExceededError');
      inner.setItem(k, v);
    },
  };
}

describe('when the exchange starts', () => {
  test('nothing starts by itself: a signed-in person is asked, on a new device too', async () => {
    const server = site();
    const a = device(server);
    expect(a.sync.getStatus()).toMatchObject({ available: false, choice: null, needsChoice: false });
    a.sync.setAccount(ANN, true);
    expect(a.sync.getStatus()).toMatchObject({ available: true, choice: null, needsChoice: true, otherAccount: false });
    expect(a.sync.ready()).toBe(false);
    await a.sync.sync();
    expect(server.world.calls).toEqual([]);
    // the choice is remembered on the device: the next visit does not ask again
    a.sync.choose('on');
    const next = new HistorySync({ store: a.store, storage: a.notes, fetch: server.fetch, now: () => server.world.now });
    next.setAccount(ANN, true);
    expect(next.getStatus()).toMatchObject({ choice: 'on', needsChoice: false });
    expect(next.ready()).toBe(true);
  });

  test('a device that already holds conversations sends nothing until the person says so, and then sends them', async () => {
    const server = site();
    const a = device(server);
    a.store.save(chat('written before', T0 - 5000));
    a.sync.setAccount(ANN, true);
    expect(a.sync.getStatus()).toMatchObject({ available: true, choice: null, needsChoice: true });
    await a.sync.sync();
    expect(server.world.calls).toEqual([]);

    a.sync.choose('on');
    await a.sync.sync();
    expect(kept(server)).toHaveLength(1);
    // what the account holds now is known at once: the answer to the upload says so
    expect(a.sync.getStatus()).toMatchObject({ choice: 'on', needsChoice: false, problem: null, usage: { items: 1 } });
    expect(a.sync.getStatus().usage?.bytes).toBeGreaterThan(0);
  });

  test('opting out: nothing is sent, deletions here stay here, and it can be turned on later', async () => {
    const server = site();
    const a = device(server);
    const c = chat('private', T0 - 5000);
    a.store.save(c);
    a.sync.setAccount(ANN, true);
    a.sync.choose('off');
    await a.sync.sync();
    a.store.remove(c.id);
    await a.sync.sync();
    expect(server.world.calls).toEqual([]);
    expect(a.sync.getStatus()).toMatchObject({ choice: 'off', needsChoice: false });
    expect(JSON.parse(a.notes.getItem(SYNC_KEY)!)).toMatchObject({ choice: 'off', deleted: {} });
    // later, in the settings: on
    const later = chat('written after opting out', T0 - 1000);
    a.store.save(later);
    a.sync.choose('on');
    await a.sync.sync();
    expect(kept(server)).toEqual([later.id]);
    // and off again: what the account holds stays there, and nothing more goes
    a.sync.choose('off');
    a.store.save(chat('after opting out again', T0));
    await a.sync.sync();
    expect(kept(server)).toEqual([later.id]);
  });

  test('nobody signed in, or a copy without accounts: nothing happens', async () => {
    const server = site();
    const a = device(server);
    a.sync.setAccount(null, true);
    await a.sync.sync();
    a.sync.setAccount(ANN, false);
    await a.sync.sync();
    expect(server.world.calls).toEqual([]);
    expect(a.sync.getStatus().available).toBe(false);
  });

  test('the device’s notes are not part of a backup file', () => {
    expect(SYNC_KEY.startsWith('ziwei.')).toBe(false);
  });
});

describe('two devices of one person', () => {
  function pair(server = site()) {
    const a = device(server);
    const b = device(server);
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    b.sync.setAccount(ANN, true);
    b.sync.choose('on');
    return { server, a, b };
  }

  test('a conversation written on one appears on the other, as it was', async () => {
    const { server, a, b } = pair();
    const c = chat('命宫紫微如何看?', T0 - 1000);
    a.store.save(c);
    await a.sync.sync();
    const before = b.sync.getStatus().rev;
    await b.sync.sync();
    expect(b.store.get(c.id)).toEqual(c);
    expect(b.sync.getStatus().rev).toBe(before + 1);
    expect(b.sync.getStatus()).toMatchObject({ problem: null, lastAt: T0, syncing: false });
    // nothing more to do: a second look fetches no conversation and sends none
    server.world.calls.length = 0;
    await a.sync.sync();
    await b.sync.sync();
    expect(server.world.calls.filter((c) => c.path.startsWith('/api/me/conversation'))).toEqual([]);
    expect(b.sync.getStatus().rev).toBe(before + 1);
  });

  test('whatever holds its own copy of a conversation is told when the account’s takes its place', async () => {
    const { server, a, b } = pair();
    const c = chat('asked on a', T0 - 9000);
    a.store.save(c);
    await a.sync.sync();
    await b.sync.sync();
    // b had no copy before: it is told all the same (nothing of its own to let go of, and that is fine)
    expect(b.applied).toEqual([`newer ${c.id}`]);
    expect(a.applied).toEqual([]);
    // a follow-up written on b reaches a: a's chat must stop showing, and building on, its own finished copy
    b.store.save({ ...c, updatedAt: new Date(T0 - 4000).toISOString(), turns: [...c.turns, { role: 'user', content: 'follow-up on b', at: new Date(T0 - 4000).toISOString() }] });
    await b.sync.sync();
    await a.sync.sync();
    expect(a.applied).toEqual([`newer ${c.id}`]);
    expect(a.store.get(c.id)?.turns).toHaveLength(3);
    // deleted on b: a is told it is gone
    server.world.now = T0 + 1000;
    b.store.remove(c.id);
    await b.sync.sync();
    await a.sync.sync();
    expect(a.applied).toEqual([`newer ${c.id}`, `gone ${c.id}`]);
    // a conversation being written here is not replaced, so nobody is told
    const d = chat('being written', T0 + 2000);
    a.store.save(d);
    await a.sync.sync();
    await b.sync.sync();
    b.busy.add(d.id);
    a.store.save({ ...d, title: 'changed on a', updatedAt: new Date(T0 + 3000).toISOString() });
    await a.sync.sync();
    const told = b.applied.length;
    await b.sync.sync();
    expect(b.applied).toHaveLength(told);
    expect(b.store.get(d.id)?.title).toBe('being written');
  });

  test('the newest copy wins on both', async () => {
    const { a, b } = pair();
    const c = chat('first', T0 - 9000);
    a.store.save(c);
    await a.sync.sync();
    await b.sync.sync();
    // written on in both places while apart: b's is the later
    a.store.save({ ...c, title: 'a wrote on', updatedAt: new Date(T0 - 5000).toISOString() });
    b.store.save({ ...c, title: 'b wrote on, later', updatedAt: new Date(T0 - 3000).toISOString() });
    await a.sync.sync();
    await b.sync.sync();
    await a.sync.sync();
    expect(a.store.get(c.id)?.title).toBe('b wrote on, later');
    expect(b.store.get(c.id)?.title).toBe('b wrote on, later');
  });

  test('deleted on one, deleted on the other, and it does not come back', async () => {
    const { server, a, b } = pair();
    const c = chat('to delete', T0 - 9000);
    const stays = chat('stays', T0 - 8000);
    a.store.save(c);
    a.store.save(stays);
    await a.sync.sync();
    await b.sync.sync();
    server.world.now = T0 + 1000;
    a.store.remove(c.id);
    await a.sync.sync();
    await b.sync.sync();
    expect(titles(b.store)).toEqual(['stays']);
    expect(kept(server)).toEqual([stays.id]);
    // a new visit on either device (everything listed again) changes nothing
    const again = device(server, { storage: undefined });
    again.sync.setAccount(ANN, true);
    again.sync.choose('on');
    await again.sync.sync();
    expect(titles(again.store)).toEqual(['stays']);
    await a.sync.sync();
    expect(titles(a.store)).toEqual(['stays']);
  });

  test('a copy written on after the deletion elsewhere is the newer word: it stays', async () => {
    const { server, a, b } = pair();
    const c = chat('kept writing', T0 - 9000);
    a.store.save(c);
    await a.sync.sync();
    await b.sync.sync();
    server.world.now = T0 + 1000;
    a.store.remove(c.id);
    await a.sync.sync();
    // b had not looked yet, and wrote on later
    b.store.save({ ...c, title: 'written on at b', updatedAt: new Date(T0 + 5000).toISOString() });
    server.world.now = T0 + 6000;
    await b.sync.sync();
    await a.sync.sync();
    expect(b.store.get(c.id)?.title).toBe('written on at b');
    expect(a.store.get(c.id)?.title).toBe('written on at b');
  });

  test('a device whose clock is behind still deletes: the deletion is later than the conversation', async () => {
    const { server, a, b } = pair();
    const c = chat('from a fast clock', T0 + 3_600_000); // written on a device an hour ahead
    a.store.save(c);
    await a.sync.sync();
    await b.sync.sync();
    b.store.remove(c.id); // b's clock (the world's) is an hour behind that
    await b.sync.sync();
    await a.sync.sync();
    expect(kept(server)).toEqual([]);
    expect(a.store.get(c.id)).toBeUndefined();
  });

  test('clearing a list deletes that whole list in the account, what this device no longer holds included', async () => {
    const server = site();
    const a = device(server);
    const small = device(server, { cap: 2 });
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    small.sync.setAccount(ANN, true);
    small.sync.choose('on');
    const old = chat('old core', T0 - 9000);
    const mid = chat('mid core', T0 - 8000);
    const recent = chat('new core', T0 - 7000);
    const reading = chat('a chart reading', T0 - 6000, 'chart-hash-1');
    for (const c of [old, mid, recent, reading]) a.store.save(c);
    await a.sync.sync();
    await small.sync.sync();
    // the small device holds the newest two only
    expect(titles(small.store)).toEqual(['a chart reading', 'new core']);
    server.world.now = T0 + 1000;
    small.store.clear(CORE);
    await small.sync.sync();
    expect(kept(server)).toEqual([reading.id]);
    await a.sync.sync();
    expect(titles(a.store)).toEqual(['a chart reading']);
    // and the cleared ones do not flow back into the room that was made
    await small.sync.sync();
    expect(titles(small.store)).toEqual(['a chart reading']);
  });

  test('a device holds what it has room for; what it drops is not deleted anywhere', async () => {
    const server = site();
    const a = device(server);
    const small = device(server, { cap: 2 });
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    small.sync.setAccount(ANN, true);
    small.sync.choose('on');
    const three = [chat('one', T0 - 9000), chat('two', T0 - 8000), chat('three', T0 - 7000)];
    for (const c of three) a.store.save(c);
    await a.sync.sync();
    await small.sync.sync();
    expect(titles(small.store)).toEqual(['three', 'two']);
    // a fourth, written on the small device, pushes its oldest out: still in the account, still on a
    small.store.save(chat('four', T0 - 1000));
    expect(titles(small.store)).toEqual(['four', 'three']);
    await small.sync.sync();
    await a.sync.sync();
    expect(kept(server)).toHaveLength(4);
    expect(titles(a.store)).toEqual(['four', 'one', 'three', 'two']);
    // and the small device does not fetch the old ones again only to drop them
    server.world.calls.length = 0;
    await small.sync.sync();
    expect(server.world.calls.filter((c) => c.method === 'GET' && c.path.startsWith('/api/me/conversation?'))).toEqual([]);
  });

  test('a conversation that is being written is neither sent nor replaced until it is finished', async () => {
    const { server, a, b } = pair();
    const c = chat('in progress', T0 - 9000);
    a.store.save(c);
    await a.sync.sync();
    await b.sync.sync();
    // a is writing an answer; b changed the title meanwhile
    a.busy.add(c.id);
    a.store.save({ ...c, turns: [...c.turns, { role: 'assistant', content: 'half an ans', at: c.createdAt, pending: true }], updatedAt: new Date(T0 - 4000).toISOString() });
    b.store.save({ ...c, title: 'renamed at b', updatedAt: new Date(T0 - 2000).toISOString() });
    await b.sync.sync();
    server.world.calls.length = 0;
    await a.sync.sync();
    expect(a.store.get(c.id)?.turns).toHaveLength(3); // not replaced
    expect(server.world.calls.filter((x) => x.method === 'PUT')).toEqual([]); // not sent
    // finished: a's copy is now the newest, and goes to the account and to b
    a.busy.delete(c.id);
    a.store.save({ ...a.store.get(c.id)!, turns: [...c.turns, { role: 'assistant', content: 'the whole answer', at: c.createdAt }], updatedAt: new Date(T0 - 1000).toISOString() });
    await a.sync.sync();
    await b.sync.sync();
    expect(b.store.get(c.id)?.turns[2]?.content).toBe('the whole answer');
  });
});

describe('whose history it is', () => {
  test('a device whose history belongs with one account is not mixed into another’s', async () => {
    const server = site();
    const a = device(server);
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    const anns = chat('ann’s question', T0 - 5000);
    a.store.save(anns);
    await a.sync.sync();

    // Ben signs in on the same browser
    server.world.session = BEN;
    a.sync.setAccount(BEN, true);
    expect(a.sync.getStatus()).toMatchObject({ available: true, otherAccount: true });
    expect(a.sync.ready()).toBe(false);
    server.world.calls.length = 0;
    await a.sync.sync();
    expect(server.world.calls).toEqual([]);
    expect(kept(server, BEN)).toEqual([]);

    // Ben chooses to have his own history here: Ann's conversations leave the device, and stay in her account
    server.core(BEN).put('bens', JSON.stringify({ ...chat('ben’s question', T0 - 4000), id: 'bens' }), T0 - 4000, CORE);
    a.sync.adopt();
    await a.sync.sync();
    expect(titles(a.store)).toEqual(['ben’s question']);
    expect(kept(server, ANN)).toEqual([anns.id]);
    expect(a.sync.getStatus()).toMatchObject({ otherAccount: false, choice: 'on' });
  });

  test('opted out as one person: another signing in is not asked, and cannot send the device’s conversations to their account', async () => {
    const server = site();
    const a = device(server);
    a.sync.setAccount(ANN, true);
    a.sync.choose('off');
    a.store.save(chat('ann’s, on this device only', T0 - 5000));

    server.world.session = BEN;
    a.sync.setAccount(BEN, true);
    expect(a.sync.getStatus()).toMatchObject({ available: true, otherAccount: true, needsChoice: false });
    a.sync.choose('on'); // not offered by the page; refused here all the same
    expect(a.sync.ready()).toBe(false);
    await a.sync.sync();
    expect(server.world.calls).toEqual([]);
    expect(JSON.parse(a.notes.getItem(SYNC_KEY)!)).toMatchObject({ choice: 'off', linked: ANN });
    // Ann again: her choice stands
    server.world.session = ANN;
    a.sync.setAccount(ANN, true);
    expect(a.sync.getStatus()).toMatchObject({ otherAccount: false, choice: 'off', needsChoice: false });
  });

  test('a session that is no longer this person’s stops the exchange and tells the page', async () => {
    const server = site();
    const a = device(server);
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    a.store.save(chat('q', T0 - 5000));
    server.world.session = BEN; // signed in as someone else in another tab
    await a.sync.sync();
    expect(a.sync.getStatus().problem).toBe('sign_in');
    expect(a.lost()).toBe(1);
    expect(kept(server, BEN)).toEqual([]);
    server.world.session = null; // signed out
    await a.sync.sync();
    expect(a.lost()).toBe(2);
  });
});

describe('“delete my history from my account”', () => {
  test('the account is emptied, this device keeps its copy and stops; other devices remove theirs; turning it on again puts it back', async () => {
    const server = site();
    const a = device(server);
    const b = device(server);
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    b.sync.setAccount(ANN, true);
    b.sync.choose('on');
    const one = chat('one', T0 - 9000);
    const two = chat('two', T0 - 8000);
    a.store.save(one);
    a.store.save(two);
    await a.sync.sync();
    await b.sync.sync();

    server.world.now = T0 + 1000;
    expect(await a.sync.deleteFromAccount()).toBe('deleted');
    expect(kept(server)).toEqual([]);
    expect(titles(a.store)).toEqual(['one', 'two']);
    expect(a.sync.getStatus()).toMatchObject({ choice: 'off' });
    await a.sync.sync(); // off: nothing
    expect(titles(a.store)).toEqual(['one', 'two']);
    await b.sync.sync();
    expect(titles(b.store)).toEqual([]);

    // the person turns it on again on a: its conversations go back into the account, deleted there or not
    server.world.now = T0 + 2000;
    a.sync.choose('on');
    await a.sync.sync();
    expect(titles(a.store)).toEqual(['one', 'two']);
    expect(kept(server)).toEqual([one.id, two.id].sort());
    await b.sync.sync();
    expect(titles(b.store)).toEqual(['one', 'two']);
    // the putting back was for that once: a later deletion elsewhere is followed again
    server.world.now = T0 + 3000;
    b.store.remove(one.id);
    await b.sync.sync();
    await a.sync.sync();
    expect(titles(a.store)).toEqual(['two']);
  });

  test('when the account cannot be reached nothing changes, and the device goes on exchanging', async () => {
    const server = site();
    const a = device(server);
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    a.store.save(chat('one', T0 - 9000));
    await a.sync.sync();
    // refused, with an answer that says so: nothing was deleted, and the choice is what it was
    server.world.session = null;
    expect(await a.sync.deleteFromAccount()).toBe('not_deleted');
    expect(a.sync.getStatus().choice).toBe('on');
    server.world.session = ANN;
    expect(kept(server)).toHaveLength(1);
    await a.sync.sync();
    expect(a.sync.getStatus().problem).toBeNull();
    expect(titles(a.store)).toEqual(['one']);
  });

  test('asked for, and no answer came back: the device stays out of the exchange, whichever way it went', async () => {
    for (const carriedOut of [true, false]) {
      const server = site();
      const a = device(server);
      a.sync.setAccount(ANN, true);
      a.sync.choose('on');
      for (const text of ['mine 1', 'mine 2', 'mine 3']) a.store.save(chat(text, T0 - 9000));
      await a.sync.sync();
      server.world.now = T0 + 1000;
      // the deletion reaches the account (or not) and the connection is lost before its answer
      server.world.lose = ({ method, path }) => method === 'DELETE' && path.startsWith('/api/me/conversations') && (carriedOut ? 'answer' : 'request');
      expect(await a.sync.deleteFromAccount()).toBe('unknown');
      server.world.lose = null;
      expect(kept(server)).toHaveLength(carriedOut ? 0 : 3);
      // not "nothing was deleted, on again": the next exchange would then empty this device too
      expect(a.sync.getStatus().choice).toBe('off');
      await a.sync.sync();
      expect(titles(a.store)).toEqual(['mine 1', 'mine 2', 'mine 3']);
      // asked again, it is confirmed
      server.world.now = T0 + 2000;
      expect(await a.sync.deleteFromAccount()).toBe('deleted');
      expect(kept(server)).toEqual([]);
      expect(titles(a.store)).toEqual(['mine 1', 'mine 2', 'mine 3']);
    }
  });
});

describe('“delete my history from my account” goes by what the account holds now', () => {
  test('what another device kept after this tab last listed the account is deleted too, whatever the clocks say', async () => {
    const server = site();
    const a = device(server);
    const b = device(server, { now: () => server.world.now + 3_600_000 }); // its clock is an hour ahead
    for (const d of [a, b]) {
      d.sync.setAccount(ANN, true);
      d.sync.choose('on');
    }
    a.store.save(chat('one', T0 - 9000));
    await a.sync.sync(); // this tab has listed the account in this visit
    b.store.save(chat('from the device an hour ahead', T0 + 3_600_000));
    await b.sync.sync();

    server.world.now = T0 + 60_000;
    expect(await a.sync.deleteFromAccount()).toBe('deleted');
    expect(keptTitles(server)).toEqual([]);
    // ...and that device removes its copy at its next exchange
    await b.sync.sync();
    expect(titles(b.store)).toEqual([]);
  });
});

describe('when something is in the way', () => {
  test('no network: said so, and the next exchange carries what was waiting', async () => {
    const server = site();
    const a = device(server);
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    const c = chat('written offline', T0 - 5000);
    const gone = chat('deleted offline', T0 - 6000);
    a.store.save(gone);
    await a.sync.sync();
    server.world.down = true;
    a.store.save(c);
    a.store.remove(gone.id);
    await a.sync.sync();
    expect(a.sync.getStatus()).toMatchObject({ problem: 'offline', syncing: false });
    // a reload in between: the deletion is in the device's notes
    const reloaded = new HistorySync({ store: a.store, storage: a.notes, fetch: server.fetch, now: () => server.world.now });
    reloaded.setAccount(ANN, true);
    server.world.down = false;
    await reloaded.sync();
    expect(reloaded.getStatus().problem).toBeNull();
    expect(kept(server)).toEqual([c.id]);
  });

  test('a site that keeps no history (an older deployment): the feature is simply not there', async () => {
    const server = site();
    server.world.off = true;
    const a = device(server);
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    await a.sync.sync();
    expect(a.sync.getStatus()).toMatchObject({ available: false, problem: null });
    server.world.calls.length = 0;
    await a.sync.sync();
    expect(server.world.calls).toEqual([]);
  });

  test('a conversation too large for the account stays on the device, is counted, and is not sent again until it changes', async () => {
    const limits: HistoryLimits = { ...HISTORY_LIMITS, maxItem: 600 };
    const server = site(limits);
    const a = device(server);
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    const base = chat('long', T0 - 5000);
    const big: Conversation = { ...base, turns: [...base.turns, { role: 'assistant', content: 'x'.repeat(2000), at: base.createdAt }] };
    const small = chat('small', T0 - 4000);
    a.store.save(big);
    a.store.save(small);
    await a.sync.sync();
    expect(kept(server)).toEqual([small.id]);
    expect(a.sync.getStatus()).toMatchObject({ heldBack: 1, problem: null });
    expect(JSON.parse(a.notes.getItem(SYNC_KEY)!).big).toEqual({ [big.id]: T0 - 5000 });
    server.world.calls.length = 0;
    await a.sync.sync();
    expect(server.world.calls.filter((c) => c.method === 'PUT')).toEqual([]);
    // made shorter: sent, and no longer held back
    a.store.save({ ...big, title: 'short now', turns: [], updatedAt: new Date(T0 - 1000).toISOString() });
    await a.sync.sync();
    expect(kept(server)).toHaveLength(2);
    expect(a.sync.getStatus().heldBack).toBe(0);
  });

  test('a full account: said so, and nothing on the device is lost', async () => {
    const limits: HistoryLimits = { ...HISTORY_LIMITS, maxItems: 1 };
    const server = site(limits);
    const a = device(server);
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    a.store.save(chat('one', T0 - 5000));
    a.store.save(chat('two', T0 - 4000));
    await a.sync.sync();
    expect(a.sync.getStatus().problem).toBe('full');
    expect(kept(server)).toHaveLength(1);
    expect(titles(a.store)).toEqual(['one', 'two']);
  });

  test('a browser with no room: nothing older is fetched again and again, until room is made', async () => {
    const server = site();
    const a = device(server);
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    const all = [chat('one', T0 - 9000), chat('two', T0 - 8000), chat('three', T0 - 7000)];
    for (const c of all) a.store.save(c);
    await a.sync.sync();

    // a browser whose storage takes two conversations and no more
    const inner = createMemoryStorage();
    const tight: KeyValueStorage = {
      getItem: (k) => inner.getItem(k),
      removeItem: (k) => inner.removeItem(k),
      setItem: (k, v) => {
        if ((JSON.parse(v) as unknown[]).length > 2) throw new Error('QuotaExceededError');
        inner.setItem(k, v);
      },
    };
    const b = device(server, { storage: tight });
    b.sync.setAccount(ANN, true);
    b.sync.choose('on');
    await b.sync.sync();
    expect(titles(b.store)).toEqual(['three', 'two']);
    server.world.calls.length = 0;
    await b.sync.sync();
    expect(server.world.calls.filter((c) => c.method === 'GET' && c.path.startsWith('/api/me/conversation?'))).toEqual([]);
    expect(kept(server)).toHaveLength(3); // dropped for lack of room is not deleted
    // the person deletes one here: there is room, and the older one may come
    server.world.now = T0 + 1000;
    b.store.remove(all[2]!.id);
    await b.sync.sync();
    const fresh = device(server, { storage: tight, notes: b.notes });
    fresh.sync.setAccount(ANN, true);
    fresh.sync.choose('on');
    await fresh.sync.sync();
    expect(titles(fresh.store)).toEqual(['one', 'two']);
  });
});

describe('what stands between the page and the account', () => {
  test('an id never travels in the path: one that happens to hold what the edge refuses is exchanged like any other', async () => {
    const server = site();
    const a = device(server);
    const b = device(server);
    for (const d of [a, b]) {
      d.sync.setAccount(ANN, true);
      d.sync.choose('on');
    }
    // ids are a time and random letters: "…wp-…" comes up about once in 1,300
    const c: Conversation = { ...chat('an unlucky id', T0 - 3000), id: 'mxbl7fwp-n69okb' };
    const d: Conversation = { ...chat('another', T0 - 2000), id: 'xmlrpc-wp-admin' };
    a.store.save(c);
    a.store.save(d);
    await a.sync.sync();
    expect(a.sync.getStatus().problem).toBeNull();
    expect(kept(server)).toEqual([c.id, d.id].sort());
    await b.sync.sync();
    expect(b.store.get(c.id)).toEqual(c);
    server.world.now = T0 + 1000;
    b.store.remove(c.id);
    await b.sync.sync();
    await a.sync.sync();
    expect(a.store.get(c.id)).toBeUndefined();
    expect(kept(server)).toEqual([d.id]);
    // every request was to one of three fixed paths
    expect([...new Set(server.world.calls.map((call) => call.path.split('?')[0]))].sort()).toEqual(['/api/me/conversation', '/api/me/sync']);
  });

  test('a long history is exchanged at a pace the site allows, and all of it arrives', async () => {
    const server = site();
    const stamps: number[] = [];
    const waits: number[] = [];
    const wait = async (ms: number) => {
      waits.push(ms);
      server.world.now += ms;
    };
    const a = device(server, { wait });
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    for (let i = 0; i < 150; i++) a.store.save(chat(`conversation ${i}`, T0 - 500_000 + i * 1000));
    const before = server.world.calls.length;
    const fetcher = server.fetch;
    // the times at which the requests leave
    const spy = new HistorySync({ store: a.store, storage: a.notes, fetch: ((...args: Parameters<typeof fetch>) => (stamps.push(server.world.now), fetcher(...args))) as typeof fetch, now: () => server.world.now, wait });
    spy.setAccount(ANN, true);
    await spy.sync();
    expect(kept(server)).toHaveLength(150);
    expect(server.world.calls.length - before).toBeGreaterThan(150);
    expect(waits.length).toBeGreaterThan(0);
    // never more than 60 in any ten seconds
    for (let i = 0; i < stamps.length; i++) {
      const inWindow = stamps.filter((at) => at >= stamps[i]! && at - stamps[i]! < 10_000).length;
      expect(inWindow).toBeLessThanOrEqual(60);
    }
    // a second device, pacing too, gets every one of them
    const b = device(server, { wait });
    b.sync.setAccount(ANN, true);
    b.sync.choose('on');
    await b.sync.sync();
    expect(b.store.list()).toHaveLength(150);
  });

  test('a deletion or a clearing the account will not take as it is does not hold up the rest', async () => {
    const server = site();
    const a = device(server);
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    // from an old backup, say: an id and a list name of shapes the account does not take
    const odd: Conversation = { ...chat('odd id', T0 - 9000), id: 'not an id!' };
    const long: Conversation = { ...chat('long list name', T0 - 8000, 'g:'.padEnd(700, 'x')) };
    const fine = chat('fine', T0 - 7000);
    for (const c of [odd, long, fine]) a.store.save(c);
    await a.sync.sync();
    // the odd one stays on this device only; the long-named one is kept (under no list name)
    expect(kept(server)).toEqual([fine.id, long.id].sort());
    expect(a.sync.getStatus()).toMatchObject({ problem: null, heldBack: 1 });
    server.world.now = T0 + 1000;
    a.store.remove(odd.id);
    a.store.clear(long.chartHash);
    a.store.remove(fine.id);
    await a.sync.sync();
    expect(a.sync.getStatus().problem).toBeNull();
    // what could be told was told, and nothing is left waiting to be told
    expect(kept(server)).toEqual([]);
    const notes = JSON.parse(a.notes.getItem(SYNC_KEY)!) as { deleted: object; sweeps: unknown[] };
    expect(notes.deleted).toEqual({});
    expect(notes.sweeps).toEqual([]);
  });
});

describe('what is taken from the account', () => {
  const good = { id: 'k1', chartHash: CORE, chartLabel: '', title: 't', createdAt: '2026-12-06T08:00:00.000Z', updatedAt: '2026-12-06T08:00:00.000Z', turns: [{ role: 'user', content: 'q', at: '2026-12-06T08:00:00.000Z' }] };

  test('a conversation of the app’s shape, with the account’s time', () => {
    const got = cleanConversation({ ...good, extra: 'dropped', turns: [{ ...good.turns[0], reasoning: 'r', junk: 1, error: 'yes' }], members: [{ id: 'p1', name: '甲', chartHash: 'h' }, { id: 2 }] }, 'k1', T0);
    expect(got).toEqual({ ...good, updatedAt: new Date(T0).toISOString(), turns: [{ role: 'user', content: 'q', at: good.createdAt, reasoning: 'r' }], members: [{ id: 'p1', name: '甲', chartHash: 'h' }] });
    expect(stamp(got!)).toBe(T0);
  });

  test('an answer that was still being written when it was sent is settled, not shown as running for ever', () => {
    const got = cleanConversation({ ...good, turns: [...good.turns, { role: 'assistant', content: 'half', at: good.createdAt, pending: true }] }, 'k1', T0);
    expect(got?.turns[1]).toMatchObject({ content: 'half', interrupted: true });
    expect(got?.turns[1]?.pending).toBeUndefined();
  });

  test.each([
    ['another id', { ...good, id: 'k2' }],
    ['no turns', { ...good, turns: undefined }],
    ['a turn that is not one', { ...good, turns: [{ role: 'system', content: 'x', at: 'now' }] }],
    ['a turn without text', { ...good, turns: [{ role: 'user', at: 'now' }] }],
    ['no date', { ...good, createdAt: 'yesterday' }],
    ['no scope', { ...good, chartHash: 7 }],
    ['not an object', 'conversation'],
  ])('%s is not taken', (_name, raw) => {
    expect(cleanConversation(raw, 'k1', T0)).toBeNull();
  });

  test('what the account holds that is not a conversation is left there and never shown', async () => {
    const server = site();
    server.core(ANN).put('odd', JSON.stringify({ id: 'odd', turns: 'none' }), T0 - 1000, CORE);
    const a = device(server);
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    await a.sync.sync();
    expect(a.store.list()).toEqual([]);
    expect(a.sync.getStatus().problem).toBeNull();
  });
});

describe('a conversation’s time never goes back', () => {
  test('a change is later than the last one, whatever the clock says', () => {
    const before = new Date(T0).toISOString();
    expect(laterIso(before, T0 + 5000)).toBe(new Date(T0 + 5000).toISOString());
    expect(laterIso(before, T0 - 60_000)).toBe(new Date(T0 + 1).toISOString()); // a clock a minute behind
    expect(laterIso(undefined, T0)).toBe(before);
    expect(laterIso('not a date', T0)).toBe(before);
  });
});

describe('what is only on this device is not lost to what the account holds', () => {
  test('a device at its limit sends its own conversations before it makes room for the account’s', async () => {
    const server = site();
    const other = device(server);
    other.sync.setAccount(ANN, true);
    other.sync.choose('on');
    for (let i = 1; i <= 5; i++) other.store.save(chat(`elsewhere ${i}`, T0 - 1000 + i));
    await other.sync.sync();

    // five written here, before the history was turned on, and room for five
    const a = device(server, { cap: 5 });
    for (let i = 1; i <= 5; i++) a.store.save(chat(`here ${i}`, T0 - 90_000 + i));
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    await a.sync.sync();
    // the account holds all ten; the device shows the five newest, and dropped only what the account has
    expect(keptTitles(server)).toHaveLength(10);
    expect(keptTitles(server).filter((t) => t.startsWith('here'))).toHaveLength(5);
    expect(titles(a.store)).toEqual([1, 2, 3, 4, 5].map((i) => `elsewhere ${i}`));
    expect(a.sync.getStatus().problem).toBeNull();
  });

  test('the same in a browser with no room left', async () => {
    const server = site();
    const other = device(server);
    other.sync.setAccount(ANN, true);
    other.sync.choose('on');
    other.store.save(chat('elsewhere', T0 - 1000));
    await other.sync.sync();

    const a = device(server, { storage: tightStorage(8) });
    for (let i = 1; i <= 8; i++) a.store.save(chat(`here ${i}`, T0 - 90_000 + i * 1000));
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    await a.sync.sync();
    await a.sync.sync();
    expect(keptTitles(server)).toHaveLength(9);
    // one made way, the oldest, and it is in the account
    expect(titles(a.store)).toEqual(['elsewhere', ...[2, 3, 4, 5, 6, 7, 8].map((i) => `here ${i}`)]);
  });

  test('when the account cannot take them, they stay: nothing of the account’s is fetched in their place', async () => {
    const server = site({ ...HISTORY_LIMITS, maxItems: 2 });
    const other = device(server);
    other.sync.setAccount(ANN, true);
    other.sync.choose('on');
    other.store.save(chat('elsewhere 1', T0 - 1000));
    other.store.save(chat('elsewhere 2', T0 - 900));
    await other.sync.sync();

    const a = device(server, { cap: 3 });
    for (let i = 1; i <= 3; i++) a.store.save(chat(`here ${i}`, T0 - 90_000 + i));
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    await a.sync.sync();
    await a.sync.sync();
    expect(titles(a.store)).toEqual(['here 1', 'here 2', 'here 3']);
    expect(keptTitles(server)).toEqual(['elsewhere 1', 'elsewhere 2']);
    expect(a.sync.getStatus().problem).toBe('full');
  });

  test('a full account still takes a change to a conversation it holds', async () => {
    const server = site({ ...HISTORY_LIMITS, maxItems: 2 });
    const a = device(server);
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    const one = chat('one', T0 - 9000);
    const two = chat('two', T0 - 8000);
    a.store.save(one);
    a.store.save(two);
    await a.sync.sync();
    // a third, which has no room, and then more written in the oldest: listed after it, sent all the same
    a.store.save(chat('three', T0 - 500));
    a.store.save({ ...one, title: 'one, continued', updatedAt: new Date(T0 - 1000).toISOString() });
    await a.sync.sync();
    expect(a.sync.getStatus().problem).toBe('full');
    expect(keptTitles(server)).toEqual(['one, continued', 'two']);
    expect(titles(a.store)).toEqual(['one, continued', 'three', 'two']);
  });

  test('“keep these” stands until all of them were sent: a full account does not turn an old deletion against them', async () => {
    const server = site({ ...HISTORY_LIMITS, maxItems: 1 });
    const a = device(server);
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    const old = chat('deleted from the account once', T0 - 9000);
    a.store.save(old);
    await a.sync.sync();
    server.world.now = T0 + 1000;
    expect(await a.sync.deleteFromAccount()).toBe('deleted');
    // something else fills the account, and the person turns the history on again
    server.core(ANN).put('filler', JSON.stringify({ id: 'filler', chartHash: CORE, chartLabel: '', title: 'filler', createdAt: new Date(T0).toISOString(), updatedAt: new Date(T0).toISOString(), turns: [] }), T0 + 1500, CORE);
    server.world.now = T0 + 2000;
    a.sync.choose('on');
    await a.sync.sync();
    await a.sync.sync();
    expect(a.sync.getStatus().problem).toBe('full');
    expect(titles(a.store)).toContain('deleted from the account once');
    // room is made: it goes back into the account
    server.core(ANN).remove('filler', T0 + 2500);
    server.world.now = T0 + 3000;
    a.store.remove('filler');
    await a.sync.sync();
    expect(keptTitles(server)).toEqual(['deleted from the account once']);
  });

  test('a backup put back on the device is kept, although the account had those conversations deleted', async () => {
    const server = site();
    const a = device(server);
    const b = device(server);
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    b.sync.setAccount(ANN, true);
    b.sync.choose('on');
    const c = chat('in the backup', T0 - 9000);
    a.store.save(c);
    await a.sync.sync();
    server.world.now = T0 + 1000;
    a.store.remove(c.id);
    await a.sync.sync();
    expect(kept(server)).toEqual([]);

    // the backup file is restored: the conversation is here again, as old as it was
    server.world.now = T0 + 2000;
    a.store.save(c);
    a.sync.restored();
    await a.sync.sync();
    expect(titles(a.store)).toEqual(['in the backup']);
    expect(kept(server)).toEqual([c.id]);
    await b.sync.sync();
    expect(titles(b.store)).toEqual(['in the backup']);
    // and a deletion after that is a deletion again
    server.world.now = T0 + 3000;
    b.store.remove(c.id);
    await b.sync.sync();
    await a.sync.sync();
    expect(titles(a.store)).toEqual([]);
  });

  test('restoring with the history off changes nothing in the account', async () => {
    const server = site();
    const a = device(server);
    a.sync.setAccount(ANN, true);
    a.sync.choose('off');
    a.store.save(chat('restored', T0 - 9000));
    const before = a.sync.getStatus().rev;
    a.sync.restored();
    await a.sync.sync();
    expect(server.world.calls).toEqual([]);
    expect(notesOf(a).merge).toBeUndefined();
    // the page is told all the same: its lists show what was put back
    expect(a.sync.getStatus().rev).toBe(before + 1);
  });
});

describe('two tabs of one browser', () => {
  /** Two tabs: the same conversations and the same notes, each with its own page. */
  function tabs(server = site()) {
    const storage = createMemoryStorage();
    const notes = createMemoryStorage();
    const open = () => {
      const tab = device(server, { storage, notes });
      tab.sync.setAccount(ANN, true);
      return tab;
    };
    return { server, one: open(), two: open(), open };
  }

  test('a choice made in one holds in the other at once', async () => {
    const { server, one, two } = tabs();
    one.sync.choose('on');
    expect(two.sync.ready()).toBe(true);
    one.store.save(chat('x', T0 - 1000));
    await one.sync.sync();

    one.sync.choose('off');
    expect(two.sync.ready()).toBe(false);
    server.world.calls.length = 0;
    two.store.save(chat('written in the other tab', T0));
    await two.sync.sync();
    expect(server.world.calls).toEqual([]);
    // what the other tab does next does not write its old idea of the choice back
    two.store.remove(two.store.list()[0]!.id);
    expect(notesOf(one)).toMatchObject({ choice: 'off', deleted: {} });
    // the page of the other tab shows it once it is told the notes changed (the browser's storage event)
    expect(two.sync.getStatus().choice).not.toBe('off');
    two.sync.reload();
    expect(two.sync.getStatus()).toMatchObject({ choice: 'off', needsChoice: false });
  });

  test('“delete my history from my account” in one does not empty the device through the other', async () => {
    const { server, one, open } = tabs();
    one.sync.choose('on');
    one.store.save(chat('one', T0 - 9000));
    one.store.save(chat('two', T0 - 8000));
    await one.sync.sync();
    // a tab opened while the history was on, and exchanging
    const two = open();
    await two.sync.sync();
    expect(two.sync.getStatus().choice).toBe('on');

    server.world.now = T0 + 1000;
    expect(await one.sync.deleteFromAccount()).toBe('deleted');
    // the other tab's next exchange (a timer, the page coming back into view) does nothing
    server.world.calls.length = 0;
    await two.sync.sync();
    expect(server.world.calls).toEqual([]);
    expect(titles(two.store)).toEqual(['one', 'two']);
    expect(kept(server)).toEqual([]);
    expect(notesOf(two).choice).toBe('off');
  });

  test('an exchange running in the other tab stops before it takes the deletions for the person’s wish here', async () => {
    const { server, one, two } = tabs();
    one.sync.choose('on');
    for (let i = 1; i <= 3; i++) one.store.save(chat(`kept here ${i}`, T0 - 9000 + i));
    await one.sync.sync();

    // the other tab's exchange has asked for the listing when the first tab deletes the account's history; the
    // listing it is given already tells of the deletions
    server.world.now = T0 + 1000;
    let deleting: Promise<string> | null = null;
    server.world.hook = ({ method, path }) => {
      if (deleting || method !== 'GET' || !path.startsWith('/api/me/sync')) return;
      server.world.hook = null;
      deleting = one.sync.deleteFromAccount();
      return deleting.then(() => undefined);
    };
    await two.sync.sync();
    expect(await deleting!).toBe('deleted');
    expect(kept(server)).toEqual([]);
    expect(titles(two.store)).toEqual(['kept here 1', 'kept here 2', 'kept here 3']);
    expect(two.sync.getStatus().problem).toBeNull();
  });

  test('deletions noted in one tab are not forgotten by the other', async () => {
    const { server, one, two } = tabs();
    one.sync.choose('on');
    const a = chat('a', T0 - 9000);
    const b = chat('b', T0 - 8000);
    one.store.save(a);
    one.store.save(b);
    await one.sync.sync();
    await two.sync.sync();
    server.world.now = T0 + 1000;
    one.store.remove(a.id);
    two.store.remove(b.id);
    expect(Object.keys(notesOf(one).deleted).sort()).toEqual([a.id, b.id].sort());
    await two.sync.sync();
    expect(kept(server)).toEqual([]);
  });
});

describe('the person’s choice, a moment ago', () => {
  test('opting out while an exchange is running: nothing more is sent', async () => {
    const server = site();
    const a = device(server);
    for (let i = 1; i <= 12; i++) a.store.save(chat(`here ${i}`, T0 - 90_000 + i));
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    let puts = 0;
    server.world.hook = ({ method }) => {
      if (method === 'PUT' && ++puts === 2) a.sync.choose('off');
    };
    await a.sync.sync();
    expect(puts).toBe(2); // the one that was on its way when they chose
    expect(kept(server)).toHaveLength(2);
    expect(a.sync.getStatus()).toMatchObject({ choice: 'off', problem: null, syncing: false });
  });

  test('opting out while conversations are being fetched: none arrives after it', async () => {
    const server = site();
    const other = device(server);
    other.sync.setAccount(ANN, true);
    other.sync.choose('on');
    for (let i = 1; i <= 8; i++) other.store.save(chat(`elsewhere ${i}`, T0 - 9000 + i));
    await other.sync.sync();

    const a = device(server);
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    let gets = 0;
    server.world.hook = ({ method, path }) => {
      if (method === 'GET' && path.startsWith('/api/me/conversation?') && ++gets === 1) a.sync.choose('off');
    };
    await a.sync.sync();
    expect(a.store.list()).toEqual([]);
    expect(gets).toBeLessThanOrEqual(4); // the batch that was on its way
  });

  test('what was deleted while the history was on is still told after opting out, and nothing else is', async () => {
    const server = site();
    const a = device(server);
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    const gone = chat('deleted before opting out', T0 - 9000);
    const stays = chat('stays', T0 - 8000);
    a.store.save(gone);
    a.store.save(stays);
    await a.sync.sync();

    server.world.down = true; // no network when it is deleted
    server.world.now = T0 + 1000;
    a.store.remove(gone.id);
    await a.sync.sync();
    a.sync.choose('off');
    a.store.save(chat('written after opting out', T0 + 1500));
    expect(a.sync.pending()).toBe(true);
    await a.sync.flush(); // still no network: kept for later
    expect(a.sync.pending()).toBe(true);

    server.world.down = false;
    server.world.calls.length = 0;
    await a.sync.flush();
    expect(server.world.calls.map((c) => c.method)).toEqual(['DELETE']);
    expect(kept(server)).toEqual([stays.id]);
    expect(a.sync.pending()).toBe(false);
    // a deletion made after opting out is the device's alone
    a.store.remove(stays.id);
    expect(a.sync.pending()).toBe(false);
    await a.sync.flush();
    expect(kept(server)).toEqual([stays.id]);
  });
});

describe('whose deletion it is', () => {
  test('a deletion made by someone else signed in on the device, or by nobody, never reaches the account', async () => {
    const server = site();
    const a = device(server);
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    const one = chat('one', T0 - 9000);
    const two = chat('two', T0 - 8000);
    const three = chat('three', T0 - 7000);
    for (const c of [one, two, three]) a.store.save(c);
    await a.sync.sync();

    // Ben signs in on Ann's device and deletes a conversation
    server.world.now = T0 + 1000;
    server.world.session = BEN;
    a.sync.setAccount(BEN, true);
    a.store.remove(one.id);
    // signed out, somebody clears the list
    server.world.session = null;
    a.sync.setAccount(null, true);
    a.store.clear(CORE);
    expect(notesOf(a)).toMatchObject({ deleted: {}, sweeps: [] });

    // Ann is back: her account holds all three, and they are on the device again
    server.world.now = T0 + 2000;
    server.world.session = ANN;
    a.sync.setAccount(ANN, true);
    await a.sync.sync();
    expect(kept(server)).toHaveLength(3);
    expect(kept(server, BEN)).toEqual([]);
    expect(titles(a.store)).toEqual(['one', 'three', 'two']);
  });
});

describe('a device whose clock is wrong', () => {
  test('far ahead: nothing can be kept, the person is told why, and nothing is lost or forgotten', async () => {
    const server = site();
    let ahead = 3 * 86_400_000;
    const a = device(server, { now: () => server.world.now + ahead });
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    const early = chat('written before the clock went wrong', T0 - 9000);
    a.store.save(early);
    ahead = 0;
    await a.sync.sync();
    expect(kept(server)).toEqual([early.id]);

    ahead = 3 * 86_400_000;
    a.store.remove(early.id); // noted with the wrong clock's time
    await a.sync.sync();
    expect(a.sync.getStatus().problem).toBe('clock');
    expect(kept(server)).toEqual([early.id]);
    expect(a.sync.pending()).toBe(true);
    // "delete my history from my account" cannot be done either, and says so
    expect(await a.sync.deleteFromAccount()).toBe('not_deleted');
    expect(a.sync.getStatus()).toMatchObject({ problem: 'clock', choice: 'on' });

    // the clock is set right: the deletion is told, with a time the account takes
    ahead = 0;
    server.world.now = T0 + 60_000;
    await a.sync.sync();
    expect(a.sync.getStatus().problem).toBeNull();
    expect(kept(server)).toEqual([]);
    expect(a.sync.pending()).toBe(false);
  });

  test('a time the account refuses for another reason is not taken for a wrong clock', async () => {
    const server = site();
    const a = device(server);
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    // a conversation dated far ahead (restored from a backup made on a device with a wrong clock)
    a.store.save(chat('dated next week', T0 + 7 * 86_400_000));
    a.store.save(chat('ordinary', T0 - 1000));
    await a.sync.sync();
    expect(a.sync.getStatus()).toMatchObject({ problem: null, heldBack: 1 });
    expect(keptTitles(server)).toEqual(['ordinary']);
  });
});

describe('a conversation that changes while an exchange runs', () => {
  test('one that was finished meanwhile is sent as it is now, not as it was when the exchange began', async () => {
    const server = site();
    const a = device(server);
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    a.store.save(chat('first', T0 - 500));
    const writing = chat('being answered', T0 - 9000);
    writing.turns[1] = { ...writing.turns[1]!, content: 'half an ans', pending: true };
    a.store.save(writing);
    a.busy.add(writing.id);
    // the answer is finished while the first conversation is on its way
    server.world.hook = ({ method }) => {
      if (method !== 'PUT' || !a.busy.has(writing.id)) return;
      a.busy.delete(writing.id);
      a.store.save({ ...writing, updatedAt: new Date(T0 - 100).toISOString(), turns: [writing.turns[0]!, { ...writing.turns[1]!, content: 'the whole answer', pending: undefined }] });
    };
    await a.sync.sync();
    const sent = JSON.parse(server.core(ANN).get(writing.id)!.body) as Conversation;
    expect(sent.turns[1]).toMatchObject({ content: 'the whole answer' });
    expect(sent.turns[1]!.pending).toBeUndefined();
  });

  test('the page is told as each batch arrives, not when the whole exchange is over', async () => {
    const server = site();
    const other = device(server);
    other.sync.setAccount(ANN, true);
    other.sync.choose('on');
    for (let i = 1; i <= 6; i++) other.store.save(chat(`elsewhere ${i}`, T0 - 9000 + i));
    await other.sync.sync();

    const a = device(server);
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    const seen: { rev: number; held: number }[] = [];
    let gets = 0;
    server.world.hook = ({ method, path }) => {
      // as the second batch is asked for, the first is already on the device and the page knows
      if (method === 'GET' && path.startsWith('/api/me/conversation?') && ++gets === 5) seen.push({ rev: a.sync.getStatus().rev, held: a.store.list().length });
    };
    const before = a.sync.getStatus().rev;
    await a.sync.sync();
    expect(seen).toEqual([{ rev: before + 1, held: 4 }]);
    expect(a.store.list()).toHaveLength(6);
    expect(a.sync.getStatus().rev).toBe(before + 2);
  });
});

describe('a deletion the person made is told, whatever this tab last heard of the account', () => {
  test('a conversation another tab sent after this tab’s last listing', async () => {
    const server = site();
    const storage = createMemoryStorage();
    const notes = createMemoryStorage();
    const one = device(server, { storage, notes });
    const two = device(server, { storage, notes });
    one.sync.setAccount(ANN, true);
    one.sync.choose('on');
    two.sync.setAccount(ANN, true);
    await one.sync.sync(); // this tab has listed the account in this visit
    const c = chat('written in the other tab', T0 + 1000);
    server.world.now = T0 + 2000;
    two.store.save(c);
    await two.sync.sync();
    expect(kept(server)).toEqual([c.id]);

    server.world.now = T0 + 60_000;
    one.store.remove(c.id);
    await one.sync.sync();
    expect(kept(server)).toEqual([]);
    expect(titles(one.store)).toEqual([]);
    expect(notesOf(one).deleted).toEqual({});
  });

  test('a conversation whose upload reached the account, the answer lost', async () => {
    const server = site();
    const a = device(server);
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    await a.sync.sync();
    const c = chat('sent, answer lost', T0 + 1000);
    server.world.now = T0 + 2000;
    a.store.save(c);
    server.world.lose = ({ method }) => method === 'PUT' && 'answer';
    await a.sync.sync();
    server.world.lose = null;
    expect(a.sync.getStatus().problem).toBe('offline');
    expect(kept(server)).toEqual([c.id]);

    server.world.now = T0 + 30_000;
    a.store.remove(c.id);
    await a.sync.sync();
    expect(kept(server)).toEqual([]);
    expect(titles(a.store)).toEqual([]);
  });

  test('a conversation dated ahead of this device’s clock: the deletion is told with the time it was noted', async () => {
    const server = site();
    const a = device(server);
    const b = device(server);
    for (const d of [a, b]) {
      d.sync.setAccount(ANN, true);
      d.sync.choose('on');
    }
    // written on a device whose clock is 18 hours ahead: the account takes it (less than a day)
    b.store.save(chat('from a clock 18 hours ahead', T0 + 18 * 3_600_000));
    b.store.save(chat('ordinary', T0 - 5000));
    const single = chat('another from that clock', T0 + 17 * 3_600_000);
    b.store.save(single);
    await b.sync.sync();
    await a.sync.sync();
    expect(titles(a.store)).toHaveLength(3);

    // one of them deleted while there is no network, and told by the next visit
    server.world.now = T0 + 60_000;
    server.world.down = true;
    a.store.remove(single.id);
    await a.sync.sync();
    server.world.down = false;
    const next = new HistorySync({ store: a.store, storage: a.notes, fetch: server.fetch, now: () => server.world.now });
    next.setAccount(ANN, true);
    await next.sync();
    expect(keptTitles(server)).toEqual(['from a clock 18 hours ahead', 'ordinary']);

    // and the list cleared
    a.store.clear(CORE);
    await a.sync.sync();
    expect(keptTitles(server)).toEqual([]);
    expect(titles(a.store)).toEqual([]);
    await b.sync.sync();
    expect(titles(b.store)).toEqual([]);
  });

  test('a device whose clock is two days behind: clearing a list clears what it showed, written since or not', async () => {
    const server = site();
    const slow = device(server, { now: () => server.world.now - 2 * DAY });
    const other = device(server);
    for (const d of [slow, other]) {
      d.sync.setAccount(ANN, true);
      d.sync.choose('on');
    }
    other.store.save(chat('written yesterday on the phone', T0 - DAY));
    other.store.save(chat('written last week on the phone', T0 - 7 * DAY));
    await other.sync.sync();
    await slow.sync.sync();
    expect(titles(slow.store)).toHaveLength(2);
    slow.store.clear(CORE);
    await slow.sync.sync();
    expect(keptTitles(server)).toEqual([]);
    expect(titles(slow.store)).toEqual([]);
  });

  test('deleted on a device that then became another account’s: told when the person is signed in there again', async () => {
    const server = site();
    const a = device(server);
    const b = device(server); // Ann's other device
    for (const d of [a, b]) {
      d.sync.setAccount(ANN, true);
      d.sync.choose('on');
    }
    const c = chat('ann deletes this', T0 - 9000);
    a.store.save(c);
    a.store.save(chat('ann keeps this', T0 - 8000));
    await a.sync.sync();
    await b.sync.sync();
    server.world.now = T0 + 1000;
    a.store.remove(c.id); // she signs out before the exchange, a few seconds later, runs
    expect(a.sync.pending()).toBe(true);

    // Ben signs in and takes the device over
    server.world.session = BEN;
    a.sync.setAccount(BEN, true);
    a.sync.adopt();
    a.store.save(chat('ben’s own', T0 + 2000));
    await a.sync.sync();
    await a.sync.flush();
    expect(keptTitles(server, BEN)).toEqual(['ben’s own']);
    expect(notesOf(a)).toMatchObject({ linked: BEN, deleted: {}, owed: { [ANN]: { deleted: { [c.id]: expect.any(Number) } } } });
    expect(a.sync.pending()).toBe(false); // nothing of Ben's is waiting

    // Ann signs in on it again: the device is still Ben's, nothing is exchanged, and her deletion is told
    server.world.session = ANN;
    a.sync.setAccount(ANN, true);
    expect(a.sync.ready()).toBe(false);
    expect(a.sync.pending()).toBe(true);
    server.world.calls.length = 0;
    await a.sync.flush();
    expect(server.world.calls.map((x) => x.method)).toEqual(['DELETE']);
    expect(keptTitles(server, ANN)).toEqual(['ann keeps this']);
    expect(notesOf(a).owed).toBeUndefined();
    expect(titles(a.store)).toEqual(['ben’s own']); // the device's conversations are Ben's, untouched
    await b.sync.sync();
    expect(titles(b.store)).toEqual(['ann keeps this']);
  });
});

describe('“keep these” is told from “deleted since” by the account’s own order of changes, not by clocks', () => {
  test('deleted from the account, then on again, when the account held a conversation dated ahead of this clock', async () => {
    const server = site();
    const a = device(server);
    const b = device(server);
    for (const d of [a, b]) {
      d.sync.setAccount(ANN, true);
      d.sync.choose('on');
    }
    a.store.save(chat('one', T0 - 9000));
    a.store.save(chat('two', T0 - 8000));
    await a.sync.sync();
    b.store.save(chat('from a device an hour ahead', T0 + 3_600_000));
    await b.sync.sync();
    await a.sync.sync();
    expect(titles(a.store)).toHaveLength(3);

    server.world.now = T0 + 1000;
    expect(await a.sync.deleteFromAccount()).toBe('deleted'); // its deletions are dated an hour ahead
    // ten minutes later the person turns the history on again: the device's conversations go back
    server.world.now = T0 + 600_000;
    a.sync.choose('on');
    await a.sync.sync();
    expect(titles(a.store)).toEqual(['from a device an hour ahead', 'one', 'two']);
    expect(keptTitles(server)).toEqual(['from a device an hour ahead', 'one', 'two']);
    expect(notesOf(a).merge).toBeUndefined();
  });

  test('a deletion made elsewhere after the device’s conversations were put back stands, with the asking still open', async () => {
    const server = site({ ...HISTORY_LIMITS, maxItems: 2 });
    const a = device(server);
    const b = device(server);
    b.sync.setAccount(ANN, true);
    b.sync.choose('on');
    const shared = chat('on both', T0 - 9000);
    b.store.save(shared);
    await b.sync.sync();
    a.store.save(shared);
    for (let i = 1; i <= 2; i++) a.store.save(chat(`only here ${i}`, T0 - 8000 + i));
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    await a.sync.sync(); // the account is full: not everything was sent, the asking stays open
    expect(notesOf(a).merge).toMatchObject({ through: expect.any(Number) });
    // the other device deletes the shared one after that
    server.world.now = T0 + 5000;
    b.store.remove(shared.id);
    await b.sync.sync();
    await a.sync.sync();
    expect(titles(a.store)).not.toContain('on both');
  });

  test('a backup put back while an exchange is sending is still kept', async () => {
    const server = site();
    const a = device(server);
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    const c = chat('in the backup', T0 - 9000);
    a.store.save(c);
    await a.sync.sync();
    server.world.now = T0 + 1000;
    a.store.remove(c.id);
    await a.sync.sync();
    expect(kept(server)).toEqual([]);

    // later: two new conversations are on their way to the account when the person restores the backup
    server.world.now = T0 + 60_000;
    a.store.save(chat('new one', T0 + 50_000));
    a.store.save(chat('new two', T0 + 51_000));
    let puts = 0;
    server.world.hook = ({ method }) => {
      if (method === 'PUT' && ++puts === 1) {
        a.store.save(c);
        a.sync.restored();
        void a.sync.sync(); // the page asks for an exchange after a restore (it joins the one running)
      }
    };
    await a.sync.sync();
    server.world.hook = null;
    expect(titles(a.store)).toEqual(['in the backup', 'new one', 'new two']);
    await a.sync.sync();
    expect(keptTitles(server)).toEqual(['in the backup', 'new one', 'new two']);
    expect(notesOf(a).merge).toBeUndefined();
  });

  test('a backup put back while the session had run out is kept when the person signs in again', async () => {
    const server = site();
    const a = device(server);
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    const c = chat('in the backup', T0 - 9000);
    a.store.save(c);
    await a.sync.sync();
    server.world.now = T0 + 1000;
    a.store.remove(c.id);
    await a.sync.sync();

    server.world.now = T0 + 60_000;
    server.world.session = null;
    a.sync.setAccount(null, true);
    a.store.save(c);
    a.sync.restored();
    server.world.session = ANN;
    a.sync.setAccount(ANN, true);
    await a.sync.sync();
    expect(titles(a.store)).toEqual(['in the backup']);
    expect(kept(server)).toEqual([c.id]);
  });
});

describe('“keep these” stays open until every conversation it concerns is back in the account', () => {
  test('an exchange does not go on for someone signed out and in again while it ran', async () => {
    const server = site();
    const a = device(server);
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    const c = chat('in the backup', T0 - 9000);
    a.store.save(c);
    await a.sync.sync();
    server.world.now = T0 + 1000;
    a.store.remove(c.id);
    await a.sync.sync();
    expect(kept(server)).toEqual([]);

    // later: a new conversation, and the backup is put back
    server.world.now = T0 + 60_000;
    a.store.save(chat('new one', T0 + 50_000));
    a.store.save(c);
    a.sync.restored();
    // while the first upload is on its way, the page takes the person for signed out, and then for signed in again:
    // what the exchange had read of the account is gone, and it must not go on as if it knew
    let puts = 0;
    server.world.hook = ({ method }) => {
      if (method !== 'PUT') return;
      puts += 1;
      if (puts > 1) return;
      a.sync.setAccount(null, true);
      a.sync.setAccount(ANN, true);
    };
    await a.sync.sync();
    expect(puts).toBe(1); // it ended there
    expect(notesOf(a).merge).toBeDefined(); // and the asking is still open
    server.world.hook = null;
    await a.sync.sync();
    expect(titles(a.store)).toEqual(['in the backup', 'new one']);
    expect(keptTitles(server)).toEqual(['in the backup', 'new one']);
    expect(notesOf(a).merge).toBeUndefined();
  });

  test('a listing that was already on its way when the person asked does not mark what the asking covers', async () => {
    const server = site();
    // this device hears the account through a connection on which things happen while an answer travels
    let onAnswer: null | ((path: string) => Promise<void> | void) = null;
    const slow = {
      ...server,
      fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
        const res = await server.fetch(input, init);
        const fn = onAnswer;
        if (fn) await fn(String(input));
        return res;
      }) as typeof fetch,
    };
    const a = device(slow);
    const b = device(server);
    for (const d of [a, b]) {
      d.sync.setAccount(ANN, true);
      d.sync.choose('on');
    }
    const c = chat('in the backup', T0 - 9000);
    a.store.save(c);
    a.store.save(chat('other', T0 - 8000));
    await a.sync.sync();
    await b.sync.sync();

    // a regular look of this device: its listing has been made out by the account and is on its way back when the
    // other device deletes the conversation, and the person then puts their backup back on this device
    server.world.now = T0 + 60_000;
    onAnswer = async (path) => {
      if (!path.startsWith('/api/me/sync')) return;
      onAnswer = null;
      b.store.remove(c.id);
      await b.sync.sync();
      server.world.now = T0 + 61_000;
      a.store.save(c);
      a.sync.restored();
    };
    await a.sync.sync();
    await a.sync.sync();
    await a.sync.sync();
    // the deletion was in the account when the person asked for the device's conversations to be kept
    expect(titles(a.store)).toEqual(['in the backup', 'other']);
    expect(keptTitles(server)).toEqual(['in the backup', 'other']);
    expect(notesOf(a).merge).toBeUndefined();
  });

  test('a deletion the exchange first hears of in the answer to its own upload: the conversation is offered again, to be put back', async () => {
    const server = site();
    // tab one hears the account through a connection on which things happen while an answer travels
    let onAnswer: null | ((path: string) => Promise<void> | void) = null;
    const slow = {
      ...server,
      fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
        const res = await server.fetch(input, init);
        const fn = onAnswer;
        if (fn) await fn(String(input));
        return res;
      }) as typeof fetch,
    };
    const storage = createMemoryStorage();
    const notes = createMemoryStorage();
    const one = device(slow, { storage, notes });
    const two = device(server, { storage, notes }); // another tab of the same browser
    const b = device(server); // another device
    for (const d of [one, two, b]) {
      d.sync.setAccount(ANN, true);
      d.sync.choose('on');
    }
    const c = chat('in the backup', T0 - 9000);
    one.store.save(c);
    await one.sync.sync();
    await two.sync.sync();
    await b.sync.sync();

    // the conversation goes on in tab one, and a backup is put back in tab two: "keep these"
    server.world.now = T0 + 60_000;
    one.store.save({ ...c, updatedAt: new Date(T0 + 50_000).toISOString(), turns: [...c.turns, { role: 'user', content: 'and then?', at: new Date(T0 + 50_000).toISOString() }] });
    two.sync.restored();
    // tab one's listing is on its way back when the other device deletes the conversation, and tab two lists the
    // account (the deletion is among what the asking covers) and then loses its connection
    onAnswer = async (path) => {
      if (!path.startsWith('/api/me/sync')) return;
      onAnswer = null;
      b.store.remove(c.id);
      await b.sync.sync();
      server.world.lose = ({ method }) => (method === 'PUT' ? 'request' : false);
      await two.sync.sync();
      server.world.lose = null;
    };
    await one.sync.sync();
    expect(titles(one.store)).toEqual(['in the backup']);
    expect(keptTitles(server)).toEqual(['in the backup']);
    expect(notesOf(one).merge).toBeUndefined();
  });
});

describe('an exchange that has ended makes no more requests', () => {
  test('requests left waiting their turn when the person opted out are not made', async () => {
    const server = site();
    const other = device(server);
    other.sync.setAccount(ANN, true);
    other.sync.choose('on');
    for (let i = 1; i <= 80; i++) other.store.save(chat(`elsewhere ${i}`, T0 - 900_000 + i * 1000));
    await other.sync.sync();

    // the page's own way of waiting: a timer for each request that waits its turn
    const sleeping: (() => void)[] = [];
    const wait = (ms: number) =>
      new Promise<void>((resolve) => {
        sleeping.push(() => {
          server.world.now += ms;
          resolve();
        });
      });
    const a = device(server, { wait });
    // three of its own to send first, so that a whole batch of four is waiting when the pace is reached
    for (let i = 1; i <= 3; i++) a.store.save(chat(`here ${i}`, T0 - 100_000 + i));
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    const running = a.sync.sync();
    for (let i = 0; i < 200 && sleeping.length === 0; i++) await settle(10);
    await settle();
    expect(sleeping.length).toBeGreaterThanOrEqual(2);

    a.sync.choose('off');
    const before = server.world.calls.length;
    while (sleeping.length) {
      sleeping.shift()!();
      await settle(10);
    }
    await running;
    await settle();
    expect(server.world.calls.slice(before)).toEqual([]);
    expect(a.sync.getStatus()).toMatchObject({ choice: 'off', syncing: false, problem: null });
  });

  describe('a request that is never answered', () => {
    afterEach(() => void vi.useRealTimers());

    test('is given up after a minute: the exchange ends, and what waited on it goes on', async () => {
      vi.useFakeTimers();
      const server = site();
      const a = device(server);
      a.sync.setAccount(ANN, true);
      a.sync.choose('on');
      const c = chat('one', T0 - 9000);
      a.store.save(c);
      await a.sync.sync();
      server.world.now = T0 + 1000;
      a.store.remove(c.id);

      // the site takes the connection and says nothing, until the page gives the request up
      let silent = true;
      const answering = server.fetch;
      const fetcher = ((input: RequestInfo | URL, init?: RequestInit) => {
        if (!silent) return answering(input, init);
        return new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('given up', 'AbortError'))));
      }) as typeof fetch;
      const stuck = new HistorySync({ store: a.store, storage: a.notes, fetch: fetcher, now: () => server.world.now });
      stuck.setAccount(ANN, true);
      const first = stuck.sync();
      await vi.advanceTimersByTimeAsync(59_000);
      expect(stuck.getStatus().syncing).toBe(true);
      await vi.advanceTimersByTimeAsync(2_000);
      await first;
      expect(stuck.getStatus()).toMatchObject({ syncing: false, problem: 'offline' });
      expect(stuck.pending()).toBe(true); // nothing was forgotten

      silent = false;
      await stuck.sync();
      expect(stuck.getStatus().problem).toBeNull();
      expect(kept(server)).toEqual([]);
      expect(await stuck.deleteFromAccount()).toBe('deleted');
    });
  });
});

describe('when the notes cannot be written (the browser’s storage is at its limit)', () => {
  test('another tab’s opt-out still holds in this tab, and what this tab had still to tell is not lost', async () => {
    const server = site();
    const storage = createMemoryStorage();
    const f = flakyNotes();
    const one = device(server, { storage, notes: f.storage });
    const two = device(server, { storage, notes: f.inner });
    one.sync.setAccount(ANN, true);
    one.sync.choose('on');
    two.sync.setAccount(ANN, true);
    const c = chat('one', T0 - 9000);
    one.store.save(c);
    await one.sync.sync();
    // a deletion's note does not fit: this tab remembers it
    server.world.now = T0 + 1000;
    f.state.failAll = true;
    one.store.remove(c.id);
    expect(one.sync.pending()).toBe(true);
    expect(notesOf(two).deleted).toEqual({});

    // the person opts out in the other tab
    two.sync.choose('off');
    f.state.failAll = false;
    server.world.now = T0 + 2000;
    one.store.save(chat('written after opting out in the other tab', T0 + 1500));
    server.world.calls.length = 0;
    await one.sync.sync();
    expect(server.world.calls).toEqual([]);
    expect(one.sync.ready()).toBe(false);
    expect(notesOf(two)).toMatchObject({ choice: 'off', deleted: { [c.id]: expect.any(Number) } });
    // the deletion made while the history was on is still told, and nothing else
    await one.sync.flush();
    expect(server.world.calls.map((x) => x.method)).toEqual(['DELETE']);
    expect(kept(server)).toEqual([]);
  });

  test('a note that did not fit is written at the next look, once there is room', async () => {
    const server = site();
    const f = flakyNotes();
    const a = device(server, { notes: f.storage });
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    const c = chat('one', T0 - 9000);
    a.store.save(c);
    await a.sync.sync();
    server.world.now = T0 + 1000;
    f.state.failNext = 1;
    a.store.remove(c.id);
    expect(notesOf(a).deleted).toEqual({});
    expect(a.sync.pending()).toBe(true); // the look
    expect(notesOf(a).deleted).toEqual({ [c.id]: expect.any(Number) });
  });

  test('an opt-out that did not fit at that moment is written once there is room: the next visit is still opted out', async () => {
    const server = site();
    const f = flakyNotes();
    const a = device(server, { notes: f.storage });
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    a.store.save(chat('one', T0 - 9000));
    await a.sync.sync();

    f.state.failNext = 1;
    a.sync.choose('off');
    // the page says so while it is not saved
    expect(a.sync.getStatus()).toMatchObject({ choice: 'off', unsaved: true });
    expect(notesOf(a).choice).toBe('on');
    server.world.now = T0 + 5000;
    a.store.save(chat('written after opting out', T0 + 4000));
    await a.sync.sync(); // (the page asks whether an exchange may run at every change: a look)
    expect(notesOf(a).choice).toBe('off');
    expect(a.sync.getStatus().unsaved).toBe(false);

    // the next visit (the page loaded again)
    server.world.calls.length = 0;
    const next = new HistorySync({ store: a.store, storage: f.inner, fetch: server.fetch, now: () => server.world.now });
    next.setAccount(ANN, true);
    await next.sync();
    expect(next.getStatus().choice).toBe('off');
    expect(server.world.calls).toEqual([]);
    expect(keptTitles(server)).toEqual(['one']);
  });

  test('...and holds in the other tab from then on', async () => {
    const server = site();
    const storage = createMemoryStorage();
    const f = flakyNotes();
    const one = device(server, { storage, notes: f.storage });
    const two = device(server, { storage, notes: f.inner });
    one.sync.setAccount(ANN, true);
    one.sync.choose('on');
    two.sync.setAccount(ANN, true);
    one.store.save(chat('one', T0 - 9000));
    await one.sync.sync();
    f.state.failNext = 1;
    one.sync.choose('off');
    server.world.now = T0 + 5000;
    one.store.save(chat('written after opting out', T0 + 4000));
    await one.sync.sync();
    server.world.calls.length = 0;
    await two.sync.sync(); // the other tab's regular look
    expect(server.world.calls).toEqual([]);
    expect(keptTitles(server)).toEqual(['one']);
  });

  test('a choice put back to what the notes say is not reported as unsaved', async () => {
    const server = site();
    const f = flakyNotes();
    const a = device(server, { notes: f.storage });
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    f.state.failAll = true;
    a.sync.choose('off');
    expect(a.sync.getStatus().unsaved).toBe(true);
    a.sync.choose('on');
    expect(a.sync.getStatus()).toMatchObject({ choice: 'on', unsaved: false });
  });

  test('“delete my history from my account” with no room to note that this device stops exchanging: nothing is asked, nothing changes', async () => {
    const server = site();
    const storage = createMemoryStorage();
    const f = flakyNotes();
    const one = device(server, { storage, notes: f.storage });
    const two = device(server, { storage, notes: f.inner }); // a second tab: the same conversations, the same notes
    one.sync.setAccount(ANN, true);
    one.sync.choose('on');
    two.sync.setAccount(ANN, true);
    for (const text of ['mine 1', 'mine 2', 'mine 3']) one.store.save(chat(text, T0 - 9000));
    await one.sync.sync();
    await two.sync.sync();

    server.world.now = T0 + 1000;
    f.state.failAll = true;
    server.world.calls.length = 0;
    expect(await one.sync.deleteFromAccount()).toBe('no_room');
    expect(server.world.calls).toEqual([]);
    expect(one.sync.getStatus()).toMatchObject({ choice: 'on', unsaved: false, syncing: false });
    expect(one.sync.ready()).toBe(true);
    // the other tab's regular look, and the next visit
    server.world.now = T0 + 5000;
    await two.sync.sync();
    const next = new HistorySync({ store: one.store, storage: f.inner, fetch: server.fetch, now: () => server.world.now });
    next.setAccount(ANN, true);
    await next.sync();
    expect(titles(one.store)).toEqual(['mine 1', 'mine 2', 'mine 3']);
    expect(keptTitles(server)).toEqual(['mine 1', 'mine 2', 'mine 3']);

    // with room again, it is done as asked: the account is emptied, this device keeps its copy and stays out
    f.state.failAll = false;
    expect(await one.sync.deleteFromAccount()).toBe('deleted');
    await two.sync.sync();
    expect(keptTitles(server)).toEqual([]);
    expect(titles(one.store)).toEqual(['mine 1', 'mine 2', 'mine 3']);
  });

  test('one person’s untold clearing is not told to the account of whoever took the device over in another tab', async () => {
    const server = site();
    // Ben's own history, kept in his account from his other device
    server.world.session = BEN;
    const bens = device(server);
    bens.sync.setAccount(BEN, true);
    bens.sync.choose('on');
    bens.store.save(chat('ben 1', T0 - 50_000));
    bens.store.save(chat('ben 2', T0 - 40_000));
    await bens.sync.sync();

    // Ann's browser, two tabs
    server.world.session = ANN;
    const storage = createMemoryStorage();
    const f = flakyNotes();
    const one = device(server, { storage, notes: f.storage });
    const two = device(server, { storage, notes: f.inner });
    one.sync.setAccount(ANN, true);
    one.sync.choose('on');
    two.sync.setAccount(ANN, true);
    one.store.save(chat('ann 1', T0 - 9000));
    await one.sync.sync();

    // Ann clears her list in tab one: no room for the note at that moment, and no network to tell it
    server.world.now = T0 + 1000;
    server.world.down = true;
    f.state.failAll = true;
    one.store.clear(CORE);
    await one.sync.sync();
    expect(one.sync.pending()).toBe(true);
    server.world.down = false;

    // Ann signs out and Ben signs in (every tab sees it); Ben takes the device over in tab two
    server.world.session = BEN;
    one.sync.setAccount(BEN, true);
    two.sync.setAccount(BEN, true);
    two.sync.adopt();
    await two.sync.sync();
    expect(titles(two.store)).toEqual(['ben 1', 'ben 2']);
    f.state.failAll = false;

    // tab one hears of the notes' change and exchanges
    server.world.calls.length = 0;
    one.sync.reload();
    await one.sync.sync();
    await two.sync.sync();
    expect(server.world.calls.filter((x) => x.method === 'DELETE')).toEqual([]);
    expect(keptTitles(server, BEN)).toEqual(['ben 1', 'ben 2']);
    expect(titles(two.store)).toEqual(['ben 1', 'ben 2']);
    // Ann's clearing is still hers to tell: it is told when she is signed in here again
    expect(notesOf(two).owed?.[ANN]?.sweeps).toHaveLength(1);
    expect(keptTitles(server, ANN)).toEqual(['ann 1']);
    server.world.session = ANN;
    one.sync.setAccount(ANN, true);
    await one.sync.flush();
    expect(keptTitles(server, ANN)).toEqual([]);
    expect(keptTitles(server, BEN)).toEqual(['ben 1', 'ben 2']);
  });

  test('“keep these” (a backup put back) whose note did not fit is not dropped when another tab writes the notes', async () => {
    const server = site();
    const storage = createMemoryStorage();
    const f = flakyNotes();
    const one = device(server, { storage, notes: f.storage });
    const two = device(server, { storage, notes: f.inner });
    one.sync.setAccount(ANN, true);
    one.sync.choose('on');
    two.sync.setAccount(ANN, true);
    const c = chat('in the backup', T0 - 9000);
    const other = chat('other', T0 - 8000);
    one.store.save(c);
    one.store.save(other);
    await one.sync.sync();
    await two.sync.sync();
    server.world.now = T0 + 1000;
    one.store.remove(c.id);
    await one.sync.sync();
    expect(kept(server)).toEqual([other.id]);

    // the backup is put back in tab one: the note of the asking does not fit, and there is no network just then
    server.world.now = T0 + 60_000;
    server.world.down = true;
    one.store.save(c);
    f.state.failAll = true;
    one.sync.restored();
    await one.sync.sync();
    // meanwhile the other tab notes something of its own (a deletion made there)
    two.store.remove(other.id);
    f.state.failAll = false;
    server.world.down = false;

    one.sync.reload();
    await one.sync.sync();
    await two.sync.sync();
    await one.sync.sync();
    expect(titles(one.store)).toEqual(['in the backup']);
    expect(keptTitles(server)).toEqual(['in the backup']);
  });

  test('an opt-out that could not be written is not undone by what another tab writes', async () => {
    const server = site();
    const storage = createMemoryStorage();
    const inner = createMemoryStorage();
    let failNext = false;
    const flaky: KeyValueStorage = {
      getItem: (k) => inner.getItem(k),
      removeItem: (k) => inner.removeItem(k),
      setItem: (k, v) => {
        if (failNext) {
          failNext = false;
          throw new Error('QuotaExceededError');
        }
        inner.setItem(k, v);
      },
    };
    const one = device(server, { storage, notes: flaky });
    const two = device(server, { storage, notes: inner });
    one.sync.setAccount(ANN, true);
    one.sync.choose('on');
    two.sync.setAccount(ANN, true);
    const c = chat('one', T0 - 9000);
    one.store.save(c);
    await one.sync.sync();

    failNext = true;
    one.sync.choose('off'); // the person opts out here; the note of it does not fit
    expect(notesOf(two).choice).toBe('on');
    // the other tab, which could not know, notes a deletion
    server.world.now = T0 + 1000;
    two.store.remove(c.id);
    expect(notesOf(two)).toMatchObject({ choice: 'on', deleted: { [c.id]: expect.any(Number) } });
    // this tab keeps to the person's choice, and now it is written: the other tab stops too
    one.store.save(chat('after opting out', T0 + 2000));
    server.world.calls.length = 0;
    await one.sync.sync();
    expect(server.world.calls).toEqual([]);
    expect(notesOf(two).choice).toBe('off');
    expect(two.sync.ready()).toBe(false);
    // what was deleted while the history was on is still told
    await two.sync.flush();
    expect(kept(server)).toEqual([]);
  });

  test('with no other tab, this tab goes by what it remembers', async () => {
    const server = site();
    const inner = createMemoryStorage();
    let full = false;
    const notes: KeyValueStorage = {
      getItem: (k) => inner.getItem(k),
      removeItem: (k) => inner.removeItem(k),
      setItem: (k, v) => {
        if (full) throw new Error('QuotaExceededError');
        inner.setItem(k, v);
      },
    };
    const a = device(server, { notes });
    a.sync.setAccount(ANN, true);
    a.sync.choose('on');
    a.store.save(chat('one', T0 - 9000));
    await a.sync.sync();
    full = true;
    a.sync.choose('off'); // cannot be written
    expect(a.sync.getStatus().choice).toBe('off');
    a.store.save(chat('after opting out', T0));
    server.world.calls.length = 0;
    await a.sync.sync();
    expect(server.world.calls).toEqual([]);
    expect(a.sync.ready()).toBe(false);
  });
});

describe('notes put together after a tab could not write', () => {
  test('“keep these” that another tab has answered since is not opened again', async () => {
    const server = site();
    const storage = createMemoryStorage();
    const f = flakyNotes();
    const one = device(server, { storage, notes: f.storage });
    const two = device(server, { storage, notes: f.inner });
    const b = device(server); // another device
    for (const d of [one, two, b]) {
      d.sync.setAccount(ANN, true);
      d.sync.choose('on');
    }
    const c = chat('in the backup', T0 - 9000);
    one.store.save(c);
    await one.sync.sync();
    await b.sync.sync();
    server.world.now = T0 + 1000;
    one.store.remove(c.id);
    await one.sync.sync();
    await b.sync.sync();
    expect(kept(server)).toEqual([]);

    // the backup is put back in tab two; tab one sees the asking in the notes
    server.world.now = T0 + 60_000;
    two.store.save(c);
    two.sync.restored();
    expect(one.sync.ready()).toBe(true);
    // tab one then notes something of its own, which does not fit
    f.state.failAll = true;
    const gone = chat('written and deleted at once', T0 + 59_000);
    one.store.save(gone);
    one.store.remove(gone.id);
    // tab two answers the asking: the conversation is back in the account
    await two.sync.sync();
    expect(keptTitles(server)).toEqual(['in the backup']);
    expect(notesOf(two).merge).toBeUndefined();

    // room again: tab one's notes and the storage's are put together
    f.state.failAll = false;
    one.sync.reload();
    expect(notesOf(one).merge).toBeUndefined();
    expect(notesOf(one).deleted).toEqual({ [gone.id]: expect.any(Number) });
    // so a deletion made elsewhere after that stands on this device
    await b.sync.sync();
    server.world.now = T0 + 120_000;
    b.store.remove(c.id);
    await b.sync.sync();
    await one.sync.sync();
    expect(titles(one.store)).toEqual([]);
    expect(keptTitles(server)).toEqual([]);
  });
});

describe('taking a device over for another account', () => {
  test('from then on the device’s conversations are kept in that account, and the first account’s are untouched', async () => {
    const server = site();
    const a = device(server);
    a.sync.setAccount(ANN, true);
    a.sync.choose('off'); // the device is Ann's, and she opted out
    a.store.save(chat('ann’s, on this device only', T0 - 9000));
    server.world.session = BEN;
    a.sync.setAccount(BEN, true);
    expect(a.sync.getStatus()).toMatchObject({ needsChoice: false, otherAccount: true });
    a.store.save(chat('asked by ben before taking over', T0 - 1000));
    await a.sync.sync();
    expect(server.world.calls).toEqual([]); // nothing of the device goes to Ben's account as it is

    // "Show this account's history here" (the page says what follows before it is done)
    a.sync.adopt();
    expect(a.store.list()).toEqual([]);
    a.store.save(chat('ben’s first question here', T0 + 1000));
    await a.sync.sync();
    expect(keptTitles(server, BEN)).toEqual(['ben’s first question here']);
    expect(kept(server, ANN)).toEqual([]);
  });
});
