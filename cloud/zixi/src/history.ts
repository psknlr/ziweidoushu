/**
 * A signed-in person's conversation history, kept under their account (cloud/zixi/README.md, "Conversation history").
 *
 * Each person has one store of their own: a Durable Object named after their account id, with its own SQLite
 * database (worker.ts: UserHistory). Nobody else's request can reach it: the Worker names the object from the
 * session the account service confirmed, never from anything the page sent.
 *
 * The page keeps its own copy of every conversation and works from it; this store is what lets the same history
 * appear on the person's other devices and survive a cleared browser. The rules of an exchange:
 *
 *  - of each conversation the newest copy wins, by the time it was last changed (`updated`, the page's clock, in
 *    milliseconds; a time more than a day ahead of this Worker's clock is refused, and the answer gives this
 *    clock's time, so that a page whose own clock is wrong can say so);
 *  - a deleted conversation leaves a tombstone (its id and when), so the person's other devices delete it too;
 *    tombstones are dropped after HISTORY_LIMITS.tombstoneDays. A device that the person tells to put its
 *    conversations back into the account says so (`revive`), and a tombstone then gives way to the copy;
 *  - each conversation has a scope (the chat or the chart it belongs to: its `chartHash`), so that "clear this
 *    list" deletes the whole list, the conversations a device no longer holds included;
 *  - what changed is listed by the store's own count of changes (`seq`), not by anyone's clock.
 *
 * The API, under /api/me (the Worker has already checked who is asking):
 *
 *   GET    /api/me/sync?since=<seq>             what changed after change number `since` (ids, times, sizes: no text)
 *   GET    /api/me/conversation?id=<id>         { updated, conversation }
 *   PUT    /api/me/conversation?id=<id>         body { updated, conversation, revive? } → { stored, updated, seq, usage }
 *   DELETE /api/me/conversation?id=<id>&updated= → { stored, updated, deleted, seq, usage }
 *   DELETE /api/me/conversations?updated=[&scope=]  every conversation (of that scope) last changed before
 *                                               `updated` → { removed, updated, usage }
 *
 * A conversation's id is in the query and never in the path. The zone's edge rules (TaoChronos:
 * security/rules.yaml) refuse, before any Worker runs, a path that contains what scanners ask for ("wp-" among
 * them), and an id is made of a time and random letters: about one in 1,300 would contain it, and that
 * conversation could never be exchanged. Those rules read the query only for "%2e%2e" and "%00", which an id's
 * characters cannot form. One conversation and all of them are also different paths, so that a request for one
 * that lost its id is refused and deletes nothing.
 */

/** The part of a Durable Object's SQLite API this module uses (and node:sqlite stands in for, in the tests). */
export interface SqlCursor {
  toArray(): Record<string, unknown>[];
}
export interface Sql {
  exec(query: string, ...bindings: unknown[]): SqlCursor;
}

export interface HistoryLimits {
  /** one conversation, as JSON, in bytes */
  maxItem: number;
  /** all of a person's conversations, in bytes */
  maxTotal: number;
  /** how many conversations */
  maxItems: number;
  /** a stored value is cut into pieces of this many UTF-16 units (a Durable Object's SQLite takes 2 MB a value) */
  chunk: number;
  /** a tombstone is kept this long; a device away longer sees the conversation's absence, not its deletion */
  tombstoneDays: number;
  /** how many changes one listing returns */
  page: number;
}

export const HISTORY_LIMITS: HistoryLimits = {
  maxItem: 2 * 1024 * 1024,
  maxTotal: 64 * 1024 * 1024,
  maxItems: 2000,
  chunk: 256 * 1024,
  tombstoneDays: 180,
  page: 1000,
};

const DAY = 86_400_000;
/** a scope is a chat's key or a chart's hash (a group chart's is several hashes joined) */
const MOST_SCOPE = 600;
const ID = /^[A-Za-z0-9_-]{1,80}$/;
const ROUTE = /^\/api\/me\/(sync|conversation|conversations)$/;

const json = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

