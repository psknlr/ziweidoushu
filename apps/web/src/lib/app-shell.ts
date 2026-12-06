/**
 * The installed apps (Android, iOS) and the site.
 *
 * Signing in, the human check that guards it, the model service and the account's conversation history all belong
 * to the site's own address: the session is a cookie of that address, and neither the account service nor the
 * model relay answers a page from anywhere else. So the installed app opens the site itself, inside the app, and
 * everything there works exactly as it does in a browser. The package still carries the whole app: its first
 * lines (app-enter.ts) open the site, and it is what a person gets when the site cannot be reached. It then works
 * as the app always did, on this device only and without an account.
 *
 * What the copy inside the package holds (profiles, conversations, the nutrition profile and log, settings: from
 * earlier versions of the app, or written while the site could not be reached) is handed to the site when the
 * site is opened, so that nothing is left behind under the package's own address. The hand-over travels in the
 * address that is opened, after the # (which is never sent to a server), in pieces small enough for one address.
 *
 * The site takes a piece only inside the app (the app's web view names itself in its User-Agent), and only
 *   - as the first page of a session, which is always the one the package opened, or
 *   - with the key the package made for itself and showed on such a first page.
 * A link somebody was sent, or one in a model's answer, can do nothing with it.
 *
 * Taking never removes anything, and never touches what was written or changed on the site:
 *   - an entry the site does not have is added (a profile, a conversation or another record with an id by that
 *     id; anything else by its name), unless the site took it before and it was removed there since: what was
 *     deleted on the site stays deleted;
 *   - an entry the site took from the package before, and which still stands on the site exactly as it was
 *     taken, is brought up to date when the package's copy has changed since (a conversation continued in the
 *     package's copy, a plan or a setting changed there);
 *   - everything else stays as the site has it. An entry changed on both sides is kept as the site has it, and
 *     the package's version stays with the copy inside the package.
 *
 * This module touches no storage when it is loaded: it runs before anything else of the app does.
 */

/** what the app's web view adds to its User-Agent (capacitor.config.ts): `ZiXiApp/0.8.0.31 android` */
export const APP_MARK = 'ZiXiApp/';
/** the part of an address that carries a piece of the hand-over */
export const HANDOFF = 'zixi-handoff=';
/** on the package's address: its key, and what was handed over */
export const HANDOFF_STATE = 'zixi.app.handoff.v1';
/** on the site's address: the keys it was shown, and what it took */
export const IMPORTED = 'zixi.app.imported.v1';
/** the session's marks (sessionStorage): on the site, that a page of this session was loaded, and how much was
 *  taken; on the package's address, that the person is using the copy there */
export const SESSION = 'zixi.app.session';
export const MOVED = 'zixi.app.moved';
export const STAY = 'zixi.app.stay';

const OWN = 'ziwei.';
/**
 * Not handed over: the keys of the person's own model providers and which of them answers. The site answers
 * with its own service and has no use for them, and a key goes nowhere it is not needed. They stay with the
 * copy inside the package, where they still work.
 */
const KEPT_BACK = new Set(['ziwei.direct-providers.v1', 'ziwei.channel.v1']);
/** a piece of the hand-over is at most this many bytes, written out, before it is packed for the address */
export const PIECE_BYTES = 400_000;
/** one entry larger than a piece travels alone, up to this: unpacked it then makes an address of about 1.75
 *  million characters, and an address may have about two million. A larger one stays with the copy inside the
 *  package */
export const MOST_BYTES = 1_300_000;
/** how often the same data is sent start after start without any answer; after that, once in this long */
export const TRIES = 2;
export const RETRY_MS = 24 * 60 * 60 * 1000;

type Env = Record<string, string | undefined> | undefined;
const env = (): Env => (import.meta as unknown as { env?: Env }).env;

/**
 * The site the app opens, and (below) the package's own address. A build for a test names its own with
 * VITE_APP_REMOTE and VITE_APP_LOCAL; the test site's host must then also be listed in capacitor.config.ts
 * (server.allowNavigation), or the web view hands the site to the system browser.
 */
