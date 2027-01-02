/**
 * One book for the whole text: what each thing is called however many traditions or sections mention it, where it is told
 * in full, and which tradition is followed first where they pull apart.
 *
 * A text written part by part explains the same star five times. So each motif has one home, settled here before the model
 * writes: there it is unpacked, and everywhere else it is named in passing and something new is said. lint.ts looks
 * afterwards whether a part repeats another.
 */
import type { NewYearFact, NewYearFacts, NewYearSystem } from './facts.js';
import { areaName, type AreaId, type Bi, type Called } from './names.js';
import { DEPTH_ORDER, depthOf, shareOf, weightOf, type Depth } from './timeline.js';
import type { Voice } from './threads.js';

const local = (id: string): string => id.split(':').pop()!;
/**
 * The thing itself behind a fact. A Rat's "harming Tai Sui" and the harm between Zi and Wei that BaZi finds at the year
 * pillar are one thing, and have one name here.
 */
export function entityOf(f: Pick<NewYearFact, 'id' | 'fields'>): string {
  const id = local(f.id);
  const v = f.fields;
  if (id === 'bz.zodiac' || (id.startsWith('bz.meet.') && v.pillar === 'year')) return 'year-branch';
  if (id.startsWith('bz.meet.')) return `pillar:${v.pillar}`;
  if (id.startsWith('zw.hua.')) return `star:${v.star}`;
  if (id.startsWith('as.after') || id.startsWith('as.before')) return `house:${v.house}`;
  return id;
}

/** Where a motif is told in full. */
export interface Home { entity: string; refs: string[]; part: string; said: Bi }
/** One home for every motif that more than one part would reach for. `combined`: whether the text has a part that reads the three together. */
export function homesOf(facts: NewYearFacts, combined: boolean, as?: Called): Home[] {
  const homes = new Map<string, Home>();
  const put = (f: NewYearFact, part: string, said: Bi): void => {
    const entity = entityOf(f);
    const have = homes.get(entity);
    if (have) { if (!have.refs.includes(f.id)) have.refs.push(f.id); } else homes.set(entity, { entity, refs: [f.id], part, said });
  };
  const area = (a: AreaId): Bi => areaName(a, as);
  for (const f of facts.facts) {
    const id = local(f.id);
    if (f.over || id.includes('.month.') || id.startsWith('as.sky.')) continue;
    if (id === 'bz.zodiac' || (id.startsWith('bz.meet.') && f.fields.pillar === 'year')) put(f, 'zodiac', { zh: '卷首的生肖卡(页面已写好)', en: 'the zodiac card at the top (the page has written it)' });
    else if (id.startsWith('zw.hua.') && f.areas[0]) put(f, `areas.${f.areas[0]}`, area(f.areas[0]));
    else if (id === 'zw.year' || id === 'zw.year.stars' || id === 'zw.decade') put(f, 'systems.ziwei', { zh: 'systems 的紫微一段', en: 'the Zi Wei part of systems' });
    else if (id === 'bz.day' || id === 'bz.year' || id.startsWith('bz.decade')) put(f, 'systems.bazi', { zh: 'systems 的八字一段', en: 'the BaZi part of systems' });
    else if (id.startsWith('bz.meet.') && f.areas[0]) put(f, combined ? `together.${f.areas[0]}` : `areas.${f.areas[0]}`, area(f.areas[0]));
    else if (id === 'as.after' || id === 'as.before') put(f, 'systems.astro', { zh: 'systems 的占星一段', en: 'the astrology part of systems' });
    else if (id.startsWith('as.pass.')) put(f, 'months', { zh: '它所在的月份', en: 'the month it falls in' });
  }
  return [...homes.values()];
}

// ---------------------------------------------------------------- which one leads where they differ

/** What each tradition is asked for, so that three answers need not be three answers to one question. */
export const LAYER: Record<NewYearSystem, Bi> = {
  bazi: { zh: '定这一年的底色与快慢', en: 'sets the tone of the year and its pace' },
  ziwei: { zh: '说落在生活的哪一块', en: 'says in which part of life it shows' },
  astro: { zh: '说什么时候', en: 'says when' },
};
const LAYER_ORDER: NewYearSystem[] = ['bazi', 'ziwei', 'astro'];
const DEPTH_SAID: Record<Depth, Bi> = {
  natal: { zh: '本命盘', en: 'the birth chart' }, decade: { zh: '十年的运', en: 'a ten-year period' }, year: { zh: '全年', en: 'the whole year' }, passing: { zh: '几天到几周的过境', en: 'a passing of days or weeks' },
};
export interface Lead { system: NewYearSystem; why: Bi }
/**
 * Where the traditions ask for different paces, the one to follow first: the signal that stands deeper (birth chart, ten
 * years, year, passing days), then the heavier one, and where that is even, BaZi before Zi Wei before the sky, by what each
 * is asked for. The other is not blended in: it is the one to change over to.
 */
export function leadOf(voices: Voice[], facts: Pick<NewYearFacts, 'facts' | 'asOf' | 'year'>): Lead | undefined {
  const all = voices.flatMap((v) => {
    const f = facts.facts.find((x) => x.id === v.refs[0]);
    return f ? [{ system: v.system, depth: DEPTH_ORDER.indexOf(depthOf(f)), weight: weightOf(f, facts) }] : [];
  });
  if (all.length < 2) return undefined;
  const [a, b] = [...all].sort((x, y) => x.depth - y.depth || (Math.abs(x.weight - y.weight) > 0.1 ? y.weight - x.weight : 0) || LAYER_ORDER.indexOf(x.system) - LAYER_ORDER.indexOf(y.system)) as [(typeof all)[number], (typeof all)[number]];
  const [A, B] = [DEPTH_SAID[DEPTH_ORDER[a.depth]!], DEPTH_SAID[DEPTH_ORDER[b.depth]!]];
  const why: Bi = a.depth !== b.depth
    ? { zh: `它说的是${A.zh}，另一边只是${B.zh}`, en: `it speaks of ${A.en}, the other only of ${B.en}` }
    : a.weight - b.weight > 0.1 ? { zh: '今年余下的日子里，它管的时间更长', en: 'it holds for more of what is left of the year' } : { zh: `两边一样深；八字先定快慢，紫微说落处，占星说时候`, en: 'both stand equally deep; BaZi sets the pace, Zi Wei Dou Shu says where, astrology says when' };
  return { system: a.system, why };
}

/** The motifs as the model is told them. */
export function describeHomes(homes: Home[], lang: 'zh' | 'en'): string[] {
  const zh = lang === 'zh';
  return [
    zh ? '## 每件事只讲透一次(由引擎分好)' : '## Each thing is explained once (shared out by the engine)',
    ...homes.map((h) => `[${h.refs.join('] [')}] → ${h.said[lang]}`),
  ];
}
/** The share a fact deserves, as one word beside it. */
export const shareOfFact = (f: NewYearFact, facts: NewYearFacts) => shareOf(weightOf(f, facts));
