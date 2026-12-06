/**
 * Conversation history kept in the account and synchronised with the device (src/lib/history-sync.ts), exercised
 * against the site's real history API (cloud/zixi/src/history.ts over node:sqlite): several devices of one person,
 * each with its own store and its own notes, and one account between them.
 */
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, test } from 'vitest';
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
  const world = { now: T0, session: ANN as string | null, down: false, off: false, calls: [] as { method: string; path: string; user: string }[] };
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
    if (world.down) throw new TypeError('network');
    // the zone's edge rule, which stands before the Worker: a path with what scanners ask for is refused there
    if (/wp-|\/\.|xmlrpc|\.php$/i.test(path.split('?')[0]!)) return new Response('<html>blocked</html>', { status: 403 });
    if (world.off) return Response.json({ error: 'history_off' }, { status: 404 });
    if (!world.session) return Response.json({ error: 'sign_in' }, { status: 401 });
    if (named !== world.session) return Response.json({ error: 'user' }, { status: 409 });
    const url = new URL(`https://zixi.example${path}`);
    return historyApi(new Request(url, { method: init?.method, headers, body: init?.body as string | undefined }), url, core(world.session), world.now, limits);
  }) as typeof fetch;
  return { world, core, fetch: fetcher };
}

function device(server: ReturnType<typeof site>, options: { cap?: number; storage?: KeyValueStorage; notes?: KeyValueStorage; wait?: (ms: number) => Promise<void> } = {}) {
  const store = new ChatStore(options.storage ?? createMemoryStorage(), options.cap ?? 200);
  const notes = options.notes ?? createMemoryStorage();
  const busy = new Set<string>();
  let sessionLost = 0;
  const applied: string[] = [];
  const sync = new HistorySync({ store, storage: notes, fetch: server.fetch, now: () => server.world.now, busy: (id) => busy.has(id), onSession: () => void sessionLost++, ...(options.wait ? { wait: options.wait } : {}), onApplied: (id, gone) => void applied.push(`${gone ? 'gone' : 'newer'} ${id}`) });
  return { store, sync, notes, busy, applied, lost: () => sessionLost };
}

let n = 0;
function chat(text: string, at: number, scope = CORE): Conversation {
  const iso = new Date(at).toISOString();
  return { id: `c${++n}-${text.replace(/\W+/g, '')}`, chartHash: scope, chartLabel: '', title: text, createdAt: iso, updatedAt: iso, turns: [{ role: 'user', content: text, at: iso }, { role: 'assistant', content: `answer to ${text}`, at: iso, label: 'TaoChronos · Tao-R1' }] };
}
const titles = (store: ChatStore) => store.list().map((c) => c.title).sort();
const kept = (server: ReturnType<typeof site>, user = ANN) => server.core(user).list(0).items.filter((i) => !i.deleted).map((i) => i.id).sort();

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
    expect(await a.sync.deleteFromAccount()).toBe(true);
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
    server.world.down = true;
    expect(await a.sync.deleteFromAccount()).toBe(false);
    expect(a.sync.getStatus().choice).toBe('on');
    server.world.down = false;
    expect(kept(server)).toHaveLength(1);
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
