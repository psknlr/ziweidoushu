/**
 * One person's New Year reports and readings while they are written, and for a day after (worker.ts: ZixiNewYear, one
 * Durable Object an account, named `newyear:<account id>`).
 *
 * The chart is computed here, from the birth details the person sent, never from placements the page claims: the model
 * is given the engine's facts, and its answer is held against them (packages/core/src/newyear/report.ts) before
 * anything is charged. The order is always the same:
 *
 *   1. the ledger has reserved the free report or a credit (./newyear-ledger.ts), and the job is queued here;
 *   2. the alarm writes it: facts → model → check, and two more tries when the check finds something. There is no
 *      limit on how long the text is. One call to the model has one (the relay's, its thinking included), and so has
 *      one alarm; an answer that stops at either, or breaks off, is kept (ny_draft) and written on from there;
 *   3. the result is stored, and only then is the ledger told to charge. A result the ledger no longer takes (its time
 *      ran out) is thrown away; a job that failed is released, and costs nothing.
 *
 * Clear inputs and relay credentials as soon as the answer is stored. Keep an undelivered
 * result during settlement, then give the owner 24 hours from delivery to retrieve it.
 * Nothing of either is logged.
 */
import {
  ZiweiEngine, checkReading, checkReport, jsonOf, newYearFacts, readingMessages, repairNote, reportMessages, type AreaId, type BirthInput, type ChatLine, type NewYearFacts,
  type NewYearReading, type NewYearReport, type ReadingAsk, type ReportLang, type TimeCertainty,
} from '@ziwei/core';
import type { Sql } from './history.js';
import { NEW_YEAR_RULES, type JobKind } from './newyear-ledger.js';

export const KEEP_MS = 24 * 3_600_000;
/** the longest one call to the model may take; what it wrote by then is kept and written on */
export const CALL_MS = 360_000;
/** how long it may think before its first word: then it is asked to write with the least thinking it does */
export const THINK_MS = 240_000;
/** and how long it may be silent */
export const SILENT_MS = 90_000;
/** No further call is begun in an alarm this old: the next alarm goes on. An alarm may run for 15 minutes in all. */
const ROUND_MS = 480_000;
/** The relay's own limit for one call, thinking included. */
export const CALL_TOKENS = 32_768;
/** Not a length for a text, which none comes near: a model that repeats itself without end is stopped here. */
const RUNAWAY = 400_000;
/** calls in a row that add nothing, and answers that do not hold, before it is given up */
const MOST_STUCK = 3;
const MOST_TRIES = 3;

/** What a job was asked: the chart's own details, and what to write about. */
export interface JobAsk {
  kind: JobKind;
  year: number;
  lang: ReportLang;
  input?: BirthInput;
  /** Used for a restored reading only after an exact match to this user's report proof. */
  restoredFacts?: NewYearFacts;
  preset: string;
  time: TimeCertainty;
  focus: AreaId;
  context?: string;
  /** for a reading: the report it belongs to, and the question */
  report?: string;
  reading?: ReadingAsk;
}
/** What the relay needs to know who asks: its pass for the person and the browser's own headers. Kept until the job ends. */
export interface JobAuth { pass: string; headers: Record<string, string> }

export type JobResult =
  | { kind: 'report'; lang: ReportLang; focus: AreaId; facts: NewYearFacts; report: NewYearReport; model: string; at: number }
  | { kind: 'reading'; lang: ReportLang; ask: ReadingAsk; facts: NewYearFacts; reading: NewYearReading; model: string; at: number };

export type Release = 'timeout' | 'model' | 'check' | 'pick_one' | 'sign_in' | 'busy' | 'payment';
export interface JobView {
  id: string;
  kind: JobKind;
  state: 'pending' | 'completed' | 'released';
  result?: JobResult;
  /** the server's copy is there until then */
  until?: number;
  reason?: Release;
  /** the question held several: which one? */
  pickOne?: string[];
  /** the relay's pass ended before the text did: it goes on when the page, which asks again, has a new one */
  needsPass?: true;
}

export class ModelError extends Error {
  constructor(readonly reason: Release) {
    super(reason);
  }
}

