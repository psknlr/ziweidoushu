/**
 * The New Year edition's ledger (cloud/zixi/README.md, "The New Year edition").
 *
 * Every account has one free annual report, once, ever: not renewed by a new month, device, profile or school, nor by
 * deleting the report. Every new person who joins through someone's invitation while the campaign is on gives the one
 * who invited them reading credits (2), beside the questions a day the invitation gives anyway (./promo.ts). A credit
 * buys one in-depth reading and does not expire with the month. A super VIP generates without a limit; what they have
 * not used stays as it was.
 *
 * It lives in the same object and database as the invitations (worker.ts: ZixiPromo), so that an invitation and its
 * credits are one transaction. It keeps account ids, job ids, digests of what was asked, and what each job drew on.
 * Never a birth date, a question or a report: those are in the person's own object (./newyear-jobs.ts).
 *
 *   available = credits awarded − readings charged − readings under way
 *
 * A job is reserved when it is accepted, charged when its result can be read, and released when it fails or runs out
 * of time. Whatever is said of a job after that is ignored.
 */
import type { Atomic, Sql } from './history.js';

export interface NewYearRules {
  /** the campaign's name: an award is unique by it and the person invited */
  campaign: string;
  /** new invitations earn credits */
  campaignOn: boolean;
  /** awards are being written (paused on its own while the ledger is looked at) */
  grantsOn: boolean;
  /** reports and readings are being generated */
  generationOn: boolean;
  /** credits for each new person invited */
  perReferral: number;
  /** a generation not finished within this long is released, before any paid settlement */
  jobMs: number;
  /** jobs of one account under way at once */
  atOnce: number;
}
export const NEW_YEAR_RULES: NewYearRules = { campaign: 'ny2027', campaignOn: false, grantsOn: false, generationOn: false, perReferral: 2, jobMs: 45 * 60_000, atOnce: 3 };

export type JobKind = 'report' | 'reading';
/** The paid balance is held by the payment provider, separate from invitation credits. */
export type JobBasis = 'gift' | 'credit' | 'vip' | 'paid';
export type JobState = 'pending' | 'completed' | 'released';
export interface LedgerJob {
  id: string;
  kind: JobKind;
  basis: JobBasis;
  state: JobState;
  /** the report a reading belongs to */
  report: string | null;
  at: number;
}

export interface NewYearStatus {
  campaign: string;
  campaignOn: boolean;
  generationOn: boolean;
  perReferral: number;
  gift: 'ready' | 'held' | 'used';
  /** the newest report that was not deleted; null: none */
  report: string | null;
  hasReport: boolean;
  unlimited: boolean;
  earned: number;
  held: number;
  spent: number;
  available: number;
  /** jobs under way, oldest first */
  pending: LedgerJob[];
}

export type StartOutcome = 'ok' | 'reuse' | 'id_conflict' | 'gift_unavailable' | 'report_required' | 'invite_required' | 'profile_changed' | 'busy' | 'generation_off';
export interface StartResult { outcome: StartOutcome; job: LedgerJob | null; status: NewYearStatus }
export interface StartAsk {
  id: string;
  kind: JobKind;
  /** a digest of everything asked: the same id with another digest is another request */
  digest: string;
  /** a digest of the birth details, the school and the certainty of the time */
  profile: string;
  /** for a reading: the report it belongs to (absent: the newest) */
  report?: string;
  /** A verified snapshot is submitted instead of birth details. */
  restored?: boolean;
  /** Internal authorization after a balance check, never copied from the page. */
  paid?: boolean;
}

const num = (v: unknown): number => Number(v ?? 0);

export class NewYearLedger {
  constructor(
    private readonly sql: Sql,
    readonly rules: NewYearRules = NEW_YEAR_RULES,
    private readonly atomic: Atomic = (change) => change(),
  ) {
    sql.exec('CREATE TABLE IF NOT EXISTS ny_awards (campaign TEXT NOT NULL, invitee TEXT NOT NULL, referrer TEXT NOT NULL, credits INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (campaign, invitee))');
    sql.exec('CREATE INDEX IF NOT EXISTS ny_awards_by ON ny_awards (referrer)');
    sql.exec('CREATE TABLE IF NOT EXISTS ny_jobs (user TEXT NOT NULL, id TEXT NOT NULL, kind TEXT NOT NULL, basis TEXT NOT NULL, state TEXT NOT NULL, digest TEXT NOT NULL, profile TEXT NOT NULL, report TEXT, deleted INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL, until INTEGER NOT NULL, done INTEGER, PRIMARY KEY (user, id))');
    sql.exec('CREATE INDEX IF NOT EXISTS ny_jobs_live ON ny_jobs (user, state)');
    // Only a digest of the server-produced facts survives expiry of the report.
    sql.exec('CREATE TABLE IF NOT EXISTS ny_report_proof (user TEXT NOT NULL, id TEXT NOT NULL, digest TEXT NOT NULL, PRIMARY KEY (user,id))');
    // the rule itself, kept by the database: one free report an account, reserved or used
    sql.exec("CREATE UNIQUE INDEX IF NOT EXISTS ny_one_gift ON ny_jobs (user) WHERE basis = 'gift' AND state <> 'released'");
    sql.exec("CREATE UNIQUE INDEX IF NOT EXISTS ny_one_paid ON ny_jobs (user) WHERE basis = 'paid' AND state = 'pending'");
  }

