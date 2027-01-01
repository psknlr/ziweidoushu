/**
 * The New Year edition's routes (cloud/zixi/README.md, "The New Year edition"):
 *
 *   GET    /api/newyear              whether it is on, for anyone (no sign-in): { year, campaignOn, generationOn, perReferral }
 *   POST   /api/newyear/read         a report or a reading asked for → { outcome, job, balance }
 *   GET    /api/newyear/jobs/{id}    the person's own job: pending, completed (with the result, for a day) or released
 *   DELETE /api/newyear/jobs/{id}    the server's copy dropped; with ?report=1, the report itself given up for good
 *
 * Every one but the first passes the Worker's own checks first (worker.ts: person). What the page may say is what is
 * asked and the birth details; the tier, the balance, the chart and the price are the server's. The person's questions
 * a day are neither asked nor touched.
 */
import { AREAS, PRESETS, outOfScope, type AreaId, type BirthInput, type NewYearFacts, type ReadingAsk, type ReadingKind } from '@ziwei/core';
import type { JobAsk, JobAuth, JobView } from './newyear-jobs.js';
import { JOB_ID, NEW_YEAR_RULES, type LedgerJob, type NewYearRules, type NewYearStatus, type StartResult } from './newyear-ledger.js';

export const NEW_YEAR = 2027;
export const MOST_READ = 48 * 1024;
const MOST = { context: 600, question: 300, passage: 8000, city: 80 } as const;

export interface NewYearEnv {
  /** each "on" or anything else for off: new invitations earn credits; credits are written; reports and readings are generated */
  NEWYEAR_CAMPAIGN?: string;
  NEWYEAR_GRANTS?: string;
  NEWYEAR_GENERATION?: string;
  /** credits for each new person invited */
  NEWYEAR_PER_REFERRAL?: string;
}

export function newYearRules(env: NewYearEnv): NewYearRules {
  const on = (v: string | undefined): boolean => (v ?? '').trim().toLowerCase() === 'on';
  const n = Number(env.NEWYEAR_PER_REFERRAL);
  return {
    ...NEW_YEAR_RULES,
    campaignOn: on(env.NEWYEAR_CAMPAIGN),
    grantsOn: on(env.NEWYEAR_GRANTS),
    generationOn: on(env.NEWYEAR_GENERATION),
    perReferral: env.NEWYEAR_PER_REFERRAL && Number.isInteger(n) && n >= 0 && n <= 100 ? n : NEW_YEAR_RULES.perReferral,
  };
}

type Data = Record<string, unknown>;
const isData = (v: unknown): v is Data => !!v && typeof v === 'object' && !Array.isArray(v);
const whole = (v: unknown, least: number, most: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= least && v <= most;
const real = (v: unknown, most: number): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= most;
const short = (v: unknown, most: number): string | null => (typeof v === 'string' && v.length <= most ? v.trim() : null);

/** Birth details as the engine takes them, each field looked at; null when any of them is not one. */
export function birthOf(v: unknown): BirthInput | null {
  if (!isData(v)) return null;
  const { year, month, day, hour, minute, gender, city, longitude, latitude, utcOffsetMinutes } = v;
  if (!whole(year, 1900, NEW_YEAR) || !whole(month, 1, 12) || !whole(day, 1, 31) || !whole(hour, 0, 23) || (gender !== 'male' && gender !== 'female')) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1) return null; // 31 April
  if (minute !== undefined && !whole(minute, 0, 59)) return null;
  if (city !== undefined && short(city, MOST.city) === null) return null;
  if ((longitude !== undefined && !real(longitude, 180)) || (latitude !== undefined && !real(latitude, 90))) return null;
  if (utcOffsetMinutes !== undefined && !whole(utcOffsetMinutes, -840, 840)) return null;
  for (const flag of ['useTrueSolarTime', 'fixLeap', 'applyChinaDst'] as const) if (v[flag] !== undefined && typeof v[flag] !== 'boolean') return null;
  return {
    year, month, day, hour, gender,
    ...(minute !== undefined ? { minute } : {}),
    ...(city ? { city: String(city).trim() } : {}),
    ...(longitude !== undefined ? { longitude } : {}),
    ...(latitude !== undefined ? { latitude } : {}),
    ...(utcOffsetMinutes !== undefined ? { utcOffsetMinutes } : {}),
    ...(v.useTrueSolarTime !== undefined ? { useTrueSolarTime: v.useTrueSolarTime as boolean } : {}),
    ...(v.fixLeap !== undefined ? { fixLeap: v.fixLeap as boolean } : {}),
    ...(v.applyChinaDst !== undefined ? { applyChinaDst: v.applyChinaDst as boolean } : {}),
  };
}