export const appRemote = (): string => env()?.VITE_APP_REMOTE || 'https://zixi.impf.ai/';

/** The package's own address in each app's web view: where the site sends the package its answers. */
export function appHome(platform: 'android' | 'ios'): string {
  return env()?.VITE_APP_LOCAL || (platform === 'ios' ? 'capacitor://localhost' : 'https://localhost');
}

export type AppKind = 'web' | 'hosted' | 'local';

interface Where {
  userAgent: string;
  origin: string;
  /** the native bridge is there (Capacitor.isNativePlatform()) */
  native: boolean;
}

/**
 * web: a browser. hosted: the site, opened inside the installed app. local: the copy inside the package.
 * (On iOS the native bridge is there on the site's pages too, so the address is asked first.)
 */
export function kindOf(where: Where, remote: string = appRemote()): AppKind {
  let site = '';
  try {
    site = new URL(remote).origin;
  } catch {
    /* no site: never hosted */
  }
  if (where.origin === site) return where.userAgent.includes(APP_MARK) ? 'hosted' : 'web';
  // a copy of the app published somewhere on the web is a web page whatever the web view around it offers: only
  // a page of a package (https://localhost, capacitor://localhost) is the copy inside one
  const published = /^https?:\/\/(?!localhost(?:[:/]|$))/i.test(where.origin);
  return where.native && !published ? 'local' : 'web';
}

/** The package's version and platform, as the app's web view states them. */
export function shellOf(userAgent: string): { version: string; platform: 'android' | 'ios' } | null {
  const m = /ZiXiApp\/(\S+) (android|ios)\b/.exec(userAgent);
  return m ? { version: m[1]!, platform: m[2] as 'android' | 'ios' } : null;
}

// ------------------------------------------------------------------ what is handed over

export interface KeyValueStorage {
  length: number;
  key(i: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** One entry of the device's data, or (e) one record of a list kept under a key, as its JSON. */
export interface HandoffItem {
  k: string;
  v: string;
  e?: 1;
}

export interface HandoffPiece {
  v: 1;
  /** the package's key */
  k: string;
  /** a mark of everything that is handed over (the same data gives the same mark); empty: nothing is carried */
  d: string;
  /** which piece this is, of how many */
  i: number;
  n: number;
  items: HandoffItem[];
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
type Record_ = Record<string, unknown> & { id: string };
const hasId = (v: unknown): v is Record_ => isObject(v) && typeof v.id === 'string' && v.id !== '';

/** The records of a list of things with ids (profiles, conversations, plans), or null when the text is not one. */
function records(text: string): Record_[] | null {
  if (!text.startsWith('[')) return null;
  try {
    const parsed = JSON.parse(text) as unknown;
    return Array.isArray(parsed) && parsed.length > 0 && parsed.every(hasId) ? parsed : null;
  } catch {
    return null;
  }
}

/** Two 32-bit FNV-1a sums over the text, as 16 hex digits: enough to tell one state of the data from another. */
function mark(parts: readonly string[]): string {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (const part of parts) {
    for (let i = 0; i < part.length; i++) {
      const c = part.charCodeAt(i);
      a = Math.imul(a ^ c, 0x01000193);
      b = Math.imul(b ^ (c + i), 0x811c9dc5);
    }
    a = Math.imul(a ^ 0xff, 0x01000193);
    b = Math.imul(b ^ 0xfe, 0x811c9dc5);
  }
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
}

/** Everything of the app's on this address that is handed over, and its mark. */
export function collect(storage: KeyValueStorage): { digest: string; items: HandoffItem[] } {
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k && k.startsWith(OWN) && !KEPT_BACK.has(k)) keys.push(k);
  }
  keys.sort();
  const items: HandoffItem[] = [];
  for (const k of keys) {
    const v = storage.getItem(k);
    if (v === null) continue;
    const list = records(v);
    if (list) for (const record of list) items.push({ k, v: JSON.stringify(record), e: 1 });
    else items.push({ k, v });
  }
  return { digest: items.length ? mark(items.map((x) => `${x.k}\n${x.e ? 'e' : ''}\n${x.v}`)) : '', items };
}

const bytes = (text: string): number => new TextEncoder().encode(text).length;

/**
 * The items in pieces of at most `piece` bytes. An item too large to travel at all is left out and counted. An
 * item is measured as it travels: written out inside the piece, where every quote, line break and backslash of
 * its text takes two characters. (Measured as it is stored, a long text full of them outgrew an address where the
 * web view cannot pack it smaller.)
 */
export function pack(items: readonly HandoffItem[], piece = PIECE_BYTES, most = MOST_BYTES): { pieces: HandoffItem[][]; left: number } {
  const pieces: HandoffItem[][] = [];
  let current: HandoffItem[] = [];
  let size = 0;
  let left = 0;
  for (const item of items) {
    const n = bytes(JSON.stringify(item)) + 1;
    if (n > most) {
      left += 1;
      continue;
    }
    if (current.length && size + n > piece) {
      pieces.push(current);
      current = [];
      size = 0;
    }
    current.push(item);
    size += n;
  }
  if (current.length) pieces.push(current);
  return { pieces, left };
}

const b64u = {
  enc(data: Uint8Array): string {
    let s = '';
    for (let i = 0; i < data.length; i += 0x8000) s += String.fromCharCode(...data.subarray(i, i + 0x8000));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },
  dec(text: string): Uint8Array {
    const s = text.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(s + '==='.slice((s.length + 3) % 4));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  },
};

interface Duplex {
  readable: ReadableStream<Uint8Array>;
  writable: WritableStream<Uint8Array>;
}
async function through(data: Uint8Array, stream: Duplex): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  void writer
    .write(data)
    .then(() => writer.close())
    .catch(() => undefined);
  return new Uint8Array(await new Response(stream.readable).arrayBuffer());
}
const canSqueeze = (): boolean => typeof CompressionStream === 'function' && typeof DecompressionStream === 'function' && typeof Response === 'function';