/** What one call wrote, thinking left out, and how it ended: by itself, at its limit, broken off, too slow, or stopped by the model service's filter. */
export interface Said { text: string; end: 'whole' | 'cut' | 'broken' | 'late' | 'filtered' }
type Line = { role: 'assistant'; content: string } | ChatLine;

export interface JobDeps {
  now(): number;
  /** One call to the model. `lean`: with the least thinking it does. Throws a ModelError when there is no answer to read. */
  ask(messages: Line[], auth: JobAuth, turn: string, lean: boolean): Promise<Said>;
  /** wait before a call that failed is made again */
  pause?(ms: number): Promise<void>;
  settle(id: string, state: 'completed' | 'released'): Promise<'ok' | 'ignored'>;
  lockPaid?(id: string): Promise<'ok' | 'ignored'>;
  /** Idempotent by job ID. A retry resolves the original debit, never a different one. */
  pay?(id: string): Promise<'ok' | 'failed' | 'pending'>;
  schedule(at: number): Promise<void>;
  model: string;
}

/** The chart of a job, the birthday's hour set aside when the person does not know it. */
export function factsOf(ask: Pick<JobAsk, 'input' | 'preset' | 'time' | 'year'>): NewYearFacts {
  if (!ask.input) throw new ModelError('check');
  const engine = new ZiweiEngine(ask.preset);
  const input: BirthInput = ask.time === 'unknown' ? { ...ask.input, hour: 12, minute: 0, useTrueSolarTime: false } : ask.input;
  return newYearFacts(engine, engine.fromBirth(input), ask.year, ask.time);
}

type Stage = 'queued' | 'held' | 'stored' | 'ready' | 'failed' | 'paid_queue' | 'paid_stored' | 'paying' | 'charged' | 'declined';
interface Row { id: string; kind: JobKind; ask: string | null; auth: string | null; stage: Stage; result: string | null; note: string | null; until: number; created: number }
/** A text on its way, kept between calls and alarms. */
interface Draft {
  text: string;
  /** calls answered */
  calls: number;
  /** calls in a row that added nothing */
  stuck: number;
  lean: boolean;
  tries: number;
  /** the last whole answer that did not hold, and why */
  note?: { answer: string; problems: string[] };
  /** new passes waited for */
  passes: number;
}
// In these stages until is a retry deadline, never permission to destroy the only copy.
const settling = new Set<Stage>(['paid_stored', 'paying', 'charged', 'declined']);

export class NewYearJobs {
  private readonly active = new Set<string>();
  constructor(
    private readonly sql: Sql,
    private readonly deps: JobDeps,
  ) {
    sql.exec('CREATE TABLE IF NOT EXISTS ny_work (id TEXT PRIMARY KEY, kind TEXT NOT NULL, ask TEXT, auth TEXT, stage TEXT NOT NULL, result TEXT, note TEXT, until INTEGER NOT NULL, created INTEGER NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS ny_draft (id TEXT PRIMARY KEY, paid INTEGER NOT NULL, draft TEXT NOT NULL)');
  }

  private draft(id: string): Draft {
    const r = this.sql.exec('SELECT draft FROM ny_draft WHERE id = ?', id).toArray()[0];
    return r ? (JSON.parse(String(r.draft)) as Draft) : { text: '', calls: 0, stuck: 0, lean: false, tries: 0, passes: 0 };
  }

  private keep(id: string, paid: boolean, draft: Draft): void {
    this.sql.exec('INSERT INTO ny_draft (id, paid, draft) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET draft = excluded.draft', id, paid ? 1 : 0, JSON.stringify(draft));
  }

  /** A new pass for a text that was waiting for one: it is written on. */
  async renew(id: string, auth: JobAuth): Promise<void> {
    if (this.row(id)?.stage !== 'held') return;
    const paid = Number(this.sql.exec('SELECT paid FROM ny_draft WHERE id = ?', id).toArray()[0]?.paid ?? 0) === 1;
    this.sql.exec("UPDATE ny_work SET stage = ?, auth = ? WHERE id = ? AND stage = 'held'", paid ? 'paid_queue' : 'queued', JSON.stringify(auth), id);
    await this.deps.schedule(this.deps.now());
  }

