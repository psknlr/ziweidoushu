/**
 * One person's New Year reports and readings while they are written, and for a day after (worker.ts: ZixiNewYear, one
 * Durable Object an account, named `newyear:<account id>`).
 *
 * The chart is computed here, from the birth details the person sent, never from placements the page claims: the model
 * is given the engine's facts, and its answer is held against them (packages/core/src/newyear/report.ts) before
 * anything is charged. The order is always the same:
 *
 *   1. the ledger has reserved the free report or a credit (./newyear-ledger.ts), and the job is queued here;
 *   2. the alarm writes it: facts → model → check, and one more try when the check finds something;
 *   3. the result is stored, and only then is the ledger told to charge. A result the ledger no longer takes (its time
 *      ran out) is thrown away; a job that failed is released, and costs nothing.
 *
 * Kept: the birth details and what the person wrote, only until the job ends; the result, for 24 hours, for this person
 * only, so that a page that was closed can still fetch it. Then it is gone from here, and the copy is the person's own.
 * Nothing of either is logged.
 */
import {
  ZiweiEngine, checkReading, checkReport, jsonOf, newYearFacts, readingMessages, repairNote, reportMessages, type AreaId, type BirthInput, type ChatLine, type NewYearFacts,
  type NewYearReading, type NewYearReport, type ReadingAsk, type ReportLang, type TimeCertainty,
} from '@ziwei/core';
import type { Sql } from './history.js';
import type { JobKind } from './newyear-ledger.js';

export const KEEP_MS = 24 * 3_600_000;
/** the longest one call to the model may take */
export const CALL_MS = 200_000;
const MOST_ANSWER = 400_000;

/** What a job was asked: the chart's own details, and what to write about. */
export interface JobAsk {
  kind: JobKind;
  year: number;
  lang: ReportLang;
  input: BirthInput;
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

export type Release = 'timeout' | 'model' | 'check' | 'pick_one' | 'sign_in' | 'busy';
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
}

export class ModelError extends Error {
  constructor(readonly reason: Release) {
    super(reason);
  }
}

export interface JobDeps {
  now(): number;
  /** one call to the model: its whole answer, thinking left out */
  ask(messages: ({ role: 'assistant'; content: string } | ChatLine)[], auth: JobAuth, turn: string): Promise<string>;
  settle(id: string, state: 'completed' | 'released'): Promise<'ok' | 'ignored'>;
  schedule(at: number): Promise<void>;
  model: string;
}

/** The chart of a job, the birthday's hour set aside when the person does not know it. */
export function factsOf(ask: Pick<JobAsk, 'input' | 'preset' | 'time' | 'year'>): NewYearFacts {
  const engine = new ZiweiEngine(ask.preset);
  const input: BirthInput = ask.time === 'unknown' ? { ...ask.input, hour: 12, minute: 0, useTrueSolarTime: false } : ask.input;
  return newYearFacts(engine, engine.fromBirth(input), ask.year, ask.time);
}

type Stage = 'queued' | 'stored' | 'ready' | 'failed';
interface Row { id: string; kind: JobKind; ask: string | null; auth: string | null; stage: Stage; result: string | null; note: string | null; until: number }

export class NewYearJobs {
  constructor(
    private readonly sql: Sql,
    private readonly deps: JobDeps,
  ) {
    sql.exec('CREATE TABLE IF NOT EXISTS ny_work (id TEXT PRIMARY KEY, kind TEXT NOT NULL, ask TEXT, auth TEXT, stage TEXT NOT NULL, result TEXT, note TEXT, until INTEGER NOT NULL, created INTEGER NOT NULL)');
  }

  private row(id: string): Row | null {
    const r = this.sql.exec('SELECT * FROM ny_work WHERE id = ?', id).toArray()[0];
    return r ? ({ ...r, until: Number(r.until) } as unknown as Row) : null;
  }

  async start(id: string, ask: JobAsk, auth: JobAuth): Promise<void> {
    if (!this.row(id)) {
      const now = this.deps.now();
      this.sql.exec("INSERT INTO ny_work (id, kind, ask, auth, stage, until, created) VALUES (?, ?, ?, ?, 'queued', ?, ?)", id, ask.kind, JSON.stringify(ask), JSON.stringify(auth), now + KEEP_MS, now);
    }
    await this.deps.schedule(this.deps.now());
  }

  view(id: string): JobView | null {
    const r = this.row(id);
    if (!r || r.until <= this.deps.now()) return null;
    if (r.stage === 'ready' && r.result) return { id, kind: r.kind, state: 'completed', result: JSON.parse(r.result) as JobResult, until: r.until };
    if (r.stage === 'failed') return { id, kind: r.kind, state: 'released', ...(r.note ? (JSON.parse(r.note) as Pick<JobView, 'reason' | 'pickOne'>) : {}) };
    return { id, kind: r.kind, state: 'pending' };
  }