  /** An invitation was accepted for the first time: called inside its transaction (promo.ts: claim). */
  award(invitee: string, referrer: string, now: number): void {
    if (!this.rules.campaignOn || !this.rules.grantsOn || this.rules.perReferral <= 0) return;
    this.sql.exec('INSERT INTO ny_awards (campaign, invitee, referrer, credits, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(campaign, invitee) DO NOTHING', this.rules.campaign, invitee, referrer, this.rules.perReferral, now);
  }

  private count(where: string, ...args: unknown[]): number {
    return num(this.sql.exec(`SELECT COUNT(*) AS n FROM ny_jobs WHERE ${where}`, ...args).toArray()[0]?.n);
  }

  private job(user: string, id: string): (LedgerJob & { digest: string; profile: string; deleted: boolean }) | null {
    const r = this.sql.exec('SELECT * FROM ny_jobs WHERE user = ? AND id = ?', user, id).toArray()[0];
    return r
      ? { id: String(r.id), kind: r.kind as JobKind, basis: r.basis as JobBasis, state: r.state as JobState, report: r.report === null ? null : String(r.report), at: num(r.at), digest: String(r.digest), profile: String(r.profile), deleted: num(r.deleted) === 1 }
      : null;
  }

  /** A paid job with until=0 is already settling. A clock cannot tell if a debit succeeded. */
  private sweep(user: string, now: number): void {
    this.sql.exec("UPDATE ny_jobs SET state = 'released', done = ? WHERE user = ? AND state = 'pending' AND until <= ? AND NOT (basis = 'paid' AND until = 0)", now, user, now);
  }

  private view(user: string, unlimited: boolean): NewYearStatus {
    const earned = num(this.sql.exec('SELECT SUM(credits) AS n FROM ny_awards WHERE referrer = ?', user).toArray()[0]?.n);
    const held = this.count("user = ? AND basis = 'credit' AND state = 'pending'", user);
    const spent = this.count("user = ? AND basis = 'credit' AND state = 'completed'", user);
    const gift = this.sql.exec("SELECT state FROM ny_jobs WHERE user = ? AND basis = 'gift' AND state <> 'released'", user).toArray()[0]?.state;
    const report = this.sql.exec("SELECT id FROM ny_jobs WHERE user = ? AND kind = 'report' AND state = 'completed' AND deleted = 0 ORDER BY done DESC, at DESC LIMIT 1", user).toArray()[0];
    const pending = this.sql.exec("SELECT id, kind, basis, state, report, at FROM ny_jobs WHERE user = ? AND state = 'pending' ORDER BY at", user).toArray();
    return {
      campaign: this.rules.campaign,
      campaignOn: this.rules.campaignOn,
      generationOn: this.rules.generationOn,
      perReferral: this.rules.perReferral,
      gift: gift === 'pending' ? 'held' : gift === 'completed' ? 'used' : 'ready',
      report: report ? String(report.id) : null,
      hasReport: !!report,
      unlimited,
      earned,
      held,
      spent,
      available: earned - spent - held,
      pending: pending.map((r) => ({ id: String(r.id), kind: r.kind as JobKind, basis: r.basis as JobBasis, state: 'pending', report: r.report === null ? null : String(r.report), at: num(r.at) })),
    };
  }

  status(user: string, unlimited: boolean, now: number): NewYearStatus {
    return this.atomic(() => {
      this.sweep(user, now);
      return this.view(user, unlimited);
    });
  }

