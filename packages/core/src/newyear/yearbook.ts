/**
 * The general reading of 2027: one year, four traditions, and no birth chart.
 *
 * Each tradition is asked only for what it can say without one.
 *  - The zodiac gives the tie between a sign and the year (almanac.ts).
 *  - BaZi gives what the year and its months are to a day master, which the date of birth alone decides (daymaster.ts).
 *  - Zi Wei Dou Shu gives the year's Four Transformations, which are everyone's; where they land takes a chart, and that is said.
 *  - Western astrology gives the sky of the year over the houses counted from the sun sign (sunsign.ts).
 *
 * They are laid side by side and compared by one question, which part of life each of them leads to. Nothing is added up,
 * and where they differ the text says so. Every date comes from year2027.ts, every tie from the tables the personal
 * readings use; the words are fixed, so a page opens at once, costs nothing and cannot fail.
 */
import { ZH_CN, type BranchKey, type StemKey } from '../keys.js';
import { ELEMENT_ZH, HIDDEN_STEMS, STEM_ELEMENT, tenGodOf, type ElementKey, type TenGodKey } from '../bazi/tables.js';
import { computeCalendar } from '../bazi/calendar.js';
import { SIGNS, type PlanetKey, type SignKey } from '../astro/tables.js';
import { planetEcliptic, toSignPosition, wholeSignHouse } from '../astro/compute.js';
import { ASPECT_EN, HUA_NAME, JIE, TEN_GOD_NAME, ganzhiName, houseSaid, pointName, signName, starName, stemName, type Bi } from './names.js';
import { MOOD, TAI_SUI, ZODIAC_NAME, relationsOf, signOf, yearTurns, type BirthSign, type ZodiacRelation } from './zodiac.js';
import { DAY_2027, type DayReading } from './daymaster.js';
import { STAYS, SUN_2027, type Stay, type SunReading } from './sunsign.js';
import { LUNAR_NEW_YEAR, MONTHS_2027, SKY_2027, YEAR_ENDS, type SkyTurn } from './year2027.js';
import { DATE_SAYS, GOD_MONTH, HUA_2027, MONTH_2027, TIE_MONTH, type DateId } from './yearwords.js';
import { GOD_YEAR, type ShortId } from './short.js';
import type { ReportLang } from './report.js';

const STEM: StemKey = 'dingHeavenly';
const BRANCH: BranchKey = 'weiEarthly';
const ELEMENT_EN: Record<ElementKey, string> = { wood: 'wood', fire: 'fire', earth: 'earth', metal: 'metal', water: 'water' };
/** "甲木", "Jia wood". */
export const dayName = (s: StemKey): Bi => ({ zh: `${ZH_CN[s]}${ELEMENT_ZH[STEM_ELEMENT[s]]}`, en: `${stemName(s).en} ${ELEMENT_EN[STEM_ELEMENT[s]]}` });

// ---------------------------------------------------------------- the three keys a date of birth holds

export interface BirthKeys {
  sign: BirthSign;
  day: StemKey;
  /** the day master it would be if the hour after eleven at night belongs to the next day */
  dayLate?: StemKey;
  sun: SignKey;
  /** the neighbouring sun sign, where the sun changed sign on or about that day */
  sunAlso?: SignKey;
  /** under eighteen in the year read for */
  minor: boolean;
}
/** From a date of birth, and a time (HH:mm) where it is known. Null while the day is not a real one between 1900 and 2099. */
export function birthKeys(date: string, time = ''): BirthKeys | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return null;
  const [year, month, day] = m.slice(1).map(Number) as [number, number, number];
  const real = new Date(Date.UTC(year, month - 1, day));
  if (year < 1900 || year > 2099 || real.getUTCMonth() !== month - 1 || real.getUTCDate() !== day) return null;
  const t = /^(\d{2}):(\d{2})$/.exec(time);
  const hour = t ? Number(t[1]) : 12;
  const minute = t ? Number(t[2]) : 0;
  const pillar = (dayBoundary: 'current' | 'forward') => computeCalendar({ year, month, day, hour, minute, gender: 'female', dayBoundary } as Parameters<typeof computeCalendar>[0]).pillars.day.stem;
  const own = pillar('current');
  const late = t && hour === 23 ? pillar('forward') : own;
  // where on earth is not asked, so the sun is looked at across every time zone the day, or the minute, can have been in
  const sunAt = (h: number): SignKey => toSignPosition(planetEcliptic('sun', new Date(real.getTime() + h * 3_600_000)).lon).sign;
  const local = hour + minute / 60;
  const sun = sunAt(t ? local : 12);
  const sunAlso = (t ? [local - 14, local + 12] : [-14, 36]).map(sunAt).find((s) => s !== sun);
  return {
    sign: t ? signOf(`${date} ${time}`) : signOf(`${date} 12:00`, [`${date} 00:00`, `${date} 23:59`]),
    day: own, ...(late !== own ? { dayLate: late } : {}), sun, ...(sunAlso ? { sunAlso } : {}), minor: 2027 - year < 18,
  };
}