  private row(id: string): Row | null {
    const r = this.sql.exec('SELECT * FROM ny_work WHERE id = ?', id).toArray()[0];
    return r ? ({ ...r, until: Number(r.until) } as unknown as Row) : null;
  }

  async start(id: string, ask: JobAsk, auth: JobAuth, paid = false): Promise<void> {
    if (!this.row(id)) {
      if (paid && (ask.kind !== 'reading' || !this.deps.lockPaid || !this.deps.pay)) throw new Error('payment unavailable');
      const now = this.deps.now();
      this.sql.exec('INSERT INTO ny_work (id, kind, ask, auth, stage, until, created) VALUES (?, ?, ?, ?, ?, ?, ?)', id, ask.kind, JSON.stringify(ask), JSON.stringify(auth), paid ? 'paid_queue' : 'queued', now + KEEP_MS, now);
    }
    await this.deps.schedule(this.deps.now());
  }

  view(id: string): JobView | null {
    const r = this.row(id);
    if (r && settling.has(r.stage)) return { id, kind: r.kind, state: 'pending' };
    if (!r || r.until <= this.deps.now()) return null;
    if (r.stage === 'ready' && r.result) return { id, kind: r.kind, state: 'completed', result: JSON.parse(r.result) as JobResult, until: r.until };
    if (r.stage === 'failed') return { id, kind: r.kind, state: 'released', ...(r.note ? (JSON.parse(r.note) as Pick<JobView, 'reason' | 'pickOne'>) : {}) };
    return { id, kind: r.kind, state: 'pending', ...(r.stage === 'held' ? { needsPass: true as const } : {}) };
  }

  remove(id: string): void {
    // one still being written is left to end: what it draws on is given back or charged by how it ends
    this.sql.exec("DELETE FROM ny_work WHERE id = ? AND stage IN ('ready', 'failed')", id);
  }

  private async arm(): Promise<void> {
    // An alarm may have been scheduled for another submission while the model was running.
    const next = this.sql.exec("SELECT MIN(CASE WHEN stage IN ('queued','paid_queue','stored') THEN ? ELSE until END) AS n FROM ny_work", this.deps.now()).toArray()[0]?.n;
    if (typeof next === 'number' || typeof next === 'bigint') await this.deps.schedule(Number(next));
  }

  async run(): Promise<void> {
    const now = this.deps.now();
    this.sql.exec("DELETE FROM ny_work WHERE stage IN ('ready','failed','queued','held','paid_queue','stored') AND until <= ?", now);
    this.sql.exec('DELETE FROM ny_draft WHERE id NOT IN (SELECT id FROM ny_work WHERE ask IS NOT NULL)');
    const waiting = this.sql.exec("SELECT id FROM ny_work WHERE stage IN ('queued','paid_queue','stored') OR (stage IN ('paid_stored','paying','charged','declined') AND until <= ?) ORDER BY created", now).toArray();
    const ended = await Promise.allSettled(waiting.map(async ({ id }) => {
      if (typeof id !== 'string' || this.active.has(id)) return;
      this.active.add(id);
      try { await this.write(id); } finally { this.active.delete(id); }
    }));
    const failed = ended.find((e) => e.status === 'rejected');
    if (failed) throw failed.reason;
    await this.arm();
  }

