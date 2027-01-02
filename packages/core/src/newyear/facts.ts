/**
 * What a chart says about one Gregorian year, as a list of dated facts (the New Year edition's evidence).
 *
 * The engine computes every date and placement here, each tradition by its own calendar; a language model later only
 * explains them, and names the facts it rests on by their ids. So a report can be checked: a reference to a fact
 * that is not in this list is an invention.
 *
 *  - Zi Wei Dou Shu: the year begins at Lunar New Year (or at the Start of Spring, when the school says so), and its
 *    months are lunar months. The year's Four Transformations follow the chart's own school, custom table included. A
 *    transformed star that is not found in the natal chart is said to be unknown, and nothing is claimed about a palace.
 *  - BaZi: the year begins at the Start of Spring and each month at its solar term, to the minute, Beijing time.
 *  - Western astrology: annual profection, with the age on each side of the birthday; the days on which a slow planet
 *    passes a point of the birth chart; and the sky at the moment of the birthday, which is never spread over the months.
 *
 * Between two of those beginnings the traditions disagree about which year it is (5 February 2027: BaZi is already in
 * Ding-Wei, default Zi Wei Dou Shu still in Bing-Wu). Both are kept.
 *
 * `time: 'unknown'` leaves out everything that needs the hour of birth: Zi Wei Dou Shu whole, the hour pillar, the
 * ascendant and its houses, and the sky of the birthday, whose moment would be a made-up noon. `time: 'approximate'`
 * computes the chart across the range given (yearFacts) and keeps only what is the same throughout. Nothing is guessed in
 * place of either; `omitted` says what was left out and why.
 */
import { Lunar, Solar } from 'lunar-typescript';
import { ZiweiEngine, type BirthInput } from '../engine.js';
import { MUTAGENS, PALACES, ZH_CN, type MutagenKey, type PalaceKey } from '../keys.js';
import type { Astrolabe, HoroscopeSnapshot } from '../types.js';
import { sihuaForStem } from '../analyzer/sihua.js';
import { branchFromZh, stemFromZh, tenGodOf, type PillarPos } from '../bazi/tables.js';
import { liuNianOf, flowInteractions, type FlowKind } from '../bazi/flow.js';
import { astroYear, planetEcliptic, type PlanetKey, type PointKey } from '../astro/index.js';
import { threadsOf, turnsOf, type NewYearThread, type NewYearTurn } from './threads.js';
import { balanceStructure, lordStructure, palaceStructure, STRUCTURE_FIELDS, type Structure } from './structure.js';
import { checkTimeline, onDay } from './timeline.js';
import { leadOf } from './ledger.js';
import { zodiacFact, zodiacView, type ZodiacView } from './zodiac.js';
import {
  AREAS, AREA_PALACE, ASPECT_EN, HOUSE_AREAS, HUA_LEAN, HUA_NAME, HUA_THEME, JIE, PALACE_AREAS, PASS_LEAN, PASS_THEME, PLANET_LEAN, POINT_AREAS, TEN_GOD_AREAS, TEN_GOD_LEAN,
  TEN_GOD_NAME, TEN_GOD_THEME, ganzhiName, houseTheme, palaceName, pointName, signName, starName, starTheme, stemName, VENUS_THEME, type AreaId, type Bi, type Leaning,
} from './names.js';
import { ASPECT_ZH, SIGNS } from '../astro/tables.js';

export type NewYearSystem = 'ziwei' | 'bazi' | 'astro';
export type TimeCertainty = 'exact' | 'approximate' | 'unknown';

export interface NewYearFact {
  id: string;
  system: NewYearSystem;
  /** the days it holds for, both included (Beijing time for the Chinese calendars, the birthplace's for a birthday) */
  from?: string;
  to?: string;
  /** the exact moment it begins, when there is one: YYYY-MM-DD HH:mm, Beijing time */
  at?: string;
  /** and the exact moment it is over: the first at which it no longer holds */
  until?: string;
  /** what the engine found */
  said: Bi;
  /** the traditional association, as something to think about; not reviewed by an expert */
  theme?: Bi;
  /** the chart fields behind it */
  fields: Record<string, string | number>;
  /** the rule applied */
  rule: string;
  areas: AreaId[];
  /** which way the symbol points, in the few words the three traditions are compared by (names.ts: LEANING) */
  lean?: Leaning;
  /** the areas it speaks to in that comparison, where they are fewer than `areas` */
  speaks?: AreaId[];
  /** the Gregorian months it may be used for; absent: the whole year */
  months?: number[];
  /** what stands behind it in the chart: a star's own seat or a borrowed one, the lord's dignity (./structure.ts) */
  detail?: Bi;
  /** a folk view of another fact: weighed lightly, and never counted beside the fact it is a view of (./zodiac.ts) */
  derived?: true;
  /** it was over on the day the text was written: something to look back on, and no more (./timeline.ts) */
  over?: true;
}

export interface NewYearFacts {
  year: number;
  time: TimeCertainty;
  school: { preset: string; yearStart: 'lunar' | 'lichun'; customTransformations: boolean; said: Bi };
  /** the first day of the year in each Chinese calendar */
  starts: { ziwei: string | null; bazi: string };
  facts: NewYearFact[];
  /** what was left out, and why */
  omitted: { system: NewYearSystem; said: Bi }[];
  /** what the traditions disagree about; empty when they agree */
  disagreements: Bi[];
  /** minutes either side of the time given, for an approximate one: only what holds throughout is here */
  spread?: number;
  /** where the traditions speak to the same part of life, and how they stand to each other (./threads.ts) */
  threads?: NewYearThread[];
  /** the days on which one of the calendars turns over */
  turns?: NewYearTurn[];
  /** the reader is under eighteen on the first day of the year: nothing here speaks of love */
  minor?: true;
  /** the zodiac, as the layer a text opens with; absent in a text written before there was one */
  zodiac?: ZodiacView;
  /** the moment the text was written for, Beijing time (YYYY-MM-DD HH:mm): what was over by then is left out */
  asOf?: string;
}

const pad = (n: number): string => String(n).padStart(2, '0');
const ymd = (y: number, m: number, d: number): string => `${y}-${pad(m)}-${pad(d)}`;
const plus = (date: string, days: number): string => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const solarDay = (s: Solar): string => ymd(s.getYear(), s.getMonth(), s.getDay());
/** the Gregorian months of `year` that [from, to] touches */
const monthsOf = (year: number, from: string, to: string): number[] => {
  const a = from < ymd(year, 1, 1) ? 1 : Number(from.slice(5, 7));
  const b = to > ymd(year, 12, 31) ? 12 : Number(to.slice(5, 7));
  return Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);
};
const clip = (year: number, from: string, to: string): { from: string; to: string } => ({
  from: from < ymd(year, 1, 1) ? ymd(year, 1, 1) : from,
  to: to > ymd(year, 12, 31) ? ymd(year, 12, 31) : to,
});

