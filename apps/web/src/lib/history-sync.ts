/**
 * Conversation history kept in the person's account and synchronised with this device.
 *
 * On zixi.impf.ai a signed-in person's conversations can be kept in their account's own store on the site
 * (cloud/zixi/src/history.ts) as well as in this browser. This browser keeps its own copy and works from it, so the
 * chat is the same offline; what changes here is sent, and what changed on the person's other devices is fetched.
 *
 * The rules of an exchange:
 *  - of each conversation the newest copy wins, by when it was last changed;
 *  - a conversation deleted on one device is deleted on the others; clearing a list deletes that whole list in the
 *    account, the conversations this device no longer holds included;
 *  - a conversation that is still being written is left alone until it is finished;
 *  - a device holds a limited number of conversations (the store's cap, and the browser's room): the account may
 *    hold more, and the device shows the newest. A conversation the device dropped for lack of room is not
 *    deleted anywhere.
 *
 * What is never done without the person:
 *  - nothing is sent before the person has chosen. They are asked when they ask their first question (and may
 *    answer earlier, from the conversation list or the settings): keep the history in the account, or opt out
 *    and keep it on this device only. The choice can be changed in the settings at any time;
 *  - a device whose history belongs with one account (the one that made the choice on it, keep or opt out) is
 *    not mixed into another's: signed in as someone else, nothing is exchanged and "keep" is not offered, until
 *    that person asks for their own history here instead (the device's conversations then leave the device).
 *
 * Only conversations are exchanged. The nutrition profile, food log, memory, charts and settings stay on the device.
 * This module is the logic alone: it is given the store, somewhere to keep its notes, and `fetch`; timers and the
 * page's events are in history-sync-instance.ts.
 */
import { settleStale, type ChatStore, type ChatTurn, type Conversation, type ConversationMember, type KeyValueStorage, type StoreEvent } from './chat-store.js';

/** Not under `ziwei.`: these notes are this device's, and never part of a backup file. */
export const SYNC_KEY = 'zixi.history-sync.v1';

export type SyncChoice = 'on' | 'off';

/** What this device remembers between visits. */
interface Kept {
  /** the person's choice on this device; absent until there is one */
  choice?: SyncChoice;
  /** the account this device's history belongs with */
  linked?: string;
  /** the person asked for this device's conversations to be added to the account: until one exchange has done it */
  merge?: boolean;
  /** conversations deleted here that the account has yet to hear of: id → when */
  deleted: Record<string, number>;
  /** lists cleared here that the account has yet to hear of (scope null: everything) */
  sweeps: { scope: string | null; at: number }[];
  /** conversations too large for the account: id → their time when they were refused */
  big: Record<string, number>;
  /** nothing last changed at or before this is fetched: the device had no room for it */
  floor?: number;
}

export interface SyncUsage {
  bytes: number;
  items: number;
  most_bytes: number;
  most_items: number;
}

export type SyncProblem = 'offline' | 'sign_in' | 'unavailable' | 'rate_limited' | 'full';

export interface SyncStatus {
  /** this copy of ZiXi has accounts with a history store, and somebody is signed in */
  available: boolean;
  choice: SyncChoice | null;
  /** signed in, and the person has not yet said whether their history goes to the account */
  needsChoice: boolean;
  /** this device's history belongs with another account */
  otherAccount: boolean;
  /** exchanging right now */
  syncing: boolean;
  /** why the last exchange did not finish; null when it did (or none was tried) */
  problem: SyncProblem | null;
  /** when the last exchange finished */
  lastAt: number | null;
  /** what the account holds */
  usage: SyncUsage | null;
  /** conversations kept on this device only: too large for the account, or refused by it */
  heldBack: number;
  /** goes up each time an exchange changed the conversations on this device */
  rev: number;
}

interface Remote {
  scope: string;
  updated: number;
  deleted: boolean;
}