const isArea = (v: unknown): v is AreaId => (AREAS as readonly unknown[]).includes(v);

/** What the page asked, each part looked at; or the reason it is refused. */
export function askOf(body: unknown): { id: string; ask: JobAsk } | { error: string; scope?: string } {
  if (!isData(body)) return { error: 'body' };
  const id = String(body.requestId ?? '');
  if (!JOB_ID.test(id)) return { error: 'request_id' };
  const kind = body.type;
  if (kind !== 'report' && kind !== 'reading') return { error: 'type' };
  const input = birthOf(body.input);
  const restored = kind === 'reading' && body.input === undefined && isData(body.restoredFacts);
  if (!input && !restored) return { error: 'birth' };
  if (input && body.restoredFacts !== undefined) return { error: 'birth' };
  const preset = String(body.preset ?? '');
  if (!Object.hasOwn(PRESETS, preset)) return { error: 'preset' };
  if (body.lang !== 'en' && body.lang !== 'zh') return { error: 'lang' };
  if (body.time !== 'exact' && body.time !== 'approximate' && body.time !== 'unknown') return { error: 'time' };
  if (!isArea(body.focus)) return { error: 'focus' };
  const context = body.context === undefined ? '' : short(body.context, MOST.context);
  if (context === null) return { error: 'context' };
  // someone in danger is not written a letter about their year
  if (outOfScope(context) === 'crisis') return { error: 'out_of_scope', scope: 'crisis' };
  const ask: JobAsk = { kind, year: NEW_YEAR, lang: body.lang, ...(input ? { input } : { restoredFacts: body.restoredFacts as NewYearFacts }), preset, time: body.time, focus: body.focus, ...(context ? { context } : {}) };
  if (kind === 'report') return { id, ask };

  const report = String(body.reportId ?? '');
  if (!JOB_ID.test(report)) return { error: 'report_id' };
  const r = body.reading;
  if (!isData(r) || (r.kind !== 'topic' && r.kind !== 'month' && r.kind !== 'followup')) return { error: 'reading' };
  const question = short(r.question, MOST.question);
  const passage = r.passage === undefined ? '' : short(r.passage, MOST.passage);
  if (!question || passage === null) return { error: 'question' };
  if (r.kind === 'topic' && !isArea(r.area)) return { error: 'area' };
  if (r.kind === 'month' && !whole(r.month, 1, 12)) return { error: 'month' };
  if (r.kind === 'followup' && !passage) return { error: 'passage' };
  const scope = outOfScope(question);
  if (scope) return { error: 'out_of_scope', scope };
  const reading: ReadingAsk = { kind: r.kind as ReadingKind, question, ...(isArea(r.area) ? { area: r.area } : {}), ...(whole(r.month, 1, 12) && r.kind === 'month' ? { month: r.month } : {}), ...(passage ? { passage } : {}) };
  return { id, ask: { ...ask, report, reading } };
}

const hex = (bytes: ArrayBuffer): string => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
const digest = async (value: unknown): Promise<string> => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(value))));

/** The same details in the same order whatever order they came in: birthOf builds them so. */
const proof = (id: string, facts: NewYearFacts, preset: string, time: string) =>
  digest(['report-facts-v1', NEW_YEAR, id, preset, time, facts]);