const FLOW: Partial<Record<FlowKind, Bi>> = {
  fuyin: { zh: '干支全同（伏吟）', en: 'the same pillar repeats' }, zhiFuyin: { zh: '地支相同', en: 'the same branch repeats' }, fanyin: { zh: '天克地冲', en: 'stem and branch both oppose' },
  stemHe: { zh: '天干五合', en: 'the stems combine' }, stemChong: { zh: '天干相冲', en: 'the stems oppose' }, liuHe: { zh: '地支六合', en: 'the branches combine' },
  liuChong: { zh: '地支相冲', en: 'the branches oppose' }, xing: { zh: '地支相刑', en: 'the branches rub against each other' }, hai: { zh: '地支相害', en: 'the branches get in each other’s way' }, po: { zh: '地支相破', en: 'the branches loosen each other' },
};
const together = new Set<FlowKind>(['stemHe', 'liuHe']);
const PILLAR: Record<PillarPos, Bi & { areas: AreaId[]; stands: Bi }> = {
  year: { zh: '年柱', en: 'year pillar', areas: ['family'], stands: { zh: '家族与来处', en: 'family and where you come from' } },
  month: { zh: '月柱', en: 'month pillar', areas: ['career'], stands: { zh: '工作与日常秩序', en: 'work and the order of your days' } },
  day: { zh: '日柱', en: 'day pillar', areas: ['relationships', 'routines'], stands: { zh: '自己与身边的人', en: 'you and the person closest to you' } },
  hour: { zh: '时柱', en: 'hour pillar', areas: ['learning'], stands: { zh: '计划与后来的事', en: 'plans and what comes later' } },
};

/** The first days of the Zi Wei months that touch `year`, each with the day the next one begins. */
function ziweiSegments(year: number, exact: boolean): { from: string; to: string }[] {
  const firsts: string[] = [];
  if (exact) {
    for (let m = -1; m <= 13; m++) {
      const date = new Date(Date.UTC(year, m - 1, 15));
      firsts.push(solarDay(Solar.fromYmd(date.getUTCFullYear(), date.getUTCMonth() + 1, 15).getLunar().getPrevJie(true).getSolar()));
    }
  } else {
    // a lunar month begins on its first day: found by walking the days, so that a leap month is one of its own
    for (let day = ymd(year - 1, 11, 25); day <= ymd(year + 1, 1, 31); day = plus(day, 1)) {
      const [y, m, d] = day.split('-').map(Number) as [number, number, number];
      if (Solar.fromYmd(y, m, d).getLunar().getDay() === 1) firsts.push(day);
    }
  }
  return firsts
    .map((from, i) => ({ from, to: firsts[i + 1] ? plus(firsts[i + 1] as string, -1) : '' }))
    .filter((s) => s.to && s.to >= ymd(year, 1, 1) && s.from <= ymd(year, 12, 31));
}

/** A palace's fields and the line on what stands behind them. */
const told = (p: Parameters<typeof palaceStructure>[0], fields: NewYearFact['fields']): Pick<NewYearFact, 'fields' | 'detail'> => joined(palaceStructure(p), fields);
const joined = (x: Structure, fields: NewYearFact['fields']): Pick<NewYearFact, 'fields' | 'detail'> => ({ fields: { ...fields, ...x.fields }, ...(x.detail ? { detail: x.detail } : {}) });

