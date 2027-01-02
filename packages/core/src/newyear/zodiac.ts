/**
 * The Chinese zodiac, as the light layer that a New Year text opens with.
 *
 * It is no fourth system beside the three. A sign is one of the twelve branches, the one that a person's BaZi year pillar
 * stands on, so everything almanacs say of "offending Tai Sui" is a relation between that branch and the year's, which
 * BaZi has in its own list already. It is therefore derived here from the BaZi year pillar and from nothing else, its
 * weight has a ceiling (ZODIAC_CAP), and what it shares with a BaZi fact carries the same name (ledger.ts: entityOf), so
 * that no text and no comparison counts it twice.
 *
 *  - No table from Gregorian years to signs is used. The sign comes from the moment of birth and the solar term of that
 *    very year; where the Lunar New Year gives another sign, both are named and the reader is told which one is used.
 *  - One sign stands for a twelfth of all people. What it says is a prior, and the person's own four pillars decide what
 *    becomes of it (`meets`): whether another pillar takes the edge off, repeats it, or leaves it as it is.
 */
import { Solar } from 'lunar-typescript';
import type { ZiweiEngine } from '../engine.js';
import { EARTHLY_BRANCHES, ZH_CN, type BranchKey, type StemKey } from '../keys.js';
import type { Astrolabe } from '../types.js';
import { HAI, LIU_CHONG, LIU_HE, PO, SAN_HE, SAN_HUI, STEM_CHONG, STEM_HE, XING_GROUPS, ZI_XING, branchFromZh, type PillarPos } from '../bazi/tables.js';
import { ganzhiName, type Bi } from './names.js';
import type { NewYearFact, TimeCertainty } from './facts.js';

export const ZODIAC_NAME: Record<BranchKey, Bi> = {
  ziEarthly: { zh: '鼠', en: 'Rat' }, chouEarthly: { zh: '牛', en: 'Ox' }, yinEarthly: { zh: '虎', en: 'Tiger' }, maoEarthly: { zh: '兔', en: 'Rabbit' },
  chenEarthly: { zh: '龙', en: 'Dragon' }, siEarthly: { zh: '蛇', en: 'Snake' }, wuEarthly: { zh: '马', en: 'Horse' }, weiEarthly: { zh: '羊', en: 'Goat' },
  shenEarthly: { zh: '猴', en: 'Monkey' }, youEarthly: { zh: '鸡', en: 'Rooster' }, xuEarthly: { zh: '狗', en: 'Dog' }, haiEarthly: { zh: '猪', en: 'Pig' },
};
export const ZODIAC: readonly BranchKey[] = EARTHLY_BRANCHES;

/** What a year's branch can be to a sign. `zhi`: the sign's own year. */
export type ZodiacRelation = 'zhi' | 'chong' | 'hai' | 'xing' | 'po' | 'liuHe' | 'sanHe' | 'sanHui' | 'none';
const paired = (list: readonly (readonly BranchKey[])[], a: BranchKey, b: BranchKey): boolean => list.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
const grouped = (list: readonly (readonly BranchKey[])[], a: BranchKey, b: BranchKey): boolean => a !== b && list.some((g) => g.includes(a) && g.includes(b));
/** All of them, the one that almanacs speak of first before the rest; never empty. */
export function relationsOf(sign: BranchKey, year: BranchKey): ZodiacRelation[] {
  const out: ZodiacRelation[] = [];
  if (sign === year) out.push('zhi');
  if (paired(LIU_CHONG, sign, year)) out.push('chong');
  if (paired(LIU_HE, sign, year)) out.push('liuHe');
  if (grouped(SAN_HE.map((g) => g.members), sign, year)) out.push('sanHe');
  if (grouped(XING_GROUPS, sign, year) || (sign === year && ZI_XING.has(sign))) out.push('xing');
  if (paired(HAI, sign, year)) out.push('hai');
  if (paired(PO, sign, year)) out.push('po');
  if (!out.length && grouped(SAN_HUI.map((g) => g.members), sign, year)) out.push('sanHui');
  return out.length ? out : ['none'];
}
export type Mood = 'moving' | 'joined' | 'quiet';
export const MOOD: Record<ZodiacRelation, Mood> = { zhi: 'moving', chong: 'moving', hai: 'moving', xing: 'moving', po: 'moving', liuHe: 'joined', sanHe: 'joined', sanHui: 'joined', none: 'quiet' };

/**
 * The name almanacs have for each relation, kept so that a reader knows it again, and what it is taken for here: a word for
 * change, friction or pace, never for misfortune (lexicon.ts holds every text to that).
 */