  private async write(id: string): Promise<void> {
    const r = this.row(id);
    if (!r) return;
    if (r.stage === 'queued' || r.stage === 'paid_queue') {
      try {
        const paid = r.stage === 'paid_queue';
        const result = await this.compose(JSON.parse(r.ask ?? '{}') as JobAsk, JSON.parse(r.auth ?? '{}') as JobAuth, id, paid, Number(r.created));
        if (result === 'later') return; // what there is of it is kept, and the next alarm goes on
        if (result === 'held') return void this.sql.exec("UPDATE ny_work SET stage = 'held' WHERE id = ? AND stage = ?", id, r.stage);
        this.sql.exec('UPDATE ny_work SET stage = ?, result = ?, ask = NULL, auth = NULL, until = ? WHERE id = ? AND stage = ?',
          paid ? 'paid_stored' : 'stored', JSON.stringify(result), paid ? this.deps.now() : r.until, id, r.stage);
        this.sql.exec('DELETE FROM ny_draft WHERE id = ?', id);
      } catch (error) {
        const note = error instanceof PickOne ? { reason: 'pick_one' as const, pickOne: error.questions } : { reason: error instanceof ModelError ? error.reason : ('model' as const) };
        console.error('newyear', note.reason, error instanceof ModelError || error instanceof PickOne ? '' : error instanceof Error ? error.name : 'Error'); // never what was asked or written
        // ended here first, so that a ledger that cannot be told just now does not have it written again: its
        // reservation then runs out by itself
        this.fail(id, note);
        await this.deps.settle(id, 'released').catch(() => 'ignored');
        return;
      }
    }
    if (r.stage === 'paid_queue' || settling.has(r.stage)) return this.collect(id);
    const outcome = await this.deps.settle(id, 'completed');
    if (outcome === 'ok') this.sql.exec("UPDATE ny_work SET stage = 'ready', until = ? WHERE id = ?", this.deps.now() + KEEP_MS, id);
    // the ledger gave the reservation back in the meantime: it is not delivered, and not charged
    else this.fail(id, { reason: 'timeout' });
  }

  /** Persist the recovery point before each remote step. A lost reply never means failure. */
  private async collect(id: string): Promise<void> {
    const r = this.row(id);
    if (!r || !settling.has(r.stage)) return;
    const age = this.deps.now() - Number(r.created);
    const delay = age < 600_000 ? 12_000 : age < 3_600_000 ? 120_000 : 3_600_000;
    this.sql.exec('UPDATE ny_work SET until = ? WHERE id = ?', this.deps.now() + delay, id);
    await this.arm();
    if (r.stage === 'paid_stored') {
      const lock = await this.deps.lockPaid?.(id).catch(() => undefined);
      if (lock === 'ignored') return this.fail(id, { reason: 'timeout' });
      if (lock !== 'ok') return;
      this.sql.exec("UPDATE ny_work SET stage = 'paying' WHERE id = ? AND stage = 'paid_stored'", id);
    }
    if (this.row(id)?.stage === 'paying') {
      const debit = await this.deps.pay?.(id).catch(() => undefined);
      if (debit !== 'ok' && debit !== 'failed') return;
      if (debit === 'ok') this.sql.exec("UPDATE ny_work SET stage = 'charged' WHERE id = ? AND stage = 'paying'", id);
      else this.sql.exec("UPDATE ny_work SET stage = 'declined', result = NULL WHERE id = ? AND stage = 'paying'", id);
    }
    const stage = this.row(id)?.stage;
    if (stage !== 'charged' && stage !== 'declined') return;
    const outcome = await this.deps.settle(id, stage === 'charged' ? 'completed' : 'released').catch(() => undefined);
    if (outcome !== 'ok') return;
    if (stage === 'declined') return this.fail(id, { reason: 'payment' });
    this.sql.exec("UPDATE ny_work SET stage = 'ready', until = ? WHERE id = ? AND stage = 'charged'", this.deps.now() + KEEP_MS, id);
  }

  private fail(id: string, note: Pick<JobView, 'reason' | 'pickOne'>): void {
    this.sql.exec("UPDATE ny_work SET stage = 'failed', note = ?, result = NULL, ask = NULL, auth = NULL, until = ? WHERE id = ?", JSON.stringify(note), this.deps.now() + KEEP_MS, id);
    this.sql.exec('DELETE FROM ny_draft WHERE id = ?', id);
  }