export interface HistorySyncDeps {
  store: ChatStore;
  /** where the device's notes are kept (localStorage) */
  storage: KeyValueStorage;
  fetch: typeof fetch;
  now?: () => number;
  /** a conversation that is being written right now */
  busy?: (id: string) => boolean;
  /** the session is no longer this person's (signed out, or someone else's): the account state should be looked at again */
  onSession?: () => void;
  /**
   * How the exchange waits when it has made many requests in a short time (the site allows an address only so
   * many: see MOST_REQUESTS). Without it the exchange never waits.
   */
  wait?: (ms: number) => Promise<void>;
  /**
   * The account's copy of a conversation has just replaced the device's (`gone` false), or the conversation was
   * removed here because of the account (`gone` true). Whatever holds a copy of its own shows the stored one now.
   */
  onApplied?: (id: string, gone: boolean) => void;
}

/**
 * At most this many requests in any PER_MS. The site allows an address 600 a minute to /api/me (cloud/zixi:
 * wrangler.toml) and the zone 240 to /api/ in any ten seconds; a first exchange of a long history would pass both,
 * and the person's other tabs and devices behind the same address count too.
 */
const MOST_REQUESTS = 60;
/** The longest name of a list (a conversation's `chartHash`) the account keeps as one (cloud/zixi/src/history.ts). */
const MOST_SCOPE = 600;
const PER_MS = 10_000;

class Stop extends Error {
  constructor(readonly problem: SyncProblem | 'user' | 'off') {
    super(problem);
  }
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const TURN_TEXT = ['label', 'context', 'skill', 'mode', 'system', 'reasoning', 'notice'] as const;
const TURN_FLAGS = ['error', 'pending', 'interrupted', 'stopped'] as const;

/** When a conversation was last changed, in milliseconds. */
export function stamp(conv: Pick<Conversation, 'updatedAt' | 'createdAt'>): number {
  const at = Date.parse(conv.updatedAt);
  if (!Number.isNaN(at) && at > 0) return at;
  const made = Date.parse(conv.createdAt);
  return !Number.isNaN(made) && made > 0 ? made : 1;
}

/**
 * A conversation as it came from the account, kept only if it is one: the fields this app knows, of the types it
 * expects. Its time is the account's (`updated`), so that both sides agree on which copy is which.
 */
export function cleanConversation(raw: unknown, id: string, updated: number): Conversation | null {
  if (!isObject(raw) || raw.id !== id || !Array.isArray(raw.turns) || raw.turns.length > 5000) return null;
  if (typeof raw.chartHash !== 'string' || typeof raw.createdAt !== 'string' || Number.isNaN(Date.parse(raw.createdAt))) return null;
  const turns: ChatTurn[] = [];
  for (const t of raw.turns) {
    if (!isObject(t) || (t.role !== 'user' && t.role !== 'assistant') || typeof t.content !== 'string' || typeof t.at !== 'string') return null;
    const turn: ChatTurn = { role: t.role, content: t.content, at: t.at };
    for (const key of TURN_TEXT) if (typeof t[key] === 'string') turn[key] = t[key] as string;
    for (const key of TURN_FLAGS) if (t[key] === true) turn[key] = true;
    turns.push(turn);
  }
  const members: ConversationMember[] = [];
  if (Array.isArray(raw.members)) {
    for (const m of raw.members) {
      if (isObject(m) && typeof m.id === 'string' && typeof m.name === 'string' && typeof m.chartHash === 'string') members.push({ id: m.id, name: m.name, chartHash: m.chartHash });
    }
  }
  return settleStale({
    id,
    chartHash: raw.chartHash,
    chartLabel: typeof raw.chartLabel === 'string' ? raw.chartLabel : '',
    title: typeof raw.title === 'string' ? raw.title : '',
    createdAt: raw.createdAt,
    updatedAt: new Date(updated).toISOString(),
    turns,
    ...(members.length ? { members } : {}),
  });
}

const BATCH = 4;

export class HistorySync {
  private kept: Kept;
  private user: string | null = null;
  private service = false;
  /** the site answered that it keeps no history (an older deployment, or one without the store) */
  private unsupported = false;
  /** what the account holds, as far as this visit has read (complete once `cursor` is set) */
  private remote = new Map<string, Remote>();
  private cursor: number | null = null;
  private running: Promise<void> | null = null;
  private again = false;
  private paused = false;
  private applying = false;
  private refused = new Set<string>();
  /** when the last requests were made (pace) */
  private recent: number[] = [];
  private status: SyncStatus;
  private readonly listeners = new Set<() => void>();
  private syncing = false;
  private problem: SyncProblem | null = null;
  private lastAt: number | null = null;
  private usage: SyncUsage | null = null;
  private rev = 0;

