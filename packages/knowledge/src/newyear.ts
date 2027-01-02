/**
 * What is looked up for a New Year text before a word of it is written: the library's notes on what this chart holds.
 *
 * The evidence of a New Year text (@ziwei/core newyear/facts.ts) says what is so: this star, in this palace, this year. It
 * says little of what the tradition makes of it, and a model that is given little makes the rest up. This finds, for each
 * fact and for the whole birth chart where it is known, the entries of the library that speak of just that, puts those on
 * the part of life and the question that were asked about first, and gives each of the three traditions its share.
 *
 * The notes are for the model to understand by. They are general, mostly not reviewed by an expert, and in Chinese; the
 * prompt says so. A clause that would lead it astray is left out of a note: what speaks of the body, promises or threatens,
 * reads a chart by the sex of its owner, or quotes an old book in words that were not compared with the original.
 */
import {
  BOOKS, FORBIDDEN, ROMANCE, ROMANCE_WORDS, astroSignals, baziSignals, baziYearSignals, bodyClaim, classicsNear, sentencesOf,
  type AreaId, type Astrolabe, type AstroChart, type BaZiChart, type ChartFeatures, type Chosen, type NewYearFact, type NewYearFacts, type NewYearSystem, type Passage, type Signal,
} from '@ziwei/core';
import { ALL_ENTRIES } from './entries/index.js';
import type { KnowledgeEntry, Topic } from './schema.js';
import { settledClause, type Against } from './conditions.js';

export interface NewYearLookup {
  facts: NewYearFact[];
  /** the parts of life it is about, the first before the rest; empty: all alike */
  areas: AreaId[];
  /** for a text about one month */
  month?: number | undefined;
  /** what was asked and what the reader told, in their own words */
  words?: string | undefined;
  /** the whole birth chart, where the time of birth is known */
  chart?: { features: ChartFeatures; bazi: BaZiChart; astro: AstroChart; year: number; /** the palaces themselves, for the conditions a note sets (conditions.ts) */ palaces?: Astrolabe } | undefined;
  /** nothing on love: someone under eighteen, a team, a family with a child */
  plain?: boolean | undefined;
  /** how many notes */
  most: number;
}
export interface NewYearNote { entry: KnowledgeEntry; system: NewYearSystem; /** the facts it answers to; none: it answers to the birth chart */ refs: string[]; text: string; score: number }

const TOPIC: Record<AreaId, Topic[]> = { career: ['career'], finances: ['wealth'], relationships: ['marriage'], family: ['family'], learning: ['overview', 'career'], routines: ['health', 'fortune'] };
const AREA_WORDS: [AreaId, RegExp][] = [
  ['career', /\b(?:job|work|career|project|boss|manager|team|promot|business|colleague|interview|lead)/i], ['career', /工作|事业|项目|主管|老板|团队|升职|创业|同事|面试|跳槽|职/],
  ['finances', /\b(?:money|sav|budget|debt|spend|income|salary|rent|mortgage)/i], ['finances', /钱|存款|预算|债|收入|工资|开销|房贷|财/],
  ['relationships', /\b(?:love|partner|dating|relationship|husband|wife|boyfriend|girlfriend|marri)/i], ['relationships', /感情|恋|伴侣|对象|夫妻|丈夫|妻子|结婚|婚/],
  ['family', /\b(?:famil|mother|father|parent|child|kid|brother|sister|friend|home)/i], ['family', /家|父母|妈|爸|孩子|兄|姐|弟|妹|朋友/],
  ['learning', /\b(?:learn|stud|exam|course|school|degree|read|writ)/i], ['learning', /学|考试|课程|读书|论文|写作/],
  ['routines', /\b(?:rest|sleep|routine|habit|energy|tired|weekend|pace|health)/i], ['routines', /休息|睡|作息|习惯|精力|累|周末|节奏|健康/],
];
/** The parts of life that someone's own words speak of. */
export const areasIn = (words: string): AreaId[] => [...new Set(AREA_WORDS.filter(([, re]) => re.test(words)).map(([id]) => id))];

const local = (id: string): string => id.split(':').pop()!;
const STEMS = '甲乙丙丁戊己庚辛壬癸';
const STEM_KEYS = ['jiaHeavenly', 'yiHeavenly', 'bingHeavenly', 'dingHeavenly', 'wuHeavenly', 'jiHeavenly', 'gengHeavenly', 'xinHeavenly', 'renHeavenly', 'guiHeavenly'];
type Sought = Signal & { refs: string[]; areas: AreaId[] };