export const TAI_SUI: Record<ZodiacRelation, { folk: Bi; means: Bi }> = {
  zhi: { folk: { zh: '本命年 · 值太岁', en: 'Your own sign’s year (on duty with Tai Sui)' }, means: { zh: '十二年一轮，回到自己的年份：适合回看', en: 'the twelve-year round is back at your own sign: a year for looking back' } },
  chong: { folk: { zh: '冲太岁', en: 'Facing Tai Sui (the opposite sign)' }, means: { zh: '节奏相反：计划、岗位、住处容易有变动', en: 'opposite rhythms: plans, posts and places tend to move' } },
  hai: { folk: { zh: '害太岁', en: '“Harming” Tai Sui' }, means: { zh: '暗处的小摩擦：话没说全、各自以为', en: 'small friction out of sight: things half said or taken for granted' } },
  xing: { folk: { zh: '刑太岁', en: '“Friction” with Tai Sui' }, means: { zh: '规矩与手续上的磕碰：流程、合同、证件多些来回', en: 'rubs over rules and paperwork: more back and forth than usual' } },
  po: { folk: { zh: '破太岁', en: '“Breaking” with Tai Sui' }, means: { zh: '旧的约定会松动：该重订的重订，别让它自己散', en: 'old arrangements loosen: renew what should be renewed before it comes apart by itself' } },
  liuHe: { folk: { zh: '六合太岁', en: 'In step with Tai Sui (the paired sign)' }, means: { zh: '容易凑到一处：好商量，也容易答应得太快', en: 'things come together easily: people agree quickly, and so may you' } },
  sanHe: { folk: { zh: '三合太岁', en: 'Allied with Tai Sui (the trine)' }, means: { zh: '有人同路：适合一起做', en: 'others are going your way: good for doing things together' } },
  sanHui: { folk: { zh: '与太岁同方', en: 'On the same side as Tai Sui' }, means: { zh: '同一方的三个属相之一：声气相近，付出也容易多', en: 'one of three signs on the same side of the circle: close in mood, and apt to give a lot' } },
  none: { folk: { zh: '不犯太岁', en: 'No tie to Tai Sui this year' }, means: { zh: '民间历书今年没有特别点到：平常的一年，节奏由自己定', en: 'almanacs do not single this sign out: an ordinary year whose pace is yours to set' } },
};

// ---------------------------------------------------------------- which sign a person has

export interface BirthSign {
  /** by the Start of Spring, as BaZi changes the year */
  sign: BranchKey;
  /** by the Lunar New Year, as a family may count */
  lunar: BranchKey;
  /** the other one it may be, where the time of birth cannot settle it */
  also?: BranchKey;
  /** the two days on which a year changes, in the calendar year of the birth: the solar term to the minute, Beijing time */
  lichun: string;
  newYear: string;
  /** born while a year was changing: said beside the sign, in a line or two */
  notice?: Bi;
}
const pad = (n: number): string => String(n).padStart(2, '0');
const an = (name: string): string => `${name === 'Ox' ? 'an' : 'a'} ${name}`;
const dayOf = (s: Solar): string => `${s.getYear()}-${pad(s.getMonth())}-${pad(s.getDay())}`;
const plusDay = (d: string, n: number): string => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

const turnsIn = new Map<number, { lichun: string; newYear: string }>();
/** The Start of Spring and the Lunar New Year of a calendar year, worked out from the sky and the moon and not looked up. */
export function yearTurns(year: number): { lichun: string; newYear: string } {
  let out = turnsIn.get(year);
  if (!out) {
    const spring = Solar.fromYmd(year, 2, 15).getLunar().getPrevJie(true).getSolar();
    let day = `${year}-01-15`;
    for (; ; day = plusDay(day, 1)) {
      const [y, m, d] = day.split('-').map(Number) as [number, number, number];
      const l = Solar.fromYmd(y, m, d).getLunar();
      if (l.getMonth() === 1 && l.getDay() === 1) break;
      if (day > `${year}-03-01`) throw new Error(`[@ziwei/core/newyear] no Lunar New Year in ${year}`);
    }
    out = { lichun: spring.toYmdHms().slice(0, 16), newYear: day };
    turnsIn.set(year, out);
  }
  return out;
}
/** The last day on which a birth is told how its sign was counted: whichever is later of the two turns, and never before 10 February. */
export const noticeUntil = (year: number): string => {
  const { lichun, newYear } = yearTurns(year);
  return [`${year}-02-10`, lichun.slice(0, 10), newYear].sort()[2]!;
};

