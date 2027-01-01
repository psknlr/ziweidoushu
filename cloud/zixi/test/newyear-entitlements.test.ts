/**
 * The New Year edition's acceptance tests: 29 cases and 122 steps designed with the edition (fixtures/), run here against
 * the real ledger and invitations over SQLite. After every step the whole account is compared, not only what changed.
 */
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, test } from 'vitest';
import type { Atomic, Sql } from '../src/history.js';
import { NEW_YEAR_RULES, NewYearLedger, type NewYearRules } from '../src/newyear-ledger.js';
import { PROMO_RULES, PromoCore } from '../src/promo.js';

interface Step { account: string; beijingMonth: string; input: { op: string; requestId?: string; profile?: string; invitee?: string; inviter?: string; ageMs?: number; to?: string }; expect: Record<string, unknown> & { outcome: string } }
interface Suite { caseCount: number; stepCount: number; cases: { id: string; title?: string; name?: string; steps: Step[] }[] }
const suite = JSON.parse(readFileSync(new URL('./fixtures/newyear-entitlements.json', import.meta.url), 'utf8')) as Suite;

const JAN = Date.UTC(2027, 0, 12, 2);
const FEB = Date.UTC(2027, 1, 1, 2);
const idOf = (letter: string): string => `usr_${letter.toLowerCase().repeat(26)}`;
const job = (n: string): string => `00000000-0000-4000-8000-${n.charCodeAt(0).toString(16).padStart(12, '0')}`;

function world() {
  const db = new DatabaseSync(':memory:');
  const sql: Sql = {
    exec(query, ...bindings) {
      const statement = db.prepare(query);
      if (/^\s*SELECT/i.test(query)) {
        const rows = statement.all(...(bindings as never[])) as Record<string, unknown>[];
        return { toArray: () => rows };
      }
      statement.run(...(bindings as never[]));
      return { toArray: () => [] };
    },
  };
  const atomic: Atomic = (change) => {
    db.exec('BEGIN');
    try {
      const out = change();
      db.exec('COMMIT');
      return out;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  };
  // a switch is a setting of the deploy: turned, the object starts again over the same data
  const open = (rules: NewYearRules) => {
    const ledger = new NewYearLedger(sql, rules, atomic);
    return { ledger, promo: new PromoCore(sql, PROMO_RULES, atomic, undefined, (referee, referrer, now) => ledger.award(referee, referrer, now)) };
  };
  return { open };
}

describe('the 29 entitlement cases', () => {
  test('all of them are here', () => {
    expect(suite.cases).toHaveLength(29);
    expect(suite.cases.reduce((n, c) => n + c.steps.length, 0)).toBe(122);
  });

  test.each(suite.cases.map((c) => [`${c.id} ${c.title ?? c.name ?? ''}`, c] as const))('%s', (_, c) => {
    const w = world();
    let rules: NewYearRules = { ...NEW_YEAR_RULES, campaignOn: true, grantsOn: true, generationOn: true };
    let { ledger, promo } = w.open(rules);
    let now = JAN;
    let turns = 0;
    const vip = new Set<string>();
    let last = '';
    c.steps.forEach((step, i) => {
      const { op, requestId = '', profile = 'p1', invitee = '', inviter = '', ageMs = 0 } = step.input;
      const user = idOf(step.account);
      const unlimited = () => vip.has(user);
      now += 1000;
      const start = (kind: 'report' | 'reading') => {
        last = requestId;
        return ledger.start(user, { id: job(requestId), kind, digest: `${kind}:${profile}`, profile }, unlimited(), now).outcome;
      };
      let outcome: string = 'ok';
      switch (op) {
        case 'startFull': outcome = start('report'); break;
        case 'startDetail': outcome = start('reading'); break;
        case 'complete': outcome = ledger.settle(user, job(requestId), 'completed', now); break;
        case 'fail': outcome = ledger.settle(user, job(requestId), 'released', now); break;
        case 'timeout':
          now += rules.jobMs;
          expect(ledger.find(user, job(requestId), now)?.state).toBe('released');
          break;
        case 'continue': outcome = ledger.find(user, job(last), now)?.state === 'pending' ? 'ok' : 'lost'; break;
        case 'deleteReport': outcome = ledger.remove(user, String(ledger.status(user, unlimited(), now).report)) ? 'ok' : 'none'; break;
        case 'chat': outcome = promo.admit(user, `turn-${turns++}`, unlimited(), now).ok ? 'ok' : 'daily_exhausted'; break;
        case 'claim': {
          const r = promo.claim(idOf(invitee), promo.invite(idOf(inviter), now), now - ageMs, now);
          outcome = r.ok ? 'ok' : r.error;
          break;
        }
        case 'nextMonth': now = FEB; break;
        case 'upgrade': vip.add(user); break;
        case 'expire': vip.delete(user); break;
        case 'campaignOff': case 'campaignOn':
          rules = { ...rules, campaignOn: op === 'campaignOn' };
          ({ ledger, promo } = w.open(rules));
          break;
        // nothing of these reaches the server: they must change nothing
        case 'reinstall': case 'share': case 'scan': case 'register': case 'switch': case 'reread': case 'viewEvidence': case 'export': break;
        default: throw new Error(`a step this test does not know: ${op}`);
      }
      const day = promo.status(user, unlimited(), now);
      const s = ledger.status(user, unlimited(), now);
      expect({
        outcome, dailyLimit: day.limit, dailyUsed: day.used, monthlyInvites: day.referrals, gift: s.gift, hasReport: s.hasReport, unlimited: s.unlimited, earned: s.earned, held: s.held, spent: s.spent, available: s.available,
      }, `step ${i + 1}: ${op}`).toEqual(step.expect);
      expect(day.month).toBe(step.beijingMonth);
      expect(ledger.audit()).toEqual({ negative: [], orphans: [] });
    });
  });
});