/** What one fact of a year is looked up by. */
function soughtBy(f: NewYearFact, month: number | undefined): Sought[] {
  const id = local(f.id);
  const v = f.fields;
  const one = (entities: unknown[], weight: number, kind: Signal['kind']): Sought => ({ entities: entities.map(String), weight, kind, note: '', refs: [f.id], areas: f.areas });
  const stars = String(v.stars ?? '').split(',').filter(Boolean);
  if (id.startsWith('zw.natal.') || id === 'zw.year.stars') {
    const w = v.palace === 'soulPalace' || id === 'zw.year.stars' ? 78 : 66;
    return [...stars.map((s) => one([s, v.palace], w, 'star-palace')), ...(stars.length > 1 ? [one([...stars, v.palace], w + 2, 'combo')] : [])];
  }
  if (id.startsWith('zw.hua.')) return [one([v.star, v.transformation], 80, 'star-mutagen-palace')];
  if (id === 'bz.day') return [one(['bazi', 'dayMaster', STEM_KEYS[STEMS.indexOf(String(v.dayMaster))] ?? ''], 74, 'bazi')];
  if (id === 'bz.year') return [one(['bazi', 'flowGod', 'liunian', v.tenGod], 86, 'bazi')];
  if (id.startsWith('bz.decade')) return [one(['bazi', 'flowGod', 'dayun', v.tenGod], 74, 'bazi')];
  if (id.startsWith('bz.meet.')) return [one(['bazi', 'flow', 'liunian', v.relation, ...(v.relation === 'fanyin' ? ['liuChong'] : []), v.pillar], 72, 'bazi')];
  if (id.startsWith('bz.month.')) return month && f.months?.includes(month) ? [one(['bazi', 'flowGod', v.tenGod], 84, 'bazi')] : [];
  if (id === 'bz.partner') return [one(['bazi', 'daySit', v.tenGod], 68, 'bazi')];
  if (id === 'bz.days') return [v.stems, v.branches].filter(Boolean).map((r) => one(['bazi', 'relation', r], 70, 'bazi'));
  if (id === 'as.before' || id === 'as.after') return [one(['astro', 'profection', v.house], 82, 'astro'), one(['astro', 'timeLord', v.lord], 76, 'astro')];
  if (id.startsWith('as.pass.')) return [one(['astro', 'transit', v.transit, v.aspect, v.aspect === 'conjunction' ? 'conj' : v.aspect === 'trine' || v.aspect === 'sextile' ? 'soft' : 'hard', `natal-${v.natal}`], 72, 'astro')];
  if (id === 'as.sun') return [one(['astro', 'sun', v.sun], 62, 'astro')];
  if (id === 'as.venus') return [one(['astro', 'venus', v.venus], 62, 'astro')];
  if (/^as\.\d$/.test(id)) return [one(['astro', 'aspect', v.aspect, v.a, v.b], 60, 'astro')];
  return [];
}

const LEFT_OUT = /[「」“”『』]|古断|古云|古诀|古称|男命|女命|旧说|夫星|妻星|克夫|克妻|旺夫|旺妻|大富|暴富|富贵|横|破财|破产|官非|牢狱|凶|灾|祸|夭|死|亡|寿|流产|离婚|二婚|再婚|外遇|第三者|无成|穷|贫/;
/** A note without what would lead a text astray, its conditions settled against the chart, and no longer than it has to be. */
export function cleanNote(e: KnowledgeEntry, plain: boolean, of: Against = {}): string {
  const fine = (t: string): boolean => !LEFT_OUT.test(t) && !bodyClaim(t, 'zh') && !FORBIDDEN.zh.test(t) && !(plain && (ROMANCE.zh.test(t) || ROMANCE_WORDS.zh.test(t) || /配偶|婚|情缘|异性/.test(t)));
  const clauses = (t: string): string[] => sentencesOf(t).flatMap((s) => s.split(/(?<=[;；])/)).map((c) => c.trim()).filter((c) => c && fine(c)).flatMap((c) => settledClause(c, e, of) ?? []);
  let out = '';
  for (const c of [...clauses(e.content.summary), ...clauses(e.content.detail)]) {
    if (out.length + c.length > 260) break;
    if (!out.includes(c)) out += c;
  }
  return out.replace(/[;；]$/, '。');
}

const pairs = (t: string): Set<string> => new Set((t.match(/[\u4e00-\u9fff]+/g) ?? []).flatMap((run) => Array.from({ length: run.length - 1 }, (_, i) => run.slice(i, i + 2))));
const systemOf = (e: KnowledgeEntry): NewYearSystem => (e.domain === 'bazi' || e.domain === 'astro' ? e.domain : 'ziwei');