const signAt = (at: string): BranchKey => {
  const [d, t = '12:00'] = at.split(/[ T]/) as [string, string?];
  const [y, m, n] = d.split('-').map(Number) as [number, number, number];
  const [hh, mm] = t.split(':').map(Number) as [number, number];
  return branchFromZh(Solar.fromYmdHms(y, m, n, hh, mm, 0).getLunar().getYearZhiExact());
};
const lunarSign = (day: string): BranchKey => {
  const [y, m, n] = day.split('-').map(Number) as [number, number, number];
  return branchFromZh(Solar.fromYmd(y, m, n).getLunar().getYearZhi());
};
const sayDay = (d: string, lang: 'zh' | 'en'): string => {
  const [, m, n] = d.slice(0, 10).split('-').map(Number) as [number, number, number];
  return lang === 'zh' ? `${m} 月 ${n} 日` : `${['January', 'February', 'March'][m - 1]} ${n}`;
};

/**
 * The sign of a birth at `at` (local time as the chart reads it, YYYY-MM-DD HH:mm). `range`: the other moments it may have been.
 * `instant`: the same moment in Beijing time, where the birth was elsewhere.
 */
export function signOf(at: string, range: string[] = [], instant?: string): BirthSign {
  const day = at.slice(0, 10);
  const year = Number(day.slice(0, 4));
  const { lichun, newYear } = yearTurns(year);
  const sign = signAt(at);
  const lunar = lunarSign(day);
  const also = [...range.map(signAt), ...(instant ? [signAt(instant)] : [])].find((s) => s !== sign);
  const out: BirthSign = { sign, lunar, lichun, newYear, ...(also ? { also } : {}) };
  if (day > noticeUntil(year)) return out;
  const [A, B, C] = [ZODIAC_NAME[sign], ZODIAC_NAME[lunar], also && ZODIAC_NAME[also]];
  const when = { zh: `${year} 年立春在 ${sayDay(lichun, 'zh')} 北京时间 ${lichun.slice(11)}，农历新年在 ${sayDay(newYear, 'zh')}`, en: `In ${year} the Start of Spring fell on ${sayDay(lichun, 'en')} at ${lichun.slice(11)} Beijing time, and the Lunar New Year on ${sayDay(newYear, 'en')}` };
  if (C) {
    out.notice = {
      zh: `${when.zh}。你出生在立春前后，单凭现有的出生时间定不下来：可能属${A.zh}，也可能属${C.zh}。`,
      en: `${when.en}. You were born so close to the Start of Spring that the birth time given cannot settle it: your sign may be the ${A.en} or the ${C.en}.`,
    };
  } else if (sign !== lunar) {
    out.notice = {
      zh: `${when.zh}。这里与八字一致，按立春换年，你属${A.zh}；若按农历新年算，你属${B.zh}。两种算法都有人用。`,
      en: `${when.en}. Here the year changes at the Start of Spring, as it does in BaZi, which makes you ${an(A.en)}; counted by the Lunar New Year you are ${an(B.en)}. Both ways are in use.`,
    };
  } else {
    out.notice = { zh: `${when.zh}。两种算法都一样：你属${A.zh}。`, en: `${when.en}. Counted either way, you are ${an(A.en)}.` };
  }
  return out;
}

// ---------------------------------------------------------------- what the person's own chart makes of it

/** `eased`: another pillar joins one of the two. `echoed`: another pillar has the same kind of tie. `both`. `alone`: nothing else in the chart touches it. */
export type MeetsKind = 'eased' | 'echoed' | 'both' | 'alone' | 'elsewhere' | 'quiet';
export interface Meets { kind: MeetsKind; said: Bi }
const PILLAR_SAID: Record<PillarPos, Bi> = { year: { zh: '年柱', en: 'year pillar' }, month: { zh: '月柱', en: 'month pillar' }, day: { zh: '日柱', en: 'day pillar' }, hour: { zh: '时柱', en: 'hour pillar' } };
type Pillars = Record<PillarPos, { stem: StemKey; branch: BranchKey }>;
const branchName = (b: BranchKey): Bi => ({ zh: ZH_CN[b]!, en: ganzhiName('jiaHeavenly', b).en.split('-')[1]! });