/** A string cut into pieces of at most `n` UTF-16 units, never between the two halves of one character. */
export function pieces(text: string, n: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < text.length; ) {
    let end = Math.min(i + n, text.length);
    const last = text.charCodeAt(end - 1);
    if (end < text.length && last >= 0xd800 && last <= 0xdbff) end = end - 1 > i ? end - 1 : end + 1;
    out.push(text.slice(i, end));
    i = end;
  }
  return out.length ? out : [''];
}

export interface HistoryItem {
  id: string;
  /** the chat or the chart the conversation belongs to */
  scope: string;
  updated: number;
  deleted: boolean;
  size: number;
  seq: number;
}

export interface HistoryUsage {
  bytes: number;
  items: number;
  most_bytes: number;
  most_items: number;
}

/** `seq`: the change number of what the store holds for that id now (the page compares it with a listing's cursor). */
export type PutResult =
  | { stored: true; updated: number; seq: number }
  | { stored: false; updated: number; deleted: boolean; seq: number }
  | { error: 'too_large' | 'quota'; most?: number; usage?: HistoryUsage };
export interface RemoveResult {
  stored: boolean;
  updated: number;
  deleted: boolean;
  seq: number;
}

/**
 * One person's conversations over SQLite: a row for each conversation (when it was last changed, whether it is
 * deleted, its size, the number of the change), and its JSON in pieces. Every method is one synchronous step, so a
 * Durable Object commits it whole or not at all.
 */
/** Runs a change of several statements as one: all of it is kept, or (when it throws) none of it. */
export type Atomic = <T>(change: () => T) => T;

export class HistoryCore {
  constructor(
    private readonly sql: Sql,
    private readonly limits: HistoryLimits = HISTORY_LIMITS,
    /** a Durable Object's `storage.transactionSync` (worker.ts); the tests give SQLite's own transaction */
    private readonly atomic: Atomic = (change) => change(),
  ) {
    sql.exec(
      "CREATE TABLE IF NOT EXISTS items (id TEXT PRIMARY KEY, scope TEXT NOT NULL DEFAULT '', updated INTEGER NOT NULL, " +
        'deleted INTEGER NOT NULL DEFAULT 0, size INTEGER NOT NULL DEFAULT 0, seq INTEGER NOT NULL DEFAULT 0)',
    );
    sql.exec('CREATE TABLE IF NOT EXISTS parts (id TEXT NOT NULL, n INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (id, n))');
    sql.exec('CREATE INDEX IF NOT EXISTS items_seq ON items (seq)');
  }

  private next(): number {
    return Number(this.sql.exec('SELECT COALESCE(MAX(seq), 0) + 1 AS n FROM items').toArray()[0]!.n);
  }

  private item(id: string): { updated: number; deleted: boolean; size: number; seq: number } | null {
    const row = this.sql.exec('SELECT updated, deleted, size, seq FROM items WHERE id = ?', id).toArray()[0];
    return row ? { updated: Number(row.updated), deleted: Number(row.deleted) === 1, size: Number(row.size), seq: Number(row.seq) } : null;
  }

  usage(): HistoryUsage {
    const row = this.sql.exec('SELECT COALESCE(SUM(size), 0) AS bytes, COUNT(*) AS n FROM items WHERE deleted = 0').toArray()[0]!;
    return { bytes: Number(row.bytes), items: Number(row.n), most_bytes: this.limits.maxTotal, most_items: this.limits.maxItems };
  }

  /** What changed after change number `since`, in order; `cursor` is the next `since`; `more` when there is more. */
  list(since = 0): { items: HistoryItem[]; cursor: number; more: boolean; usage: HistoryUsage } {
    const rows = this.sql.exec('SELECT id, scope, updated, deleted, size, seq FROM items WHERE seq > ? ORDER BY seq LIMIT ?', since, this.limits.page + 1).toArray();
    const items = rows.slice(0, this.limits.page).map((r) => ({
      id: String(r.id),
      scope: String(r.scope),
      updated: Number(r.updated),
      deleted: Number(r.deleted) === 1,
      size: Number(r.size),
      seq: Number(r.seq),
    }));
    return { items, cursor: items.length ? items[items.length - 1]!.seq : since, more: rows.length > this.limits.page, usage: this.usage() };
  }