  /**
   * The text, whole and held against the chart. 'later': this alarm has run long enough, and the next goes on from what
   * is kept. 'held': the relay's pass has ended, and the next one the page brings lets it go on.
   */
  private async compose(ask: JobAsk, auth: JobAuth, id: string, paid: boolean, created: number): Promise<JobResult | 'later' | 'held'> {
    const facts = ask.kind === 'reading' && ask.restoredFacts ? ask.restoredFacts : factsOf(ask);
    const reading = ask.reading;
    if (ask.kind === 'reading' && !reading) throw new ModelError('check');
    const asked: Line[] = reading
      ? readingMessages(facts, { ...reading, lang: ask.lang, ...(ask.context ? { context: ask.context } : {}) })
      : reportMessages(facts, { lang: ask.lang, focus: ask.focus, ...(ask.context ? { context: ask.context } : {}) });
    const began = this.deps.now();
    const d = this.draft(id);
    for (;;) {
      const now = this.deps.now();
      if (now - created >= NEW_YEAR_RULES.jobMs) throw new ModelError('timeout'); // the ledger has given it back by now
      if (now - began > ROUND_MS) return 'later';
      let said: Said;
      try {
        said = await this.deps.ask([
          ...asked,
          ...(d.note ? [{ role: 'assistant' as const, content: d.note.answer || '{}' }, { role: 'user' as const, content: repairNote(d.note.problems, ask.lang) }] : []),
          ...(d.text ? [{ role: 'assistant' as const, content: d.text }, { role: 'user' as const, content: WRITE_ON[ask.lang] }] : []),
        ], auth, id, d.lean || !!d.text);
      } catch (error) {
        // not one word of it yet: said at once. After that, what there is of it is worth another try
        const reason = error instanceof ModelError ? error.reason : 'model';
        if (!d.calls) throw error;
        if (reason === 'sign_in') {
          if (++d.passes > 2) throw error;
          this.keep(id, paid, d);
          return 'held';
        }
        if (++d.stuck >= MOST_STUCK) throw error;
        this.keep(id, paid, d);
        await (this.deps.pause ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))))(15_000);
        continue;
      }
      if (said.end === 'filtered') throw new ModelError('model');
      d.calls++;
      const text = joined(d.text, said.text);
      if (text.length > RUNAWAY) throw new ModelError('model');
      const { closed, safe } = scanned(text);
      // back to the last part that is whole, unless that would throw away a long one
      const kept = safe && text.length - safe < 4000 ? text.slice(0, safe) : text;
      const grew = kept.length > d.text.length;
      // it says that it is finished: then it is held against the chart, unless it plainly is not and can be written on
      const spoken = said.end === 'whole' && !!text.trim() && (!text.includes('{') || jsonOf(text) !== null || !grew);
      if (!closed && !spoken) {
        d.stuck = grew ? 0 : d.stuck + 1;
        if (d.stuck >= MOST_STUCK) throw new ModelError(said.end === 'late' ? 'timeout' : 'model');
        if (grew) d.text = kept;
        d.lean = true;
        this.keep(id, paid, d);
        continue;
      }
      const raw = jsonOf(text);
      const base = { lang: ask.lang, facts, model: this.deps.model, at: this.deps.now() };
      let problems: string[];
      if (reading) {
        const checked = checkReading(raw, facts, { ...reading, lang: ask.lang });
        if (checked.pickOne) throw new PickOne(checked.pickOne);
        if (checked.ok) return { kind: 'reading', ask: reading, reading: checked.ok, ...base };
        problems = checked.problems;
      } else {
        const checked = checkReport(raw, facts, { lang: ask.lang, focus: ask.focus });
        if (checked.ok) return { kind: 'report', focus: ask.focus, report: checked.ok, ...base };
        problems = checked.problems;
      }
      if (++d.tries >= MOST_TRIES) throw new ModelError('check');
      Object.assign(d, { note: { answer: text, problems }, text: '', stuck: 0 });
      this.keep(id, paid, d);
    }
  }
}

/** What the model is told when its answer stopped before its end. */
const WRITE_ON: Record<ReportLang, string> = {
  en: '[The JSON above stopped before it was finished. Go on from exactly its last character: write only the rest of the same object, as fully as it deserves, and close it. Repeat nothing, and add no opening words and no code fence.]',
  zh: '［上面的 JSON 还没有写完就停下了。请紧接最后一个字符往下写:只输出同一个对象余下的部分,该展开的照样写完整,最后把对象闭合。不要重复已写的内容,不要加开场白或代码围栏。］',
};