/** How the other pillars stand to the tie between a sign and a year. The hour counts only where it is known. */
export function meets(pillars: Pillars, year: { stem: StemKey; branch: BranchKey }, hour: boolean): Meets {
  const sign = pillars.year.branch;
  const mood = MOOD[relationsOf(sign, year.branch)[0]!];
  const own = (['month', 'day', ...(hour ? ['hour' as const] : [])] as PillarPos[]).map((pos) => ({ pos, branch: pillars[pos].branch, stem: pillars[pos].stem }));
  const stems = (list: readonly (readonly [StemKey, StemKey, ...unknown[]])[], a: StemKey, b: StemKey): boolean => list.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
  const stemSaid = (b: StemKey): Bi => ({ zh: ZH_CN[b]!, en: ganzhiName(b, sign).en.split('-')[0]! });
  const T = stemSaid(year.stem);
  const [Y, S] = [branchName(year.branch), branchName(sign)];
  const joins: Bi[] = [];
  const again: Bi[] = [];
  if (stems(STEM_HE, year.stem, pillars.year.stem)) joins.push({ zh: `流年天干${T.zh}与你的年干${stemSaid(pillars.year.stem).zh}相合`, en: `the year’s stem ${T.en} joins your own year stem ${stemSaid(pillars.year.stem).en}` });
  for (const { pos, branch, stem } of own) {
    const P = PILLAR_SAID[pos];
    const B = branchName(branch);
    const tie = relationsOf(branch, year.branch)[0]!;
    if (paired(LIU_HE, branch, year.branch)) joins.push({ zh: `${P.zh}的${B.zh}与流年的${Y.zh}相合`, en: `${B.en} in your ${P.en} joins the year’s ${Y.en}` });
    else if (branch !== sign && paired(LIU_HE, branch, sign)) joins.push({ zh: `${P.zh}的${B.zh}与年支${S.zh}相合`, en: `${B.en} in your ${P.en} joins your year branch ${S.en}` });
    else if (MOOD[tie] === 'moving') again.push({ zh: `${P.zh}的${B.zh}与流年的${Y.zh}也有牵动`, en: `${B.en} in your ${P.en} is stirred by the year’s ${Y.en} too` });
    // one line a pillar: its stem is told where its branch has nothing to say
    else if (stems(STEM_CHONG, year.stem, stem)) again.push({ zh: `${P.zh}的天干${stemSaid(stem).zh}与流年的${T.zh}相冲`, en: `${stemSaid(stem).en}, the stem of your ${P.en}, is opposed by the year’s ${T.en}` });
    else if (stems(STEM_HE, year.stem, stem)) joins.push({ zh: `${P.zh}的天干${stemSaid(stem).zh}与流年的${T.zh}相合`, en: `${stemSaid(stem).en}, the stem of your ${P.en}, joins the year’s ${T.en}` });
  }
  const list = (all: Bi[]): Bi => ({ zh: all.map((x) => x.zh).join('，'), en: all.map((x) => x.en).join(', and ') });
  const J = list(joins);
  const G = list(again);
  const cap = (t: string): string => t[0]!.toUpperCase() + t.slice(1);
  if (mood === 'moving') {
    if (joins.length && again.length) return { kind: 'both', said: { zh: `放到你的整张盘里，${J.zh}，传统上看作有缓冲；同时${G.zh}，所以变动不止一处。先稳住前一样，再安排后一样。`, en: `In your whole chart, ${J.en}, which tradition reads as a cushion. At the same time ${G.en}, so more than one thing moves. Steady the first before you arrange the second.` } };
    if (joins.length) return { kind: 'eased', said: { zh: `放到你的整张盘里，${J.zh}，传统上看作有缓冲：属相说的那点摩擦，到你这里会轻一些。`, en: `In your whole chart, ${J.en}, which tradition reads as a cushion: the friction your sign is known for this year is lighter in your case.` } };
    if (again.length) return { kind: 'echoed', said: { zh: `放到你的整张盘里，${G.zh}：属相提到的变动，在你这里不只一处，值得留出余地。`, en: `In your whole chart, ${G.en}: the movement your sign speaks of shows in more than one place for you, so leave room in your plans.` } };
    return { kind: 'alone', said: { zh: '放到你的整张盘里，别的柱都没有牵动：属相说的变动只落在年柱，也就是家族与来处这一块，不必放大到整年。', en: 'In your whole chart no other pillar is touched: what your sign speaks of stays with the year pillar, which stands for family and where you come from. There is no need to stretch it over the whole year.' } };
  }
  if (mood === 'joined') {
    if (again.length) return { kind: 'both', said: { zh: `放到你的整张盘里，属相这边合得来，可是${G.zh}：人好商量，事情仍要重新安排。`, en: `In your whole chart your sign gets along with the year, yet ${G.en}: people are easy to talk to, and some things still need rearranging.` } };
    if (joins.some((j) => /相合/.test(j.zh))) return { kind: 'eased', said: { zh: `放到你的整张盘里，${J.zh}，合的地方不止一处：答应之前，先看看手上已经有几件。`, en: `In your whole chart, ${J.en}, so you are tied in at more than one place: count what you already carry before you say yes.` } };
    return { kind: 'alone', said: { zh: '放到你的整张盘里，只有年柱与流年相合：助力多半来自家人、老朋友和旧相识。', en: 'In your whole chart only the year pillar joins the year: what helps comes mostly from family, old friends and people you have known for long.' } };
  }
  if (again.length || joins.length) return { kind: 'elsewhere', said: { zh: `属相今年没有被点到，你的盘却有：${cap(again.length ? G.zh : J.zh)}。往下看的重点在这里，不在属相。`, en: `Almanacs pass over your sign this year, and your own chart does not stay still: ${again.length ? G.en : J.en}. That is what the pages below look at, not the sign.` } };
  return { kind: 'quiet', said: { zh: '属相今年没有被点到，你的四柱与流年也没有明显牵动：这一年更多看十神与宫位，往下读就是。', en: 'Almanacs pass over your sign this year, and the year touches none of your pillars either: for you the year shows in the ten gods and the palaces, as the pages below tell.' } };
}

