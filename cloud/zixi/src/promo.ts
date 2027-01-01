/**
 * Questions a day, and invitations (cloud/zixi/README.md, "Questions a day and invitations").
 *
 * A signed-in person may ask ZiXi's model (TaoChronos's Tao-R1) a few questions a day: `base` (3). For every new
 * person who joined through their invitation this calendar month, `perReferral` (2) more a day, for the rest of
 * that month. A super VIP of TaoChronos has no daily number here (the relay's own limits still apply).
 *
 * Days and months are Beijing time (UTC+8, no daylight saving): the day turns at midnight there, which is when the
 * people ZiXi is written for start a new day.
 *
 *  - A question is a turn: the page names every request of one question with the same id (X-Tao-Turn), so the
 *    rounds after the first (an answer written on after the output limit, the answer asked again without
 *    thinking, "Continue" on an unfinished answer) are not counted again that day. A question the model service
 *    refused, or that never reached it, is given back (`refund`).
 *  - An invitation is a short code of the person's own (`invite`), made the first time they ask for it and never
 *    changed. A person counts as invited (`claim`) once in their life, by one inviter, and only while their
 *    account is new: made no more than `newDays` (7) days before, by the account service's own record. Nobody
 *    invites themselves.
 *
 * One object holds all of it (worker.ts: ZixiPromo, named "promo"), so that a code, a person's invitation and the
 * day's count are each changed in one transaction. It keeps account ids, the codes, when each invitation was
 * accepted, and the ids of today's questions; never what was asked.
 */
import type { Atomic, Sql } from './history.js';
import { type NewYearLedger, newYearApi } from './newyear-ledger.js';

export interface PromoRules {
  /** questions a day without invitations */
  base: number;
  /** more a day, this month, for each person invited this month */
  perReferral: number;
  /** an account older than this many days cannot accept an invitation */
  newDays: number;
}

export const PROMO_RULES: PromoRules = { base: 3, perReferral: 2, newDays: 7 };

/** Beijing time's offset from UTC. */
const OFFSET = 8 * 3_600_000;
const DAY = 86_400_000;

/** The Beijing calendar day of a moment, YYYY-MM-DD. */
export const promoDay = (now: number): string => new Date(now + OFFSET).toISOString().slice(0, 10);
/** Its month, YYYY-MM. */
export const promoMonth = (now: number): string => promoDay(now).slice(0, 7);
/** When the next Beijing day begins, in milliseconds. */
export const nextDay = (now: number): number => Math.floor((now + OFFSET) / DAY) * DAY + DAY - OFFSET;

/** A code: 8 letters and digits that cannot be mistaken for each other (no 0/o, 1/l/i). */
const ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';
export const CODE = /^[2-9a-hjkmnp-z]{8}$/;
export const TURN = /^[A-Za-z0-9_-]{8,64}$/;
export const USER = /^usr_[0-9a-z]{26}$/;

export function newCode(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  // 31 letters: a byte below 248 (8 × 31) is taken, so that every letter is as likely as any other
  let code = '';
  while (code.length < 8) {
    for (const b of random(16)) {
      if (b < 248 && code.length < 8) code += ALPHABET[b % 31];
    }
  }
  return code;
}

export interface PromoStatus {
  day: string;
  month: string;
  /** questions counted today */
  used: number;
  /** today's number; null: none (a super VIP) */
  limit: number | null;
  /** how many are left today; null: no number */
  left: number | null;
  base: number;
  perReferral: number;
  /** people who accepted this person's invitation this month */
  referrals: number;
  /** when today's count starts again, in milliseconds */
  resetsAt: number;
}

export type Admission = PromoStatus & { ok: boolean; counted: boolean };

export type ClaimResult =
  | { ok: true; month: string }
  | { ok: false; error: 'unknown_code' | 'self' | 'already' | 'not_new' };

const num = (v: unknown): number => Number(v ?? 0);

export class PromoCore {
  constructor(
    private readonly sql: Sql,
    private readonly rules: PromoRules = PROMO_RULES,
    private readonly atomic: Atomic = (change) => change(),
    private readonly random?: (n: number) => Uint8Array,
    /** what an invitation accepted for the first time gives besides (./newyear-ledger.ts), in the same transaction */
    private readonly accepted?: (referee: string, referrer: string, now: number) => void,
  ) {
    sql.exec('CREATE TABLE IF NOT EXISTS invites (user TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, created INTEGER NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS referrals (referee TEXT PRIMARY KEY, referrer TEXT NOT NULL, month TEXT NOT NULL, at INTEGER NOT NULL)');
    sql.exec('CREATE INDEX IF NOT EXISTS referrals_by ON referrals (referrer, month)');
    sql.exec('CREATE TABLE IF NOT EXISTS asked (user TEXT NOT NULL, day TEXT NOT NULL, turn TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (user, day, turn))');
  }

  private referrals(user: string, month: string): number {
    return num(this.sql.exec('SELECT COUNT(*) AS n FROM referrals WHERE referrer = ? AND month = ?', user, month).toArray()[0]?.n);
  }

  private used(user: string, day: string): number {
    return num(this.sql.exec('SELECT COUNT(*) AS n FROM asked WHERE user = ? AND day = ?', user, day).toArray()[0]?.n);
  }