/** Whether a JSON object, as far as it is written, is closed; and where its last finished part ends (after a comma between parts). */
export function scanned(text: string): { closed: boolean; safe: number } {
  let depth = 0;
  let inside = false;
  let safe = 0;
  for (let i = Math.max(0, text.indexOf('{')); i < text.length; i++) {
    const c = text[i];
    if (inside) {
      if (c === '\\') i++;
      else if (c === '"') inside = false;
    } else if (c === '"') inside = true;
    else if (c === '{' || c === '[') depth++;
    else if (c === '}' || c === ']') {
      if (--depth === 0) return { closed: true, safe: i + 1 };
    } else if (c === ',' && depth > 0) safe = i + 1;
  }
  return { closed: false, safe };
}

/** What was written and what was written on after it, as one: a fence, a repeated end or a start from the beginning is not written twice. */
export function joined(written: string, next: string): string {
  if (!written) return next;
  const more = next.replace(/^\s*```(?:json)?[ \t]*\n?/i, '');
  const head = (t: string): string => t.slice(Math.max(0, t.indexOf('{'))).replace(/\s+/g, '').slice(0, 24);
  if (/^\s*\{/.test(more) && head(more) === head(written)) return more.length > written.length || scanned(more).closed ? more : written;
  for (let k = Math.min(2000, more.length, written.length); k >= 8; k--) if (written.endsWith(more.slice(0, k))) return written + more.slice(k);
  return /,\s*$/.test(written) ? written + more.replace(/^\s*,/, '') : written + more;
}

class PickOne extends Error {
  constructor(readonly questions: string[]) {
    super('pick_one');
  }
}

/**
 * A streamed chat call read to its end: what it wrote, thinking left out, and how it ended. What came before it stopped
 * is never thrown away. `heard` is told of every piece, and whether the answer itself has begun.
 */
export async function readAnswer(res: Response, signal?: AbortSignal, heard: (begun: boolean) => void = () => undefined): Promise<Said> {
  if (res.status === 401) throw new ModelError('sign_in');
  if (res.status === 429) throw new ModelError('busy');
  if (!res.ok || !res.body) throw new ModelError('model');
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let answer = '';
  let finish: string | null = null;
  let done = false;
  let failed = false;
  const text = (): string => answer.replace(/<think>[\s\S]*?<\/think>/g, '').replace(/^[\s\S]*<\/think>/, '').replace(/<think>[\s\S]*$/, '');
  const line = (raw: string): void => {
    if (done || !raw.startsWith('data:')) return;
    const data = raw.slice(5).trim();
    if (data === '[DONE]') return void (done = true);
    let event: { error?: unknown; choices?: { delta?: { content?: unknown }; finish_reason?: unknown }[] };
    try {
      event = JSON.parse(data) as typeof event;
    } catch {
      return; // a heartbeat
    }
    if (event.error) return void (done = failed = true);
    const choice = event.choices?.[0];
    const piece = choice?.delta?.content;
    if (typeof piece === 'string') answer += piece;
    if (typeof choice?.finish_reason === 'string') finish = choice.finish_reason;
  };
  let leave = (): void => undefined;
  const late = new Promise<never>((_, reject) => {
    leave = () => reject(new Error('late'));
    if (signal?.aborted) leave();
    else signal?.addEventListener('abort', leave, { once: true });
  });
  late.catch(() => undefined);
  let begun = false;
  try {
    while (!done) {
      const { done: ended, value } = await Promise.race([reader.read(), late]);
      if (ended) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const l of lines) line(l);
      if (!begun && answer) begun = !!text().trim();
      heard(begun);
      if (answer.length > RUNAWAY) break;
    }
    if (!done && buffer) line(buffer);
  } catch {
    failed = true;
  } finally {
    signal?.removeEventListener('abort', leave);
    void reader.cancel().catch(() => undefined);
  }
  const end = signal?.aborted ? 'late' : failed ? 'broken' : finish === 'content_filter' ? 'filtered' : finish === 'length' || finish === 'max_tokens' ? 'cut' : done || finish ? 'whole' : 'broken';
  return { text: text(), end };
}
