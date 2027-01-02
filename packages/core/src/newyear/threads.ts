/**
 * Where the three traditions meet, for one person's year: worked out here and never by the model, which is given the
 * threads and explains them.
 *
 * Each tradition is first read on its own, by its own calendar. Then, for each of the six parts of life, what each one
 * says is laid side by side in eight plain directions, four that move things along and four that hold them steady
 * (names.ts: LEANING, PACE):
 *
 *   agree    everyone who speaks asks for the same pace, each for a reason of its own
 *   differ   one asks to move and another to hold: both are kept, and the reader weighs them
 *   single   only one tradition has anything to say
 *
 * It is a way to read, not a measure: three systems made from one birth date are not three witnesses, so agreement is
 * never counted, scored or called likelier.
 */
import { AREAS, AREA_PALACE, PACE, type AreaId, type Leaning } from './names.js';
import type { NewYearFact, NewYearSystem } from './facts.js';
import type { Lead } from './ledger.js';

export type Relation = 'agree' | 'differ' | 'single';
export interface Voice { system: NewYearSystem; lean: Leaning; refs: string[] }
export interface NewYearThread { id: AreaId; relation: Relation; voices: Voice[];
  /** where they ask for different paces: the one to follow first, and why (./ledger.ts) */
  lead?: Lead }
/** One of the calendars turns over: the fact that begins, and its day. */
export interface NewYearTurn { date: string; at?: string; system: NewYearSystem; ref: string; /** it had turned already on the day the text was written */ past?: true }

const SYSTEMS: NewYearSystem[] = ['ziwei', 'bazi', 'astro'];

/** Which of a tradition's facts speaks first for a part of life: the one that stands closest to it. */
const closeness = (f: NewYearFact, area: AreaId): number =>
  f.system === 'ziwei' ? (f.fields.palace === AREA_PALACE[area] ? 0 : 1)
  : f.id.startsWith('bz.meet.') ? 1 : f.id.startsWith('bz.decade') ? 2 : f.id.startsWith('as.pass.') ? 1 : 0;

export function threadsOf(facts: NewYearFact[]): NewYearThread[] {
  return AREAS.flatMap((area) => {
    const voices = SYSTEMS.flatMap((system): Voice[] => {
      const own = facts.filter((f) => f.system === system && f.lean && (f.speaks ?? f.areas).includes(area)).sort((a, b) => closeness(a, area) - closeness(b, area));
      if (!own.length) return [];
      const lean = own[0]!.lean!;
      return [{ system, lean, refs: own.filter((f) => f.lean === lean).slice(0, 3).map((f) => f.id) }];
    });
    if (!voices.length) return [];
    const relation: Relation = voices.length === 1 ? 'single' : voices.every((v) => PACE[v.lean] === PACE[voices[0]!.lean]) ? 'agree' : 'differ';
    return [{ id: area, relation, voices }];
  });
}

const TURNING = ['bz.year', 'zw.year', 'as.after', 'bz.decade', 'bz.decade.after', 'zw.decade.after'];
export const turnsOf = (facts: NewYearFact[], year: number): NewYearTurn[] =>
  facts
    .filter((f) => TURNING.includes(f.id) && f.from && f.from > `${year}-01-01` && f.from <= `${year}-12-31`)
    .map((f) => ({ date: f.from!, ...(f.at ? { at: f.at } : {}), system: f.system, ref: f.id }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