  /** This person's day as it stands; `unlimited`: a super VIP. */
  status(user: string, unlimited: boolean, now: number): PromoStatus {
    const day = promoDay(now);
    const month = day.slice(0, 7);
    const referrals = this.referrals(user, month);
    const used = this.used(user, day);
    const limit = unlimited ? null : this.rules.base + this.rules.perReferral * referrals;
    return {
      day,
      month,
      used,
      limit,
      left: limit === null ? null : Math.max(0, limit - used),
      base: this.rules.base,
      perReferral: this.rules.perReferral,
      referrals,
      resetsAt: nextDay(now),
    };
  }

  /**
   * A request of the question `turn`: let through or not. The question's first request today counts it (`counted`);
   * a later one of the same question is let through without counting it again, even when today's number is reached.
   */
  admit(user: string, turn: string, unlimited: boolean, now: number): Admission {
    return this.atomic(() => {
      const day = promoDay(now);
      // only today's questions are kept: a person's earlier days go the first time they ask on a new one
      this.sql.exec('DELETE FROM asked WHERE user = ? AND day <> ?', user, day);
      const known = this.sql.exec('SELECT 1 AS k FROM asked WHERE user = ? AND day = ? AND turn = ?', user, day, turn).toArray().length > 0;
      const before = this.status(user, unlimited, now);
      if (known) return { ...before, ok: true, counted: false };
      if (before.left !== null && before.left <= 0) return { ...before, ok: false, counted: false };
      this.sql.exec('INSERT INTO asked (user, day, turn, at) VALUES (?, ?, ?, ?)', user, day, turn, now);
      return { ...this.status(user, unlimited, now), ok: true, counted: true };
    });
  }

  /** A question counted on `day` that the model service did not take: it is not counted after all. */
  refund(user: string, turn: string, day: string): void {
    this.sql.exec('DELETE FROM asked WHERE user = ? AND day = ? AND turn = ?', user, day, turn);
  }

  /** This person's invitation code, made the first time it is asked for. */
  invite(user: string, now: number): string {
    return this.atomic(() => {
      const known = this.sql.exec('SELECT code FROM invites WHERE user = ?', user).toArray()[0];
      if (known) return String(known.code);
      for (;;) {
        const code = newCode(this.random);
        if (this.sql.exec('SELECT 1 AS k FROM invites WHERE code = ?', code).toArray().length) continue;
        this.sql.exec('INSERT INTO invites (user, code, created) VALUES (?, ?, ?)', user, code, now);
        return code;
      }
    });
  }

  /**
   * `referee` accepts the invitation `code`. `created`: when their account was made, by the account service's
   * record, in milliseconds.
   */
  claim(referee: string, code: string, created: number, now: number): ClaimResult {
    return this.atomic(() => {
      const owner = this.sql.exec('SELECT user FROM invites WHERE code = ?', code).toArray()[0];
      if (!owner) return { ok: false, error: 'unknown_code' } as const;
      const referrer = String(owner.user);
      if (referrer === referee) return { ok: false, error: 'self' } as const;
      if (this.sql.exec('SELECT 1 AS k FROM referrals WHERE referee = ?', referee).toArray().length) return { ok: false, error: 'already' } as const;
      if (!Number.isFinite(created) || created <= 0 || now - created > this.rules.newDays * DAY) return { ok: false, error: 'not_new' } as const;
      const month = promoMonth(now);
      this.sql.exec('INSERT INTO referrals (referee, referrer, month, at) VALUES (?, ?, ?, ?)', referee, referrer, month, now);
      this.accepted?.(referee, referrer, now);
      return { ok: true, month } as const;
    });
  }
}

const json = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

/**
 * The object's own API, reached only by the Worker (worker.ts), which has already checked who is asking:
 *
 *   POST /status  { user, unlimited }              → PromoStatus
 *   POST /invite  { user }                         → { code }
 *   POST /admit   { user, turn, unlimited }        → Admission
 *   POST /refund  { user, turn, day }              → { ok }
 *   POST /claim   { referee, code, created }       → ClaimResult
 *   POST /newyear/…                                → ./newyear-ledger.ts: newYearApi
 */
export async function promoApi(request: Request, core: PromoCore, now: number, newYear?: NewYearLedger): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'method' }, 405);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object') return json({ error: 'body' }, 400);
  const user = String(body.user ?? '');
  const path = new URL(request.url).pathname;
  if (newYear && path.startsWith('/newyear/')) return newYearApi(path, body, newYear, now);
  switch (path) {
    case '/status':
      if (!USER.test(user)) return json({ error: 'user' }, 400);
      return json(core.status(user, body.unlimited === true, now));
    case '/invite':
      if (!USER.test(user)) return json({ error: 'user' }, 400);
      return json({ code: core.invite(user, now) });
    case '/admit': {
      const turn = String(body.turn ?? '');
      if (!USER.test(user) || !TURN.test(turn)) return json({ error: 'user' }, 400);
      return json(core.admit(user, turn, body.unlimited === true, now));
    }
    case '/refund': {
      const turn = String(body.turn ?? '');
      const day = String(body.day ?? '');
      if (!USER.test(user) || !TURN.test(turn) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return json({ error: 'user' }, 400);
      core.refund(user, turn, day);
      return json({ ok: true });
    }
    case '/claim': {
      const referee = String(body.referee ?? '');
      const code = String(body.code ?? '').toLowerCase();
      if (!USER.test(referee) || !CODE.test(code)) return json({ ok: false, error: 'unknown_code' });
      return json(core.claim(referee, code, Number(body.created), now));
    }
    default:
      return json({ error: 'not_found' }, 404);
  }
}