function ziweiFacts(engine: ZiweiEngine, chart: Astrolabe, year: number): { facts: NewYearFact[]; start: string } {
  const out: NewYearFact[] = [];
  const school = chart.meta.school;
  const at = (day: string): HoroscopeSnapshot => {
    const [y, m, d] = day.split('-').map(Number);
    return engine.horoscope(chart, `${y}-${m}-${d} 12:00`);
  };
  const natal = (index: number): PalaceKey => chart.palaces[index]?.name ?? PALACES[0];
  const palaceOf = (star: string): number | null => chart.palaces.find((p) => [...p.majorStars, ...p.minorStars].some((s) => s.key === star))?.index ?? null;

  // the natal places the year is read against: the Life palace and the six the report's areas stand on
  for (const [i, key] of [...new Set<PalaceKey>(['soulPalace', ...AREAS.map((a) => AREA_PALACE[a])])].entries()) {
    const p = chart.palaces.find((x) => x.name === key);
    if (!p) continue;
    const majors = p.majorStars.filter((s) => s.type === 'major').map((s) => s.key);
    const borrowed = majors.length === 0 && p.borrowed ? p.borrowed.stars.map((s) => s.key) : [];
    const shown = majors.length ? majors : borrowed;
    const name = palaceName(key);
    out.push({
      id: `zw.natal.${i}`,
      system: 'ziwei',
      said: {
        zh: `本命${name.zh}：${shown.length ? `${shown.map((s) => starName(s).zh).join('、')}${borrowed.length ? '（空宫，借对宫）' : ''}` : '无主星'}`,
        en: `Natal ${name.en}: ${shown.length ? `${shown.map((s) => starName(s).en).join(', ')}${borrowed.length ? ' (empty; read from the opposite palace)' : ''}` : 'no major star'}`,
      },
      ...(shown.length ? { theme: { zh: shown.map((s) => starTheme(s).zh).join(';'), en: shown.map((s) => starTheme(s).en).join('; ') } } : {}),
      ...told(p, { palace: key, stars: shown.join(',') }),
      rule: 'zw.natal-palace',
      areas: key === 'soulPalace' ? [...AREAS] : PALACE_AREAS[key],
    });
  }

  // tradition calls this palace health; here it is asked about rest and rhythm only, and said to be no finding
  const restful = chart.palaces.find((x) => x.name === 'healthPalace');
  if (restful) {
    const shown = (restful.majorStars.some((s) => s.type === 'major') ? restful.majorStars.filter((s) => s.type === 'major') : restful.borrowed?.stars ?? []).map((s) => s.key);
    out.push({
      id: 'zw.rest', system: 'ziwei',
      said: {
        zh: `本命${palaceName('healthPalace').zh}：${shown.length ? shown.map((s) => starName(s).zh).join('、') : '无主星'}；这里只问作息与节奏，不说明身体状况`,
        en: `Natal ${palaceName('healthPalace').en}: ${shown.length ? shown.map((s) => starName(s).en).join(', ') : 'no major star'}; asked here about rest and rhythm only, it says nothing about the body`,
      },
      ...(shown.length ? { theme: { zh: `放到作息里问：${shown.map((s) => starTheme(s).zh).join('；')}`, en: `Asked of daily rhythm: ${shown.map((s) => starTheme(s).en).join('; ')}` } } : {}),
      ...told(restful, { palace: 'healthPalace', stars: shown.join(',') }), rule: 'zw.rest', areas: ['routines'],
    });
  }

  const segments = ziweiSegments(year, school.horoscopeDivide === 'exact');
  const shots = segments.map((s) => ({ ...s, shot: at(plus(s.from, 9)) }));
  const main = shots.find((s) => s.from >= ymd(year, 6, 1)) ?? shots[shots.length - 1]!;
  const same = (s: HoroscopeSnapshot) => s.yearly.stem === main.shot.yearly.stem && s.yearly.branch === main.shot.yearly.branch;
  const start = shots.find((s) => same(s.shot))!.from;
  const gz = ganzhiName(main.shot.yearly.stem, main.shot.yearly.branch);
  const first = shots[0]!;
  if (!same(first.shot)) {
    const before = ganzhiName(first.shot.yearly.stem, first.shot.yearly.branch);
    const to = plus(start, -1);
    out.push({
      id: 'zw.year.before', system: 'ziwei', from: ymd(year, 1, 1), to,
      said: { zh: `${start} 之前，紫微仍在${before.zh}年`, en: `Until ${to}, Zi Wei Dou Shu is still in the ${before.en} year` },
      fields: { yearly: before.zh }, rule: 'zw.year-boundary', areas: [], months: monthsOf(year, ymd(year, 1, 1), to),
    });
  }
  const seat = natal(main.shot.yearly.index);
  const until = shots.find((s) => s.from > start && !same(s.shot))?.from;
  const span = { from: start, to: until ? plus(until, -1) : ymd(year, 12, 31) };
  // a year that runs through a palace without a major star is read across: told here, where no line on its stars follows
  const through = chart.palaces[main.shot.yearly.index];
  const across = through && !through.majorStars.some((s) => s.type === 'major') ? (through.borrowed?.stars ?? []).filter((s) => s.type === 'major') : [];
  const crossing: Bi | null = across.length && seat !== 'healthPalace' ? { zh: `这一宫没有主星，从对宫借${across.map((s) => starName(s.key).zh).join('、')}来看，分量较轻`, en: `this palace has no major star; ${across.map((s) => starName(s.key).en).join(', ')} ${across.length > 1 ? 'are' : 'is'} read across from the opposite one, and weigh${across.length > 1 ? '' : 's'} less` } : null;
  out.push({
    id: 'zw.year', system: 'ziwei', ...span,
    said: { zh: `${gz.zh}年自 ${start} 起；流年命宫落在本命${palaceName(seat).zh}`, en: `The ${gz.en} year begins on ${start}; the year’s Life Palace sits on the natal ${palaceName(seat).en}` },
    ...(crossing ? { detail: crossing } : {}), fields: { yearly: gz.zh, yearlyPalace: seat, ...(crossing ? { derived: 'borrowed' } : {}) }, rule: 'zw.year-palace', areas: PALACE_AREAS[seat], months: monthsOf(year, span.from, span.to),
  });
  // the star the year runs through: what the old books' verses on a year are about. Not said of the health palace
  const met = chart.palaces[main.shot.yearly.index]?.majorStars.filter((s) => s.type === 'major').map((s) => s.key) ?? [];
  if (met.length && seat !== 'healthPalace') {
    out.push({
      id: 'zw.year.stars', system: 'ziwei', ...span,
      said: { zh: `流年命宫所在的本命${palaceName(seat).zh}，主星是${met.map((s) => starName(s).zh).join('、')}`, en: `In the natal ${palaceName(seat).en}, where the year’s Life Palace sits: ${met.map((s) => starName(s).en).join(', ')}` },
      theme: { zh: met.map((s) => starTheme(s).zh).join('；'), en: met.map((s) => starTheme(s).en).join('; ') },
      ...told(chart.palaces[main.shot.yearly.index]!, { palace: seat, stars: met.join(',') }), rule: 'zw.year-stars', areas: PALACE_AREAS[seat], months: monthsOf(year, span.from, span.to),
    });
  }
  // the ten-year period, which may change within the year (at the birthday, in some schools): found to the day
  const stretch: { from: string; shot: HoroscopeSnapshot }[] = [{ from: ymd(year, 1, 1), shot: at(ymd(year, 1, 1)) }];
  const ends = at(ymd(year, 12, 31));
  if (ends.decadal.index !== stretch[0]!.shot.decadal.index) {
    let low = ymd(year, 1, 1);
    let high = ymd(year, 12, 31);
    while (plus(low, 1) < high) {
      const mid = plus(low, Math.floor((Date.parse(high) - Date.parse(low)) / 172_800_000));
      if (at(mid).decadal.index === stretch[0]!.shot.decadal.index) low = mid;
      else high = mid;
    }
    stretch.push({ from: high, shot: at(high) });
  }
  stretch.forEach(({ from, shot }, i) => {
    const ten = chart.palaces[shot.decadal.index];
    if (!ten) return;
    const age = (stretch.length > 1 ? shot : main.shot).age.nominalAge;
    const whole = stretch.length === 1;
    const to = stretch[i + 1] ? plus(stretch[i + 1]!.from, -1) : ymd(year, 12, 31);
    out.push({
      id: i ? 'zw.decade.after' : 'zw.decade', system: 'ziwei', ...(whole ? {} : { from, to, months: monthsOf(year, from, to) }),
      said: {
        zh: `${whole ? `${year} 年` : i ? `${from} 起` : `${to} 之前`}虚岁 ${age}，大限（${ten.decadal.range[0]}–${ten.decadal.range[1]} 岁）行本命${palaceName(ten.name).zh}`,
        en: `${whole ? 'At' : i ? `From ${from}, at` : `Until ${to}, at`} nominal age ${age}, the ten-year period (ages ${ten.decadal.range[0]}–${ten.decadal.range[1]}) runs through the natal ${palaceName(ten.name).en}`,
      },
      fields: { nominalAge: age, decadalPalace: ten.name }, rule: 'zw.decade', areas: PALACE_AREAS[ten.name],
    });
  });
  sihuaForStem(main.shot.yearly.stem, school).forEach((star, i) => {
    const hua = MUTAGENS[i] as MutagenKey;
    const index = palaceOf(star);
    const id = `zw.hua.${hua.slice(5).toLowerCase()}`;
    const table = school.mutagens?.[main.shot.yearly.stem] ? { zh: '自定义四化表', en: 'your own transformation table' } : { zh: '通行四化表', en: 'the default transformation table' };
    if (index === null) {
      out.push({
        id, system: 'ziwei', ...span,
        said: { zh: `${starName(star).zh}${HUA_NAME[hua].zh}（${table.zh}）；本盘未见此星落宫，不作宫位解读`, en: `${starName(star).en} takes ${HUA_NAME[hua].en} (${table.en}); its place in this chart is unknown, so no palace is read` },
        fields: { star, transformation: hua, palace: 'unknown' }, rule: `zw.hua.${hua.slice(5).toLowerCase()}`, areas: [], months: monthsOf(year, span.from, span.to),
      });
      return;
    }
    const p = natal(index);
    out.push({
      id, system: 'ziwei', ...span,
      said: { zh: `${starName(star).zh}${HUA_NAME[hua].zh}，落本命${palaceName(p).zh}（${table.zh}）`, en: `${starName(star).en} takes ${HUA_NAME[hua].en} in the natal ${palaceName(p).en} (${table.en})` },
      theme: { zh: `${starTheme(star).zh}；${HUA_THEME[hua].zh}`, en: `${starTheme(star).en}; ${HUA_THEME[hua].en}` },
      fields: { star, transformation: hua, palace: p }, rule: `zw.hua.${hua.slice(5).toLowerCase()}`, areas: PALACE_AREAS[p], lean: HUA_LEAN[hua], months: monthsOf(year, span.from, span.to),
    });
  });
  for (const s of shots) {
    const p = natal(s.shot.monthly.index);
    const mgz = ganzhiName(s.shot.monthly.stem, s.shot.monthly.branch);
    out.push({
      id: `zw.month.${s.from}`, system: 'ziwei', from: s.from, to: s.to,
      said: { zh: `${mgz.zh}月（${s.from} 至 ${s.to}），流月命宫落在本命${palaceName(p).zh}`, en: `The ${mgz.en} month (${s.from} to ${s.to}): the month’s Life Palace sits on the natal ${palaceName(p).en}` },
      fields: { monthly: mgz.zh, monthlyPalace: p }, rule: school.horoscopeDivide === 'exact' ? 'zw.month-solar-term' : 'zw.month-lunar', areas: PALACE_AREAS[p], months: monthsOf(year, s.from, s.to),
    });
  }
  return { facts: out, start };
}