// ---------------------------------------------------------------- the parts of life the page is ordered by

export const TOPICS = ['work', 'money', 'love', 'people', 'learn', 'pace'] as const;
export type TopicId = (typeof TOPICS)[number];
export const TOPIC_NAME: Record<TopicId, Bi> = {
  work: { zh: '事业', en: 'Work' }, money: { zh: '钱与资源', en: 'Money' }, love: { zh: '感情', en: 'Love' }, people: { zh: '与人相处', en: 'People' },
  learn: { zh: '学习与创作', en: 'Learning and making' }, pace: { zh: '自己与节奏', en: 'You and your pace' },
};
const HOUSE_TOPIC: Record<number, TopicId> = { 1: 'pace', 2: 'money', 3: 'learn', 4: 'people', 5: 'learn', 6: 'work', 7: 'people', 8: 'money', 9: 'learn', 10: 'work', 11: 'people', 12: 'pace' };
const GOD_TOPIC: Record<TenGodKey, TopicId> = {
  biJian: 'people', jieCai: 'people', shiShen: 'learn', shangGuan: 'work', pianCai: 'money', zhengCai: 'money', qiSha: 'work', zhengGuan: 'work', pianYin: 'learn', zhengYin: 'learn',
};

// ---------------------------------------------------------------- dates, said in the reader's language