export const profileDigest = (ask: JobAsk): Promise<string> => ask.restoredFacts && ask.report
  ? proof(ask.report, ask.restoredFacts, ask.preset, ask.time)
  : digest([ask.input, ask.preset, ask.time, ask.year]);
export const askDigest = (ask: JobAsk): Promise<string> => digest(ask);

const json = (data: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(data), { status, headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

export interface NewYearDeps {
  user: string;
  unlimited: boolean;
  /** Absent by default. The account's reading balance must be confirmed by the server. */
  canPay?(): Promise<boolean>;
  /** one of the ledger's operations (promo.ts, /newyear/…) */
  ledger<T>(op: string, body: Record<string, unknown>): Promise<T>;
  /** the person's own job object */
  jobs(method: 'GET' | 'POST' | 'DELETE', id: string, body?: unknown): Promise<Response>;
  /** the relay's pass for the person, and the headers it reads; null: the session has ended */
  auth(): Promise<JobAuth | null>;
}

const down = (where: string, error: unknown): Response => {
  console.error('newyear', where, error instanceof Error ? error.name : 'Error'); // never the request: it carries birth details
  return json({ error: 'unavailable' }, 503, { 'Retry-After': '10' });
};

/** The HTTP status of an outcome: a refusal that the page explains is not an error of the request. */
const STATUS: Record<StartResult['outcome'], number> = {
  ok: 202, reuse: 200, gift_unavailable: 200, report_required: 200, invite_required: 200, id_conflict: 409, profile_changed: 409, busy: 429, generation_off: 503,
};

// Preflight never reserves a job or talks to Alipay. No digest leaves the server.
export async function matchReport(request: Request, deps: NewYearDeps): Promise<Response> {
  try {
    const raw = await request.text();
    if (raw.length > MOST_READ) return json({ error: 'too_large' }, 413);
    const v: unknown = JSON.parse(raw);
    if (!isData(v) || typeof v.reportId !== 'string' || !JOB_ID.test(v.reportId) ||
        typeof v.preset !== 'string' || typeof v.time !== 'string') return json({ error: 'fields' }, 400);
    const input = birthOf(v.input);
    const restored = !input && isData(v.restoredFacts);
    if (!input && !restored) return json({ error: 'fields' }, 400);
    const hash = restored ? await proof(v.reportId, v.restoredFacts as NewYearFacts, v.preset, v.time)
      : await digest([input, v.preset, v.time, NEW_YEAR]);
    const match = await deps.ledger<{ ok: boolean }>('newyear/matches', { id: v.reportId, digest: hash, restored });
    return json({ matched: match.ok });
  } catch (error) {
    return error instanceof SyntaxError ? json({ error: 'body' }, 400) : down('match', error);
  }
}

export async function newYearRead(request: Request, deps: NewYearDeps): Promise<Response> {
  const raw = await request.text();
  if (raw.length > MOST_READ) return json({ error: 'too_large' }, 413);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: 'body' }, 400);
  }
  const asked = askOf(body);
  if ('error' in asked) return json(asked, asked.error === 'out_of_scope' ? 422 : 400);
  const { id, ask } = asked;
  let started: StartResult;
  try {
    const claim = { id, kind: ask.kind, digest: await askDigest(ask), profile: await profileDigest(ask), restored: !!ask.restoredFacts, ...(ask.report ? { report: ask.report } : {}) };
    started = await deps.ledger<StartResult>('newyear/start', claim);
    if (started.outcome === 'invite_required' && ask.kind === 'reading' && !deps.unlimited &&
        isData(body) && body.usePaid === true && await deps.canPay?.() === true) {
      // Recheck the report, grants, concurrency and request identity in one ledger transaction.
      started = await deps.ledger<StartResult>('newyear/start', { ...claim, paid: true });
    }
  } catch (error) {
    return down('ledger', error);
  }
  // the balance under a name of its own: "status" is the page's word for the HTTP status
  const said = { outcome: started.outcome, job: started.job ? { id: started.job.id, kind: started.job.kind, state: started.job.state, basis: started.job.basis, report: started.job.report, at: started.job.at } : null, balance: started.status };
  if (started.outcome !== 'ok') return json(said, STATUS[started.outcome]);
  // reserved: from here on, whatever stops the job from being queued gives it back
  const giveBack = async (): Promise<void> => {
    try {
      await deps.ledger('newyear/settle', { id, state: 'released' });
    } catch (error) {
      console.error('newyear release', error instanceof Error ? error.name : 'Error'); // its time runs out by itself
    }
  };
  let paidDispatch = false;
  try {
    const auth = await deps.auth();
    if (!auth) {
      await giveBack();
      return json({ error: 'sign_in' }, 401);
    }
    paidDispatch = started.job?.basis === 'paid';
    const queued = await deps.jobs('POST', id, { ask, auth, paid: paidDispatch });
    if (!queued.ok) throw new Error(`jobs ${queued.status}`);
  } catch (error) {
    // The job may already be running. A lost acknowledgement must not release a locked
    // debit. Poll this reservation by ID. If never queued it will expire before payment.
    if (paidDispatch) return json(said, 202);
    await giveBack();
    return down('queue', error);
  }
  return json(said, 202);
}