  constructor(private readonly deps: HistorySyncDeps) {
    this.kept = this.read();
    this.status = this.compute();
    deps.store.subscribe((event) => this.onStore(event));
  }

  // ------------------------------------------------------------------ what the page sees

  getStatus = (): SyncStatus => this.status;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  /** Who is signed in (null: nobody), and whether this copy of ZiXi is served with accounts at all. */
  setAccount(user: string | null, service: boolean): void {
    if (user === this.user && service === this.service) return;
    if (user !== this.user) {
      // what was read of one person's account says nothing of another's
      this.remote = new Map();
      this.cursor = null;
      this.usage = null;
      this.problem = null;
      this.lastAt = null;
      this.refused = new Set();
    }
    this.user = user;
    this.service = service;
    this.emit();
  }

  /**
   * The person's choice on this device. Turning it on with conversations already here adds them to the account
   * (and puts back any the account had deleted: the person is asking for these to be kept).
   */
  choose(choice: SyncChoice): void {
    // the conversations on this device belong with the account that made the first choice here: another
    // person's "on" must not send them to that person's account (adopt() is the way to change whose device it is)
    if (!this.user || (this.kept.linked !== undefined && this.kept.linked !== this.user)) return;
    if (choice === 'on') {
      const fresh = this.kept.choice !== 'on';
      this.kept = { ...this.kept, choice: 'on', linked: this.user, ...(fresh ? { merge: true, deleted: {}, sweeps: [] } : {}) };
      delete this.kept.floor;
    } else {
      // off: nothing more is sent or fetched, and deletions made from now on are this device's alone
      this.kept = { ...this.kept, choice: 'off', linked: this.user, deleted: {}, sweeps: [] };
      delete this.kept.merge;
    }
    this.write();
    this.emit();
  }

  /**
   * This device's history belongs with another account, and the person wants this account's here instead: the
   * conversations on the device are removed from the device (nothing is deleted in anybody's account) and this
   * account's are fetched.
   */
  adopt(): void {
    if (!this.user) return;
    const held = this.deps.store.list().map((c) => c.id);
    this.silently(() => this.deps.store.clear());
    for (const id of held) this.deps.onApplied?.(id, true);
    this.kept = { choice: 'on', linked: this.user, deleted: {}, sweeps: [], big: {} };
    this.remote = new Map();
    this.cursor = null;
    this.rev += 1;
    this.write();
    this.emit();
  }

  /** May an exchange run now? */
  ready(): boolean {
    return !!this.user && this.service && !this.unsupported && !this.paused && this.kept.choice === 'on' && this.kept.linked === this.user;
  }

