/**
 * Time, as every New Year text is held to it before a word is written: each tradition keeps its own calendar, nothing that
 * is over is told as if it lay ahead, and what lasts longer and stands deeper weighs more.
 *
 * `checkTimeline` is the assertion on the calendars. It works on the finished list of facts, from outside the code that
 * made them: a BaZi period may turn only at a solar term, a Zi Wei month of the common school only on the first day of a
 * lunar month, two years or two months of one tradition may not claim the same day, and no day between may be left out. A
 * tradition that fails it loses the periods that contradict each other, and the text says so (facts.ts); it is never
 * patched up with another tradition's dates.
 */
import { Solar } from 'lunar-typescript';
import { PACE, type Bi } from './names.js';
import type { NewYearFact, NewYearFacts, NewYearSystem } from './facts.js';
import { ZODIAC_CAP } from './zodiac.js';
import { entityOf } from './ledger.js';

const next = (d: string, n = 1): string => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const local = (id: string): string => id.split(':').pop()!;
const lunarOf = (d: string) => { const [y, m, n] = d.split('-').map(Number) as [number, number, number]; return Solar.fromYmd(y, m, n).getLunar(); };
/** The solar term that opens a BaZi month on this day, to the minute, or null. */
const termOn = (d: string): string | null => {
  const s = lunarOf(next(d)).getPrevJie(true).getSolar();
  const at = s.toYmdHms();
  return at.slice(0, 10) === d ? at.slice(0, 16) : null;
};

export interface TimelineFault { system: NewYearSystem; ids: string[]; why: string }
/** What contradicts what in a list of facts; empty when every calendar holds. */
export function checkTimeline(facts: Pick<NewYearFacts, 'facts' | 'year' | 'school'>): TimelineFault[] {
  const out: TimelineFault[] = [];
  const own = (system: NewYearSystem, re: RegExp): NewYearFact[] => facts.facts.filter((f) => f.system === system && re.test(local(f.id)) && f.from && f.to).sort((a, b) => (a.from! < b.from! ? -1 : 1));
  const say = (system: NewYearSystem, why: string, ...of: NewYearFact[]): void => void out.push({ system, ids: of.map((f) => f.id), why });
  const row = (system: NewYearSystem, list: NewYearFact[], joint: 'day' | 'moment'): void => {
    for (const f of list) if (f.from! > f.to!) say(system, `ends on ${f.to} before it begins on ${f.from}`, f);
    list.forEach((b, i) => {
      const a = list[i - 1];
      if (!a) return;
      // BaZi turns at a moment within a day, so that day belongs to both; the others turn at midnight
      if (joint === 'moment' ? a.until !== b.at : next(a.to!) !== b.from) say(system, `${a.to} and ${b.from} leave a gap or claim the same day`, a, b);
    });
  };
  const exact = facts.school.yearStart === 'lichun';
  const zwMonths = own('ziwei', /^zw\.month\./);
  row('ziwei', zwMonths, 'day');
  row('ziwei', own('ziwei', /^zw\.year(?:\.before)?$/), 'day');
  row('ziwei', own('ziwei', /^zw\.decade(?:\.after)?$/), 'day');
  for (const f of zwMonths) if (exact ? !termOn(f.from!) : lunarOf(f.from!).getDay() !== 1) say('ziwei', `a month of this school cannot begin on ${f.from}`, f);
  for (const f of own('ziwei', /^zw\.year$/)) {
    if (exact ? termOn(f.from!) === null : !(lunarOf(f.from!).getMonth() === 1 && lunarOf(f.from!).getDay() === 1)) say('ziwei', `the year of this school cannot begin on ${f.from}`, f);
    if (zwMonths.length && !zwMonths.some((m) => m.from === f.from)) say('ziwei', `the year begins on ${f.from}, where no month begins`, f);
  }
  const bzMonths = own('bazi', /^bz\.month\./);
  row('bazi', bzMonths, 'moment');
  const bzYears = own('bazi', /^bz\.year(?:\.before)?$/);
  row('bazi', bzYears, 'moment');
  row('bazi', own('bazi', /^bz\.decade(?:\.after)?$/), 'day');
  for (const f of [...bzMonths, ...bzYears.filter((y) => y.at)]) if (termOn(f.from!) !== f.at) say('bazi', `turns at ${f.at ?? f.from}, which is no solar term`, f);
  for (const f of bzYears.filter((y) => y.at)) if (bzMonths.length && !bzMonths.some((m) => m.at === f.at)) say('bazi', `the year turns at ${f.at}, where no month turns`, f);
  // what rests on the year's pillar holds exactly as long as that pillar does
  const year = bzYears.find((y) => y.at);
  for (const f of facts.facts.filter((x) => x.system === 'bazi' && /^bz\.(?:meet\.|zodiac$)/.test(local(x.id)))) if (year && (f.from !== year.from || f.at !== year.at || f.until !== year.until)) say('bazi', `holds from ${f.from}, and the year it speaks of from ${year.from}`, f);
  row('astro', own('astro', /^as\.(?:before|after)$/), 'day');
  return out;
}

