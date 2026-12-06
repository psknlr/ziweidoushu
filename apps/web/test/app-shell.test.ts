import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  HANDOFF,
  HANDOFF_STATE,
  IMPORTED,
  MOST_BYTES,
  RETRY_MS,
  SESSION,
  TRIES,
  appHome,
  arrive,
  askedOf,
  collect,
  decodePiece,
  depart,
  encodePiece,
  kindOf,
  mergeItems,
  notSent,
  pack,
  readImported,
  readState,
  shellOf,
  writeState,
  type HandoffItem,
  type HandoffPiece,
  type Imported,
  type KeyValueStorage,
} from '../src/lib/app-shell';

/** A storage like the browser's; `room`: the most characters it holds before a write is refused. */
class Store implements KeyValueStorage {
  private map = new Map<string, string>();
  constructor(
    initial: Record<string, string> = {},
    private room = Infinity,
  ) {
    for (const [k, v] of Object.entries(initial)) this.map.set(k, v);
  }
  get length(): number {
    return this.map.size;
  }
  key(i: number): string | null {
    return [...this.map.keys()][i] ?? null;
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    let used = value.length;
    for (const [k, v] of this.map) if (k !== key) used += v.length;
    if (used > this.room) throw new Error('QuotaExceededError');
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  all(): Record<string, string> {
    return Object.fromEntries(this.map);
  }
}

const SITE = 'https://zixi.example/';
const ORIGIN = 'https://zixi.example';
const HOME = 'https://localhost';
const KEY_A = 'a'.repeat(32);
const KEY_B = 'b'.repeat(32);
const list = (...records: object[]): string => JSON.stringify(records);
const fresh = (): Imported => ({ keys: [], seen: {} });

/** The site as one web view session sees it: the page loaded with `url`, as the first page or a later one. */
function site(storage: Store, session: Store = new Store()) {
  return {
    storage,
    session,
    load: (url: string, referrer = `${HOME}/`) =>
      arrive({ kind: 'hosted', hash: new URL(url).hash, referrer, origin: ORIGIN, home: HOME, storage, session }),
  };
}

/** The package opens the site, and the two answer each other until the site shows the app. Returns the hops. */
async function open(local: Store, there: ReturnType<typeof site>, random = () => KEY_A): Promise<number> {
  let search = '';
  for (let hop = 1; hop < 50; hop++) {
    const going = await depart(local, askedOf(search), { remote: SITE, random });
    writeState(local, going.state);
    const arrival = await there.load(going.url);
    if (!arrival.go) return hop;
    search = new URL(arrival.go).search;
  }
  throw new Error('the package and the site never finished');
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('where a page runs', () => {
  const ua = 'Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36';
  it('a browser on the site is the web', () => {
    expect(kindOf({ userAgent: ua, origin: ORIGIN, native: false }, SITE)).toBe('web');
  });
  it('the site inside the app is hosted, whether or not the native bridge is reported there', () => {
    expect(kindOf({ userAgent: `${ua} ZiXiApp/0.8.0.31 android`, origin: ORIGIN, native: false }, SITE)).toBe('hosted');
    expect(kindOf({ userAgent: 'Mozilla/5.0 (iPhone) Mobile/15E148  ZiXiApp/0.8.0 ios', origin: ORIGIN, native: true }, SITE)).toBe('hosted');
  });
  it('the package is local, and stays so whatever its User-Agent says', () => {
    expect(kindOf({ userAgent: `${ua} ZiXiApp/0.8.0 android`, origin: 'https://localhost', native: true }, SITE)).toBe('local');
    expect(kindOf({ userAgent: ua, origin: 'capacitor://localhost', native: true }, SITE)).toBe('local');
  });
  it('a copy published on the web is the web, whatever the web view around it offers', () => {
    // somebody else's app shows a published copy in a web view that has a bridge: it is not our package
    expect(kindOf({ userAgent: ua, origin: 'https://someone.github.io', native: true }, SITE)).toBe('web');
    expect(kindOf({ userAgent: `${ua} ZiXiApp/0.8.0 android`, origin: 'https://copy.example', native: true }, SITE)).toBe('web');
    expect(kindOf({ userAgent: ua, origin: 'http://192.168.1.20:5173', native: true }, SITE)).toBe('web');
    expect(kindOf({ userAgent: ua, origin: 'https://localhost.evil.example', native: true }, SITE)).toBe('web');
    // the packages' own addresses, and a test's
    for (const origin of ['https://localhost', 'http://localhost', 'http://localhost:8791', 'capacitor://localhost']) {
      expect(kindOf({ userAgent: ua, origin, native: true }, SITE), origin).toBe('local');
      expect(kindOf({ userAgent: ua, origin, native: false }, SITE), origin).toBe('web');
    }
  });
  it('another site is the web even if it claims the mark', () => {
    expect(kindOf({ userAgent: `${ua} ZiXiApp/1 android`, origin: 'https://elsewhere.example', native: false }, SITE)).toBe('web');
  });
  it('reads the package version and platform', () => {
    expect(shellOf(`${ua} ZiXiApp/0.8.0.31 android`)).toEqual({ version: '0.8.0.31', platform: 'android' });
    expect(shellOf('Mozilla/5.0 (iPhone) Mobile/15E148  ZiXiApp/0.8.0 ios')).toEqual({ version: '0.8.0', platform: 'ios' });
    expect(shellOf(ua)).toBeNull();
  });
  it('knows each web view’s own address', () => {
    expect(appHome('android')).toBe('https://localhost');
    expect(appHome('ios')).toBe('capacitor://localhost');
  });
});

describe('what is handed over', () => {
  it('takes the app’s entries, lists record by record, and leaves the model keys behind', () => {
    const local = new Store({
      'ziwei.profiles.v1': list({ id: 'p1', name: 'A' }, { id: 'p2', name: 'B' }),
      'ziwei.lang.v1': 'zh',
      'ziwei.direct-providers.v1': list({ apiKey: 'sk-secret' }),
      'ziwei.channel.v1': '"direct"',
      'zixi-pwa.install-hint.v1': 'off',
      other: 'x',
    });
    const { items, digest } = collect(local);
    expect(items).toEqual([
      { k: 'ziwei.lang.v1', v: 'zh' },
      { k: 'ziwei.profiles.v1', v: JSON.stringify({ id: 'p1', name: 'A' }), e: 1 },
      { k: 'ziwei.profiles.v1', v: JSON.stringify({ id: 'p2', name: 'B' }), e: 1 },
    ]);
    expect(digest).toMatch(/^[0-9a-f]{16}$/);
    expect(JSON.stringify(items)).not.toContain('sk-secret');
  });
  it('marks the same data the same, and changed data differently', () => {
    const a = new Store({ 'ziwei.lang.v1': 'zh', 'ziwei.profiles.v1': list({ id: 'p1' }) });
    const b = new Store({ 'ziwei.profiles.v1': list({ id: 'p1' }), 'ziwei.lang.v1': 'zh' });
    const c = new Store({ 'ziwei.profiles.v1': list({ id: 'p1', name: 'x' }), 'ziwei.lang.v1': 'zh' });
    expect(collect(a).digest).toBe(collect(b).digest);
    expect(collect(a).digest).not.toBe(collect(c).digest);
    expect(collect(new Store({ other: '1' }))).toEqual({ digest: '', items: [] });
  });
  it('a list without ids, or an empty one, travels whole', () => {
    const local = new Store({ 'ziwei.tasks.v1': '[1,2]', 'ziwei.groups.v1': '[]' });
    expect(collect(local).items).toEqual([
      { k: 'ziwei.groups.v1', v: '[]' },
      { k: 'ziwei.tasks.v1', v: '[1,2]' },
    ]);
  });
  it('packs into pieces, and counts what is too large to travel', () => {
    const items: HandoffItem[] = [
      { k: 'ziwei.a', v: 'x'.repeat(300) },
      { k: 'ziwei.b', v: 'y'.repeat(300) },
      { k: 'ziwei.c', v: 'z'.repeat(2000) },
      { k: 'ziwei.d', v: 'w'.repeat(100) },
    ];
    const { pieces, left } = pack(items, 700, 1500);
    expect(left).toBe(1);
    expect(pieces.map((p) => p.map((x) => x.k))).toEqual([['ziwei.a', 'ziwei.b'], ['ziwei.d']]);
    // one entry larger than a piece still travels, alone
    expect(pack([{ k: 'ziwei.big', v: 'x'.repeat(900) }, { k: 'ziwei.s', v: 's' }], 700, 1500).pieces.map((p) => p.length)).toEqual([1, 1]);
    expect(MOST_BYTES * (4 / 3)).toBeLessThan(2_000_000);
  });
  it('measures an entry as it travels, so that the worst text still fits an address without packing', async () => {
    vi.stubGlobal('CompressionStream', undefined);
    // texts that double when written out: quotes, line breaks, backslashes (code, JSON, LaTeX)
    const worst = (n: number) => JSON.stringify({ id: 'c1', turns: [{ content: '"\n\\'.repeat(n) }] });
    for (const stored of [1_300_000, 1_000_000, 700_000, 640_000, 400_000]) {
      const item: HandoffItem = { k: 'ziwei.chats.v1', v: worst(Math.floor(stored / 6)), e: 1 };
      const { pieces, left } = pack([item]);
      if (!pieces.length) {
        expect(left).toBe(1);
        continue;
      }
      const text = await encodePiece({ v: 1, k: KEY_A, d: '0123456789abcdef', i: 0, n: 1, items: pieces[0]! });
      expect(`${SITE}#${HANDOFF}${text}`.length, String(stored)).toBeLessThan(2_000_000);
      expect((await decodePiece(text))?.items).toEqual([item]);
    }
    // the largest that travels does travel: plain prose of about 1.2 MB, Chinese too
    expect(pack([{ k: 'ziwei.chats.v1', v: JSON.stringify({ id: 'c1', text: 'a'.repeat(1_200_000) }), e: 1 }]).pieces).toHaveLength(1);
    expect(pack([{ k: 'ziwei.chats.v1', v: JSON.stringify({ id: 'c1', text: '命'.repeat(400_000) }), e: 1 }]).pieces).toHaveLength(1);
    // and the worst text of that size as stored does not: it stays with the copy inside the package
    expect(pack([{ k: 'ziwei.chats.v1', v: worst(Math.floor(1_300_000 / 6)), e: 1 }])).toEqual({ pieces: [], left: 1 });
  });
});

describe('a piece as text', () => {
  const piece: HandoffPiece = { v: 1, k: KEY_A, d: '0123456789abcdef', i: 0, n: 2, items: [{ k: 'ziwei.chats.v1', v: JSON.stringify({ id: 'c1', title: '命盘 ✨' }), e: 1 }, { k: 'ziwei.lang.v1', v: 'zh' }] };
  it('comes back as it went, packed', async () => {
    const text = await encodePiece(piece);
    expect(text[0]).toBe('z');
    expect(text).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(await decodePiece(text)).toEqual(piece);
  });
  it('comes back as it went where the web view cannot pack', async () => {
    vi.stubGlobal('CompressionStream', undefined);
    const text = await encodePiece(piece);
    expect(text[0]).toBe('j');
    expect(await decodePiece(text)).toEqual(piece);
  });
  it('refuses what is not a piece', async () => {
    const as = (p: unknown) => encodePiece(p as HandoffPiece);
    expect(await decodePiece('')).toBeNull();
    expect(await decodePiece('zAAAA')).toBeNull();
    expect(await decodePiece('x' + (await encodePiece(piece)).slice(1))).toBeNull();
    expect(await decodePiece(await as({ ...piece, v: 2 }))).toBeNull();
    expect(await decodePiece(await as({ ...piece, k: 'short' }))).toBeNull();
    expect(await decodePiece(await as({ ...piece, d: 'nothex' }))).toBeNull();
    expect(await decodePiece(await as({ ...piece, i: 2 }))).toBeNull();
    expect(await decodePiece(await as({ ...piece, n: 9999 }))).toBeNull();
    expect(await decodePiece(await as({ ...piece, items: [{ k: 'zixi.history-sync.v1', v: '{}' }] }))).toBeNull();
    expect(await decodePiece(await as({ ...piece, items: [{ k: 'ziwei.direct-providers.v1', v: '[]' }] }))).toBeNull();
    expect(await decodePiece(await as({ ...piece, items: [{ k: 'ziwei.lang.v1', v: 5 }] }))).toBeNull();
    // nothing carried means nothing carried
    expect(await decodePiece(await as({ ...piece, d: '' }))).toBeNull();
    expect(await decodePiece(await as({ v: 1, k: KEY_A, d: '', i: 0, n: 1, items: [] }))).toEqual({ v: 1, k: KEY_A, d: '', i: 0, n: 1, items: [] });
  });
});

describe('taking a piece on the site', () => {
  const record = (k: string, r: object): HandoffItem => ({ k, v: JSON.stringify(r), e: 1 });
  const read = (store: Store, k: string) => JSON.parse(store.getItem(k)!) as Record<string, unknown>[];
  it('adds what is not there and overwrites nothing of the site’s own', () => {
    const here = new Store({ 'ziwei.profiles.v1': list({ id: 'p1', name: 'mine' }), 'ziwei.lang.v1': 'en' });
    const imported = fresh();
    const taken = mergeItems(
      here,
      [record('ziwei.profiles.v1', { id: 'p1', name: 'theirs' }), record('ziwei.profiles.v1', { id: 'p2', name: 'new' }), { k: 'ziwei.lang.v1', v: 'zh' }, { k: 'ziwei.preset.v1', v: '"x"' }, record('ziwei.chats.v1', { id: 'c1' })],
      imported,
    );
    expect(taken).toBe(3);
    expect(read(here, 'ziwei.profiles.v1')).toEqual([{ id: 'p1', name: 'mine' }, { id: 'p2', name: 'new' }]);
    expect(here.getItem('ziwei.lang.v1')).toBe('en');
    expect(here.getItem('ziwei.preset.v1')).toBe('"x"');
    expect(read(here, 'ziwei.chats.v1')).toEqual([{ id: 'c1' }]);
    // what the site had as its own is noted as its own; what was taken, as it stood
    expect(imported.seen['ziwei.profiles.v1\np1']).toBe('own');
    expect(imported.seen['ziwei.lang.v1']).toBe('own');
    expect(imported.seen['ziwei.profiles.v1\np2']).toMatch(/^m[0-9a-f]{16}$/);
    expect(imported.seen['ziwei.preset.v1']).toMatch(/^m[0-9a-f]{16}$/);
    // offered again, nothing changes
    const before = here.all();
    expect(mergeItems(here, [record('ziwei.profiles.v1', { id: 'p1', name: 'theirs again' }), { k: 'ziwei.lang.v1', v: 'zh' }, { k: 'ziwei.preset.v1', v: '"x"' }], imported)).toBe(0);
    expect(here.all()).toEqual(before);
  });
  it('the site’s own conversation is never replaced, whichever is later', () => {
    const here = new Store({
      'ziwei.chats.v1': list({ id: 'c1', updatedAt: '2026-12-01T10:00:00.000Z', turns: 1 }, { id: 'c2', updatedAt: '2026-12-05T10:00:00.000Z', turns: 9 }, { id: 'c3', turns: 1 }),
    });
    const taken = mergeItems(
      here,
      [
        record('ziwei.chats.v1', { id: 'c1', updatedAt: '2026-12-03T10:00:00.000Z', turns: 4 }),
        record('ziwei.chats.v1', { id: 'c2', updatedAt: '2026-12-02T10:00:00.000Z', turns: 2 }),
        record('ziwei.chats.v1', { id: 'c3', updatedAt: '2026-12-02T10:00:00.000Z', turns: 2 }),
      ],
      fresh(),
    );
    expect(taken).toBe(0);
    expect(read(here, 'ziwei.chats.v1').map((c) => c.turns)).toEqual([1, 9, 1]);
  });
  it('what was written in the package’s copy after a hand-over is brought over the next time', () => {
    const here = new Store();
    const imported = fresh();
    const first = [
      record('ziwei.chats.v1', { id: 'c1', updatedAt: '2026-12-01T10:00:00.000Z', turns: 1 }),
      record('ziwei.tasks.v1', { id: 't1', title: 'Walk', lastDoneOn: null }),
      { k: 'ziwei.memory.v1', v: '{"items":[]}' },
      { k: 'ziwei.nourish.plans.v1', v: '{"2026-12-01":"a"}' },
      { k: 'ziwei.tarot.readings.v1', v: '[{"spread":"three","seed":1}]' },
    ];
    expect(mergeItems(here, first, imported)).toBe(5);
    // the person then works in the package's copy: continues the conversation, ticks the task, adds a memory, a plan, a spread
    const second = [
      record('ziwei.chats.v1', { id: 'c1', updatedAt: '2026-12-04T10:00:00.000Z', turns: 3 }),
      record('ziwei.chats.v1', { id: 'c2', updatedAt: '2026-12-04T11:00:00.000Z', turns: 2 }),
      record('ziwei.tasks.v1', { id: 't1', title: 'Walk', lastDoneOn: '2026-12-04' }),
      { k: 'ziwei.memory.v1', v: '{"items":[{"text":"likes tea"}]}' },
      { k: 'ziwei.nourish.plans.v1', v: '{"2026-12-01":"a","2026-12-04":"b"}' },
      { k: 'ziwei.tarot.readings.v1', v: '[{"spread":"three","seed":1},{"spread":"celtic","seed":2}]' },
    ];
    expect(mergeItems(here, second, imported)).toBe(6);
    expect(read(here, 'ziwei.chats.v1').map((c) => [c.id, c.turns])).toEqual([['c1', 3], ['c2', 2]]);
    expect(read(here, 'ziwei.tasks.v1')[0]!.lastDoneOn).toBe('2026-12-04');
    expect(here.getItem('ziwei.memory.v1')).toBe('{"items":[{"text":"likes tea"}]}');
    expect(here.getItem('ziwei.nourish.plans.v1')).toBe('{"2026-12-01":"a","2026-12-04":"b"}');
    expect(here.getItem('ziwei.tarot.readings.v1')).toContain('celtic');
    // and once more, after more work there
    const third = [record('ziwei.chats.v1', { id: 'c1', updatedAt: '2026-12-06T10:00:00.000Z', turns: 5 }), { k: 'ziwei.memory.v1', v: '{"items":[]}' }];
    expect(mergeItems(here, third, imported)).toBe(2);
    expect(read(here, 'ziwei.chats.v1')[0]!.turns).toBe(5);
    expect(here.getItem('ziwei.memory.v1')).toBe('{"items":[]}');
    // the same again changes nothing
    expect(mergeItems(here, third, imported)).toBe(0);
  });
  it('what was changed on the site since it was taken stays as the site has it', () => {
    const here = new Store();
    const imported = fresh();
    expect(
      mergeItems(
        here,
        [
          record('ziwei.chats.v1', { id: 'c1', updatedAt: '2026-12-01T10:00:00.000Z', turns: ['q1', 'a1'] }),
          record('ziwei.tasks.v1', { id: 't1', lastDoneOn: null }),
          { k: 'ziwei.memory.v1', v: '{"items":[]}' },
        ],
        imported,
      ),
    ).toBe(3);
    // online: the conversation is continued, the task ticked, a memory kept
    here.setItem('ziwei.chats.v1', list({ id: 'c1', updatedAt: '2026-12-02T10:00:00.000Z', turns: ['q1', 'a1', 'q2', 'a2'] }));
    here.setItem('ziwei.tasks.v1', list({ id: 't1', lastDoneOn: '2026-12-02' }));
    here.setItem('ziwei.memory.v1', '{"items":[{"text":"online"}]}');
    const before = here.all();
    // in the package's copy the same three were changed too, later still
    const taken = mergeItems(
      here,
      [
        record('ziwei.chats.v1', { id: 'c1', updatedAt: '2026-12-03T10:00:00.000Z', turns: ['q1', 'a1', 'q3', 'a3'] }),
        record('ziwei.tasks.v1', { id: 't1', lastDoneOn: '2026-12-03' }),
        { k: 'ziwei.memory.v1', v: '{"items":[{"text":"offline"}]}' },
      ],
      imported,
    );
    expect(taken).toBe(0);
    expect(here.all()).toEqual(before);
    expect(read(here, 'ziwei.chats.v1')[0]!.turns).toEqual(['q1', 'a1', 'q2', 'a2']);
  });
  it('an earlier state never takes the place of a later one', () => {
    const here = new Store();
    const imported = fresh();
    expect(mergeItems(here, [record('ziwei.chats.v1', { id: 'c1', updatedAt: '2026-12-05T10:00:00.000Z', turns: 5 })], imported)).toBe(1);
    // the package's copy was put back to an older backup
    expect(mergeItems(here, [record('ziwei.chats.v1', { id: 'c1', updatedAt: '2026-12-02T10:00:00.000Z', turns: 2 })], imported)).toBe(0);
    expect(read(here, 'ziwei.chats.v1')[0]!.turns).toBe(5);
  });
  it('what was deleted on the site stays deleted', () => {
    const here = new Store({ 'ziwei.preset.v1': '"site"' });
    const imported = fresh();
    const items = [record('ziwei.chats.v1', { id: 'c1' }), record('ziwei.chats.v1', { id: 'c2' }), { k: 'ziwei.memory.v1', v: '{"a":1}' }, { k: 'ziwei.preset.v1', v: '"package"' }];
    expect(mergeItems(here, items, imported)).toBe(3);
    // the person deletes a conversation, clears the memory and removes the site's own preset
    here.setItem('ziwei.chats.v1', list({ id: 'c2' }));
    here.removeItem('ziwei.memory.v1');
    here.removeItem('ziwei.preset.v1');
    // the package offers them again, changed, and something new
    const again = [record('ziwei.chats.v1', { id: 'c1', more: 1 }), record('ziwei.chats.v1', { id: 'c2' }), { k: 'ziwei.memory.v1', v: '{"a":2}' }, { k: 'ziwei.preset.v1', v: '"package 2"' }, record('ziwei.chats.v1', { id: 'c3' })];
    expect(mergeItems(here, again, imported)).toBe(1);
    expect(read(here, 'ziwei.chats.v1')).toEqual([{ id: 'c2' }, { id: 'c3' }]);
    expect(here.getItem('ziwei.memory.v1')).toBeNull();
    expect(here.getItem('ziwei.preset.v1')).toBeNull();
  });
  it('leaves alone what is not a list here, and skips what is not a record', () => {
    const here = new Store({ 'ziwei.tasks.v1': '{"not":"a list"}', 'ziwei.groups.v1': 'not json' });
    const taken = mergeItems(here, [record('ziwei.tasks.v1', { id: 't1' }), record('ziwei.groups.v1', { id: 'g1' }), { k: 'ziwei.chats.v1', v: 'broken', e: 1 }, { k: 'ziwei.chats.v1', v: '{"no":"id"}', e: 1 }], fresh());
    expect(taken).toBe(0);
    expect(here.all()).toEqual({ 'ziwei.tasks.v1': '{"not":"a list"}', 'ziwei.groups.v1': 'not json' });
  });
  it('never writes outside the app’s entries, nor the model keys', () => {
    const here = new Store();
    expect(mergeItems(here, [{ k: 'zixi.history-sync.v1', v: '{}' }, { k: 'ziwei.direct-providers.v1', v: '[]' }, { k: 'ziwei.channel.v1', v: '"x"' }], fresh())).toBe(0);
    expect(here.length).toBe(0);
  });
  it('says so when there is no room, and does not note what did not fit', () => {
    const here = new Store({}, 60);
    const imported = fresh();
    expect(mergeItems(here, [{ k: 'ziwei.lang.v1', v: 'zh' }, record('ziwei.chats.v1', { id: 'c1', text: 'x'.repeat(200) })], imported)).toBe(-1);
    expect(here.getItem('ziwei.lang.v1')).toBe('zh');
    expect(Object.keys(imported.seen)).toEqual(['ziwei.lang.v1']);
    // with room it is taken the next time: it was never noted as taken
    const roomy = new Store(here.all());
    expect(mergeItems(roomy, [{ k: 'ziwei.lang.v1', v: 'zh' }, record('ziwei.chats.v1', { id: 'c1', text: 'x'.repeat(200) })], imported)).toBe(1);
  });
  it('what an unreadable note of earlier takes says is nothing', () => {
    expect(readImported(new Store({ 'zixi.app.imported.v1': 'not json' }))).toEqual({ keys: [], seen: {} });
    expect(readImported(new Store({ 'zixi.app.imported.v1': '{"keys":["k",5],"seen":{"a":"m1","b":7},"ids":{"x":["1"]}}' }))).toEqual({ keys: ['k'], seen: { a: 'm1' } });
  });
});

describe('the package opens the site', () => {
  it('with nothing to hand over, it only shows its key', async () => {
    const local = new Store({ other: '1' });
    const going = await depart(local, {}, { remote: SITE, random: () => KEY_A });
    expect(going.pieces).toBe(0);
    expect(going.state).toEqual({ key: KEY_A });
    expect(going.url.startsWith(`${SITE}#${HANDOFF}`)).toBe(true);
    expect(await decodePiece(new URL(going.url).hash.slice(HANDOFF.length + 1))).toEqual({ v: 1, k: KEY_A, d: '', i: 0, n: 1, items: [] });
  });
  it('keeps the key it made', async () => {
    const local = new Store();
    writeState(local, (await depart(local, {}, { remote: SITE, random: () => KEY_A })).state);
    expect((await depart(local, {}, { remote: SITE, random: () => KEY_B })).state.key).toBe(KEY_A);
  });
  it('the site’s word counts only for the data as it is now', async () => {
    const local = new Store({ 'ziwei.lang.v1': 'zh' });
    const { digest } = collect(local);
    expect((await depart(local, { ack: 'f'.repeat(16) }, { remote: SITE, random: () => KEY_A })).pieces).toBe(1);
    const done = await depart(local, { ack: digest }, { remote: SITE, random: () => KEY_A });
    expect(done.pieces).toBe(0);
    expect(done.state).toEqual({ key: KEY_A, done: digest });
  });
  it('without any answer it offers the same data start after start, then once a day, and never counts it as taken', async () => {
    const local = new Store({ 'ziwei.lang.v1': 'zh' });
    let now = Date.UTC(2026, 11, 6);
    const go = async () => {
      const going = await depart(local, {}, { remote: SITE, random: () => KEY_A, now });
      writeState(local, going.state);
      return going;
    };
    for (let i = 0; i < TRIES; i++) expect((await go()).pieces).toBe(1);
    // a start later the same day carries nothing, and nothing is counted as taken
    now += 60_000;
    const quiet = await go();
    expect(quiet.pieces).toBe(0);
    expect(quiet.state.done).toBeUndefined();
    expect(readState(local).sent).toEqual({ d: collect(local).digest, tries: TRIES, at: now - 60_000 });
    // the next day it is offered again, once
    now += RETRY_MS;
    expect((await go()).pieces).toBe(1);
    expect((await go()).pieces).toBe(0);
    // a try that did not reach the site does not count: the next start offers it again
    notSent(local);
    expect((await go()).pieces).toBe(1);
    // a clock set back does not silence it for longer than a day
    now -= 10 * RETRY_MS;
    expect((await go()).pieces).toBe(1);
    // new data is offered at once
    local.setItem('ziwei.preset.v1', '"x"');
    expect((await go()).pieces).toBe(1);
    // and the site's word ends it
    const done = await depart(local, { ack: collect(local).digest }, { remote: SITE, now });
    expect(done.state).toEqual({ key: KEY_A, done: collect(local).digest });
  });
  it('reads what the site asked for', () => {
    expect(askedOf('?ack=0123456789abcdef')).toEqual({ ack: '0123456789abcdef' });
    expect(askedOf('?next=3&digest=0123456789abcdef')).toEqual({ next: 3, digest: '0123456789abcdef' });
    expect(askedOf('?next=-1&digest=x')).toEqual({ digest: 'x' });
    expect(askedOf('')).toEqual({});
  });
  it('a state that is not one reads as none', () => {
    expect(readState(new Store({ [HANDOFF_STATE]: 'broken' }))).toEqual({ key: '' });
    expect(readState(new Store({ [HANDOFF_STATE]: '{"key":"nope","done":5}' }))).toEqual({ key: '' });
  });
});

describe('the site is opened', () => {
  const dataPiece = async (k = KEY_A, extra: Partial<HandoffPiece> = {}) =>
    `${SITE}#${HANDOFF}${await encodePiece({ v: 1, k, d: '0123456789abcdef', i: 0, n: 1, items: [{ k: 'ziwei.lang.v1', v: 'zh' }], ...extra })}`;

  it('a browser takes nothing, and the address is tidied', async () => {
    const storage = new Store();
    const arrival = await arrive({ kind: 'web', hash: new URL(await dataPiece()).hash, referrer: '', origin: ORIGIN, home: HOME, storage, session: new Store() });
    expect(arrival).toEqual({ strip: true, taken: 0 });
    expect(storage.length).toBe(0);
  });
  it('the first page of a session introduces the package, takes the piece and answers', async () => {
    const there = site(new Store());
    const arrival = await there.load(await dataPiece());
    expect(arrival).toEqual({ go: `${HOME}/index.html?ack=0123456789abcdef`, strip: true, taken: 1 });
    expect(there.storage.getItem('ziwei.lang.v1')).toBe('zh');
    expect(readImported(there.storage).keys).toEqual([KEY_A]);
    expect(there.session.getItem(SESSION)).toBe('1');
  });
  it('a later page with an unknown key takes nothing', async () => {
    const there = site(new Store());
    await there.load(SITE);
    const arrival = await there.load(await dataPiece(KEY_B));
    expect(arrival).toEqual({ strip: true, taken: 0 });
    expect(there.storage.getItem('ziwei.lang.v1')).toBeNull();
    expect(readImported(there.storage).keys).toEqual([]);
  });
  it('a link on one of the site’s own pages introduces nothing, even as a first page', async () => {
    const there = site(new Store());
    const arrival = await there.load(await dataPiece(), `${ORIGIN}/somewhere`);
    expect(arrival).toEqual({ strip: true, taken: 0 });
    expect(there.storage.length).toBe(0);
  });
  it('a later page with the package’s key is taken: the person came back from the copy inside the package', async () => {
    const there = site(new Store());
    const local = new Store();
    await open(local, there);
    expect(readImported(there.storage).keys).toEqual([KEY_A]);
    // offline for a while; something was written in the package's copy; then back online in the same session
    local.setItem('ziwei.chats.v1', list({ id: 'c1', title: 'offline' }));
    expect(await open(local, there)).toBe(2);
    expect(JSON.parse(there.storage.getItem('ziwei.chats.v1')!)).toEqual([{ id: 'c1', title: 'offline' }]);
    expect(readState(local).done).toBe(collect(local).digest);
  });
  it('asks for the next piece until it has them all', async () => {
    const there = site(new Store());
    const first = await there.load(await dataPiece(KEY_A, { n: 3 }));
    expect(first.go).toBe(`${HOME}/index.html?next=1&digest=0123456789abcdef`);
    const second = await there.load(await dataPiece(KEY_A, { i: 1, n: 3, items: [{ k: 'ziwei.preset.v1', v: '"x"' }] }));
    expect(second.go).toBe(`${HOME}/index.html?next=2&digest=0123456789abcdef`);
    const third = await there.load(await dataPiece(KEY_A, { i: 2, n: 3, items: [] }));
    expect(third.go).toBe(`${HOME}/index.html?ack=0123456789abcdef`);
  });
  it('what is not a piece is only taken out of the address', async () => {
    const there = site(new Store());
    expect(await there.load(`${SITE}#${HANDOFF}zzzz`)).toEqual({ strip: true, taken: 0 });
    expect(await there.load(`${SITE}#elsewhere`)).toEqual({ strip: false, taken: 0 });
  });
  it('without room the package is not told that it was taken', async () => {
    const there = site(new Store({}, 150));
    const arrival = await there.load(await dataPiece(KEY_A, { items: [{ k: 'ziwei.memory.v1', v: 'x'.repeat(400) }] }));
    expect(arrival.go).toBeUndefined();
    expect(there.storage.getItem('ziwei.memory.v1')).toBeNull();
  });
  it('without room even for the key, nothing is taken', async () => {
    const there = site(new Store({}, 10));
    expect(await there.load(await dataPiece())).toEqual({ strip: true, taken: 0 });
    expect(there.storage.length).toBe(0);
  });
});

describe('from the package to the site and back', () => {
  it('moves an earlier version’s data once, in as many pieces as it needs', async () => {
    const chats = Array.from({ length: 40 }, (_, i) => ({ id: `c${i}`, updatedAt: '2026-11-01T00:00:00.000Z', text: `${i}:` + 'ab cd ef '.repeat(6000) }));
    const local = new Store({
      'ziwei.chats.v1': JSON.stringify(chats),
      'ziwei.profiles.v1': list({ id: 'p1', name: '甲' }),
      'ziwei.nourish.profile.v1': '{"kg":60}',
      'ziwei.direct-providers.v1': list({ apiKey: 'sk-secret' }),
    });
    const there = site(new Store({ 'ziwei.profiles.v1': list({ id: 'p0', name: 'site' }) }));
    const hops = await open(local, there);
    expect(hops).toBeGreaterThan(3);
    expect(JSON.parse(there.storage.getItem('ziwei.chats.v1')!)).toEqual(chats);
    expect(JSON.parse(there.storage.getItem('ziwei.profiles.v1')!)).toEqual([{ id: 'p0', name: 'site' }, { id: 'p1', name: '甲' }]);
    expect(there.storage.getItem('ziwei.nourish.profile.v1')).toBe('{"kg":60}');
    expect(there.storage.getItem('ziwei.direct-providers.v1')).toBeNull();
    // the package keeps everything it had
    expect(JSON.parse(local.getItem('ziwei.chats.v1')!)).toHaveLength(40);
    expect(local.getItem('ziwei.direct-providers.v1')).toContain('sk-secret');
    // the next start carries nothing
    const again = await depart(local, {}, { remote: SITE });
    expect(again.pieces).toBe(0);
    expect(await open(local, site(there.storage))).toBe(1);
  });
  it('every address stays under what a web view accepts', async () => {
    const local = new Store({ 'ziwei.chats.v1': JSON.stringify(Array.from({ length: 30 }, (_, i) => ({ id: `c${i}`, text: Array.from({ length: 9000 }, (_, j) => (i * 7919 + j * 104729).toString(36)).join(' ') }))) });
    vi.stubGlobal('CompressionStream', undefined);
    let search = '';
    for (let hop = 0; hop < 20; hop++) {
      const going = await depart(local, askedOf(search), { remote: SITE, random: () => KEY_A });
      expect(going.url.length).toBeLessThan(2_000_000);
      if (hop + 1 >= going.pieces) break;
      search = `?next=${hop + 1}&digest=${collect(local).digest}`;
    }
  });
  it('a web view that cannot be sent back still gets its first piece, and the package does not ask at every start', async () => {
    const local = new Store({ 'ziwei.lang.v1': 'zh' });
    const storage = new Store();
    const carried: number[] = [];
    for (let start = 0; start < TRIES + 2; start++) {
      // each app start is a new session; the site's answer never reaches the package
      const going = await depart(local, {}, { remote: SITE, random: () => KEY_A, now: 1_000_000 + start });
      writeState(local, going.state);
      carried.push(going.pieces);
      await site(storage).load(going.url);
    }
    expect(carried).toEqual([1, 1, 0, 0]);
    expect(storage.getItem('ziwei.lang.v1')).toBe('zh');
    expect(readState(local).done).toBeUndefined();
    expect(storage.getItem(IMPORTED)).toContain(KEY_A);
  });
  it('a site from before this exchange answers nothing; once it is updated the data arrives', async () => {
    const local = new Store({ 'ziwei.chats.v1': list({ id: 'c1' }) });
    let now = Date.UTC(2026, 11, 6);
    // the old site ignores what the address carries
    for (let start = 0; start < 3; start++) writeState(local, (await depart(local, {}, { remote: SITE, random: () => KEY_A, now: now + start })).state);
    expect(readState(local).done).toBeUndefined();
    // a day later the site is the new one
    now += RETRY_MS + 5;
    const there = site(new Store());
    let search = '';
    for (let hop = 0; hop < 5; hop++) {
      const going = await depart(local, askedOf(search), { remote: SITE, now });
      writeState(local, going.state);
      const arrival = await there.load(going.url);
      if (!arrival.go) break;
      search = new URL(arrival.go).search;
    }
    expect(JSON.parse(there.storage.getItem('ziwei.chats.v1')!)).toEqual([{ id: 'c1' }]);
    expect(readState(local).done).toBe(collect(local).digest);
  });
});