export async function newYearJob(method: string, id: string, forGood: boolean, deps: NewYearDeps): Promise<Response> {
  if (!JOB_ID.test(id)) return json({ error: 'not_found' }, 404);
  if (method !== 'GET' && method !== 'DELETE') return json({ error: 'method' }, 405);
  try {
    // whose job it is, the ledger says: another person's id is not found, whoever asks
    const { job } = await deps.ledger<{ job: LedgerJob | null }>('newyear/find', { id });
    if (!job) return json({ error: 'not_found' }, 404);
    if (method === 'DELETE') {
      if (forGood && !(await deps.ledger<{ ok: boolean }>('newyear/remove', { id })).ok)
        return json({ error: 'report_in_use' }, 409);
      const res = await deps.jobs('DELETE', id);
      if (!res.ok) throw new Error(`jobs ${res.status}`);
      return json({ ok: true });
    }
    const res = await deps.jobs('GET', id);
    if (!res.ok && res.status !== 404) throw new Error(`jobs ${res.status}`);
    const view = res.ok ? ((await res.json()) as JobView) : null;
    const base = { id, kind: job.kind, basis: job.basis, at: job.at };
    if (job.state === 'released') return json({ ...base, state: 'released', reason: view?.reason ?? 'timeout', ...(view?.pickOne ? { pickOne: view.pickOne } : {}) });
    // The ledger may have committed before its acknowledgement reached the job.
    if (job.basis === 'paid' && view?.state === 'pending' && !view.needsPass) return json({ ...base, state: 'pending' });
    // charged: the result, or, a day later, only that it was
    if (job.state === 'completed') {
      const result = view?.result;
      let restorable = false;
      if (job.kind === 'report' && result?.kind === 'report') {
        // Verifiable on another device without retaining or returning raw birth details.
        const hash = await proof(id, result.facts, result.facts.school.preset, result.facts.time);
        const binding = await deps.ledger<{ ok: boolean }>('newyear/bind', { id, digest: hash });
        if (!binding.ok) return json({ error: 'not_found' }, 404);
        restorable = true;
      }
      return json({ ...base, state: 'completed', ...(restorable ? { restorable } : {}), ...(result ? { result, until: view?.until } : { gone: true }) });
    }
    // a long text outlived the relay's pass: the person is here, so it gets a new one and is written on
    if (view?.needsPass) {
      const auth = await deps.auth();
      if (auth) await deps.jobs('POST', id, { renew: auth });
    }
    return json({ ...base, state: 'pending' });
  } catch (error) {
    return down('job', error);
  }
}

export const newYearPublic = (env: NewYearEnv): Response => {
  const { campaignOn, generationOn, perReferral } = newYearRules(env);
  return json({ year: NEW_YEAR, campaignOn, generationOn, perReferral });
};

export type { NewYearStatus };