  /** A kept conversation's JSON and when it was last changed; null when there is none or it is deleted. */
  get(id: string): { updated: number; body: string } | null {
    const it = this.item(id);
    if (!it || it.deleted) return null;
    const parts = this.sql.exec('SELECT data FROM parts WHERE id = ? ORDER BY n', id).toArray();
    return { updated: it.updated, body: parts.map((p) => String(p.data)).join('') };
  }

  /**
   * Keep a conversation if it is newer than the copy (or the tombstone) already here. With `revive`, a tombstone
   * gives way whatever its time: the person asked for this device's conversations to be put back.
   */
  put(id: string, body: string, updated: number, scope = '', revive = false): PutResult {
    const it = this.item(id);
    if (it && it.updated >= updated && !(revive && it.deleted)) return { stored: false, updated: it.updated, deleted: it.deleted, seq: it.seq };
    const size = new TextEncoder().encode(body).length;
    if (size > this.limits.maxItem) return { error: 'too_large', most: this.limits.maxItem };
    const use = this.usage();
    const had = it && !it.deleted ? it.size : 0;
    const isNew = !it || it.deleted;
    if (use.bytes - had + size > this.limits.maxTotal || (isNew && use.items >= this.limits.maxItems)) return { error: 'quota', usage: use };
    // the pieces and the row that describes them, together: a conversation is never left half replaced
    const seq = this.atomic(() => {
      const next = this.next();
      this.sql.exec('DELETE FROM parts WHERE id = ?', id);
      pieces(body, this.limits.chunk).forEach((data, n) => this.sql.exec('INSERT INTO parts (id, n, data) VALUES (?, ?, ?)', id, n, data));
      this.sql.exec(
        'INSERT INTO items (id, scope, updated, deleted, size, seq) VALUES (?, ?, ?, 0, ?, ?) ' +
          'ON CONFLICT(id) DO UPDATE SET scope = excluded.scope, updated = excluded.updated, deleted = 0, size = excluded.size, seq = excluded.seq',
        id,
        scope,
        updated,
        size,
        next,
      );
      return next;
    });
    return { stored: true, updated, seq };
  }

  /** Delete a conversation if the deletion is newer than what is here: its text goes, a tombstone stays. */
  remove(id: string, updated: number): RemoveResult {
    return this.atomic(() => this.removeOne(id, updated));
  }

  private removeOne(id: string, updated: number): RemoveResult {
    const it = this.item(id);
    if (it && it.updated >= updated) return { stored: false, updated: it.updated, deleted: it.deleted, seq: it.seq };
    const seq = this.next();
    this.sql.exec('DELETE FROM parts WHERE id = ?', id);
    this.sql.exec(
      'INSERT INTO items (id, updated, deleted, size, seq) VALUES (?, ?, 1, 0, ?) ' +
        'ON CONFLICT(id) DO UPDATE SET updated = excluded.updated, deleted = 1, size = 0, seq = excluded.seq',
      id,
      updated,
      seq,
    );
    return { stored: true, updated, deleted: true, seq };
  }

  /**
   * Delete every conversation last changed before `updated` (one changed later, elsewhere, stays); with a scope,
   * only that chat's or that chart's.
   */
  removeAll(updated: number, scope?: string): { removed: number; updated: number } {
    const rows =
      scope === undefined
        ? this.sql.exec('SELECT id FROM items WHERE deleted = 0 AND updated < ?', updated)
        : this.sql.exec('SELECT id FROM items WHERE deleted = 0 AND updated < ? AND scope = ?', updated, scope);
    const ids = rows.toArray().map((r) => String(r.id));
    // all of them or none: "delete my history" is not left half done
    this.atomic(() => {
      for (const id of ids) this.removeOne(id, updated);
    });
    return { removed: ids.length, updated };
  }