function baziFacts(engine: ZiweiEngine, chart: Astrolabe, year: number, time: TimeCertainty): { facts: NewYearFact[]; start: string } {
  const out: NewYearFact[] = [];
  const bazi = engine.bazi(chart);
  const day = bazi.dayMaster.stem;
  const element: Record<string, Bi> = { wood: { zh: '木', en: 'Wood' }, fire: { zh: '火', en: 'Fire' }, earth: { zh: '土', en: 'Earth' }, metal: { zh: '金', en: 'Metal' }, water: { zh: '水', en: 'Water' } };
  const el = element[bazi.dayMaster.element]!;
  out.push({
    id: 'bz.day', system: 'bazi',
    said: { zh: `日主${stemName(day).zh}${el.zh}`, en: `Day Master: ${stemName(day).en} ${el.en}` },
    fields: { dayMaster: stemName(day).zh }, rule: 'bz.day-master', areas: [...AREAS],
  });
  const seat = bazi.pillars.day.hidden[0]!;
  out.push({
    id: 'bz.partner', system: 'bazi',
    said: {
      zh: `日支${ZH_CN[bazi.pillars.day.branch]}，八字里看伴侣的位置；其中主气为${TEN_GOD_NAME[seat.tenGod].zh}`,
      en: `The day branch ${ganzhiName(day, bazi.pillars.day.branch).en.split('-')[1]}, BaZi’s place for a partner, holds ${TEN_GOD_NAME[seat.tenGod].en}`,
    },
    theme: { zh: `放到感情里问：${TEN_GOD_THEME[seat.tenGod].zh}`, en: `Asked of love: ${TEN_GOD_THEME[seat.tenGod].en}` },
    fields: { branch: bazi.pillars.day.branch, tenGod: seat.tenGod }, rule: 'bz.partner-place', areas: ['relationships'],
  });
  const jie = Array.from({ length: 12 }, (_, i) => {
    const s = Solar.fromYmd(year, i + 1, 15).getLunar().getPrevJie(true).getSolar();
    return { day: solarDay(s), at: s.toYmdHms().slice(0, 16) };
  });
  const spring = jie[1]!;
  const next = Solar.fromYmd(year + 1, 2, 15).getLunar().getPrevJie(true).getSolar();
  const term = (y: number, m: number) => {
    const s = Solar.fromYmd(y, m, 15).getLunar().getPrevJie(true).getSolar();
    return { day: solarDay(s), at: s.toYmdHms().slice(0, 16) };
  };
  const last = term(year + 1, 1);
  const over = { until: next.toYmdHms().slice(0, 16), months: monthsOf(year, spring.day, ymd(year, 12, 31)) };
  const yearGod = (y: number) => {
    const ln = liuNianOf(bazi, y);
    return { ...ln, gz: ganzhiName(ln.stem, ln.branch), god: ln.stemTenGod };
  };
  const now = yearGod(year);
  const old = yearGod(year - 1);
  out.push({
    id: 'bz.year.before', system: 'bazi', from: ymd(year, 1, 1), to: spring.day, until: spring.at,
    said: { zh: `立春（${spring.at}）之前仍是${old.gz.zh}年，流年天干为${TEN_GOD_NAME[old.god].zh}`, en: `Before the Start of Spring (${spring.at}) it is still the ${old.gz.en} year; its stem is your ${TEN_GOD_NAME[old.god].en}` },
    fields: { yearly: old.gz.zh, tenGod: old.god }, rule: 'bz.year-lichun', areas: [], months: monthsOf(year, ymd(year, 1, 1), spring.day),
  });
  out.push({
    id: 'bz.year', system: 'bazi', from: spring.day, to: plus(solarDay(next), -1), at: spring.at, ...over,
    said: { zh: `立春（${spring.at}）起为${now.gz.zh}年，流年天干对日主${stemName(day).zh}为${TEN_GOD_NAME[now.god].zh}`, en: `From the Start of Spring (${spring.at}) it is the ${now.gz.en} year; its stem is ${TEN_GOD_NAME[now.god].en} to your ${stemName(day).en} Day Master` },
    theme: TEN_GOD_THEME[now.god], ...(time === 'unknown' ? { fields: { yearly: now.gz.zh, tenGod: now.god } } : joined(balanceStructure(bazi, now.stem, now.god === 'qiSha'), { yearly: now.gz.zh, tenGod: now.god })), rule: `bz.ten-god.${now.god}`, areas: [...AREAS], lean: TEN_GOD_LEAN[now.god], speaks: TEN_GOD_AREAS[now.god],
  });
  // the ten-year cycles that touch the year: each begins on its own day, which is seldom the first of January
  const opens = (i: number): string => `${Number(bazi.yun.startDate.slice(0, 4)) + (i - 1) * 10}${bazi.yun.startDate.slice(4, 10)}`;
  // that day moves four months for every day of the birth's distance from a solar term: with the hour unsure, a cycle is
  // named only when it runs well past the year on both sides, and then by its years alone
  const sure = time === 'exact' ? 0 : 130;
  bazi.yun.daYun
    .filter((d) => d.index > 0 && (sure ? opens(d.index) < plus(ymd(year, 1, 1), -sure) && opens(d.index + 1) > plus(ymd(year, 12, 31), sure) : opens(d.index) <= ymd(year, 12, 31) && opens(d.index + 1) > ymd(year, 1, 1)))
    .forEach((d, i, all) => {
      const dgz = ganzhiName(d.stem, d.branch);
      const from = opens(d.index);
      const to = plus(opens(d.index + 1), -1);
      const whole = all.length === 1 && from <= ymd(year, 1, 1);
      const when = sure ? null : { from, to };
      out.push({
        id: i ? 'bz.decade.after' : 'bz.decade', system: 'bazi', ...when,
        said: { zh: `大运${dgz.zh}${when ? `（${from} 至 ${to}）` : ''}，天干为${TEN_GOD_NAME[d.stemTenGod].zh}`, en: `The ten-year cycle is ${dgz.en}${when ? ` (${from} to ${to})` : ''}; its stem is your ${TEN_GOD_NAME[d.stemTenGod].en}` },
        theme: TEN_GOD_THEME[d.stemTenGod], fields: { decade: dgz.zh, tenGod: d.stemTenGod }, rule: `bz.ten-god.${d.stemTenGod}`, areas: [...new Set<AreaId>([...TEN_GOD_AREAS[d.stemTenGod], 'career', 'learning'])],
        lean: TEN_GOD_LEAN[d.stemTenGod], speaks: TEN_GOD_AREAS[d.stemTenGod], ...(whole ? {} : { months: monthsOf(year, from, to) }),
      });
    });
  const hits = flowInteractions(bazi, 'liunian', now.stem, now.branch).filter((h) => FLOW[h.kind] && h.targets.length === 1 && !(time === 'unknown' && h.targets[0] === 'hour'));
  // one line a pillar: the strongest of what happens there, in the engine's order
  hits.filter((h, i) => hits.findIndex((x) => x.targets[0] === h.targets[0]) === i).forEach((h, i) => {
    const pos = PILLAR[h.targets[0]!];
    const p = bazi.pillars[h.targets[0]!];
    const how = FLOW[h.kind]!;
    out.push({
      id: `bz.meet.${i + 1}`, system: 'bazi', from: spring.day, to: plus(solarDay(next), -1), at: spring.at, ...over,
      said: { zh: `流年${now.gz.zh}与${pos.zh}${ganzhiName(p.stem, p.branch).zh}：${how.zh}`, en: `The year’s ${now.gz.en} and your ${pos.en} ${ganzhiName(p.stem, p.branch).en}: ${how.en}` },
      theme: together.has(h.kind)
        ? { zh: `${pos.stands.zh}：有合，想一想可以和谁一起做`, en: `${pos.stands.en}: they join, so ask what could be done together` }
        : { zh: `${pos.stands.zh}：有动，想一想哪里需要重新安排`, en: `${pos.stands.en}: something shifts, so ask what may need rearranging` },
      fields: { yearly: now.gz.zh, pillar: h.targets[0]!, relation: h.kind }, rule: `bz.relation.${h.kind}`, areas: pos.areas, lean: together.has(h.kind) ? 'share' : 'change',
    });
  });
  // thirteen months touch the year: January begins in the one that opened in December
  [term(year - 1, 12), ...jie].forEach((j, n, all) => {
    const gz = (n ? Solar.fromYmd(year, n, 15) : Solar.fromYmd(year - 1, 12, 15)).getLunar().getMonthInGanZhiExact();
    const name = JIE[(n + 11) % 12]!;
    const stem = stemFromZh(gz[0]!);
    const branch = branchFromZh(gz[1]!);
    const god = tenGodOf(day, stem);
    const close = all[n + 1] ?? last;
    const pillar = ganzhiName(stem, branch);
    out.push({
      id: `bz.month.${n}`, system: 'bazi', from: j.day, to: close.day, at: j.at, until: close.at,
      said: { zh: `${name.zh}（${j.at}）起为${pillar.zh}月，月干为${TEN_GOD_NAME[god].zh}`, en: `From ${name.en} (${j.at}) it is the ${pillar.en} month; its stem is your ${TEN_GOD_NAME[god].en}` },
      theme: TEN_GOD_THEME[god], fields: { monthly: pillar.zh, monthlyEn: pillar.en, term: name.zh, termEn: name.en, tenGod: god }, rule: `bz.ten-god.${god}`, areas: [...AREAS], months: monthsOf(year, j.day, close.day),
    });
  });
  return { facts: out, start: spring.day };
}

