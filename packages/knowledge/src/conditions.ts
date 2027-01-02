/**
 * Conditional clauses of the library, settled against one chart.
 *
 * A note on a star says what it is when "helped", when "hurt", when bright and when dim, all in one breath: "会吉则…；加煞则…".
 * Given whole, a model picks the half that reads best. Here each such clause is held against the chart: the palace the
 * star stands in and the three that look at it. What holds is kept, and said to hold; what does not, or cannot be told
 * because the chart is not known or the condition is not one that is understood here, is left out.
 */
import type { Astrolabe, BaZiChart, Star } from '@ziwei/core';
import type { KnowledgeEntry } from './schema.js';

export interface Against { chart?: Astrolabe | undefined; bazi?: BaZiChart | undefined }
const HELP = ['zuofuMin', 'youbiMin', 'tiankuiMin', 'tianyueMin', 'wenchangMin', 'wenquMin'];
const HURT = ['qingyangMin', 'tuoluoMin', 'huoxingMin', 'lingxingMin'];
const VOID = ['dikongMin', 'dijieMin'];
interface Seen { star: Star | undefined; stars: Set<string>; turned: Set<string> }
const TESTS: [RegExp, (s: Seen) => boolean | undefined][] = [
  [/无(?:禄|吉)/, () => undefined],
  [/落陷|陷地|失地/, ({ star }) => (star?.brightness ? star.brightness === 'xian' || star.brightness === 'bu' : undefined)],
  [/庙旺|入庙|得地/, ({ star }) => (star?.brightness ? star.brightness === 'miao' || star.brightness === 'wang' : undefined)],
  [/辅弼魁钺|魁钺/, ({ stars }) => HELP.slice(0, 4).some((s) => stars.has(s))],
  [/辅弼|左右/, ({ stars }) => HELP.slice(0, 2).some((s) => stars.has(s))],
  [/昌曲/, ({ stars }) => HELP.slice(4).some((s) => stars.has(s))],
  [/空劫|逢空/, ({ stars }) => VOID.some((s) => stars.has(s))],
  [/逢忌|化忌|煞忌|忌/, ({ turned }) => turned.has('sihuaJi')],
  [/煞/, ({ stars }) => HURT.some((s) => stars.has(s))],
  [/化权|权/, ({ turned }) => turned.has('sihuaQuan')],
  [/化科|科/, ({ turned }) => turned.has('sihuaKe')],
  [/会禄存|禄存|化禄|禄/, ({ stars, turned }) => stars.has('lucunMin') || turned.has('sihuaLu')],
  [/吉/, ({ stars }) => HELP.some((s) => stars.has(s))],
];
/** What may stand in a condition besides the words above. */
const FILLER = /^(?:若|如|但|见|逢|会|加|得|遇|再|又|更|与|而|且|者|时|曜|星|会照|[、,，]|\s)*$/;
/** Whether a condition holds: every part of it, or one side of an "or". Undefined where any of it is not understood. */
function holds(said: string, seen: Seen): boolean | undefined {
  const sides = said.split('或').map((side): boolean | undefined => {
    let rest = side;
    const found: (boolean | undefined)[] = [];
    for (const [re, test] of TESTS) if (re.test(rest)) { found.push(test(seen)); rest = rest.replace(re, ''); }
    if (!found.length || !FILLER.test(rest)) return undefined;
    return found.some((x) => x === false) ? false : found.some((x) => x === undefined) ? undefined : true;
  });
  return sides.some((x) => x === true) ? true : sides.some((x) => x === undefined) ? undefined : false;
}
/** "会吉则…", "落陷时…", "逢化忌加煞则…": the condition a clause of a star's note opens with. */
const OPENS = /^((?:若|如|但)?(?:会|逢|加|得|见|遇|吉会|吉化|煞|四煞|落陷|陷地|庙旺|入庙|得地|空劫|化[禄权科忌]|无[禄吉])[^,，。;；:：则]{0,12})(?:则|时[,，]?|[,，])/;
/** The same without a "then": "庙旺(白天生人更应)名声事业俱旺". */
const BARE = /^((?:若|如|但)?(?:庙旺|落陷|逢化?忌|加煞|会吉|会禄存化禄|会禄存|会禄|会昌曲))(?:[(（][^)）]*[)）])?(?=[^,，则时])/;
/** A condition further on in the clause, or one told by a name for a configuration. */
const LATER = /^[^,，。;；]{0,16}(?:忌|煞|禄|吉|辅|庙|陷|空劫|空曜|失辉|失制|孤君|夹印)[^,，。;；]{0,6}则/;
/** Both halves in one breath. */
const BOTH = /(?:庙旺|得制|财荫|会吉|有谋|得吉)[^;；。]{0,14}则[^;；。]*(?:失辉|失制|失衡|刑忌|落陷|加煞)[^;；。]{0,6}则/;
const STRONG = /^(?:但)?(?:身强|身旺|日主(?:强|旺))[^,，。;；则]{0,6}(?:则|[,，])?/;
const WEAK = /^(?:但)?(?:身弱|日主(?:弱|衰))[^,，。;；则]{0,6}(?:则|[,，])?/;

/** A clause as it may be passed on for this chart: whole where it sets no condition, marked where it meets it, and null where it does not. */
export function settledClause(clause: string, e: Pick<KnowledgeEntry, 'domain' | 'entities'>, of: Against): string | null {
  if (e.domain === 'bazi') {
    const [strong, weak] = [STRONG.test(clause), WEAK.test(clause)];
    if (!strong && !weak) return clause;
    // one that weighs both sides against each other says nothing of this chart
    const level = of.bazi?.strength.level;
    if (!level || level === 'balanced' || (/身强|身旺/.test(clause) && /身弱/.test(clause))) return null;
    return strong === (level === 'strong' || level === 'veryStrong') ? `此盘正是如此:${clause}` : null;
  }
  if (e.domain === 'astro') return clause;
  if (BOTH.test(clause)) return null;
  const opened = OPENS.exec(clause) ?? BARE.exec(clause);
  if (!opened) return LATER.test(clause) ? null : clause;
  const key = e.entities.find((x) => /Maj$|Min$/.test(x));
  const chart = of.chart;
  const at = chart && key ? chart.palaces.find((p) => [...p.majorStars, ...p.minorStars].some((s) => s.key === key)) : undefined;
  if (!chart || !at) return null;
  const near = [0, 4, 6, 8].map((n) => chart.palaces[(at.index + n) % 12]!);
  const all = near.flatMap((p) => [...p.majorStars, ...p.minorStars]);
  const seen: Seen = { star: [...at.majorStars, ...at.minorStars].find((s) => s.key === key), stars: new Set(all.map((s) => s.key)), turned: new Set(all.flatMap((s) => (s.mutagen ? [s.mutagen] : []))) };
  return holds(opened[1]!, seen) === true ? `此盘${opened[1]}:${clause.slice(opened[0].length)}` : null;
}