/** The notes of the library on what these facts and this chart hold, the most to the point first within each tradition. */
export function newYearNotes(q: NewYearLookup, entries: readonly KnowledgeEntry[] = ALL_ENTRIES): NewYearNote[] {
  const own = (signals: Signal[], share: number): Sought[] => signals.map((s) => ({ ...s, weight: s.weight * share, refs: [], areas: [] }));
  const sought: Sought[] = [
    ...q.facts.flatMap((f) => (q.month && f.months && !f.months.includes(q.month) ? [] : soughtBy(f, q.month))),
    ...(q.chart ? [...own(q.chart.features.signals, 0.82), ...own(baziSignals(q.chart.bazi), 0.82), ...own(baziYearSignals(q.chart.bazi, q.chart.year), 0.9), ...own(astroSignals(q.chart.astro), 0.78)] : []),
  ];
  const told = areasIn(q.words ?? '');
  const areas = [...new Set([...q.areas, ...told])];
  const first = new Set(areas.slice(0, Math.max(1, q.areas.length)).flatMap((a) => TOPIC[a]));
  const rest = new Set(areas.flatMap((a) => TOPIC[a]));
  const asked = pairs(q.words ?? '');
  const found: NewYearNote[] = [];
  for (const entry of entries) {
    let best = 0;
    const refs: string[] = [];
    let near = false;
    for (const s of sought) {
      if (!entry.entities.every((e) => s.entities.includes(e))) continue;
      best = Math.max(best, s.weight);
      for (const r of s.refs) if (!refs.includes(r)) refs.push(r);
      near ||= s.areas.length < 5 && s.areas.some((a) => areas.includes(a));
    }
    if (!best) continue;
    const text = cleanNote(entry, !!q.plain, { chart: q.chart?.palaces, bazi: q.chart?.bazi });
    if (text.length < 16) continue;
    const words = asked.size ? [...pairs(`${entry.content.summary}${entry.content.detail}`)].filter((w) => asked.has(w)).length : 0;
    const score = best * (0.6 + 0.4 * entry.confidence) + (entry.topics.some((t) => first.has(t)) ? 14 : entry.topics.some((t) => rest.has(t)) ? 7 : 0) + (near ? 8 : 0) + Math.min(12, words * 3) + (refs.length ? 4 : 0);
    found.push({ entry, system: systemOf(entry), refs, text, score: Math.round(score * 10) / 10 });
  }
  found.sort((a, b) => b.score - a.score || (a.entry.id < b.entry.id ? -1 : 1));
  // each tradition has its share; of one kind of thing (an aspect, a ten god) no more than three
  const systems = new Set(found.map((n) => n.system));
  const share = Math.ceil(q.most / Math.max(1, systems.size));
  const kinds = new Map<string, number>();
  const count = new Map<NewYearSystem, number>();
  const taken: NewYearNote[] = [];
  const take = (n: NewYearNote, cap: number): void => {
    const kind = `${n.entry.domain}.${n.system === 'ziwei' ? '' : n.entry.entities[1]}`;
    if (taken.length >= q.most || taken.includes(n) || (count.get(n.system) ?? 0) >= cap || (n.system !== 'ziwei' && (kinds.get(kind) ?? 0) >= 3)) return;
    taken.push(n);
    kinds.set(kind, (kinds.get(kind) ?? 0) + 1);
    count.set(n.system, (count.get(n.system) ?? 0) + 1);
  };
  for (const n of found) take(n, share);
  for (const n of found) take(n, q.most);
  const order: NewYearSystem[] = ['ziwei', 'bazi', 'astro'];
  return taken.sort((a, b) => order.indexOf(a.system) - order.indexOf(b.system) || b.score - a.score);
}

const SYSTEM = { ziwei: { zh: '紫微斗数', en: 'Zi Wei Dou Shu' }, bazi: { zh: '八字', en: 'BaZi' }, astro: { zh: '西方占星', en: 'Western astrology' } } as const;
/** The notes and the nearby passages of the old books, as the model reads them before it writes. */
export function describeNotes(notes: NewYearNote[], near: Passage[], lang: 'en' | 'zh'): string {
  const zh = lang === 'zh';
  return [
    ...(notes.length ? [
      zh ? '## 为这张盘检索到的传统注解(通行释义,多数未经专家审校。用来理解符号,用自己的话写,不要照抄;与依据不一致时以依据为准)'
        : '## Notes of the tradition looked up for this chart (common readings in Chinese, most of them not reviewed by an expert. Use them to understand the symbols and write in your own words, in English; where they and the evidence differ, the evidence decides)',
      ...notes.map((n) => `- ${SYSTEM[n.system][lang]}${n.refs.length ? ` [${n.refs.slice(0, 3).join('] [')}]` : zh ? '(出生盘)' : ' (birth chart)'}: ${n.text}`),
    ] : []),
    ...(near.length ? [
      zh ? '## 同样对得上这张盘的古籍(已核对原文;页面不印,只供你理解,不要引用)' : '## Other old passages that answer to this chart (checked against the originals; the page does not print them, so understand by them and do not quote)',
      ...near.map((p) => `- ${BOOKS[p.book].title[lang]}: ${zh && p.in === 'zh' ? `${p.quote} ` : ''}${p.plain[lang]}`),
    ] : []),
  ].join('\n');
}

/** Everything that is looked up for a text, in one piece; '' where nothing fits. */
export function newYearLookup(q: NewYearLookup, of: { facts: Pick<NewYearFacts, 'minor'>; chosen: Chosen[]; lang: 'en' | 'zh' }): string {
  const inside = q.facts.filter((f) => !q.month || !f.months || f.months.includes(q.month));
  return describeNotes(newYearNotes(q), classicsNear(inside, of.chosen, !!of.facts.minor || !!q.plain, 6), of.lang);
}