const SLOW: PlanetKey[] = ['jupiter', 'saturn', 'uranus', 'neptune', 'pluto'];
const ANGLES = [[0, 'conjunction'], [60, 'sextile'], [90, 'square'], [120, 'trine'], [180, 'opposition']] as const;
const skies = new Map<number, number[][]>();
/** Where the five slow planets stand on each day of a year, at noon UTC. */
function skyOf(year: number): number[][] {
  let sky = skies.get(year);
  if (!sky) {
    const days = (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86_400_000;
    sky = SLOW.map((p) => Array.from({ length: days }, (_, d) => planetEcliptic(p, new Date(Date.UTC(year, 0, 1 + d, 12))).lon));
    if (skies.size > 4) skies.clear();
    skies.set(year, sky);
  }
  return sky;
}
const apart = (a: number, b: number): number => Math.abs(((a - b + 540) % 360) - 180);

/**
 * The days on which a slow planet stands within a degree of an aspect to a point of the birth chart. A point that moves
 * with the hour of birth is given by the two ends of where it may be, and a day counts only if it counts for both.
 */
function passes(year: number, points: { key: PointKey; ends: [number, number] }[]): NewYearFact[] {
  const found: (NewYearFact & { rank: number })[] = [];
  const sky = skyOf(year);
  for (const [n, { key, ends }] of points.entries()) {
    SLOW.forEach((planet, p) => {
      for (const [angle, aspect] of ANGLES) {
        if (aspect === 'sextile' && planet !== 'jupiter' && planet !== 'saturn') continue;
        let from = -1;
        sky[p]!.forEach((lon, d) => {
          const on = ends.every((end) => Math.abs(apart(lon, end) - angle) <= 1);
          if (on && from < 0) from = d;
          if (from >= 0 && (!on || d === sky[p]!.length - 1)) {
            const a = plus(ymd(year, 1, 1), from);
            const b = plus(ymd(year, 1, 1), on ? d : d - 1);
            // one that runs over the edge of the year is not said to begin or end there
            const zh = `${from ? a : `${year} 年之前`} 至 ${on ? `${year} 年底以后` : b}`;
            const en = `${from ? a : `Since before ${year}`} to ${on ? `beyond the end of ${year}` : b}`;
            from = -1;
            const soft = aspect === 'trine' || aspect === 'sextile';
            found.push({
              id: '', system: 'astro', from: a, to: b, rank: n * 2 + (soft ? 3 : 0) + (planet === 'jupiter' || planet === 'saturn' ? 0 : 2),
              said: {
                zh: `${zh}：行运${pointName(planet).zh}与本命${pointName(key).zh}${ASPECT_ZH[aspect]}（一度以内）`,
                en: `${en}: transiting ${pointName(planet).en} ${ASPECT_EN[aspect]} natal ${pointName(key).en} (within one degree)`,
              },
              theme: PASS_THEME[planet], fields: { transit: planet, natal: key, aspect }, rule: 'as.transit-window', areas: POINT_AREAS[key] ?? [], lean: soft && planet === 'saturn' ? 'build' : PASS_LEAN[planet], months: monthsOf(year, a, b),
            });
          }
        });
      }
    });
  }
  const best = [...found].sort((x, y) => x.rank - y.rank || (x.from! < y.from! ? -1 : 1)).slice(0, 8);
  return best.sort((x, y) => (x.from! < y.from! ? -1 : 1)).map(({ rank: _, ...f }, i) => ({ ...f, id: `as.pass.${i + 1}` }));
}

function astroFacts(engine: ZiweiEngine, chart: Astrolabe, year: number, time: TimeCertainty, others: Astrolabe[]): NewYearFact[] {
  const out: NewYearFact[] = [];
  const astro = engine.astro(chart);
  const after = astroYear(astro, year);
  const birthday = after.transits.at.slice(0, 10);
  const houses = time !== 'unknown' && !!astro.ascendant;
  const sun = astro.planets.find((p) => p.key === 'sun')!;
  const range = [chart, ...others].map((c) => engine.astro(c));
  if (range.every((c) => c.bigThree.sun === astro.bigThree.sun)) {
    out.push({
      id: 'as.sun', system: 'astro',
      said: { zh: `本命太阳在${signName(sun.sign).zh}`, en: `Natal Sun in ${signName(sun.sign).en}` },
      fields: { sun: sun.sign }, rule: 'as.natal-sun', areas: [...AREAS],
    });
  }
  const venus = astro.planets.find((p) => p.key === 'venus')!;
  if (range.every((c) => c.planets.find((p) => p.key === 'venus')!.sign === venus.sign)) {
    out.push({
      id: 'as.venus', system: 'astro',
      said: { zh: `本命金星在${signName(venus.sign).zh}`, en: `Natal Venus in ${signName(venus.sign).en}` },
      theme: VENUS_THEME[venus.sign], fields: { venus: venus.sign }, rule: 'as.natal-venus', areas: ['relationships'],
    });
  }
  if (houses) {
    const facing = SIGNS[(SIGNS.indexOf(astro.ascendant!.sign) + 6) % 12]!;
    out.push({
      id: 'as.seventh', system: 'astro',
      said: { zh: `第 7 宫在${signName(facing).zh}（整宫制）`, en: `House 7 is ${signName(facing).en} (whole-sign houses)` },
      theme: houseTheme(7), fields: { house: 7, sign: facing }, rule: 'as.seventh-house', areas: ['relationships'],
    });
    const daily = SIGNS[(SIGNS.indexOf(astro.ascendant!.sign) + 5) % 12]!;
    out.push({
      id: 'as.sixth', system: 'astro',
      said: { zh: `第 6 宫在${signName(daily).zh}（整宫制）`, en: `House 6 is ${signName(daily).en} (whole-sign houses)` },
      theme: houseTheme(6), fields: { house: 6, sign: daily }, rule: 'as.sixth-house', areas: ['routines'],
    });
    const before = astroYear(astro, year - 1);
    const fact = (y: typeof after, id: string, from: string, to: string): NewYearFact => {
      const { house, sign, timeLord } = y.profection;
      return {
        id, system: 'astro', from, to,
        said: {
          zh: `${from} 至 ${to}（${y.age} 周岁）：小限行至第 ${house} 宫（${signName(sign).zh}），年主星${pointName(timeLord).zh}`,
          en: `${from} to ${to} (age ${y.age}): annual profection reaches house ${house} (${signName(sign).en}); lord of the year ${pointName(timeLord).en}`,
        },
        theme: houseTheme(house), ...joined(lordStructure(astro, timeLord), { age: y.age, house, sign, lord: timeLord }), rule: 'as.profection', areas: HOUSE_AREAS[house] ?? [], ...(PLANET_LEAN[timeLord] ? { lean: PLANET_LEAN[timeLord] } : {}), months: monthsOf(year, from, to),
      };
    };
    if (birthday > ymd(year, 1, 1)) out.push(fact(before, 'as.before', ymd(year, 1, 1), plus(birthday, -1)));
    out.push(fact(after, 'as.after', birthday, ymd(year, 12, 31)));
  }
  // the points that may be used: with the hour unknown or approximate, only those that hardly move in the time it may have been
  const steady: PointKey[] = time === 'exact' ? ['sun', 'midheaven', 'ascendant', 'moon', 'venus', 'mercury'] : ['sun', 'venus', 'mercury'];
  const spots = steady.flatMap((key) => {
    const at = range.map((c) => (key === 'ascendant' ? c.ascendant : key === 'midheaven' ? c.midheaven : c.planets.find((p) => p.key === key))?.longitude);
    if (at.some((x) => x === undefined)) return [];
    const from = at[0]!;
    const off = (at as number[]).map((x) => ((x - from + 540) % 360) - 180);
    return [{ key, ends: [from + Math.min(...off) + 360, from + Math.max(...off) + 360].map((x) => x % 360) as [number, number] }];
  });
  out.push(...passes(year, spots));
  // the moment of the birthday is known only when the moment of birth is
  (time === 'exact' ? after.transits.aspects : [])
    .filter((a) => houses || (a.natal !== 'ascendant' && a.natal !== 'midheaven'))
    .slice(0, 3)
    .forEach((a, i) => {
      out.push({
        id: `as.sky.${i + 1}`, system: 'astro', from: birthday, to: birthday,
        said: {
          zh: `生日当刻（${after.transits.at}）的天象：${pointName(a.transit).zh}与本命${pointName(a.natal).zh}${ASPECT_ZH[a.type]}（差 ${a.orb}°）；只代表这一刻`,
          en: `The sky at the moment of your birthday (${after.transits.at}): ${pointName(a.transit).en} ${ASPECT_EN[a.type]} natal ${pointName(a.natal).en} (orb ${a.orb}°); this holds for that moment only`,
        },
        fields: { transit: a.transit, natal: a.natal, aspect: a.type, orb: a.orb }, rule: 'as.birthday-sky', areas: [], months: [Number(birthday.slice(5, 7))],
      });
    });
  return out;
}

/** Everything a New Year report may rest on, for one chart and one Gregorian year. */
type Ziwei = ReturnType<typeof ziweiFacts>;
/** Two births an hour apart often have one and the same Zi Wei chart: it is then read once. */
const layout = (c: Astrolabe): string => JSON.stringify([c.lunarDate, c.solarDate, c.palaces.map((p) => [p.name, p.decadal, p.majorStars.map((s) => s.key), p.minorStars.map((s) => s.key)])]);

export function newYearFacts(engine: ZiweiEngine, chart: Astrolabe, year = 2027, time: TimeCertainty = 'exact', others: Astrolabe[] = [], read = new Map<string, Ziwei>()): NewYearFacts {
  const school = chart.meta.school;
  const exact = school.horoscopeDivide === 'exact';
  const omitted: NewYearFacts['omitted'] = [];
  let zw: Ziwei | null = null;
  if (time !== 'unknown') {
    const same = layout(chart);
    zw = read.get(same) ?? ziweiFacts(engine, chart, year);
    read.set(same, zw);
  }
  if (!zw) {
    omitted.push({ system: 'ziwei', said: { zh: '紫微斗数全部依赖出生时辰，本次不作解读', en: 'Zi Wei Dou Shu depends on the hour of birth throughout, so it is left out' } });
    omitted.push({ system: 'bazi', said: { zh: '时柱未知，只用年、月、日三柱', en: 'The hour pillar is unknown; only the year, month and day pillars are used' } });
    omitted.push({ system: 'astro', said: { zh: '上升、宫位与生日当刻的天象都依赖出生时间，不作解读；只用太阳、金星、水星的位置', en: 'The ascendant, the houses and the sky of the birthday depend on the time of birth and are left out; only the places of the Sun, Venus and Mercury are used' } });
  }
  const bz = baziFacts(engine, chart, year, time);
  const as = astroFacts(engine, chart, year, time, others);
  if (time !== 'unknown' && !engine.astro(chart).ascendant) {
    omitted.push({ system: 'astro', said: { zh: '缺少出生地，没有上升星座，小限不作解读', en: 'Without a birthplace there is no ascendant, so the annual profection is left out' } });
  }
  const disagreements: Bi[] = [];
  if (zw && zw.start !== bz.start) {
    const [a, b] = zw.start < bz.start ? [zw.start, bz.start] : [bz.start, zw.start];
    const name = ganzhiName(...(() => { const g = Lunar.fromDate(new Date(year, 6, 1, 12)).getYearInGanZhiExact(); return [stemFromZh(g[0]!), branchFromZh(g[1]!)] as const; })());
    const early = bz.start < zw.start;
    disagreements.push({
      zh: `${name.zh}年的起点不同：${early ? '八字' : '紫微'}自 ${a} 起，${early ? '紫微' : '八字'}自 ${b} 起。这几天两种历法各算各的，都保留。`,
      en: `The ${name.en} year begins on different days: ${early ? 'BaZi' : 'Zi Wei Dou Shu'} on ${a}, ${early ? 'Zi Wei Dou Shu' : 'BaZi'} on ${b}. In between, each tradition keeps its own date and both are shown.`,
    });
  }
  // the zodiac, from the year pillar that BaZi has already: one more view of it, and no further witness
  const opened = bz.facts.find((f) => f.id === 'bz.year')!;
  const flow = liuNianOf(engine.bazi(chart), year);
  const zodiac = zodiacView(engine, chart, year, { stem: flow.stem, branch: flow.branch }, time, others);
  const sign = zodiacFact(zodiac, { from: opened.from, to: opened.to, at: opened.at, until: opened.until, months: opened.months });
  zodiac.refs = [...(sign ? [sign.id] : []), ...bz.facts.filter((f) => f.id.startsWith('bz.meet.') && f.fields.pillar === 'year').map((f) => f.id)];
  const facts = [...(zw?.facts ?? []), ...bz.facts, ...(sign ? [sign] : []), ...as];
  return steady({
    year,
    time,
    zodiac,
    school: {
      preset: school.preset,
      yearStart: exact ? 'lichun' : 'lunar',
      customTransformations: !!school.mutagens && Object.keys(school.mutagens).length > 0,
      said: {
        zh: `安星：${school.algorithm === 'zhongzhou' ? '中州派' : '全书通行版'}；流年起点：${exact ? '立春' : '正月初一'}；晚子时：${school.dayDivide === 'forward' ? '归次日' : '归当日'}`,
        en: `Star placement: ${school.algorithm === 'zhongzhou' ? 'Zhongzhou school' : 'Quanshu, the common version'}; the year begins at ${exact ? 'the Start of Spring' : 'Lunar New Year'}; births after 23:00 count to ${school.dayDivide === 'forward' ? 'the next day' : 'the same day'}`,
      },
    },
    starts: { ziwei: zw?.start ?? null, bazi: bz.start },
    facts,
    omitted,
    disagreements,
  });
}

/** The same facts with what is worked out from them: the threads, which tradition leads where they pull apart, and the days that turn. */
export function woven(f: NewYearFacts): NewYearFacts {
  const threads = threadsOf(f.facts).map((t) => {
    const lead = t.relation === 'differ' ? leadOf(t.voices, f) : undefined;
    return lead ? { ...t, lead } : t;
  });
  return { ...f, threads, turns: turnsOf(f.facts, f.year).map((t) => (f.asOf && (t.at ?? `${t.date} 00:00`) <= f.asOf ? { ...t, past: true as const } : t)) };
}
/** Held to the calendars before anything rests on it: periods that contradict each other are left out and said to be. */
function steady(f: NewYearFacts): NewYearFacts {
  const wrong = checkTimeline(f);
  if (!wrong.length) return woven(f);
  const ids = new Set(wrong.flatMap((w) => w.ids));
  const systems = [...new Set(wrong.map((w) => w.system))];
  return woven({
    ...f, facts: f.facts.filter((x) => !ids.has(x.id)),
    omitted: [...f.omitted, ...systems.map((system) => ({ system, said: { zh: `${SYSTEM_SAID[system].zh}有几段起止日期互相矛盾，已经略去`, en: `Some ${SYSTEM_SAID[system].en} periods contradict each other in their dates and are left out` } }))],
  });
}
/** As they stand on the day a text is written. Facts that were kept from an earlier day are only ever pruned further. */
export const asOn = (f: NewYearFacts, asOf: string | undefined): NewYearFacts => (asOf ? woven(onDay(f, asOf)) : f);

/** The facts one Gregorian month may use: those of the month, and those that hold all year. */
export const factsForMonth = (facts: NewYearFacts, month: number): NewYearFact[] => facts.facts.filter((f) => !f.months || f.months.includes(month));

/** How far either side of the time given an approximate one is looked at, in minutes, when the person does not say. */
export const SPREAD = 120;
const moved = (input: BirthInput, minutes: number): BirthInput => {
  const d = new Date(Date.UTC(input.year, input.month - 1, input.day, input.hour, input.minute ?? 0) + minutes * 60_000);
  return { ...input, year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: d.getUTCHours(), minute: d.getUTCMinutes() };
};
const SYSTEM_SAID: Record<NewYearSystem, Bi> = { ziwei: { zh: '紫微斗数', en: 'Zi Wei Dou Shu' }, bazi: { zh: '八字', en: 'BaZi' }, astro: { zh: '西方占星', en: 'Western astrology' } };

/** Full years of age on the first day of the year. */
export const ageAt = (input: Pick<BirthInput, 'year' | 'month' | 'day'>, year: number): number => year - input.year - (input.month > 1 || input.day > 1 ? 1 : 0);
/** What a text read with, or by, someone under eighteen never speaks of. */
export const ROMANCE = { en: /\b(?:romance|romantic|romantically|dating|lovers?|boyfriends?|girlfriends?|crush(?:es)?|in love|love life|marriage|married|flirt\w*|sex\w*|Partner Palace|partners?)\b/i, zh: /恋爱|恋人|感情|约会|男友|女友|男朋友|女朋友|对象|暗恋|表白|桃花|结婚|婚姻|伴侣|夫妻|情侣|性感/ };
/** And the words that are only ever about it: what such a text is held to. */
export const ROMANCE_WORDS = {
  en: /\b(?:romance|romantic\w*|lovers?|boyfriends?|girlfriends?|(?:a|your|have a) crush|in love|love life|love interest|married|marriage|flirt\w*|sexual\w*|sexy|dating|go(?:ing)? on a date)\b/i,
  zh: /恋爱|恋人|谈对象|约会|男友|女友|男朋友|女朋友|暗恋|表白|桃花|结婚|婚姻|情侣|谈感情|感情生活|性感/,
};
/** The same facts without the ones that speak of love. */
export function withoutLove(f: NewYearFacts): NewYearFacts {
  const facts = f.facts
    .map((x) => (x.theme && x.rule === 'as.profection' && (ROMANCE.en.test(x.theme.en) || ROMANCE.zh.test(x.theme.zh)) ? { ...x, theme: x.fields.house === 7 ? { zh: '与人相处、说好约定', en: 'getting along and keeping agreements' } : { zh: '创造与玩', en: 'making things and play' } } : x))
    .filter((x) => !(x.areas.length === 1 && x.areas[0] === 'relationships' && !x.id.startsWith('as.pass.')) && !ROMANCE.en.test(x.said.en) && !(x.theme && (ROMANCE.en.test(x.theme.en) || ROMANCE.zh.test(x.theme.zh))));
  return woven({ ...f, facts });
}

/**
 * The facts of a birth whose time is known, roughly known, or not known. With a rough one the chart is computed across
 * the whole range (`spread` minutes either side), and a fact stays only if every chart in it says the same. `asOf`: the
 * moment of writing, Beijing time; what is over by then is left out (./timeline.ts).
 */
export function yearFacts(engine: ZiweiEngine, input: BirthInput, year: number, time: TimeCertainty, spread = SPREAD, asOf?: string): NewYearFacts {
  const facts = allFacts(engine, input, year, time, spread);
  return asOn(ageAt(input, year) < 18 ? { ...withoutLove(facts), minor: true } : facts, asOf);
}
function allFacts(engine: ZiweiEngine, input: BirthInput, year: number, time: TimeCertainty, spread: number): NewYearFacts {
  if (time === 'exact') return newYearFacts(engine, engine.fromBirth(input), year, time);
  if (time === 'unknown') {
    // noon stands for the day; the two ends of the day say how far the Sun and the near planets may have moved
    const noon: BirthInput = { ...input, hour: 12, minute: 0, useTrueSolarTime: false };
    return newYearFacts(engine, engine.fromBirth(noon), year, time, [-719, 719].map((m) => engine.fromBirth(moved(noon, m))));
  }
  const key = (c: Astrolabe): string => `${c.meta.chartHash}|${engine.astro(c).ascendant?.sign}|${engine.astro(c).bigThree.sun}`;
  const given = engine.fromBirth(input);
  const all: Astrolabe[] = [];
  for (let m = -spread; m < spread; m += 20) all.push(engine.fromBirth(moved(input, m)));
  all.push(engine.fromBirth(moved(input, spread)));
  const ends = [all[0]!, all[all.length - 1]!];
  const seen = new Map([[key(given), given], ...all.map((c) => [key(c), c] as const)]);
  const read = new Map<string, Ziwei>();
  const base = newYearFacts(engine, given, year, time, ends, read);
  const said = [...seen.values()].filter((c) => c !== given).map((c) => new Map(newYearFacts(engine, c, year, time, ends, read).facts.map((f) => [f.said.zh, f.detail?.zh])));
  // the windows of the slow planets were already taken over the whole range
  let facts = base.facts.filter((f) => f.id.startsWith('as.pass.') || said.every((s) => s.has(f.said.zh))).map((f): NewYearFact => {
    // the placement holds throughout and what stands behind it does not: the placement is kept, the rest is not said
    if (!f.detail || said.every((s) => s.get(f.said.zh) === f.detail!.zh)) return f;
    const { detail: _, ...rest } = f;
    return { ...rest, fields: Object.fromEntries(Object.entries(f.fields).filter(([k]) => !(STRUCTURE_FIELDS as readonly string[]).includes(k))) };
  });
  const omitted = [...base.omitted];
  for (const system of ['ziwei', 'bazi', 'astro'] as const) {
    const own = facts.filter((f) => f.system === system);
    const lost = base.facts.filter((f) => f.system === system).length - own.length;
    if (!lost) continue;
    const empty = !own.some((f) => f.areas.length);
    if (empty) facts = facts.filter((f) => f.system !== system);
    omitted.push({
      system,
      said: empty
        ? { zh: `出生时间前后 ${spread} 分钟内，${SYSTEM_SAID[system].zh}的落宫全都会变，本次不作解读`, en: `Within ${spread} minutes either side of the birth time, everything ${SYSTEM_SAID[system].en} rests on changes, so it is left out` }
        : { zh: `出生时间前后 ${spread} 分钟内，${SYSTEM_SAID[system].zh}有 ${lost} 项会变，已略去，只保留始终不变的部分`, en: `Within ${spread} minutes either side of the birth time, ${lost} of the ${SYSTEM_SAID[system].en} facts change; they are left out, and only what stays the same is kept` },
    });
  }
  const gone = !facts.some((f) => f.system === 'ziwei');
  const sign = facts.some((f) => f.id === 'bz.zodiac');
  return woven({ ...base, spread, facts, omitted, ...(base.zodiac ? { zodiac: { ...base.zodiac, refs: base.zodiac.refs.filter((r) => (r === 'bz.zodiac' ? sign : facts.some((f) => f.id === r))) } } : {}), ...(gone ? { starts: { ...base.starts, ziwei: null }, disagreements: [] } : {}) });
}