  /**
   * A report or a reading asked for: accepted, and what it draws on reserved, or refused with nothing changed. The same
   * request asked again answers with the job it already is, whatever became of it.
   */
  start(user: string, ask: StartAsk, unlimited: boolean, now: number): StartResult {
    return this.atomic(() => {
      this.sweep(user, now);
      const end = (outcome: StartOutcome, job: LedgerJob | null = null): StartResult => ({ outcome, job, status: this.view(user, unlimited) });
      const known = this.job(user, ask.id);
      if (known) return known.digest === ask.digest && known.kind === ask.kind ? end('reuse', known) : end('id_conflict', known);
      if (!this.rules.generationOn) return end('generation_off');
      const now_ = this.view(user, unlimited);
      let basis: JobBasis = 'vip';
      let report: string | null = null;
      let profile = ask.profile;
      if (ask.kind === 'report') {
        if (!unlimited) {
          if (now_.gift !== 'ready') {
            // the report asked for second is the one that is there, or on its way
            const first = this.sql.exec("SELECT id FROM ny_jobs WHERE user = ? AND basis = 'gift' AND state <> 'released'", user).toArray()[0];
            return end('gift_unavailable', first ? this.job(user, String(first.id)) : null);
          }
          basis = 'gift';
        }
      } else {
        report = ask.report ?? now_.report;
        const of = report ? this.job(user, report) : null;
        if (!of || of.kind !== 'report' || of.state !== 'completed' || of.deleted) return end('report_required');
        // a reading is of the chart its report was of, and of no other
        if (ask.restored ? !this.hasProof(user, report!, ask.profile) : of.profile !== ask.profile) return end('profile_changed');
        profile = of.profile; // settlement always locks against the original report
        if (!unlimited) {
          if (now_.available > 0) basis = 'credit';
          else {
            if (ask.paid !== true || !ask.report || now_.available !== 0) return end('invite_required');
            if (now_.pending.some((job) => job.basis === 'paid')) return end('busy');
            basis = 'paid';
          }
        }
      }
      if (now_.pending.length >= this.rules.atOnce) return end('busy');
      this.sql.exec("INSERT INTO ny_jobs (user, id, kind, basis, state, digest, profile, report, at, until) VALUES (?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?)", user, ask.id, ask.kind, basis, ask.digest, profile, report, now, now + this.rules.jobMs);
      return end('ok', this.job(user, ask.id));
    });
  }

  /** Only the job owner calls this after storing a checked reading. Safe to repeat on a lost reply. */
  lockPaid(user: string, id: string, now: number): 'ok' | 'ignored' {
    return this.atomic(() => {
      this.sweep(user, now);
      const job = this.job(user, id);
      if (job?.basis !== 'paid' || job.kind !== 'reading' || job.state !== 'pending') return 'ignored';
      if (this.count('user = ? AND id = ? AND until = 0', user, id)) return 'ok';
      const report = job.report && this.job(user, job.report);
      if (!report || report.deleted || report.state !== 'completed' || report.profile !== job.profile) {
        this.sql.exec("UPDATE ny_jobs SET state = 'released', done = ? WHERE user = ? AND id = ?", now, user, id);
        return 'ignored';
      }
      this.sql.exec('UPDATE ny_jobs SET until = 0 WHERE user = ? AND id = ?', user, id);
      return 'ok';
    });
  }

  /**
   * How a job ended: its result can be read (`completed`: charged), or it cannot (`released`: nothing is). The first
   * word stands; `ignored` for any after it, and for one that comes once the time ran out.
   */
  settle(user: string, id: string, state: 'completed' | 'released', now: number): 'ok' | 'ignored' {
    return this.atomic(() => {
      this.sweep(user, now);
      const known = this.job(user, id);
      // A lost completion acknowledgement must not strand a confirmed payment.
      if (known?.basis === 'paid' && known.state === state) return 'ok';
      if (!known || known.state !== 'pending') return 'ignored';
      if (known.basis === 'paid' && state === 'completed' && !this.count('user = ? AND id = ? AND until = 0', user, id)) return 'ignored';
      this.sql.exec("UPDATE ny_jobs SET state = ?, done = ? WHERE user = ? AND id = ? AND state = 'pending'", state, now, user, id);
      return 'ok';
    });
  }

  find(user: string, id: string, now: number): LedgerJob | null {
    return this.atomic(() => {
      this.sweep(user, now);
      return this.job(user, id);
    });
  }

  /** Called internally only when serving a completed result from the owner's object. */
  bind(user: string, id: string, digest: string): boolean {
    const report = this.job(user, id);
    if (!report || report.kind !== 'report' || report.deleted || report.state !== 'completed') return false;
    this.sql.exec('INSERT INTO ny_report_proof (user, id, digest) VALUES (?, ?, ?) ON CONFLICT(user,id) DO NOTHING', user, id, digest);
    return this.matches(user, id, digest, true);
  }

  matches(user: string, id: string, digest: string, restored: boolean): boolean {
    const report = this.job(user, id);
    if (!report || report.kind !== 'report' || report.deleted || report.state !== 'completed') return false;
    return restored ? this.hasProof(user, id, digest)
      : report.profile === digest;
  }