  /** Drop the tombstones past their time. */
  prune(now: number): void {
    this.sql.exec('DELETE FROM items WHERE deleted = 1 AND updated < ?', now - this.limits.tombstoneDays * DAY);
  }
}

/** A request's body as text, or null when it is larger than `most` bytes. Throws on bytes that are not UTF-8. */
async function bodyText(request: Request, most: number): Promise<string | null> {
  if (Number(request.headers.get('Content-Length') || '0') > most) return null;
  const buffer = await request.arrayBuffer();
  if (buffer.byteLength > most) return null;
  return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
}

const validTime = (updated: number, now: number): boolean => Number.isSafeInteger(updated) && updated > 0 && updated <= now + DAY;

/** /api/me/…, for the person whose store this is. */
export async function historyApi(request: Request, url: URL, store: HistoryCore, now: number, limits: HistoryLimits = HISTORY_LIMITS): Promise<Response> {
  const what = url.pathname.match(ROUTE)?.[1];
  if (!what) return json({ error: 'not_found' }, 404);
  const method = request.method;

  if (what === 'sync') {
    if (method !== 'GET') return json({ error: 'method' }, 405);
    const since = Number(url.searchParams.get('since') || '0');
    return json(store.list(Number.isSafeInteger(since) && since > 0 ? since : 0));
  }

  if (what === 'conversations') {
    // every conversation at once: "delete my history from my account"
    if (method !== 'DELETE') return json({ error: 'method' }, 405);
    const updated = Number(url.searchParams.get('updated'));
    if (!validTime(updated, now)) return json({ error: 'updated', now }, 400);
    const scope = url.searchParams.get('scope');
    if (scope !== null && scope.length > MOST_SCOPE) return json({ error: 'scope' }, 400);
    return json({ ...store.removeAll(updated, scope ?? undefined), usage: store.usage() });
  }
  const id = url.searchParams.get('id') ?? '';
  if (!ID.test(id)) return json({ error: 'id' }, 400);

  if (method === 'GET') {
    const got = store.get(id);
    if (!got) return json({ error: 'not_found' }, 404);
    // the stored JSON is passed on as it is: it was parsed and checked when it was kept
    return new Response(`{"updated":${got.updated},"conversation":${got.body}}`, {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }

  if (method === 'PUT') {
    let text: string | null;
    try {
      text = await bodyText(request, limits.maxItem + 4096);
    } catch {
      return json({ error: 'encoding' }, 400);
    }
    if (text === null) return json({ error: 'too_large', most: limits.maxItem }, 413);
    let sent: { updated?: unknown; conversation?: unknown; revive?: unknown };
    try {
      sent = JSON.parse(text) as { updated?: unknown; conversation?: unknown; revive?: unknown };
    } catch {
      return json({ error: 'json' }, 400);
    }
    const updated = Number(sent?.updated);
    if (!validTime(updated, now)) return json({ error: 'updated', now }, 400);
    const conversation = sent.conversation as { id?: unknown; turns?: unknown; chartHash?: unknown } | null | undefined;
    if (!conversation || typeof conversation !== 'object' || Array.isArray(conversation) || conversation.id !== id || !Array.isArray(conversation.turns)) {
      return json({ error: 'conversation' }, 400);
    }
    const scope = typeof conversation.chartHash === 'string' && conversation.chartHash.length <= MOST_SCOPE ? conversation.chartHash : '';
    const out = store.put(id, JSON.stringify(conversation), updated, scope, sent.revive === true);
    if ('error' in out) return json(out, out.error === 'quota' ? 507 : 413);
    if (out.stored) store.prune(now);
    return json({ ...out, usage: store.usage() });
  }

  if (method === 'DELETE') {
    const updated = Number(url.searchParams.get('updated'));
    if (!validTime(updated, now)) return json({ error: 'updated', now }, 400);
    return json({ ...store.remove(id, updated), usage: store.usage() });
  }

  return json({ error: 'method' }, 405);
}