/** A piece as the text that travels: `z` and the piece gzipped where the web view can, `j` and the piece otherwise. */
export async function encodePiece(piece: HandoffPiece): Promise<string> {
  const raw = new TextEncoder().encode(JSON.stringify(piece));
  if (canSqueeze()) {
    try {
      return 'z' + b64u.enc(await through(raw, new CompressionStream('gzip') as unknown as Duplex));
    } catch {
      /* sent as it is */
    }
  }
  return 'j' + b64u.enc(raw);
}

const KEY = /^[0-9a-f]{32}$/;
const DIGEST = /^[0-9a-f]{16}$/;

/** The piece a text carries, or null when it is not one (anything a stranger could have written is refused here). */
export async function decodePiece(text: string): Promise<HandoffPiece | null> {
  try {
    const kind = text[0];
    if (kind !== 'z' && kind !== 'j') return null;
    let data = b64u.dec(text.slice(1));
    if (kind === 'z') {
      if (!canSqueeze()) return null;
      data = await through(data, new DecompressionStream('gzip') as unknown as Duplex);
    }
    const p = JSON.parse(new TextDecoder().decode(data)) as unknown;
    if (!isObject(p) || p.v !== 1 || typeof p.k !== 'string' || !KEY.test(p.k) || typeof p.d !== 'string') return null;
    const { i, n } = p;
    if (typeof i !== 'number' || typeof n !== 'number' || !Number.isInteger(i) || !Number.isInteger(n) || i < 0 || n < 1 || i >= n || n > 400) return null;
    if (!Array.isArray(p.items)) return null;
    const items: HandoffItem[] = [];
    for (const x of p.items) {
      if (!isObject(x) || typeof x.k !== 'string' || typeof x.v !== 'string' || !x.k.startsWith(OWN) || KEPT_BACK.has(x.k)) return null;
      items.push(x.e === 1 ? { k: x.k, v: x.v, e: 1 } : { k: x.k, v: x.v });
    }
    if (p.d === '' ? items.length > 0 || n !== 1 : !DIGEST.test(p.d)) return null;
    return { v: 1, k: p.k, d: p.d, i, n, items };
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ the site's side: taking a piece

/**
 * What the site was shown and took: the packages' keys, and for every entry a package offered how it stood when
 * it was taken (`seen`: by the entry's name, or `name\nid` for a record). An entry the site already had as its own
 * when it was offered is noted as OWN_HERE: it is never replaced, and never brought back once removed.
 */
export interface Imported {
  keys: string[];
  seen: Record<string, string>;
}

const OWN_HERE = 'own';

export function readImported(storage: Pick<KeyValueStorage, 'getItem'>): Imported {
  const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  try {
    const raw = JSON.parse(storage.getItem(IMPORTED) ?? '{}') as unknown;
    if (!isObject(raw)) return { keys: [], seen: {} };
    const seen: Record<string, string> = {};
    if (isObject(raw.seen)) for (const [k, v] of Object.entries(raw.seen)) if (typeof v === 'string') seen[k] = v;
    return { keys: strings(raw.keys), seen };
  } catch {
    return { keys: [], seen: {} };
  }
}

function writeImported(storage: Pick<KeyValueStorage, 'setItem'>, imported: Imported): boolean {
  try {
    storage.setItem(IMPORTED, JSON.stringify(imported));
    return true;
  } catch {
    return false;
  }
}

/** when a record was last changed, by its own word (a conversation says), or NaN */
function changed(record: Record<string, unknown>): number {
  const at = record.updatedAt;
  return typeof at === 'number' ? at : typeof at === 'string' ? Date.parse(at) : NaN;
}

/** How an entry stands: the time it says it was last changed, or else a mark of its text. */
const standOfText = (text: string): string => `m${mark([text])}`;
function standOf(record: Record_): string {
  const at = changed(record);
  return Number.isFinite(at) ? `t${at}` : standOfText(JSON.stringify(record));
}

/**
 * A piece's items taken into this address's storage (see the top of this file for the rules); `imported` is
 * brought up to date with what was taken. Returns how many entries were added or brought up to date; -1 when the
 * storage has no room (what fitted stays, and `imported` says so).
 */
export function mergeItems(storage: KeyValueStorage, items: readonly HandoffItem[], imported: Imported): number {
  let taken = 0;
  const lists = new Map<string, Record_[]>();
  try {
    for (const item of items) {
      if (!item.k.startsWith(OWN) || KEPT_BACK.has(item.k)) continue;
      if (item.e) {
        let record: unknown;
        try {
          record = JSON.parse(item.v);
        } catch {
          continue;
        }
        if (!hasId(record)) continue;
        const list = lists.get(item.k) ?? [];
        list.push(record);
        lists.set(item.k, list);
        continue;
      }
      const here = storage.getItem(item.k);
      const was = imported.seen[item.k];
      const stand = standOfText(item.v);
      if (here === null) {
        // taken before and removed here since: it stays removed
        if (was !== undefined) continue;
      } else {
        if (was === undefined) imported.seen[item.k] = OWN_HERE;
        // the site's own, or changed here since it was taken, or the package's copy is as it was: it stays
        if (was === undefined || was !== standOfText(here) || was === stand) continue;
      }
      storage.setItem(item.k, item.v);
      imported.seen[item.k] = stand;
      taken += 1;
    }
    for (const [k, incoming] of lists) {
      const now = storage.getItem(k);
      let held: unknown[] = [];
      if (now !== null) {
        try {
          const parsed = JSON.parse(now) as unknown;
          // what is kept under this key here is not a list: it is left as it is
          if (!Array.isArray(parsed)) continue;
          held = parsed;
        } catch {
          continue;
        }
      }
      const at = new Map<string, number>();
      held.forEach((x, index) => {
        if (hasId(x)) at.set(x.id, index);
      });
      const next = [...held];
      const noted: [string, string][] = [];
      let touched = 0;
      for (const record of incoming) {
        const name = `${k}\n${record.id}`;
        const was = imported.seen[name];
        const stand = standOf(record);
        const index = at.get(record.id);
        if (index === undefined) {
          // taken before and removed here since: it stays removed
          if (was !== undefined) continue;
          at.set(record.id, next.length);
          next.push(record);
        } else {
          const mine = next[index];
          if (was === undefined) noted.push([name, OWN_HERE]);
          // the site's own, or changed here since it was taken, or the package's copy is as it was: it stays
          if (!hasId(mine) || was === undefined || was !== standOf(mine) || was === stand) continue;
          // and an earlier state never takes the place of a later one
          if (was.startsWith('t') && stand.startsWith('t') && !(changed(record) > changed(mine))) continue;
          next[index] = record;
        }
        noted.push([name, stand]);
        touched += 1;
      }
      if (touched) storage.setItem(k, JSON.stringify(next));
      for (const [name, stand] of noted) imported.seen[name] = stand;
      taken += touched;
    }
  } catch {
    return -1;
  }
  return taken;
}

// ------------------------------------------------------------------ the package's side

export interface HandoffState {
  /** the package's key: made once, shown to the site on the first page of every session */
  key: string;
  /** the mark of what the site has said it took */
  done?: string;
  /** what was last sent, how many times without hearing back, and when last */
  sent?: { d: string; tries: number; at: number };
}

export function readState(storage: Pick<KeyValueStorage, 'getItem'>): HandoffState {
  try {
    const raw = JSON.parse(storage.getItem(HANDOFF_STATE) ?? '{}') as unknown;
    if (!isObject(raw)) return { key: '' };
    const sent =
      isObject(raw.sent) && typeof raw.sent.d === 'string' && typeof raw.sent.tries === 'number'
        ? { d: raw.sent.d, tries: raw.sent.tries, at: typeof raw.sent.at === 'number' ? raw.sent.at : 0 }
        : undefined;
    return { key: typeof raw.key === 'string' && KEY.test(raw.key) ? raw.key : '', ...(typeof raw.done === 'string' ? { done: raw.done } : {}), ...(sent ? { sent } : {}) };
  } catch {
    return { key: '' };
  }
}

export function writeState(storage: Pick<KeyValueStorage, 'setItem'>, state: HandoffState): void {
  try {
    storage.setItem(HANDOFF_STATE, JSON.stringify(state));
  } catch {
    /* no room: a new key is made, and the data is sent again, another time */
  }
}

export const randomKey = (): string => {
  const data = new Uint8Array(16);
  crypto.getRandomValues(data);
  return [...data].map((b) => b.toString(16).padStart(2, '0')).join('');
};

/** What the site asked for in the address it sent the package back with. */
export interface Asked {
  /** the mark of what it has taken all of */
  ack?: string;
  /** the piece it wants next, of the data with this mark */
  next?: number;
  digest?: string;
}

export function askedOf(search: string): Asked {
  const q = new URLSearchParams(search);
  const next = q.get('next');
  return {
    ...(q.get('ack') ? { ack: q.get('ack')! } : {}),
    ...(next !== null && /^\d{1,3}$/.test(next) ? { next: Number(next) } : {}),
    ...(q.get('digest') ? { digest: q.get('digest')! } : {}),
  };
}

export interface Departure {
  /** the address to open */
  url: string;
  /** what to note before leaving */
  state: HandoffState;
  /** entries too large to travel: they stay with the copy inside the package */
  left: number;
  /** how many pieces the data makes (0: nothing is carried) */
  pieces: number;
}

/** Where the package goes when it opens the site: the site's address, with the package's key and the next piece. */
export async function depart(
  storage: KeyValueStorage,
  asked: Asked = {},
  opts: { remote?: string; random?: () => string; now?: number } = {},
): Promise<Departure> {
  const remote = opts.remote ?? appRemote();
  const now = opts.now ?? Date.now();
  const read = readState(storage);
  const key = read.key || (opts.random ?? randomKey)();
  const { digest, items } = collect(storage);
  const packed = items.length ? pack(items) : { pieces: [], left: 0 };
  const total = packed.pieces.length;
  const hello = async (done: string | undefined, sent?: HandoffState['sent']): Promise<Departure> => ({
    url: `${remote}#${HANDOFF}${await encodePiece({ v: 1, k: key, d: '', i: 0, n: 1, items: [] })}`,
    state: { key, ...(done ? { done } : {}), ...(sent ? { sent } : {}) },
    left: packed.left,
    pieces: 0,
  });
  // the site's word that it has all of it counts only for the data as it is now
  const done = asked.ack && asked.ack === digest ? digest : read.done;
  if (!digest || done === digest) return hello(done);
  // nothing of it can travel: there is nothing to wait for
  if (!total) return hello(digest);
  const continuing = asked.next !== undefined && asked.digest === digest && asked.next > 0 && asked.next < total;
  // sent before, start after start, and no word came back (a site from before this exchange, or a web view that
  // cannot be sent back to the package): it is never counted as taken, and is offered again once a day
  const before = read.sent?.d === digest ? read.sent : undefined;
  if (!continuing && before && before.tries >= TRIES && now >= before.at && now - before.at < RETRY_MS) return hello(done, before);
  const i = continuing ? asked.next! : 0;
  const sent = continuing ? (before ?? { d: digest, tries: 1, at: now }) : { d: digest, tries: (before?.tries ?? 0) + 1, at: now };
  return {
    url: `${remote}#${HANDOFF}${await encodePiece({ v: 1, k: key, d: digest, i, n: total, items: packed.pieces[i]! })}`,
    state: { key, ...(done ? { done } : {}), sent },
    left: packed.left,
    pieces: total,
  };
}

/** The site was not reached: that try does not count, and the next start offers the data again. */
export function notSent(storage: KeyValueStorage): void {
  const state = readState(storage);
  if (state.sent && state.sent.tries > 0) writeState(storage, { ...state, sent: { ...state.sent, tries: state.sent.tries - 1, at: 0 } });
}

// ------------------------------------------------------------------ the site's side: a page is loaded

export interface Arrival {
  /** where the page goes next, to answer the package (none: the app is shown) */
  go?: string;
  /** the address carried a piece, or something that looked like one: it is taken out of the address */
  strip: boolean;
  /** entries that were added to this address's storage or brought up to date */
  taken: number;
}

export interface SiteDeps {
  kind: AppKind;
  /** the address's part after the #, and the page that led here */
  hash: string;
  referrer: string;
  origin: string;
  /** the package's address in this web view */
  home: string;
  storage: KeyValueStorage;
  session: Pick<KeyValueStorage, 'getItem' | 'setItem'>;
}

/**
 * The first lines of the site, before anything of the app runs: a piece of the hand-over in the address is
 * taken (the top of this file says when), and the page then goes back to the package for the next piece, or to
 * say that all of it is here.
 */
export async function arrive(deps: SiteDeps): Promise<Arrival> {
  const carried = deps.hash.startsWith(`#${HANDOFF}`);
  const stay: Arrival = { strip: carried, taken: 0 };
  if (deps.kind !== 'hosted') return stay;
  const first = deps.session.getItem(SESSION) === null;
  try {
    deps.session.setItem(SESSION, '1');
  } catch {
    /* no session storage: every page counts as a first one, and the rule about the site's own links decides */
  }
  if (!carried) return stay;
  const piece = await decodePiece(deps.hash.slice(HANDOFF.length + 1));
  if (!piece) return stay;

  const imported = readImported(deps.storage);
  if (!imported.keys.includes(piece.k)) {
    // only the first page of a session introduces a package, and never a link on one of the site's own pages
    let fromSite = false;
    try {
      fromSite = deps.referrer !== '' && new URL(deps.referrer).origin === deps.origin;
    } catch {
      /* not an address: not the site */
    }
    if (!first || fromSite) return stay;
    imported.keys = [...imported.keys, piece.k].slice(-4);
    // without room to remember the key, later pieces would be refused: nothing is taken, and nothing is asked
    if (!writeImported(deps.storage, imported)) return stay;
  }
  if (!piece.d) return stay;

  const taken = mergeItems(deps.storage, piece.items, imported);
  writeImported(deps.storage, imported);
  // no room here for all of it: what fitted is here and the rest stays where it was. The package is not told
  // that it was taken, and offers it again another time
  if (taken < 0) return stay;
  const answer = piece.i < piece.n - 1 ? `next=${piece.i + 1}&digest=${piece.d}` : `ack=${piece.d}`;
  return { go: `${deps.home}/index.html?${answer}`, strip: true, taken };
}