const EN_MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const BEIJING = 8 * 3_600_000;
const instant = (beijing: string): number => Date.parse(`${beijing.replace(' ', 'T')}:00Z`) - BEIJING;
const utc = (at: string): number => Date.parse(`${at}:00Z`);
/** The day something falls on: in Beijing time for a Chinese reader, in Universal Time for an English one. The page says which. */
const sayDay = (ms: number, lang: ReportLang): string => {
  const d = new Date(ms + (lang === 'zh' ? BEIJING : 0));
  const other = d.getUTCFullYear() !== 2027 ? d.getUTCFullYear() : 0;
  return lang === 'zh' ? `${other ? `${other} 年 ` : ''}${d.getUTCMonth() + 1} 月 ${d.getUTCDate()} 日` : `${EN_MONTH[d.getUTCMonth()]} ${d.getUTCDate()}${other ? `, ${other}` : ''}`;
};
/** A day of the Chinese calendar keeps its Chinese date in both languages. */
const sayChinese = (day: string, lang: ReportLang): string => sayDay(Date.parse(`${day.slice(0, 10)}T12:00:00Z`) - (lang === 'zh' ? BEIJING : 0), lang);
const shortDay = (day: string, lang: ReportLang): string => {
  const [, m, d] = day.slice(0, 10).split('-').map(Number) as [number, number, number];
  return lang === 'zh' ? `${m} 月 ${d} 日` : `${EN_MONTH[m - 1]!.slice(0, 3)} ${d}`;
};
const dayBefore = (day: string): string => new Date(Date.parse(`${day.slice(0, 10)}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

const turn = <W extends SkyTurn['what']>(what: W, test: (t: (SkyTurn & { what: W })) => boolean = () => true, nth = 0): (SkyTurn & { what: W }) => {
  const found = SKY_2027.filter((t): t is (SkyTurn & { what: W }) => t.what === what).filter(test)[nth];
  if (!found) throw new Error(`[@ziwei/core/newyear] the sky of 2027 has no such ${what}`);
  return found;
};
const body = (b: PlanetKey) => (t: { body: PlanetKey }): boolean => t.body === b;

const KIND: Record<'total' | 'annular' | 'partial' | 'penumbral', Bi> = { total: { zh: '全食', en: 'total' }, annular: { zh: '环食', en: 'annular' }, partial: { zh: '偏食', en: 'partial' }, penumbral: { zh: '半影食', en: 'penumbral' } };
const ASPECT_ZH: Record<string, string> = { trine: '成三分相', square: '成四分相', sextile: '成六分相', opposition: '相对', conjunction: '相合' };
/** One turn of the sky as a short note: "Mercury turns retrograde in Pisces". */
export function turnSaid(t: SkyTurn, lang: ReportLang): string {
  const zh = lang === 'zh';
  const P = (p: PlanetKey): string => pointName(p)[lang];
  switch (t.what) {
    case 'enters': return zh ? `${P(t.body)}进${signName(t.sign).zh}` : `${P(t.body)} enters ${signName(t.sign).en}`;
    case 'retrograde': return zh ? `${P(t.body)}开始逆行` : `${P(t.body)} turns retrograde`;
    case 'direct': return zh ? `${P(t.body)}恢复顺行` : `${P(t.body)} turns direct`;
    case 'solar': return zh ? `日${KIND[t.kind].zh}（${signName(t.sign).zh}）` : `${KIND[t.kind].en} solar eclipse in ${signName(t.sign).en}`;
    case 'lunar': return zh ? `月亮${KIND[t.kind].zh}（${signName(t.sign).zh}）` : `${KIND[t.kind].en} lunar eclipse in ${signName(t.sign).en}`;
    case 'new': return zh ? `新月在${signName(t.sign).zh}` : `new moon in ${signName(t.sign).en}`;
    case 'full': return zh ? `满月在${signName(t.sign).zh}` : `full moon in ${signName(t.sign).en}`;
    default: return zh ? `${P(t.body)}与${P(t.with)}${ASPECT_ZH[t.aspect]}` : `${P(t.body)} ${ASPECT_EN[t.aspect]} ${P(t.with)}`;
  }
}

// ---------------------------------------------------------------- the reading

/** From when to when each Chinese calendar counts this year, said in one way wherever it is said. */
export function yearSpans(lang: ReportLang): { solar: string; lunar: string } {
  const eve = dayBefore(yearTurns(2028).newYear);
  return lang === 'zh'
    ? { solar: `${sayChinese(MONTHS_2027[0]!.from, lang)}立春 至 ${sayChinese(YEAR_ENDS, lang)}立春`, lunar: `${sayChinese(LUNAR_NEW_YEAR, lang)}正月初一 至 ${sayChinese(eve, lang)}除夕` }
    : { solar: `${sayChinese(MONTHS_2027[0]!.from, lang)} to ${sayChinese(YEAR_ENDS, lang)}, from one Start of Spring to the next`, lunar: `${sayChinese(LUNAR_NEW_YEAR, lang)} to ${sayChinese(eve, lang)}, the lunar year` };
}

export interface YearKeys { sign?: BranchKey | undefined; day?: StemKey | undefined; sun?: SignKey | undefined; /** leave out what is for grown readers */ minor?: boolean | undefined }
export type YearSystem = 'zodiac' | 'bazi' | 'ziwei' | 'western';
export const YEAR_SYSTEM: Record<YearSystem, Bi> = { zodiac: { zh: '生肖', en: 'Zodiac' }, bazi: { zh: '八字', en: 'BaZi' }, ziwei: { zh: '紫微斗数', en: 'Zi Wei Dou Shu' }, western: { zh: '西方占星', en: 'Western astrology' } };

export interface YearBook {
  /** the line the sheet is headed with, and whose line it is */
  line: string;
  /** one row for each tradition: what it says, what that rests on, and for how long */
  glance: { system: YearSystem; says: string; rests: string; span: string }[];
  /** the same in plain words, for whoever reads the first lines only; without a day master or a sun sign there is less of it */
  short: { id: ShortId | 'months'; text: string }[];
  /** the part of life to read first, where two of them agree on one */
  first: TopicId | null;
  day?: { stem: StemKey; name: string; image: string; line: string; tie: string } | undefined;
  sun?: { sign: SignKey; name: string; line: string } | undefined;
  topics: { id: TopicId; title: string; of: { system: YearSystem; from: string; text: string }[] }[];
  hua: { name: string; says: string; step: string }[];
  months: { n: number; span: string; term: string; pillar: string; word: string; theme: string; own?: { god: string; word: string; text: string } | undefined; tie?: string | undefined; /** the dates of the year that begin in it */ dates: YearBook['dates'] }[];
  dates: { id: DateId; /** the month it begins in, 1 to 12; the day the year is over stands at the end of the last */ n: number; when: string; system: YearSystem; title: string; text: string }[];
  asks: { text: string; facts: string[] }[];
}


const STAY_SIGN: Record<Stay, { planet: PlanetKey; sign: SignKey }> = {
  jupiter1: { planet: 'jupiter', sign: 'leo' }, jupiter2: { planet: 'jupiter', sign: 'virgo' }, saturn: { planet: 'saturn', sign: 'aries' }, uranus: { planet: 'uranus', sign: 'gemini' },
};
/** The signs the slow planets are in, as the page's texts take them; a test holds them to the engine. */
export const YEAR_STAYS = STAY_SIGN;
const moves = utc(turn('enters', body('jupiter')).at);
const houseOf = (stay: Stay, sun: SignKey): number => wholeSignHouse(STAY_SIGN[stay].sign, sun);
const staySpan = (stay: Stay, lang: ReportLang): string => {
  const d = sayDay(moves, lang);
  if (stay === 'jupiter1') return lang === 'zh' ? `${d}以前` : `until ${d}`;
  if (stay === 'jupiter2') return lang === 'zh' ? `${d}以后` : `from ${d}`;
  return lang === 'zh' ? '整年' : 'all year';
};

const upper = (t: string): string => t.replace(/^[a-z]/, (c) => c.toUpperCase());

export function yearBook(keys: YearKeys, lang: ReportLang, now?: Date): YearBook {
  const zh = lang === 'zh';
  const day: DayReading | undefined = keys.day && DAY_2027[keys.day][lang];
  const sun: SunReading | undefined = keys.sun && SUN_2027[keys.sun][lang];
  const relations = keys.sign ? relationsOf(keys.sign, BRANCH) : undefined;
  const stemGod = keys.day && tenGodOf(keys.day, STEM);
  const branchGod = keys.day && tenGodOf(keys.day, HIDDEN_STEMS[BRANCH][0]!);
  const topicOf = (stay: Stay): TopicId => HOUSE_TOPIC[houseOf(stay, keys.sun!)]!;
  const T = (t: TopicId): string => (zh ? TOPIC_NAME[t].zh : TOPIC_NAME[t].en.toLowerCase());
  const spans = yearSpans(lang);
  const whole = spans.solar;

  const glance: YearBook['glance'] = [
    {
      system: 'zodiac',
      says: relations ? (zh ? `属${ZODIAC_NAME[keys.sign!].zh}，${TAI_SUI[relations[0]!].folk.zh}。${TAI_SUI[relations[0]!].means.zh}。` : `${ZODIAC_NAME[keys.sign!].en}. ${upper(TAI_SUI[relations[0]!].folk.en)}. ${upper(TAI_SUI[relations[0]!].means.en)}.`) : (zh ? '未年，属羊当值。' : 'A year of Wei, with the Goat on duty.'),
      rests: zh ? '属相与流年地支的关系，民间历书通行' : 'the tie between your sign and the year’s branch, as almanacs have it', span: whole,
    },
    {
      system: 'bazi',
      says: keys.day ? (zh ? `${dayName(keys.day).zh}日主见丁未，天干是${TEN_GOD_NAME[stemGod!].zh}，地支本气是${TEN_GOD_NAME[branchGod!].zh}。` : `To a ${dayName(keys.day).en} day master, Ding is the ${TEN_GOD_NAME[stemGod!].en} and the main stem of Wei the ${TEN_GOD_NAME[branchGod!].en}.`) : (zh ? '流年丁未，天干属火，地支属土。' : 'The year is Ding-Wei: fire above, earth below.'),
      rests: zh ? '出生那天的天干，对流年干支' : 'the stem of your day of birth, set against the year’s pillar', span: whole,
    },
    {
      system: 'ziwei',
      says: zh ? `丁年四化：${HUA_2027.map((h) => `${starName(h.star).zh}${HUA_NAME[h.hua].zh}`).join('、')}。` : `The four transformations of a Ding year: ${HUA_2027.map((h) => `${starName(h.star).en} ${HUA_NAME[h.hua].en}`).join(', ')}.`,
      rests: zh ? '流年天干，人人相同；落在哪一宫要看出生时辰' : 'the year’s stem, the same for everyone; the palaces they fall in depend on the hour of birth',
      span: spans.lunar,
    },
    {
      system: 'western',
      says: keys.sun
        ? (zh ? `太阳在${signName(keys.sun).zh}。木星先放宽“${houseSaid(houseOf('jupiter1', keys.sun)).zh}”，后放宽“${houseSaid(houseOf('jupiter2', keys.sun)).zh}”；土星整年要你对“${houseSaid(houseOf('saturn', keys.sun)).zh}”有耐心。` : `Sun in ${signName(keys.sun).en}. Jupiter opens ${houseSaid(houseOf('jupiter1', keys.sun)).en}, then ${houseSaid(houseOf('jupiter2', keys.sun)).en}; Saturn asks for patience with ${houseSaid(houseOf('saturn', keys.sun)).en}.`)
        : (zh ? '木星由狮子座进处女座，土星在白羊座，天王星在双子座。' : 'Jupiter moves from Leo into Virgo; Saturn is in Aries and Uranus in Gemini.'),
      rests: zh ? '行星所在的星座，由太阳星座起算的十二宫' : 'the signs the planets are in, over houses counted from the sun sign',
      span: zh ? `整年；木星 ${shortDay(new Date(moves + BEIJING).toISOString(), lang)}换座` : `all year; Jupiter changes sign on ${sayDay(moves, lang)}`,
    },
  ];

  // ---- what it comes to, in plain words
  const short: YearBook['short'] = [];
  let first: TopicId | null = null;
  const turnDay = sayDay(moves, lang);
  if (keys.day) {
    const focus = GOD_TOPIC[stemGod!];
    const [a, b] = keys.sun ? [topicOf('jupiter1'), topicOf('jupiter2')] : [null, null];
    if (focus === a || focus === b) first = focus;
    const same = !first ? '' : zh
      ? `星座也指向同一处，就是${T(first)}${a === b ? '，整年如此' : focus === a ? `，${turnDay}以前最明显` : `，${turnDay}以后最明显`}。`
      : `Your sun sign leads to the same place, ${T(first)}${a === b ? ', the whole year through' : focus === a ? `, most of all until ${turnDay}` : `, most of all from ${turnDay}`}.`;
    short.push({ id: 'kind', text: [GOD_YEAR[stemGod!][lang], same].filter(Boolean).join(zh ? '' : ' ') });
  }
  if (keys.sun) {
    const [a, b, s] = (['jupiter1', 'jupiter2', 'saturn'] as const).map((stay) => houseSaid(houseOf(stay, keys.sun!))[lang]);
    short.push(
      { id: 'room', text: zh ? `${turnDay}以前：${a}。以后：${b}。` : `Until ${turnDay}: ${a}. After that: ${b}.` },
      { id: 'slow', text: zh ? `${s}，整年都是。时间多留一些，要紧的话写下来。` : `${upper(s!)}, all year. Allow more time than you think you need, and put what matters in writing.` },
    );
  }

  // ---- topic by topic: the day master leads, and the sky joins where it touches
  const topics: YearBook['topics'] = [];
  if (day || sun) {
    for (const id of TOPICS) {
      if (id === 'love' && (keys.minor || !day)) continue;
      const of: YearBook['topics'][number]['of'] = [];
      if (day && id !== 'pace') of.push({ system: 'bazi', from: zh ? `${dayName(keys.day!).zh}日主` : `${dayName(keys.day!).en} day master`, text: day[id] });
      if (sun) {
        for (const stay of STAYS) {
          if (topicOf(stay) !== id) continue;
          const { planet, sign } = STAY_SIGN[stay];
          of.push({ system: 'western', from: zh ? `${pointName(planet).zh}在${signName(sign).zh} · ${staySpan(stay, lang)}` : `${pointName(planet).en} in ${signName(sign).en}, ${staySpan(stay, lang)}`, text: sun[stay] });
        }
      }
      if (of.length) topics.push({ id, title: TOPIC_NAME[id][lang], of });
    }
  }

  // ---- the year's own turns
  const starts = [...MONTHS_2027.map((m) => m.from), YEAR_ENDS];
  const at = (t: SkyTurn): number => utc(t.at);
  const span = (a: SkyTurn, b: SkyTurn): string => (zh ? `${sayDay(at(a), lang)} 至 ${sayDay(at(b), lang)}` : `${sayDay(at(a), lang)} to ${sayDay(at(b), lang)}`);
  const mercury = (n: number): [SkyTurn, SkyTurn] => [turn('retrograde', body('mercury'), n), turn('direct', body('mercury'), n)];
  const found: [DateId, YearSystem, number, string][] = [
    ['lichun', 'bazi', instant(starts[0]!), zh ? `${shortDay(starts[0]!, lang)} ${starts[0]!.slice(11)}` : `${sayChinese(starts[0]!, lang)}, ${starts[0]!.slice(11)} Beijing time`],
    ['newYear', 'ziwei', instant(`${LUNAR_NEW_YEAR} 00:00`), sayChinese(LUNAR_NEW_YEAR, lang)],
    ...([['solar1', turn('solar')], ['mars', turn('direct', body('mars'))], ['trine1', turn('aspect', (t) => t.body === 'jupiter' && t.with === 'saturn')], ['jupiter', turn('enters', body('jupiter'))], ['solar2', turn('solar', undefined, 1)], ['square', turn('aspect', (t) => t.body === 'jupiter' && t.with === 'uranus')]] as [DateId, SkyTurn][]).map(([id, t]): [DateId, YearSystem, number, string] => [id, 'western', at(t), sayDay(at(t), lang)]),
    ...([0, 1, 2] as const).map((n): [DateId, YearSystem, number, string] => { const [a, b] = mercury(n); return [`mercury${n + 1}` as DateId, 'western', at(a), span(a, b)]; }),
    ['saturn', 'western', at(turn('retrograde', body('saturn'))), span(turn('retrograde', body('saturn')), turn('direct', body('saturn')))],
    ['ends', 'bazi', instant(YEAR_ENDS), zh ? `${sayChinese(YEAR_ENDS, lang)} ${YEAR_ENDS.slice(11)}` : `${sayChinese(YEAR_ENDS, lang)}, ${YEAR_ENDS.slice(11)} Beijing time`],
  ];
  const dates: YearBook['dates'] = found.sort((a, b) => a[2] - b[2]).map(([id, system, ms, when]) => ({ id, n: starts.findIndex((_, i) => i < 12 && ms < instant(starts[i + 1]!)) + 1 || 12, when, system, title: DATE_SAYS[id].title[lang], text: DATE_SAYS[id].text[lang] }));

  // ---- month by month
  const months: YearBook['months'] = MONTHS_2027.map((m, i) => {
    const [from, to] = [instant(starts[i]!), instant(starts[i + 1]!)];
    const god = keys.day && tenGodOf(keys.day, m.stem);
    const ties = keys.sign ? relationsOf(keys.sign, m.branch) : [];
    const tie = ties.map((r) => TIE_MONTH[r]).find(Boolean);
    return {
      n: i + 1, span: zh ? `${shortDay(starts[i]!, lang)} 至 ${shortDay(dayBefore(starts[i + 1]!), lang)}` : `${shortDay(starts[i]!, lang)} to ${shortDay(dayBefore(starts[i + 1]!), lang)}`,
      term: JIE[m.jie]![lang], pillar: ganzhiName(m.stem, m.branch)[lang], word: MONTH_2027[i]!.word[lang], theme: MONTH_2027[i]!.theme[lang],
      own: god ? { god: TEN_GOD_NAME[god][lang], word: GOD_MONTH[god].word[lang], text: GOD_MONTH[god].of[i < 10 ? 0 : 1][lang] } : undefined,
      tie: tie?.[lang],
      dates: dates.filter((d) => d.n === i + 1),
    };
  });

  // ---- the months to mark: where the sign meets a month's branch, and where a month's stem asks for one kind of work
  const tied = (...of: ZodiacRelation[]) => (i: number): boolean => !!keys.sign && relationsOf(keys.sign, MONTHS_2027[i]!.branch).some((r) => of.includes(r));
  const ruled = (god: TenGodKey) => (i: number): boolean => !!keys.day && tenGodOf(keys.day, MONTHS_2027[i]!.stem) === god;
  const tight = tied('chong', 'hai');
  // in the order of the calendar; a month to keep loose is not also the one to put something into
  const marks = months.flatMap((m, i) => {
    const on = tight(i) ? [] : [tied('liuHe')(i) && (zh ? '约人商量' : 'talks and meetings'), ruled('zhengCai')(i) && (zh ? '对账收款' : 'settling accounts'), ruled('qiSha')(i) && (zh ? '最难的那件事' : 'the hardest task')].filter((t): t is string => !!t);
    return tight(i) ? [`${m.span}${zh ? '：多留空档。' : ': leave slack.'}`] : on.length ? [`${m.span}${zh ? '：' : ': '}${on.join(zh ? '、' : ', ')}${zh ? '。' : '.'}`] : [];
  });
  if (marks.length) short.push({ id: 'months', text: marks.join(zh ? '' : ' ') });

  // ---- questions to go on with, each with the lines of this page it rests on
  const fact = { zodiac: glance[0]!, bazi: glance[1]!, ziwei: glance[2]!, western: glance[3]! };
  const line = (s: YearSystem): string => `${YEAR_SYSTEM[s][lang]}${zh ? '：' : ': '}${fact[s].says}`;
  const asks: YearBook['asks'] = [];
  if (day) asks.push({ text: day.ask, facts: [line('bazi')] });
  if (keys.sun) {
    const d = sayDay(moves, lang);
    asks.push({ text: zh ? `木星在 ${d}换座。这一天之前和之后，我各该先做哪一件？` : `Jupiter changes sign on ${d}. What should I do first before that day, and what after it?`, facts: [line('western')] });
  }
  if (keys.day && keys.sun) {
    asks.push(first
      ? { text: zh ? `八字和星座都指向${T(first)}，帮我把它拆成三步，一步一个日期。` : `BaZi and my sun sign both point to ${T(first)}. Help me turn that into three tasks with a date for each.`, facts: [line('bazi'), line('western')] }
      : { text: zh ? '八字和星座看重的事不一样，我该怎么安排先后？' : 'BaZi and my sun sign stress different things. How do I decide what comes first?', facts: [line('bazi'), line('western')] });
  }
  if (keys.sign) {
    const r = relations![0]!;
    const who = ZODIAC_NAME[keys.sign];
    asks.push({ text: MOOD[r] === 'quiet'
      ? (zh ? `属${who.zh}今年没有特别的说法，那我安排这一年时该看什么？` : `The almanacs say nothing special about the ${who.en} this year. What should I go by when I plan it?`)
      : (zh ? `属${who.zh}今年叫“${TAI_SUI[r].folk.zh}”，落到实际安排上是什么意思？` : `What does the almanac’s word on the ${who.en} this year mean for my actual plans?`), facts: [line('zodiac')] });
  }
  const at0 = now?.getTime() ?? instant(starts[0]!);
  const m = months[Math.max(0, starts.findIndex((_, i) => i < 12 && at0 < instant(starts[i + 1]!)))]!;
  asks.push({
    text: zh ? `帮我安排 ${m.span}这一个月：先做什么，什么可以放一放？` : `Help me plan the month from ${m.span}: what comes first, and what can wait?`,
    facts: [`${m.pillar}${zh ? '月' : ' month'}${zh ? '：' : ': '}${m.theme}`, ...(m.own ? [`${m.own.god}${zh ? '：' : ': '}${m.own.text}`] : []), ...(m.tie ? [upper(m.tie)] : [])],
  });
  asks.push({ text: zh ? '今年的四化会落在我命盘的哪几宫？要看出来需要哪些资料？' : 'Which palaces of my own chart do this year’s four transformations fall in, and what is needed to find out?', facts: [line('ziwei')] });

  return {
    line: day?.line ?? sun?.line ?? '', glance, short, first,
    day: day && { stem: keys.day!, name: dayName(keys.day!)[lang], image: day.image, line: day.line, tie: day.tie },
    sun: sun && { sign: keys.sun!, name: signName(keys.sun!)[lang], line: sun.line },
    topics, hua: HUA_2027.map((h) => ({ name: zh ? `${starName(h.star).zh}${HUA_NAME[h.hua].zh}` : `${starName(h.star).en} ${HUA_NAME[h.hua].en}`, says: h.says[lang], step: h.step[lang] })),
    months, dates, asks,
  };
}

export { SIGNS as SUN_SIGNS };