  remove(id: string): void {
    // one still being written is left to end: what it draws on is given back or charged by how it ends
    this.sql.exec("DELETE FROM ny_work WHERE id = ? AND stage IN ('ready', 'failed')", id);
  }

  /** The alarm: write what waits, then drop what is a day old. A throw has it run again (the platform's own retry). */
  async run(): Promise<void> {
    const waiting = this.sql.exec("SELECT id FROM ny_work WHERE stage IN ('queued', 'stored') ORDER BY created").toArray().map((r) => String(r.id));
    const ended = await Promise.allSettled(waiting.map((id) => this.write(id)));
    this.sql.exec('DELETE FROM ny_work WHERE until <= ?', this.deps.now());
    const next = this.sql.exec('SELECT MIN(until) AS n FROM ny_work').toArray()[0]?.n;
    const failed = ended.find((e) => e.status === 'rejected');
    if (failed) throw failed.reason;
    if (typeof next === 'number' || typeof next === 'bigint') await this.deps.schedule(Number(next));
  }

  private async write(id: string): Promise<void> {
    const r = this.row(id);
    if (!r) return;
    if (r.stage === 'queued') {
      try {
        const result = await this.compose(JSON.parse(r.ask ?? '{}') as JobAsk, JSON.parse(r.auth ?? '{}') as JobAuth, id);
        // the result first: from here on it can be read, and only then is it charged
        this.sql.exec("UPDATE ny_work SET stage = 'stored', result = ?, ask = NULL, auth = NULL WHERE id = ?", JSON.stringify(result), id);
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
    const outcome = await this.deps.settle(id, 'completed');
    if (outcome === 'ok') this.sql.exec("UPDATE ny_work SET stage = 'ready', until = ? WHERE id = ?", this.deps.now() + KEEP_MS, id);
    // the ledger gave the reservation back in the meantime: it is not delivered, and not charged
    else this.fail(id, { reason: 'timeout' });
  }

  private fail(id: string, note: Pick<JobView, 'reason' | 'pickOne'>): void {
    this.sql.exec("UPDATE ny_work SET stage = 'failed', note = ?, result = NULL, ask = NULL, auth = NULL, until = ? WHERE id = ?", JSON.stringify(note), this.deps.now() + KEEP_MS, id);
  }

  private async compose(ask: JobAsk, auth: JobAuth, id: string): Promise<JobResult> {
    const facts = factsOf(ask);
    const reading = ask.reading;
    if (ask.kind === 'reading' && !reading) throw new ModelError('check');
    const messages: ({ role: 'assistant'; content: string } | ChatLine)[] = reading
      ? readingMessages(facts, { ...reading, lang: ask.lang, ...(ask.context ? { context: ask.context } : {}) })
      : reportMessages(facts, { lang: ask.lang, focus: ask.focus, ...(ask.context ? { context: ask.context } : {}) });
    for (let tried = 0; tried < 2; tried++) {
      const answer = await this.deps.ask(messages, auth, id);
      const raw = jsonOf(answer);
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
      messages.push({ role: 'assistant', content: answer.slice(0, 40_000) || '{}' }, { role: 'user', content: repairNote(problems, ask.lang) });
    }
    throw new ModelError('check');
  }
}

class PickOne extends Error {
  constructor(readonly questions: string[]) {
    super('pick_one');
  }
}

/** The whole answer of a streamed chat call: its text, thinking left out. Throws when it broke off or was cut. */
export async function readAnswer(res: Response): Promise<string> {
  if (res.status === 401) throw new ModelError('sign_in');
  if (res.status === 429) throw new ModelError('busy');
  if (!res.ok || !res.body) throw new ModelError('model');
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let answer = '';
  let finish: string | null = null;
  let done = false;
  const line = (raw: string): void => {
    if (!raw.startsWith('data:')) return;
    const data = raw.slice(5).trim();
    if (data === '[DONE]') return void (done = true);
    let event: { error?: unknown; choices?: { delta?: { content?: unknown }; message?: { content?: unknown }; finish_reason?: unknown }[] };
    try {
      event = JSON.parse(data) as typeof event;
    } catch {
      return; // a heartbeat
    }
    if (event.error) throw new ModelError('model');
    const choice = event.choices?.[0];
    const piece = choice?.delta?.content;
    if (typeof piece === 'string') answer += piece;
    if (typeof choice?.finish_reason === 'string') finish = choice.finish_reason;
  };
  while (!done) {
    const { done: ended, value } = await reader.read();
    if (ended) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const l of lines) line(l);
    if (answer.length > MOST_ANSWER) {
      await reader.cancel();
      throw new ModelError('model');
    }
  }
  if (!done && buffer) line(buffer);
  const text = answer.replace(/<think>[\s\S]*?<\/think>/g, '').replace(/^[\s\S]*<\/think>/, '').trim();
  if (!text || (!done && !finish) || finish === 'length' || finish === 'content_filter') throw new ModelError('model');
  return text;
}