  private hasProof(user: string, id: string, digest: string): boolean {
    return this.sql.exec('SELECT digest FROM ny_report_proof WHERE user = ? AND id = ?', user, id).toArray()[0]?.digest === digest;
  }

  /** The person deleted a report: it can no longer be read from, and the free one does not come back. */
  remove(user: string, id: string): boolean {
    const known = this.job(user, id);
    if (!known || known.kind !== 'report' || known.state !== 'completed') return false;
    // A second device must not delete the parent report while settlement is locked.
    if (this.count("user = ? AND report = ? AND basis = 'paid' AND state = 'pending' AND until = 0", user, id)) return false;
    this.sql.exec('DELETE FROM ny_report_proof WHERE user = ? AND id = ?', user, id);
    this.sql.exec('UPDATE ny_jobs SET deleted = 1 WHERE user = ? AND id = ?', user, id);
    return true;
  }

  /**
   * The ledger looked over: people whose balance is below zero, awards without the invitation they are for. Both lists
   * are empty in a ledger that is right (README.md: "If something looks wrong").
   */
  audit(): { negative: string[]; orphans: string[] } {
    const negative = this.sql
      .exec("SELECT j.user AS user, COUNT(*) AS used, (SELECT COALESCE(SUM(credits), 0) FROM ny_awards a WHERE a.referrer = j.user) AS earned FROM ny_jobs j WHERE j.basis = 'credit' AND j.state <> 'released' GROUP BY j.user")
      .toArray().filter((r) => num(r.used) > num(r.earned)).map((r) => String(r.user));
    const orphans = this.sql.exec('SELECT invitee FROM ny_awards a WHERE NOT EXISTS (SELECT 1 FROM referrals r WHERE r.referee = a.invitee AND r.referrer = a.referrer)').toArray().map((r) => String(r.invitee));
    return { negative, orphans };
  }
}

const json = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const USER = /^usr_[0-9a-z]{26}$/;
export const JOB_ID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const DIGEST = /^[0-9a-f]{64}$/;

/**
 * The ledger's part of the object's own API (promo.ts: promoApi passes on every path that begins with /newyear/),
 * reached only by the Worker and by the person's own job object:
 *
 *   POST /newyear/status { user, unlimited }                                      → NewYearStatus
 *   POST /newyear/start  { user, unlimited, id, kind, digest, profile, report?, paid? } → StartResult
 *   POST /newyear/lock-paid { user, id }                                          → { outcome }
 *   POST /newyear/settle { user, id, state }                                      → { outcome }
 *   POST /newyear/find   { user, id }                                             → { job }
 *   POST /newyear/remove { user, id }                                             → { ok }
 */
export function newYearApi(path: string, body: Record<string, unknown>, ledger: NewYearLedger, now: number): Response {
  const user = String(body.user ?? '');
  if (!USER.test(user)) return json({ error: 'user' }, 400);
  const unlimited = body.unlimited === true;
  if (path === '/newyear/status') return json(ledger.status(user, unlimited, now));
  const id = String(body.id ?? '');
  if (!JOB_ID.test(id)) return json({ error: 'id' }, 400);
  switch (path) {
    case '/newyear/bind':
    case '/newyear/matches': {
      if (typeof body.digest !== 'string' || !DIGEST.test(body.digest)) return json({ error: 'digest' }, 400);
      return json({ ok: path === '/newyear/bind' ? ledger.bind(user, id, body.digest) : ledger.matches(user, id, body.digest, body.restored === true) });
    }
    case '/newyear/start': {
      const kind = body.kind;
      const digest = String(body.digest ?? '');
      const profile = String(body.profile ?? '');
      const report = body.report === undefined ? undefined : String(body.report);
      if ((kind !== 'report' && kind !== 'reading') || !DIGEST.test(digest) || !DIGEST.test(profile) || (report !== undefined && !JOB_ID.test(report))) return json({ error: 'body' }, 400);
      return json(ledger.start(user, { id, kind, digest, profile, ...(report ? { report } : {}), paid: body.paid === true, restored: body.restored === true && kind === 'reading' }, unlimited, now));
    }
    case '/newyear/lock-paid':
      return json({ outcome: ledger.lockPaid(user, id, now) });
    case '/newyear/settle':
      if (body.state !== 'completed' && body.state !== 'released') return json({ error: 'body' }, 400);
      return json({ outcome: ledger.settle(user, id, body.state, now) });
    case '/newyear/find':
      return json({ job: ledger.find(user, id, now) });
    case '/newyear/remove':
      return json({ ok: ledger.remove(user, id) });
    default:
      return json({ error: 'not_found' }, 404);
  }
}