  /** One exchange with the account. Never throws: what went wrong is in the status. */
  sync(): Promise<void> {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    if (!this.ready()) return Promise.resolve();
    this.running = this.loop().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  /**
   * "Delete my history from my account": everything the account holds is deleted (the person's other devices
   * remove their copies when they next exchange), this device keeps its copy and stops exchanging.
   * True when the account confirmed it.
   */
  async deleteFromAccount(): Promise<boolean> {
    const user = this.user;
    if (!user || !this.service) return false;
    // no exchange while this runs: one would take the deletions for the person's wish on this device too
    this.paused = true;
    try {
      if (this.running) await this.running;
      // later than anything the account holds, whatever this device's clock says
      await this.call(user, 'DELETE', `/api/me/conversations?updated=${Math.max(this.now(), await this.latestKept(user) + 1)}`);
    } catch {
      return false;
    } finally {
      this.paused = false;
    }
    this.choose('off');
    this.remote = new Map();
    this.cursor = null;
    this.usage = this.usage ? { ...this.usage, bytes: 0, items: 0 } : null;
    this.emit();
    return true;
  }

  /** The time of the newest conversation the account holds (a listing, when this visit has not read one yet). */
  private async latestKept(user: string): Promise<number> {
    if (this.cursor === null) await this.readChanges(user);
    return Math.max(0, ...[...this.remote.values()].filter((r) => !r.deleted).map((r) => r.updated));
  }

  // ------------------------------------------------------------------ the store's events

  private onStore(event: StoreEvent): void {
    if (this.applying || !('removed' in event)) return;
    // a deletion is the account's business only while this device exchanges with one
    if (this.kept.choice !== 'on' || !this.kept.linked) return;
    // later than the last change of what was deleted, whatever this device's clock says: the deletion is the newest word
    const at = Math.max(this.now(), event.latest + 1);
    // a list whose name is longer than the account keeps (MOST_SCOPE) is cleared one conversation at a time
    if (event.cleared !== undefined && (event.cleared === null || event.cleared.length <= MOST_SCOPE)) {
      this.kept = { ...this.kept, sweeps: [...this.kept.sweeps.filter((s) => s.scope !== event.cleared), { scope: event.cleared, at }] };
    } else {
      const deleted = { ...this.kept.deleted };
      for (const id of event.removed) deleted[id] = at;
      this.kept = { ...this.kept, deleted };
    }
    // room was made: older conversations may be fetched again
    delete this.kept.floor;
    this.write();
  }

  // ------------------------------------------------------------------ an exchange

  private async loop(): Promise<void> {
    // again: something changed while the exchange ran (at most a few rounds: the next visit catches the rest)
    for (let round = 0; round < 3; round++) {
      this.again = false;
      await this.once();
      if (!this.again || !this.ready() || this.problem) break;
    }
  }

  private async once(): Promise<void> {
    const user = this.user;
    if (!user) return;
    this.syncing = true;
    this.emit();
    let changed = false;
    let full = false;
    try {
      // 1. what was deleted here, first: so that the listing below already tells of it
      await this.sendDeletions(user);
      // 2. what changed in the account since the last look (everything, on the first look of a visit)
      await this.readChanges(user);
      // 3. take what is newer in the account
      changed = (await this.takeNewer(user)) || changed;
      // 4. send what is newer here
      full = await this.sendNewer(user);
      if (this.kept.merge) {
        const { merge: _merge, ...rest } = this.kept;
        this.kept = rest;
        this.write();
      }
      this.problem = full ? 'full' : null;
      this.lastAt = this.now();
    } catch (error) {
      if (error instanceof Stop) {
        if (error.problem === 'user' || error.problem === 'sign_in') {
          // the session is not this person's any more: nothing is exchanged until the page knows who is here
          this.problem = 'sign_in';
          this.deps.onSession?.();
        } else if (error.problem === 'off') {
          this.unsupported = true;
          this.problem = null;
        } else {
          this.problem = error.problem;
        }
      } else {
        this.problem = 'unavailable';
      }
    } finally {
      this.syncing = false;
      if (changed) this.rev += 1;
      this.emit();
    }
  }

  private async sendDeletions(user: string): Promise<void> {
    for (const sweep of [...this.kept.sweeps]) {
      const scope = sweep.scope === null ? '' : `&scope=${encodeURIComponent(sweep.scope)}`;
      // an answer that the account will not take it as it is (400) ends it too: asking again would change nothing
      await this.call(user, 'DELETE', `/api/me/conversations?updated=${sweep.at}${scope}`, undefined, true);
      this.kept = { ...this.kept, sweeps: this.kept.sweeps.filter((s) => s !== sweep) };
      this.write();
    }
    for (const [id, at] of Object.entries(this.kept.deleted)) {
      const known = this.remote.get(id);
      // nothing to tell when the account never had it (as far as a complete listing says), or already has it so
      if (this.cursor !== null ? known && known.updated < at : true) {
        const { status, data } = await this.call(user, 'DELETE', `/api/me/conversation?id=${encodeURIComponent(id)}&updated=${at}`, undefined, true);
        const answer = data as { stored?: boolean; updated?: number; deleted?: boolean };
        // refused as it is (an id the account does not take): it never held such a conversation
        if (status === 200 && known) this.remote.set(id, { scope: known.scope, updated: Number(answer.updated ?? at), deleted: answer.deleted !== false });
      }
      const { [id]: _done, ...rest } = this.kept.deleted;
      this.kept = { ...this.kept, deleted: rest };
      this.write();
    }
  }

  private async readChanges(user: string): Promise<void> {
    let since = this.cursor ?? 0;
    for (let page = 0; page < 50; page++) {
      const { data } = await this.call(user, 'GET', `/api/me/sync?since=${since}`);
      const listing = data as { items?: unknown; cursor?: unknown; more?: unknown };
      for (const item of Array.isArray(listing.items) ? listing.items : []) {
        if (!isObject(item) || typeof item.id !== 'string') continue;
        const updated = Number(item.updated);
        if (!Number.isSafeInteger(updated) || updated <= 0) continue;
        this.remote.set(item.id, { scope: typeof item.scope === 'string' ? item.scope : '', updated, deleted: item.deleted === true });
      }
      const next = Number(listing.cursor);
      const advanced = Number.isSafeInteger(next) && next > since;
      if (advanced) since = next;
      if (listing.more !== true || !advanced) break;
    }
    this.cursor = since;
  }

  /** Is this conversation being written here right now? Then nobody else's copy touches it. */
  private writing(conv: Conversation): boolean {
    return this.deps.busy?.(conv.id) === true;
  }

  private async takeNewer(user: string): Promise<boolean> {
    const store = this.deps.store;
    const local = new Map(store.list().map((c) => [c.id, c]));
    let changed = false;
    const wanted: { id: string; updated: number }[] = [];
    for (const [id, theirs] of this.remote) {
      const mine = local.get(id);
      const mineAt = mine ? stamp(mine) : 0;
      if (theirs.deleted) {
        // deleted elsewhere after this copy was last changed: it goes here too. Not while the person is adding
        // this device's conversations to the account: those are put back instead (sendNewer)
        if (mine && mineAt <= theirs.updated && !this.kept.merge && !this.writing(mine)) {
          this.silently(() => store.remove(id));
          this.deps.onApplied?.(id, true);
          local.delete(id);
          changed = true;
        }
        continue;
      }
      if (mine && (mineAt >= theirs.updated || this.writing(mine))) continue;
      // deleted here and not yet told (a deletion made while this exchange was running)
      if (this.kept.deleted[id] !== undefined && this.kept.deleted[id]! >= theirs.updated) continue;
      if (this.kept.sweeps.some((s) => (s.scope === null || s.scope === theirs.scope) && s.at > theirs.updated)) continue;
      wanted.push({ id, updated: theirs.updated });
    }
    // the newest first: a device shows the newest it has room for
    wanted.sort((a, b) => b.updated - a.updated);
    const cap = store.maxConversations;
    let oldest = Math.min(...[...local.values()].map(stamp), Infinity);
    let count = local.size;
    let stop = false;
    for (let i = 0; i < wanted.length && !stop; i += BATCH) {
      const batch = wanted.slice(i, i + BATCH).filter(({ id, updated }) => {
        if (local.has(id)) return true; // a newer copy of one this device holds
        if (this.kept.floor !== undefined && updated <= this.kept.floor) return false;
        return count < cap || updated > oldest; // older than everything a full device holds: it would be dropped at once
      });
      const fetched = await Promise.all(batch.map(async ({ id, updated }) => ({ id, updated, got: await this.call(user, 'GET', `/api/me/conversation?id=${encodeURIComponent(id)}`, undefined, true) })));
      for (const { id, updated, got } of fetched) {
        if (got.status === 404) continue; // deleted in the meantime: the next listing says so
        const answer = got.data as { updated?: unknown; conversation?: unknown };
        const at = Number(answer.updated);
        const conv = cleanConversation(answer.conversation, id, Number.isSafeInteger(at) && at > 0 ? at : updated);
        if (!conv) continue; // not a conversation this app can show: left in the account, not brought here
        const current = store.get(id);
        if (current && (stamp(current) >= stamp(conv) || this.writing(current))) continue; // changed here while it was fetched
        const isNew = !current;
        this.silently(() => store.save(conv));
        changed = true;
        this.deps.onApplied?.(id, !store.get(id));
        if (!store.get(id)) {
          // the browser had no room for it: nothing older is fetched until room is made
          this.kept = { ...this.kept, floor: stamp(conv) };
          this.write();
          stop = true;
          break;
        }
        local.set(id, conv);
        if (isNew) count = Math.min(cap, count + 1);
        oldest = Math.min(oldest, stamp(conv));
      }
    }
    return changed;
  }

  /** True when the account is full. */
  private async sendNewer(user: string): Promise<boolean> {
    for (const conv of this.deps.store.list()) {
      if (this.writing(conv)) continue;
      const at = stamp(conv);
      const theirs = this.remote.get(conv.id);
      const revive = !!this.kept.merge && !!theirs?.deleted;
      if (theirs && theirs.updated >= at && !revive) continue;
      if (this.kept.big[conv.id] === at || this.refused.has(`${conv.id}:${at}`)) continue;
      const res = await this.call(user, 'PUT', `/api/me/conversation?id=${encodeURIComponent(conv.id)}`, { updated: at, conversation: conv, ...(revive ? { revive: true } : {}) }, true);
      if (res.status === 200) {
        const answer = res.data as { stored?: boolean; updated?: number; deleted?: boolean };
        if (answer.stored) {
          this.remote.set(conv.id, { scope: conv.chartHash, updated: at, deleted: false });
          if (this.kept.big[conv.id] !== undefined) {
            const { [conv.id]: _was, ...rest } = this.kept.big;
            this.kept = { ...this.kept, big: rest };
            this.write();
          }
        } else {
          // the account holds something newer (changed or deleted elsewhere a moment ago): look again
          this.remote.set(conv.id, { scope: conv.chartHash, updated: Number(answer.updated ?? at), deleted: answer.deleted === true });
          if (Number(answer.updated ?? at) > at) this.again = true;
        }
      } else if (res.status === 413) {
        this.kept = { ...this.kept, big: { ...this.kept.big, [conv.id]: at } };
        this.write();
      } else if (res.status === 507) {
        return true;
      } else {
        // refused as it is (a time the account does not accept, for one): not tried again until it changes
        this.refused.add(`${conv.id}:${at}`);
      }
    }
    return false;
  }

  /** A change to the store that is the account's, not the person's: no deletion is recorded for it. */
  private silently(change: () => void): void {
    this.applying = true;
    try {
      change();
    } finally {
      this.applying = false;
    }
  }

  /**
   * One request to the history API, as this person. With `soft`, an answer about the one conversation (404, 400,
   * 413, 507) is returned for the caller to deal with; anything that stops the whole exchange is thrown.
   */
  /** Waits until one more request keeps the exchange within MOST_REQUESTS in PER_MS. */
  private async pace(): Promise<void> {
    const wait = this.deps.wait;
    if (!wait) return;
    for (;;) {
      const now = this.now();
      this.recent = this.recent.filter((at) => at <= now && now - at < PER_MS);
      if (this.recent.length < MOST_REQUESTS) break;
      await wait(Math.max(50, this.recent[0]! + PER_MS - now));
    }
    this.recent.push(this.now());
  }

  private async call(user: string, method: 'GET' | 'PUT' | 'DELETE', path: string, body?: unknown, soft = false): Promise<{ status: number; data: unknown }> {
    await this.pace();
    let res: Response;
    try {
      res = await this.deps.fetch(path, {
        method,
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { Accept: 'application/json', 'X-Zixi-User': user, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
    } catch {
      throw new Stop('offline');
    }
    const data = (await res.json().catch(() => null)) as unknown;
    if (res.status === 200) {
      // the listing and every write say how much the account holds now
      const usage = isObject(data) ? data.usage : null;
      if (isObject(usage)) this.usage = { bytes: Number(usage.bytes) || 0, items: Number(usage.items) || 0, most_bytes: Number(usage.most_bytes) || 0, most_items: Number(usage.most_items) || 0 };
      return { status: 200, data: data ?? {} };
    }
    const error = isObject(data) && typeof data.error === 'string' ? data.error : '';
    if (res.status === 401) throw new Stop('sign_in');
    if (res.status === 409) throw new Stop('user');
    if (res.status === 429) throw new Stop('rate_limited');
    // 404: this site keeps no history (or is a version from before it did), except for the one answer that says a
    // conversation asked for is not there
    if (res.status === 404 && !(soft && error === 'not_found' && path.startsWith('/api/me/conversation?'))) throw new Stop('off');
    if (soft && [400, 404, 413, 507].includes(res.status)) return { status: res.status, data: data ?? {} };
    throw new Stop('unavailable');
  }

  // ------------------------------------------------------------------ notes and status

  private now(): number {
    return this.deps.now ? this.deps.now() : Date.now();
  }

  private read(): Kept {
    const empty: Kept = { deleted: {}, sweeps: [], big: {} };
    try {
      const raw = JSON.parse(this.deps.storage.getItem(SYNC_KEY) ?? 'null') as unknown;
      if (!isObject(raw)) return empty;
      const numbers = (v: unknown): Record<string, number> => {
        const out: Record<string, number> = {};
        if (isObject(v)) for (const [k, n] of Object.entries(v)) if (typeof n === 'number' && Number.isFinite(n)) out[k] = n;
        return out;
      };
      const sweeps = Array.isArray(raw.sweeps)
        ? raw.sweeps.flatMap((s) => (isObject(s) && typeof s.at === 'number' && (s.scope === null || typeof s.scope === 'string') ? [{ scope: s.scope, at: s.at }] : []))
        : [];
      return {
        ...(raw.choice === 'on' || raw.choice === 'off' ? { choice: raw.choice } : {}),
        ...(typeof raw.linked === 'string' ? { linked: raw.linked } : {}),
        ...(raw.merge === true ? { merge: true } : {}),
        ...(typeof raw.floor === 'number' ? { floor: raw.floor } : {}),
        deleted: numbers(raw.deleted),
        sweeps,
        big: numbers(raw.big),
      };
    } catch {
      return empty;
    }
  }

  private write(): void {
    try {
      this.deps.storage.setItem(SYNC_KEY, JSON.stringify(this.kept));
    } catch {
      /* no room for the notes: the next exchange works from what the account says */
    }
  }

  private compute(): SyncStatus {
    const signedIn = !!this.user && this.service && !this.unsupported;
    const other = signedIn && !!this.kept.linked && this.kept.linked !== this.user;
    return {
      available: signedIn,
      choice: this.kept.choice ?? null,
      needsChoice: signedIn && !other && this.kept.choice === undefined,
      otherAccount: other,
      syncing: this.syncing,
      problem: this.problem,
      lastAt: this.lastAt,
      usage: this.usage,
      heldBack: Object.keys(this.kept.big).length + this.refused.size,
      rev: this.rev,
    };
  }

  private emit(): void {
    this.status = this.compute();
    for (const fn of this.listeners) fn();
  }
}