// ---------------------------------------------------------------- the day a text is written

/** Over by the day a text is written: on that day or before it. */
export const overBy = (f: Pick<NewYearFact, 'to'>, asOf: string): boolean => !!f.to && f.to <= asOf.slice(0, 10);
const MONTHLY = /\.month\./;
/**
 * The same facts on the day of writing. What is over is left out: a passing planet that has passed, a year or a cycle that
 * has ended. Months are kept, because the text has a place for each of them, and marked as gone by: they can be looked back
 * on, and nothing is put as if it were still to come.
 */
export function onDay(facts: NewYearFacts, asOf: string | undefined): NewYearFacts {
  if (!asOf) return facts;
  const list = facts.facts.flatMap((f) => (!overBy(f, asOf) ? [f] : MONTHLY.test(f.id) ? [{ ...f, over: true as const }] : []));
  return { ...facts, asOf, facts: list };
}
/** The months of the year that are wholly gone by on the day of writing. */
export function monthsOver(facts: Pick<NewYearFacts, 'asOf' | 'year'>): number[] {
  const day = facts.asOf?.slice(0, 10) ?? '';
  return Array.from({ length: 12 }, (_, i) => i + 1).filter((m) => day && new Date(Date.UTC(facts.year, m, 0)).toISOString().slice(0, 10) <= day);
}

// ---------------------------------------------------------------- how much each signal weighs

/** How deep a signal stands in the order every tradition shares: the birth chart, the ten years, the year, the passing days. */
export type Depth = 'natal' | 'decade' | 'year' | 'passing';
export function depthOf(f: Pick<NewYearFact, 'id' | 'from'>): Depth {
  const id = local(f.id);
  if (/\.decade/.test(id)) return 'decade';
  if (/\.month\.|^as\.(?:pass|sky)\.|\.before$/.test(id)) return 'passing';
  return f.from ? 'year' : 'natal';
}
export const DEPTH_ORDER: Depth[] = ['natal', 'decade', 'year', 'passing'];
const PROMINENCE: [RegExp, number][] = [
  [/^bz\.year$|^zw\.year$/, 1], [/^zw\.hua\./, 0.95], [/^as\.(?:after|before)$/, 0.9], [/\.decade/, 0.9], [/^bz\.meet\./, 0.85], [/^zw\.year\.stars$/, 0.7], [/^(?:bz\.day|zw\.natal\.0|as\.sun)$/, 0.7],
  [/^as\.pass\./, 0.75], [/\.month\./, 0.4], [/^as\.sky\./, 0.2],
];
/**
 * What share of the telling a fact deserves, 0 to 1: how prominent it is by its tradition's own order, times how much of
 * what is left of the year it still holds for. The zodiac has a ceiling, and a fact that is over weighs next to nothing.
 */
export function weightOf(f: NewYearFact, facts: Pick<NewYearFacts, 'asOf' | 'year'>): number {
  if (f.over) return 0.02;
  const base = PROMINENCE.find(([re]) => re.test(local(f.id)))?.[1] ?? 0.5;
  const from = [facts.asOf?.slice(0, 10) ?? '', `${facts.year}-01-01`].sort()[1]!;
  const end = `${facts.year}-12-31`;
  const days = (a: string, b: string): number => Math.max(0, (Date.parse(b) - Date.parse(a)) / 86_400_000 + 1);
  const left = f.from ? days(f.from > from ? f.from : from, f.to && f.to < end ? f.to : end) / Math.max(1, days(from, end)) : 1;
  const weight = base * (0.35 + 0.65 * Math.min(1, left));
  return Math.round((f.derived ? Math.min(weight, ZODIAC_CAP) : weight) * 100) / 100;
}
/** What each thing in the sky or the calendar weighs, counted once however many facts speak of it: the heaviest of them, never their sum. */
export function weightsOf(facts: Pick<NewYearFacts, 'facts' | 'asOf' | 'year'>): Map<string, number> {
  const out = new Map<string, number>();
  for (const f of facts.facts) {
    const e = entityOf(f);
    out.set(e, Math.max(out.get(e) ?? 0, weightOf(f, facts)));
  }
  return out;
}
export type Share = 'main' | 'beside' | 'brief';
export const shareOf = (weight: number): Share => (weight >= 0.6 ? 'main' : weight >= 0.3 ? 'beside' : 'brief');
export const SHARE_SAID: Record<Share, Bi> = { main: { zh: '主线', en: 'main line' }, beside: { zh: '辅线', en: 'beside it' }, brief: { zh: '一笔带过', en: 'in passing' } };
/** The pace of a fact that has one. */
export const paceOf = (f: NewYearFact) => (f.lean ? PACE[f.lean] : undefined);