// ---------------------------------------------------------------- the layer a text opens with

/** The most that the zodiac may weigh beside the facts of a chart (timeline.ts: weightOf), where a whole-year fact weighs up to 1. */
export const ZODIAC_CAP = 0.15;

export interface ZodiacView extends BirthSign {
  year: number;
  /** the year's pillar */
  pillar: Bi;
  branch: BranchKey;
  relations: ZodiacRelation[];
  /** what the person's own four pillars make of it; absent where the birth time leaves that open */
  meets?: Meets;
  /** the evidence it is the same as: counted there, and not here */
  refs: string[];
}

/** The layer for one chart. `others`: the charts of the other moments that an unsure time of birth may mean. */
export function zodiacView(engine: ZiweiEngine, chart: Astrolabe, year: number, flow: { stem: StemKey; branch: BranchKey }, time: TimeCertainty, others: Astrolabe[] = []): ZodiacView {
  const all = [chart, ...others].map((c) => engine.bazi(c));
  const at = (i: number): string => all[i]!.meta.localTime.slice(0, 16);
  // the same moment by Beijing time, in which solar terms are given: it matters only for a birth in another time zone
  const utc = Date.parse(engine.astro(chart).meta.utc);
  const abroad = (chart.meta.utcOffsetMinutes ?? 480) !== 480 && time === 'exact' && Number.isFinite(utc);
  const instant = abroad ? new Date(utc + 480 * 60_000).toISOString().slice(0, 16).replace('T', ' ') : undefined;
  const sign = signOf(at(0), all.slice(1).map((_, i) => at(i + 1)), instant);
  const found = all.map((b) => meets(b.pillars, flow, time === 'exact'));
  const settled = !sign.also && found.every((m) => m.said.zh === found[0]!.said.zh);
  return { ...sign, year, pillar: ganzhiName(flow.stem, flow.branch), branch: flow.branch, relations: relationsOf(sign.sign, flow.branch), ...(settled ? { meets: found[0]! } : {}), refs: [] };
}

/** The same layer as one line of evidence, for a text that wants to pick it up. It has no direction of its own: BaZi's fact has. */
export function zodiacFact(v: ZodiacView, span: Pick<NewYearFact, 'from' | 'to' | 'at' | 'until' | 'months'>): NewYearFact | null {
  if (v.also) return null;
  const [S, B, Y] = [ZODIAC_NAME[v.sign], branchName(v.sign), branchName(v.branch)];
  const tie = TAI_SUI[v.relations[0]!];
  const called = (l: 'zh' | 'en'): string => (tie.folk[l].includes('“') ? tie.folk[l] : `“${tie.folk[l]}”`);
  return {
    id: 'bz.zodiac', system: 'bazi', ...span,
    said: { zh: `属${S.zh}（年支${B.zh}），流年地支${Y.zh}：民间历书称${called('zh')}`, en: `Born under the ${S.en} (year branch ${B.en}), in a year of ${Y.en}: what almanacs call ${called('en')}` },
    theme: tie.means, fields: { sign: v.sign, branch: v.branch, relation: v.relations.join(','), derived: 'bazi-year-branch' }, rule: 'folk.zodiac', areas: [], derived: true,
  };
}
