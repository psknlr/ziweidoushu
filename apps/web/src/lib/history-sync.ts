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
 *    and keep it on this device only. The choice can be changed in the settings at any time, and an exchange
 *    that is running stops at its next request;
 *  - nothing is dropped from the device to make room for the account's conversations unless the account holds it;
 *  - a deletion goes to the account only when the person whose history it is made it, signed in; one that could
 *    not be told before the device became another account's is told when that person is signed in here again;
 *  - a device whose history belongs with one account (the one that made the choice on it, keep or opt out) is
 *    not mixed into another's: signed in as someone else, nothing is exchanged and "keep" is not offered, until
 *    that person asks for their own history here instead (the device's conversations then leave the device).
 *
 * The device's notes (the choice, whose history this is, what is still to be told) are in the browser's storage,
 * which every tab of the site shares: they are read again before each decision, so that a choice made in one tab
 * holds in the others at once.
 *
 * Only conversations are exchanged. The nutrition profile, food log, memory, charts and settings stay on the device.
 * This module is the logic alone: it is given the store, somewhere to keep its notes, and `fetch`; timers and the
 * page's events are in history-sync-instance.ts.
 */
import { settleStale, type ChatStore, type ChatTurn, type Conversation, type ConversationMember, type KeyValueStorage, type StoreEvent } from './chat-store.js';

/** Not under `ziwei.`: these notes are this device's, and never part of a backup file. */
export const SYNC_KEY = 'zixi.history-sync.v1';

export type SyncChoice = 'on' | 'off';

/** Deletions an account has yet to be told of. */
interface Ledger {
  deleted: Record<string, number>;
  sweeps: { scope: string | null; at: number }[];
}

/** What this device remembers between visits. */
interface Kept {
  /** the person's choice on this device; absent until there is one */
  choice?: SyncChoice;
  /** the account this device's history belongs with */
  linked?: string;
  /**
   * The person asked for the conversations on this device to be kept in the account (turning the history on, or
   * restoring a backup): until one exchange has sent them all. A deletion the account held when they asked gives
   * way to the device's copy; one made after it is the later word and stands. Which is which is told by the
   * account's own change numbers, not by anybody's clock: `through` is the account's last change when it was
   * first listed after the asking (null until then: everything this visit has heard of is from before).
   * `asked` tells one asking from the next.
   */
  merge?: { asked: number; through: number | null };
  /** conversations deleted here that the account has yet to hear of: id → when */
  deleted: Record<string, number>;
  /** lists cleared here that the account has yet to hear of (scope null: everything) */
  sweeps: { scope: string | null; at: number }[];
  /**
   * Deletions a person made while this device's history was theirs, which their account had not heard of when
   * the device became another account's (adopt): by account, told when that person is signed in here again.
   */
  owed?: Record<string, Ledger>;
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

export type SyncProblem = 'offline' | 'sign_in' | 'unavailable' | 'rate_limited' | 'full' | 'clock';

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
  /**
   * The person's choice could not be saved (the browser's storage is at its limit): it holds while this page is
   * open, and is saved as soon as there is room.
   */
  unsaved: boolean;
  /** goes up each time the conversations on this device were changed underneath the page (an exchange, a backup put back) */
  rev: number;
}

interface Remote {
  scope: string;
  updated: number;
  deleted: boolean;
  /** the account's change number for it (0 when an answer did not say) */
  seq: number;
}

/**
 * What "delete my history from my account" came to. `unknown`: it was asked and no answer came back. `no_room`:
 * it was not asked, because this browser had no room to note that the device stops exchanging.
 */
export type RemovalOutcome = 'deleted' | 'not_deleted' | 'unknown' | 'no_room';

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

const DAY = 86_400_000;
/** How far ahead of its own clock the account takes a time (cloud/zixi/src/history.ts: validTime). */
const AHEAD = DAY;
/** A request that has not been answered after this long is given up: the exchange must not wait for ever. */
const REQUEST_MS = 60_000;

class Stop extends Error {
  /**
   * `stopped`: the person turned the history off, or is no longer the one signed in, while an exchange ran.
   * `status`: the answer's, or 0 when none came (no network, no answer in time).
   */
  constructor(
    readonly problem: SyncProblem | 'user' | 'off' | 'stopped',
    readonly status = 0,
  ) {
    super(problem);
  }
}

const emptyLedger = (l: Ledger | null | undefined): boolean => !l || (l.sweeps.length === 0 && Object.keys(l.deleted).length === 0);

/** What this tab last saw the notes say: the choice, whose device this is, and the asking that was open. */
interface Said {
  choice?: SyncChoice;
  linked?: string;
  asked?: number;
}
const said = (kept: Kept): Said => ({
  ...(kept.choice ? { choice: kept.choice } : {}),
  ...(kept.linked ? { linked: kept.linked } : {}),
  ...(kept.merge ? { asked: kept.merge.asked } : {}),
});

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
  /** the notes could not be written (no room): what is in memory is ahead of what the browser's storage holds */
  private unsaved = false;
  /** the notes as the browser's storage held them when this tab last read or wrote them */
  private seen: string | null = null;
  /** ...and what they said then of the choice, of whose device this is, and of an asking that was open */
  private stored: Said = {};
  private user: string | null = null;
  private service = false;
  /** the site answered that it keeps no history (an older deployment, or one without the store) */
  private unsupported = false;
  /** what the account holds, as far as this visit has read (complete once `cursor` is set) */
  private remote = new Map<string, Remote>();
  private cursor: number | null = null;
  private running: Promise<void> | null = null;
  private flushing: Promise<void> | null = null;
  private again = false;
  private paused = false;
  private applying = false;
  /** an exchange is running: each of its requests first checks that it still may (see `call`) */
  private exchanging = false;
  /** which exchange: a request left waiting by one that has ended is not made */
  private run = 0;
  /** goes up whenever who is signed in changes; an exchange belongs to the one it began under */
  private epoch = 0;
  private began = 0;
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
    this.kept = { deleted: {}, sweeps: [], big: {} };
    this.refresh();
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
      // an exchange that is running ends here, even if the same person is back before its next request: what
      // it had read of the account is gone
      this.epoch += 1;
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
    this.refresh();
    this.emit();
  }

  /** The notes were changed by another tab of this browser: the page shows what they say now. */
  reload(): void {
    this.refresh();
    this.emit();
  }

  /**
   * The person's choice on this device. Turning it on with conversations already here adds them to the account
   * (and puts back any the account had deleted before now: the person is asking for these to be kept).
   */
  choose(choice: SyncChoice): void {
    const user = this.user;
    this.refresh();
    // the conversations on this device belong with the account that made the first choice here: another
    // person's "on" must not send them to that person's account (adopt() is the way to change whose device it is)
    if (!user || (this.kept.linked !== undefined && this.kept.linked !== user)) return;
    this.update((kept) => {
      if (choice === 'on') {
        const next: Kept = { ...kept, choice: 'on', linked: user, ...(kept.choice !== 'on' ? { merge: this.asking(kept) } : {}) };
        delete next.floor;
        return next;
      }
      // off: nothing more is sent or fetched, and deletions made from now on are this device's alone. Those made
      // while it was on and not yet told are still told (flush): the person deleted them from their history
      const next: Kept = { ...kept, choice: 'off', linked: user };
      delete next.merge;
      return next;
    });
    this.emit();
  }

  /**
   * This device's history belongs with another account, and the person wants this account's here instead: the
   * conversations on the device are removed from the device (nothing is deleted in anybody's account) and this
   * account's are fetched.
   */
  adopt(): void {
    const user = this.user;
    if (!user) return;
    this.refresh();
    const held = this.deps.store.list().map((c) => c.id);
    this.silently(() => this.deps.store.clear());
    for (const id of held) this.deps.onApplied?.(id, true);
    this.update((kept) => {
      const owed: Record<string, Ledger> = { ...(kept.owed ?? {}) };
      // what the person whose history this was deleted, and their account has yet to hear of, is still theirs to
      // tell (flush, when they are signed in here again); what is owed to the person taking over is theirs now
      if (kept.linked && kept.linked !== user && !emptyLedger(kept)) {
        const before = owed[kept.linked];
        owed[kept.linked] = { deleted: { ...(before?.deleted ?? {}), ...kept.deleted }, sweeps: [...(before?.sweeps ?? []), ...kept.sweeps] };
      }
      const mine = owed[user];
      delete owed[user];
      return { choice: 'on', linked: user, deleted: mine?.deleted ?? {}, sweeps: mine?.sweeps ?? [], big: {}, ...(Object.keys(owed).length ? { owed } : {}) };
    });
    this.remote = new Map();
    this.cursor = null;
    this.rev += 1;
    this.emit();
  }

  /**
   * Conversations were put back on this device from a backup file: the page looks at them again, and, when the
   * history is kept in the account, the person is asking for these to be kept there too, so a deletion the
   * account holds from before now gives way to them.
   */
  restored(): void {
    this.refresh();
    // whoever is signed in at this moment (nobody, when the session has run out): the device's history is kept in
    // the account it belongs with, and what was put back is part of it
    if (this.kept.choice === 'on' && this.kept.linked) this.update((kept) => ({ ...kept, merge: this.asking(kept) }));
    this.applied();
  }

  /** A new asking for the device's conversations to be kept (see Kept.merge). */
  private asking(kept: Kept): { asked: number; through: null } {
    return { asked: Math.max(this.now(), (kept.merge?.asked ?? 0) + 1), through: null };
  }

  /** May an exchange run now? */
  ready(): boolean {
    this.refresh();
    // (the page is told when a choice that could not be written has been, or the other way round)
    if (this.status.unsaved !== this.unsavedChoice) this.emit();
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

  /** Are there deletions the signed-in person's account has yet to be told of? */
  pending(): boolean {
    this.refresh();
    return !!this.user && !emptyLedger(this.ledger(this.user));
  }

  /**
   * Deletions the person made while their history was kept in the account, and not yet told to it, are told now,
   * although no exchange runs: they have since opted out, or this device has become another account's. They
   * deleted those conversations from their history, and nothing else is sent. (While the history is on, the
   * exchange tells them.)
   */
  flush(): Promise<void> {
    const user = this.user;
    if (this.flushing) return this.flushing;
    if (!user || !this.service || this.unsupported || this.paused || this.running) return Promise.resolve();
    if (this.ready() || !this.pending()) return Promise.resolve();
    this.flushing = (async () => {
      try {
        await this.sendDeletions(user, () => this.user === user && !this.paused && !this.running && !this.ready());
      } catch {
        /* told another time */
      } finally {
        this.flushing = null;
      }
    })();
    return this.flushing;
  }

  /**
   * "Delete my history from my account": everything the account holds is deleted (the person's other devices
   * remove their copies when they next exchange), this device keeps its copy and stops exchanging.
   *
   * When the account refuses, nothing was deleted and the choice is what it was. When the deletion was asked for
   * and no answer came back, nobody here knows whether the account is empty: this device stays out of the
   * exchange (an exchange would take the account's deletions for the person's wish on this device too, and remove
   * its copies), and the person is told to try again.
   */
  async deleteFromAccount(): Promise<RemovalOutcome> {
    const user = this.user;
    this.refresh();
    if (!user || !this.service || (this.kept.linked !== undefined && this.kept.linked !== user)) return 'not_deleted';
    const before = this.kept;
    // this device stops exchanging first, in every tab: an exchange that read the deletions below would take them
    // for the person's wish on this device too, and remove its copies
    // (and only if that can be noted: with no room for the note, the other tabs and the next visit would go on
    // exchanging. Nothing is asked of the account then, and nothing changes here)
    const noted = this.updateIfRoom((kept) => {
      const next: Kept = { ...kept, choice: 'off', linked: user };
      delete next.merge;
      return next;
    });
    if (!noted) return 'no_room';
    this.paused = true;
    const asBefore = (): void =>
      this.update((kept) => {
        const next: Kept = { ...kept, ...(before.choice ? { choice: before.choice } : {}), ...(before.merge !== undefined ? { merge: before.merge } : {}) };
        if (!before.choice) delete next.choice;
        if (!before.linked) delete next.linked;
        return next;
      });
    this.emit();
    let asked = false;
    try {
      if (this.running) await this.running;
      if (this.flushing) await this.flushing;
      // later than anything the account holds, whatever this device's clock says
      const at = Math.max(this.now(), (await this.latestKept(user)) + 1);
      asked = true;
      await this.call(user, 'DELETE', `/api/me/conversations?updated=${at}`);
    } catch (error) {
      this.paused = false;
      // refused (an answer that says so), or never asked: nothing was deleted
      if (!asked || (error instanceof Stop && error.status >= 400 && error.status < 500)) {
        asBefore();
        if (error instanceof Stop && error.problem === 'clock') this.problem = 'clock';
        this.emit();
        return 'not_deleted';
      }
      // asked, and no answer: what this visit knew of the account may no longer be so
      this.remote = new Map();
      this.cursor = null;
      this.usage = null;
      this.emit();
      return 'unknown';
    }
    this.paused = false;
    // what was still to be told is told by this: everything is deleted
    this.update((kept) => ({ ...kept, deleted: {}, sweeps: [] }));
    this.remote = new Map();
    this.cursor = null;
    this.usage = this.usage ? { ...this.usage, bytes: 0, items: 0 } : null;
    this.emit();
    return 'deleted';
  }

  /** The time of the newest conversation the account holds, as it is now (what changed since the last look is read). */
  private async latestKept(user: string): Promise<number> {
    await this.readChanges(user);
    return Math.max(0, ...[...this.remote.values()].filter((r) => !r.deleted).map((r) => r.updated));
  }

  // ------------------------------------------------------------------ the store's events

  private onStore(event: StoreEvent): void {
    if (this.applying || !('removed' in event)) return;
    this.refresh();
    // a deletion is the account's business only while this device exchanges with one, and only when the person
    // whose history it is made it: signed out, or signed in as someone else, it is this device's alone
    if (this.kept.choice !== 'on' || !this.kept.linked || this.user !== this.kept.linked) return;
    // later than the last change of what was deleted, whatever this device's clock says: the deletion is the newest word
    const at = Math.max(this.now(), event.latest + 1);
    this.update((kept) => {
      // a list whose name is longer than the account keeps (MOST_SCOPE) is cleared one conversation at a time
      const next: Kept =
        event.cleared !== undefined && (event.cleared === null || event.cleared.length <= MOST_SCOPE)
          ? { ...kept, sweeps: [...kept.sweeps.filter((s) => s.scope !== event.cleared), { scope: event.cleared, at }] }
          : { ...kept, deleted: { ...kept.deleted, ...Object.fromEntries(event.removed.map((id) => [id, at])) } };
      // room was made: older conversations may be fetched again
      delete next.floor;
      return next;
    });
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

  /** Does the account hold this copy of a conversation, or a later one? Then the device may drop it for room. */
  private safe = (conv: Conversation): boolean => {
    const theirs = this.remote.get(conv.id);
    return !!theirs && !theirs.deleted && theirs.updated >= stamp(conv);
  };

  private async once(): Promise<void> {
    const user = this.user;
    if (!user) return;
    this.syncing = true;
    this.exchanging = true;
    this.run += 1;
    this.began = this.epoch;
    // the asking this exchange answers: one made while it runs (a backup put back) is the next exchange's
    const asked = this.kept.merge?.asked;
    this.emit();
    try {
      // 1. what was deleted here, first: so that the listing below already tells of it
      await this.sendDeletions(user);
      // 2. what changed in the account since the last look (everything, on the first look of a visit)
      await this.readChanges(user);
      // 3. send what is newer here, before anything is fetched: what the device might drop to make room for a
      //    fetched conversation is then in the account
      const sent = await this.sendNewer(user);
      // the conversations the person asked to be kept have all been sent: deletions are deletions again
      if (sent.all && asked !== undefined) {
        this.update((kept) => {
          if (kept.merge?.asked !== asked) return kept;
          const { merge: _merge, ...rest } = kept;
          return rest;
        });
      }
      // 4. take what is newer in the account (the page is told as each arrives: takeNewer)
      await this.takeNewer(user);
      this.problem = sent.full ? 'full' : null;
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
        } else if (error.problem === 'stopped') {
          this.problem = null; // the person's doing, not a failure
        } else {
          this.problem = error.problem;
        }
      } else {
        this.problem = 'unavailable';
      }
    } finally {
      this.syncing = false;
      this.exchanging = false;
      this.emit();
    }
  }

  /** The deletions still to tell this person's account: the device's own notes, or what it owes them (adopt). */
  private ledger(user: string): Ledger | null {
    if (this.kept.linked === user) return this.kept;
    return this.kept.owed?.[user] ?? null;
  }

  private editLedger(user: string, change: (ledger: Ledger) => Ledger): void {
    this.update((kept) => {
      if (kept.linked === user) {
        const { deleted, sweeps } = change(kept);
        return { ...kept, deleted, sweeps };
      }
      const theirs = kept.owed?.[user];
      if (!theirs) return kept;
      const { deleted, sweeps } = change(theirs);
      const { [user]: _was, ...others } = kept.owed ?? {};
      const owed = emptyLedger({ deleted, sweeps }) ? others : { ...others, [user]: { deleted, sweeps } };
      const { owed: _owed, ...rest } = kept;
      return Object.keys(owed).length ? { ...rest, owed } : rest;
    });
  }

  /** `may`: asked before each request when this is not part of an exchange (which checks for itself, in `call`). */
  private async sendDeletions(user: string, may: () => boolean = () => true): Promise<void> {
    for (const sweep of [...(this.ledger(user)?.sweeps ?? [])]) {
      if (!may()) return;
      const scope = sweep.scope === null ? '' : `&scope=${encodeURIComponent(sweep.scope)}`;
      // an answer that the account will not take it as it is (400) ends it too: asking again would change nothing
      await this.tell(user, (at) => `/api/me/conversations?updated=${at}${scope}`, sweep.at);
      this.editLedger(user, (ledger) => ({ ...ledger, sweeps: ledger.sweeps.filter((s) => s.scope !== sweep.scope || s.at !== sweep.at) }));
    }
    for (const [id, at] of Object.entries(this.ledger(user)?.deleted ?? {})) {
      if (!may()) return;
      const known = this.remote.get(id);
      // told unless a listing shows the account already has it so (deleted, or changed, later than this). What
      // this visit has not heard of is told too: another tab may have sent it, or the answer to its upload was lost
      if (!known || known.updated < at) {
        const { status, data } = await this.tell(user, (when) => `/api/me/conversation?id=${encodeURIComponent(id)}&updated=${when}`, at);
        const answer = data as { updated?: unknown; deleted?: unknown; seq?: unknown };
        // refused as it is (an id the account does not take): it never held such a conversation
        if (status === 200) this.remote.set(id, { scope: known?.scope ?? '', updated: Number(answer.updated) || at, deleted: answer.deleted !== false, seq: Number(answer.seq) || 0 });
      }
      this.editLedger(user, (ledger) => {
        if (ledger.deleted[id] !== at) return ledger; // deleted again, later, in the meantime: that is still to be told
        const { [id]: _done, ...rest } = ledger.deleted;
        return { ...ledger, deleted: rest };
      });
    }
  }

  /**
   * Tells the account of a deletion, with the time it was noted. A time the account refuses although this
   * device's clock is right now (a wrong clock stops the exchange: `call`) was noted while the clock was far
   * ahead: it is told again as the latest time the account takes, the noted one being later still.
   */
  private async tell(user: string, path: (at: number) => string, at: number): Promise<{ status: number; data: unknown }> {
    const first = await this.call(user, 'DELETE', path(at), undefined, true);
    const data = first.data;
    if (first.status !== 400 || !isObject(data) || data.error !== 'updated' || typeof data.now !== 'number') return first;
    const latest = Math.floor(data.now) + AHEAD;
    return at > latest ? this.call(user, 'DELETE', path(latest), undefined, true) : first;
  }

  private async readChanges(user: string): Promise<void> {
    // an asking that is open now is marked by this listing; one made while it is on its way, by the next
    const open = this.kept.merge && this.kept.merge.through === null ? this.kept.merge.asked : undefined;
    let since = this.cursor ?? 0;
    for (let page = 0; page < 50; page++) {
      const { data } = await this.call(user, 'GET', `/api/me/sync?since=${since}`);
      const listing = data as { items?: unknown; cursor?: unknown; more?: unknown };
      for (const item of Array.isArray(listing.items) ? listing.items : []) {
        if (!isObject(item) || typeof item.id !== 'string') continue;
        const updated = Number(item.updated);
        if (!Number.isSafeInteger(updated) || updated <= 0) continue;
        this.remote.set(item.id, { scope: typeof item.scope === 'string' ? item.scope : '', updated, deleted: item.deleted === true, seq: Number(item.seq) || 0 });
      }
      const next = Number(listing.cursor);
      const advanced = Number.isSafeInteger(next) && next > since;
      if (advanced) since = next;
      if (listing.more !== true || !advanced) break;
    }
    this.cursor = since;
    // the first listing since the person asked for the device's conversations to be kept: what the account has
    // deleted up to here was deleted before they asked
    if (open !== undefined) {
      this.update((kept) => (kept.merge && kept.merge.asked === open && kept.merge.through === null ? { ...kept, merge: { ...kept.merge, through: since } } : kept));
    }
  }

  /** Is this conversation being written here right now? Then nobody else's copy touches it. */
  private writing(conv: Conversation): boolean {
    return this.deps.busy?.(conv.id) === true;
  }

  /** A deletion the account holds that gives way to this device's copy: made before the person asked to keep it. */
  private overruled(theirs: Remote): boolean {
    const merge = this.kept.merge;
    return theirs.deleted && merge !== undefined && theirs.seq <= (merge.through ?? Number.MAX_SAFE_INTEGER);
  }

  private async takeNewer(user: string): Promise<void> {
    this.still(user);
    const store = this.deps.store;
    const local = new Map(store.list().map((c) => [c.id, c]));
    let changed = false;
    const wanted: { id: string; updated: number }[] = [];
    for (const [id, theirs] of this.remote) {
      const mine = local.get(id);
      const mineAt = mine ? stamp(mine) : 0;
      if (theirs.deleted) {
        // deleted elsewhere after this copy was last changed: it goes here too. Not one the person has since asked
        // to keep (turning the history on, restoring a backup): that is put back instead (sendNewer)
        if (mine && mineAt <= theirs.updated && !this.overruled(theirs) && !this.writing(mine)) {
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
    if (changed) this.applied();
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
      this.still(user);
      let took = false;
      for (const { id, updated, got } of fetched) {
        if (got.status !== 200) continue; // deleted in the meantime: the next listing says so
        const answer = got.data as { updated?: unknown; conversation?: unknown };
        const at = Number(answer.updated);
        const conv = cleanConversation(answer.conversation, id, Number.isSafeInteger(at) && at > 0 ? at : updated);
        if (!conv) continue; // not a conversation this app can show: left in the account, not brought here
        const current = store.get(id);
        if (current && (stamp(current) >= stamp(conv) || this.writing(current))) continue; // changed here while it was fetched
        // deleted here while it was fetched
        if (!current && local.has(id)) continue;
        let kept = false;
        // nothing the account does not hold is dropped from the device to make room for this
        this.silently(() => void (kept = store.put(conv, this.safe)));
        if (!kept) {
          // no room for it: nothing as old is fetched until room is made (a newer copy of one held here is still
          // tried, next time)
          if (!current) {
            this.update((notes) => ({ ...notes, floor: Math.max(notes.floor ?? 0, stamp(conv)) }));
            stop = true;
            break;
          }
          continue;
        }
        took = true;
        this.deps.onApplied?.(id, false);
        local.set(id, conv);
        if (!current) count = Math.min(cap, count + 1);
        oldest = Math.min(oldest, stamp(conv));
      }
      // shown as it arrives: the page works from the copy that is here now, not the one it had
      if (took) this.applied();
    }
  }

  /** The conversations on this device were changed by the account: the page looks at them again. */
  private applied(): void {
    this.rev += 1;
    this.emit();
  }

  /** `full`: the account has no room for something; `all`: everything this device holds was offered to it. */
  private async sendNewer(user: string): Promise<{ full: boolean; all: boolean }> {
    let full = false;
    let all = true;
    for (const listed of this.deps.store.list()) {
      // as it is now: one that was being written when the list was read may have been finished since
      const conv = this.deps.store.get(listed.id);
      if (!conv) continue;
      if (this.writing(conv)) {
        all = false;
        continue;
      }
      const at = stamp(conv);
      const theirs = this.remote.get(conv.id);
      const revive = !!theirs && this.overruled(theirs);
      if (theirs && theirs.updated >= at && !revive) continue;
      if (this.kept.big[conv.id] === at || this.refused.has(`${conv.id}:${at}`)) {
        all = false;
        continue;
      }
      // the account is full: only what it already holds may still fit (a changed copy of the same conversation)
      if (full && (!theirs || theirs.deleted)) continue;
      const res = await this.call(user, 'PUT', `/api/me/conversation?id=${encodeURIComponent(conv.id)}`, { updated: at, conversation: conv, ...(revive ? { revive: true } : {}) }, true);
      if (res.status === 200) {
        const answer = res.data as { stored?: boolean; updated?: number; deleted?: boolean; seq?: number };
        const seq = Number(answer.seq) || 0;
        if (answer.stored) {
          this.remote.set(conv.id, { scope: conv.chartHash, updated: at, deleted: false, seq });
          if (this.kept.big[conv.id] !== undefined) {
            this.update((kept) => {
              const { [conv.id]: _was, ...rest } = kept.big;
              return { ...kept, big: rest };
            });
          }
        } else {
          // the account holds something newer (changed or deleted elsewhere a moment ago): look again
          const held: Remote = { scope: conv.chartHash, updated: Number(answer.updated ?? at), deleted: answer.deleted === true, seq };
          this.remote.set(conv.id, held);
          if (held.updated > at) this.again = true;
          // a deletion this visit had not heard of, and one the person's asking overrules: the conversation was
          // not put back by this, so the asking is not answered yet. Offered again, as one to put back
          if (!revive && this.overruled(held)) {
            all = false;
            this.again = true;
          }
        }
      } else if (res.status === 413) {
        this.update((kept) => ({ ...kept, big: { ...kept.big, [conv.id]: at } }));
        all = false;
      } else if (res.status === 507) {
        full = true;
        all = false;
      } else {
        // refused as it is: not tried again until it changes
        this.refused.add(`${conv.id}:${at}`);
        all = false;
      }
    }
    return { full, all };
  }

  /**
   * An exchange goes on only while the person's choice is still to keep the history here and they are still the
   * one signed in: a choice made a moment ago, in this tab or another, holds from the next request, and from the
   * next change the exchange would make to this device.
   */
  private still(user: string): void {
    if (this.exchanging && (this.began !== this.epoch || this.user !== user || !this.ready())) throw new Stop('stopped');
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

  /**
   * One request to the history API, as this person. With `soft`, an answer about the one conversation (404, 400,
   * 413, 507) is returned for the caller to deal with; anything that stops the whole exchange is thrown.
   */
  private async call(user: string, method: 'GET' | 'PUT' | 'DELETE', path: string, body?: unknown, soft = false): Promise<{ status: number; data: unknown }> {
    // made for an exchange: not made once that exchange has ended, however long it waited its turn
    const run = this.exchanging ? this.run : 0;
    await this.pace();
    if (run && (run !== this.run || !this.exchanging)) throw new Stop('stopped');
    this.still(user);
    // a request that is never answered must not hold the exchange, and what waits on it, for ever
    const giveUp = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = giveUp ? setTimeout(() => giveUp.abort(), REQUEST_MS) : null;
    let res: Response;
    let data: unknown;
    try {
      res = await this.deps.fetch(path, {
        method,
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { Accept: 'application/json', 'X-Zixi-User': user, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        ...(giveUp ? { signal: giveUp.signal } : {}),
      });
      data = (await res.json().catch(() => null)) as unknown;
    } catch {
      throw new Stop('offline');
    } finally {
      if (timer !== null) clearTimeout(timer);
    }
    if (res.status === 200) {
      // every answer of the history API is an object: anything else is not its answer (a connection cut short, a
      // page some network put in its place)
      if (!isObject(data)) throw new Stop('offline');
      // the listing and every write say how much the account holds now
      const usage = data.usage;
      if (isObject(usage)) this.usage = { bytes: Number(usage.bytes) || 0, items: Number(usage.items) || 0, most_bytes: Number(usage.most_bytes) || 0, most_items: Number(usage.most_items) || 0 };
      return { status: 200, data };
    }
    const error = isObject(data) && typeof data.error === 'string' ? data.error : '';
    if (res.status === 401) throw new Stop('sign_in', 401);
    if (res.status === 409) throw new Stop('user', 409);
    if (res.status === 429) throw new Stop('rate_limited', 429);
    // a time the account will not take, and the account's own clock with it: when this device's clock is far
    // ahead, every time it gives is refused, and nothing of its history can be kept until the clock is set right
    if (res.status === 400 && error === 'updated' && isObject(data) && typeof data.now === 'number' && this.now() - data.now > DAY / 2) throw new Stop('clock', 400);
    // 404: this site keeps no history (or is a version from before it did), except for the one answer that says a
    // conversation asked for is not there
    if (res.status === 404 && !(soft && error === 'not_found' && path.startsWith('/api/me/conversation?'))) throw new Stop('off', 404);
    if (soft && [400, 404, 413, 507].includes(res.status)) return { status: res.status, data: data ?? {} };
    throw new Stop('unavailable', res.status);
  }

  // ------------------------------------------------------------------ notes and status

  private now(): number {
    return this.deps.now ? this.deps.now() : Date.now();
  }

  /** What could not be written includes the person's choice (or whose device this is), made in this tab. */
  private get unsavedChoice(): boolean {
    return this.unsaved && (this.kept.choice !== this.stored.choice || this.kept.linked !== this.stored.linked);
  }

  /** The notes as the browser's storage has them: the text, and what it says (null when it says nothing usable). */
  private read(): { raw: string | null; notes: Kept | null } {
    let text: string | null = null;
    try {
      text = this.deps.storage.getItem(SYNC_KEY);
      const raw = JSON.parse(text ?? 'null') as unknown;
      if (!isObject(raw)) return { raw: text, notes: null };
      const numbers = (v: unknown): Record<string, number> => {
        const out: Record<string, number> = {};
        if (isObject(v)) for (const [k, n] of Object.entries(v)) if (typeof n === 'number' && Number.isFinite(n)) out[k] = n;
        return out;
      };
      const sweepsOf = (v: unknown): Ledger['sweeps'] =>
        Array.isArray(v) ? v.flatMap((s) => (isObject(s) && typeof s.at === 'number' && (s.scope === null || typeof s.scope === 'string') ? [{ scope: s.scope, at: s.at }] : [])) : [];
      const owed: Record<string, Ledger> = {};
      if (isObject(raw.owed)) {
        for (const [who, l] of Object.entries(raw.owed)) {
          const ledger = isObject(l) ? { deleted: numbers(l.deleted), sweeps: sweepsOf(l.sweeps) } : null;
          if (!emptyLedger(ledger)) owed[who] = ledger!;
        }
      }
      const merge = isObject(raw.merge) && typeof raw.merge.asked === 'number' ? { asked: raw.merge.asked, through: typeof raw.merge.through === 'number' ? raw.merge.through : null } : undefined;
      return {
        raw: text,
        notes: {
          ...(raw.choice === 'on' || raw.choice === 'off' ? { choice: raw.choice } : {}),
          ...(typeof raw.linked === 'string' ? { linked: raw.linked } : {}),
          ...(merge ? { merge } : {}),
          ...(typeof raw.floor === 'number' ? { floor: raw.floor } : {}),
          deleted: numbers(raw.deleted),
          sweeps: sweepsOf(raw.sweeps),
          big: numbers(raw.big),
          ...(Object.keys(owed).length ? { owed } : {}),
        },
      };
    } catch {
      return { raw: text, notes: null };
    }
  }

  /**
   * The notes as they are now. Every tab of the site shares them, so they are read again before each decision:
   * a choice made in another tab holds here at once.
   *
   * When this tab could not write its last change (no room), what it remembers is ahead of the storage: it
   * stands, and is written again at each look, until it fits or another tab writes. Then the two are put
   * together: the choice is the other tab's, the later word, unless the change this tab could not write was
   * itself the person's choice; what this tab had still to tell (deletions, an asking to keep what was put back)
   * is added, to the notes of the person it concerns.
   */
  private refresh(): void {
    const { raw, notes } = this.read();
    if (!this.unsaved) {
      if (notes) this.kept = notes;
      this.seen = raw;
      this.stored = said(this.kept);
      return;
    }
    if (raw === this.seen || !notes) {
      // nobody else wrote: what this tab could not write is tried again (there may be room now)
      this.write();
      return;
    }
    const mine = this.kept;
    const chose = this.unsavedChoice;
    const whose = chose ? mine : notes;
    const other = chose ? notes : mine;
    const join = (a: Ledger | undefined, b: Ledger): Ledger => ({
      deleted: { ...(a?.deleted ?? {}), ...b.deleted },
      sweeps: [...(a?.sweeps ?? []), ...b.sweeps.filter((s) => !(a?.sweeps ?? []).some((o) => o.scope === s.scope && o.at === s.at))],
    });
    // a deletion is told to the account of the person who made it: the two sets of notes are put together only
    // when they are of the same person's device; otherwise the other's are kept for that person (owed)
    const same = (mine.linked ?? null) === (notes.linked ?? null);
    const owed: Record<string, Ledger> = { ...(notes.owed ?? {}) };
    for (const [who, ledger] of Object.entries(mine.owed ?? {})) owed[who] = join(owed[who], ledger);
    let ledger: Ledger = same ? join(notes, mine) : { deleted: whose.deleted, sweeps: whose.sweeps };
    if (!same && other.linked && !emptyLedger(other)) owed[other.linked] = join(owed[other.linked], other);
    if (whose.linked && owed[whose.linked]) {
      ledger = join(ledger, owed[whose.linked]!);
      delete owed[whose.linked];
    }
    // an asking this tab made and could not write is still an asking, and the later of the two stands. One this
    // tab only saw in the notes is the notes' to say: another tab may have answered it since, and it is not opened again
    const made = chose ? mine.merge : same && mine.merge && mine.merge.asked !== this.stored.asked ? mine.merge : undefined;
    const theirs = !chose || same ? notes.merge : undefined;
    const asking = made && theirs ? (made.asked > theirs.asked ? made : theirs) : (made ?? theirs);
    const { choice: _choice, linked: _linked, merge: _merge, owed: _owed, ...rest } = notes;
    this.kept = {
      ...rest,
      deleted: ledger.deleted,
      sweeps: ledger.sweeps,
      big: same ? { ...notes.big, ...mine.big } : whose.big,
      ...(whose.choice ? { choice: whose.choice } : {}),
      ...(whose.linked ? { linked: whose.linked } : {}),
      ...(whose.choice === 'on' && asking ? { merge: asking } : {}),
      ...(Object.keys(owed).length ? { owed } : {}),
    };
    this.seen = raw;
    this.stored = said(notes);
    this.write();
  }

  /** One change to the notes, made to what they say now (another tab may have changed them since) and written. */
  private update(change: (kept: Kept) => Kept): void {
    this.refresh();
    this.kept = change(this.kept);
    this.write();
  }

  /** A change that is made only if there is room to write it: was it made? */
  private updateIfRoom(change: (kept: Kept) => Kept): boolean {
    this.refresh();
    const next = change(this.kept);
    const text = JSON.stringify(next);
    try {
      this.deps.storage.setItem(SYNC_KEY, text);
    } catch {
      return false;
    }
    this.kept = next;
    this.unsaved = false;
    this.seen = text;
    this.stored = said(next);
    return true;
  }

  private write(): void {
    const text = JSON.stringify(this.kept);
    try {
      this.deps.storage.setItem(SYNC_KEY, text);
      this.unsaved = false;
      this.seen = text;
      this.stored = said(this.kept);
    } catch {
      // no room for the notes: this tab goes by what it remembers (see refresh), and the next visit by what the
      // account says
      this.unsaved = true;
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
      unsaved: this.unsavedChoice,
      rev: this.rev,
    };
  }

  private emit(): void {
    this.status = this.compute();
    for (const fn of this.listeners) fn();
  }
}
