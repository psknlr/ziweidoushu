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
 *  - Western astrology: annual profection, with the age on each side of the birthday; the slow planets are looked at
 *    once, at the moment of the birthday, and that snapshot is never spread over the months.
 *
 * Between two of those beginnings the traditions disagree about which year it is (5 February 2027: BaZi is already in
 * Ding-Wei, default Zi Wei Dou Shu still in Bing-Wu). Both are kept.
 *
 * `time: 'unknown'` leaves out everything that needs the hour of birth: Zi Wei Dou Shu whole, the hour pillar, and the
 * ascendant and its houses. Nothing is guessed in their place; `omitted` says what was left out and why.
 */
import { Lunar, Solar } from 'lunar-typescript';
import type { ZiweiEngine } from '../engine.js';
import { MUTAGENS, PALACES, type MutagenKey, type PalaceKey } from '../keys.js';
import type { Astrolabe, HoroscopeSnapshot } from '../types.js';
import { sihuaForStem } from '../analyzer/sihua.js';
import { branchFromZh, stemFromZh, tenGodOf, type PillarPos } from '../bazi/tables.js';
import { liuNianOf, flowInteractions, type FlowKind } from '../bazi/flow.js';
import { astroYear } from '../astro/index.js';
import {
  AREAS, AREA_PALACE, ASPECT_EN, HOUSE_AREAS, HUA_NAME, HUA_THEME, JIE, PALACE_AREAS, TEN_GOD_NAME, TEN_GOD_THEME, ganzhiName, houseTheme, palaceName,
  pointName, signName, starName, starTheme, stemName, type AreaId, type Bi,
} from './names.js';
import { ASPECT_ZH } from '../astro/tables.js';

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
  /** what the engine found */
  said: Bi;
  /** the traditional association, as something to think about; not reviewed by an expert */
  theme?: Bi;
  /** the chart fields behind it */
  fields: Record<string, string | number>;
  /** the rule applied */
  rule: string;
  areas: AreaId[];
  /** the Gregorian months it may be used for; absent: the whole year */
  months?: number[];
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
      fields: { palace: key, stars: shown.join(',') },
      rule: 'zw.natal-palace',
      areas: key === 'soulPalace' ? [...AREAS] : PALACE_AREAS[key],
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
  out.push({
    id: 'zw.year', system: 'ziwei', ...span,
    said: { zh: `${gz.zh}年自 ${start} 起；流年命宫落在本命${palaceName(seat).zh}`, en: `The ${gz.en} year begins on ${start}; the year’s Life Palace sits on the natal ${palaceName(seat).en}` },
    fields: { yearly: gz.zh, yearlyPalace: seat }, rule: 'zw.year-palace', areas: PALACE_AREAS[seat],
  });
  const age = main.shot.age.nominalAge;
  const ten = chart.palaces[main.shot.decadal.index];
  if (ten) {
    out.push({
      id: 'zw.decade', system: 'ziwei',
      said: {
        zh: `${year} 年虚岁 ${age}，大限（${ten.decadal.range[0]}–${ten.decadal.range[1]} 岁）行本命${palaceName(ten.name).zh}`,
        en: `At nominal age ${age}, the ten-year period (ages ${ten.decadal.range[0]}–${ten.decadal.range[1]}) runs through the natal ${palaceName(ten.name).en}`,
      },
      fields: { nominalAge: age, decadalPalace: ten.name }, rule: 'zw.decade', areas: PALACE_AREAS[ten.name],
    });
  }
  sihuaForStem(main.shot.yearly.stem, school).forEach((star, i) => {
    const hua = MUTAGENS[i] as MutagenKey;
    const index = palaceOf(star);
    const id = `zw.hua.${hua.slice(5).toLowerCase()}`;
    const table = school.mutagens?.[main.shot.yearly.stem] ? { zh: '自定义四化表', en: 'your own transformation table' } : { zh: '通行四化表', en: 'the default transformation table' };
    if (index === null) {
      out.push({
        id, system: 'ziwei', ...span,
        said: { zh: `${starName(star).zh}${HUA_NAME[hua].zh}（${table.zh}）；本盘未见此星落宫，不作宫位解读`, en: `${starName(star).en} takes ${HUA_NAME[hua].en} (${table.en}); its place in this chart is unknown, so no palace is read` },
        fields: { star, transformation: hua, palace: 'unknown' }, rule: `zw.hua.${hua.slice(5).toLowerCase()}`, areas: [],
      });
      return;
    }
    const p = natal(index);
    out.push({
      id, system: 'ziwei', ...span,
      said: { zh: `${starName(star).zh}${HUA_NAME[hua].zh}，落本命${palaceName(p).zh}（${table.zh}）`, en: `${starName(star).en} takes ${HUA_NAME[hua].en} in the natal ${palaceName(p).en} (${table.en})` },
      theme: { zh: `${starTheme(star).zh}；${HUA_THEME[hua].zh}`, en: `${starTheme(star).en}; ${HUA_THEME[hua].en}` },
      fields: { star, transformation: hua, palace: p }, rule: `zw.hua.${hua.slice(5).toLowerCase()}`, areas: PALACE_AREAS[p],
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
  const jie = Array.from({ length: 12 }, (_, i) => {
    const s = Solar.fromYmd(year, i + 1, 15).getLunar().getPrevJie(true).getSolar();
    return { day: solarDay(s), at: s.toYmdHms().slice(0, 16) };
  });
  const spring = jie[1]!;
  const next = Solar.fromYmd(year + 1, 2, 15).getLunar().getPrevJie(true).getSolar();
  const yearGod = (y: number) => {
    const ln = liuNianOf(bazi, y);
    return { ...ln, gz: ganzhiName(ln.stem, ln.branch), god: ln.stemTenGod };
  };
  const now = yearGod(year);
  const old = yearGod(year - 1);
  out.push({
    id: 'bz.year.before', system: 'bazi', from: ymd(year, 1, 1), to: spring.day,
    said: { zh: `立春（${spring.at}）之前仍是${old.gz.zh}年，流年天干为${TEN_GOD_NAME[old.god].zh}`, en: `Before the Start of Spring (${spring.at}) it is still the ${old.gz.en} year; its stem is your ${TEN_GOD_NAME[old.god].en}` },
    fields: { yearly: old.gz.zh, tenGod: old.god }, rule: 'bz.year-lichun', areas: [], months: monthsOf(year, ymd(year, 1, 1), spring.day),
  });
  out.push({
    id: 'bz.year', system: 'bazi', from: spring.day, to: plus(solarDay(next), -1), at: spring.at,
    said: { zh: `立春（${spring.at}）起为${now.gz.zh}年，流年天干对日主${stemName(day).zh}为${TEN_GOD_NAME[now.god].zh}`, en: `From the Start of Spring (${spring.at}) it is the ${now.gz.en} year; its stem is ${TEN_GOD_NAME[now.god].en} to your ${stemName(day).en} Day Master` },
    theme: TEN_GOD_THEME[now.god], fields: { yearly: now.gz.zh, tenGod: now.god }, rule: `bz.ten-god.${now.god}`, areas: [...AREAS],
  });
  const dy = bazi.yun.daYun.find((d) => d.index === now.daYunIndex && d.index > 0);
  if (dy) {
    const dgz = ganzhiName(dy.stem, dy.branch);
    out.push({
      id: 'bz.decade', system: 'bazi',
      said: { zh: `大运${dgz.zh}（${dy.startYear}–${dy.endYear}），天干为${TEN_GOD_NAME[dy.stemTenGod].zh}`, en: `The ten-year cycle is ${dgz.en} (${dy.startYear}–${dy.endYear}); its stem is your ${TEN_GOD_NAME[dy.stemTenGod].en}` },
      theme: TEN_GOD_THEME[dy.stemTenGod], fields: { decade: dgz.zh, tenGod: dy.stemTenGod }, rule: `bz.ten-god.${dy.stemTenGod}`, areas: ['career', 'learning'],
    });
  }
  const hits = flowInteractions(bazi, 'liunian', now.stem, now.branch).filter((h) => FLOW[h.kind] && h.targets.length === 1 && !(time === 'unknown' && h.targets[0] === 'hour'));
  // one line a pillar: the strongest of what happens there, in the engine's order
  hits.filter((h, i) => hits.findIndex((x) => x.targets[0] === h.targets[0]) === i).forEach((h, i) => {
    const pos = PILLAR[h.targets[0]!];
    const p = bazi.pillars[h.targets[0]!];
    const how = FLOW[h.kind]!;
    out.push({
      id: `bz.meet.${i + 1}`, system: 'bazi', from: spring.day, to: plus(solarDay(next), -1),
      said: { zh: `流年${now.gz.zh}与${pos.zh}${ganzhiName(p.stem, p.branch).zh}：${how.zh}`, en: `The year’s ${now.gz.en} and your ${pos.en} ${ganzhiName(p.stem, p.branch).en}: ${how.en}` },
      theme: together.has(h.kind)
        ? { zh: `${pos.stands.zh}：有合，想一想可以和谁一起做`, en: `${pos.stands.en}: they join, so ask what could be done together` }
        : { zh: `${pos.stands.zh}：有动，想一想哪里需要重新安排`, en: `${pos.stands.en}: something shifts, so ask what may need rearranging` },
      fields: { yearly: now.gz.zh, pillar: h.targets[0]!, relation: h.kind }, rule: `bz.relation.${h.kind}`, areas: pos.areas,
    });
  });
  jie.forEach((j, i) => {
    const gz = Solar.fromYmd(year, i + 1, 15).getLunar().getMonthInGanZhiExact();
    const stem = stemFromZh(gz[0]!);
    const branch = branchFromZh(gz[1]!);
    const god = tenGodOf(day, stem);
    const to = i < 11 ? jie[i + 1]!.day : ymd(year, 12, 31);
    const name = ganzhiName(stem, branch);
    out.push({
      id: `bz.month.${i + 1}`, system: 'bazi', from: j.day, to, at: j.at,
      said: { zh: `${JIE[i]!.zh}（${j.at}）起为${name.zh}月，月干为${TEN_GOD_NAME[god].zh}`, en: `From ${JIE[i]!.en} (${j.at}) it is the ${name.en} month; its stem is your ${TEN_GOD_NAME[god].en}` },
      theme: TEN_GOD_THEME[god], fields: { monthly: name.zh, monthlyEn: name.en, term: JIE[i]!.zh, termEn: JIE[i]!.en, tenGod: god }, rule: `bz.ten-god.${god}`, areas: [...AREAS], months: monthsOf(year, j.day, to),
    });
  });
  return { facts: out, start: spring.day };
}

function astroFacts(engine: ZiweiEngine, chart: Astrolabe, year: number, time: TimeCertainty): NewYearFact[] {
  const out: NewYearFact[] = [];
  const astro = engine.astro(chart);
  const after = astroYear(astro, year);
  const birthday = after.transits.at.slice(0, 10);
  const houses = time !== 'unknown' && !!astro.ascendant;
  if (houses) {
    const before = astroYear(astro, year - 1);
    const fact = (y: typeof after, id: string, from: string, to: string): NewYearFact => {
      const { house, sign, timeLord } = y.profection;
      return {
        id, system: 'astro', from, to,
        said: {
          zh: `${from} 至 ${to}（${y.age} 周岁）：小限行至第 ${house} 宫（${signName(sign).zh}），年主星${pointName(timeLord).zh}`,
          en: `${from} to ${to} (age ${y.age}): annual profection reaches house ${house} (${signName(sign).en}); lord of the year ${pointName(timeLord).en}`,
        },
        theme: houseTheme(house), fields: { age: y.age, house, sign, lord: timeLord }, rule: 'as.profection', areas: HOUSE_AREAS[house] ?? [], months: monthsOf(year, from, to),
      };
    };
    if (birthday > ymd(year, 1, 1)) out.push(fact(before, 'as.before', ymd(year, 1, 1), plus(birthday, -1)));
    out.push(fact(after, 'as.after', birthday, ymd(year, 12, 31)));
  }
  after.transits.aspects
    .filter((a) => houses || (a.natal !== 'ascendant' && a.natal !== 'midheaven' && a.natal !== 'moon'))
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
export function newYearFacts(engine: ZiweiEngine, chart: Astrolabe, year = 2027, time: TimeCertainty = 'exact'): NewYearFacts {
  const school = chart.meta.school;
  const exact = school.horoscopeDivide === 'exact';
  const omitted: NewYearFacts['omitted'] = [];
  const zw = time === 'unknown' ? null : ziweiFacts(engine, chart, year);
  if (!zw) {
    omitted.push({ system: 'ziwei', said: { zh: '紫微斗数全部依赖出生时辰，本次不作解读', en: 'Zi Wei Dou Shu depends on the hour of birth throughout, so it is left out' } });
    omitted.push({ system: 'bazi', said: { zh: '时柱未知，只用年、月、日三柱', en: 'The hour pillar is unknown; only the year, month and day pillars are used' } });
    omitted.push({ system: 'astro', said: { zh: '上升与宫位依赖出生时间，小限不作解读', en: 'The ascendant and houses depend on the time of birth, so the annual profection is left out' } });
  }
  const bz = baziFacts(engine, chart, year, time);
  const as = astroFacts(engine, chart, year, time);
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
  return {
    year,
    time,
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
    facts: [...(zw?.facts ?? []), ...bz.facts, ...as],
    omitted,
    disagreements,
  };
}

/** The facts one Gregorian month may use: those of the month, and those that hold all year. */
export const factsForMonth = (facts: NewYearFacts, month: number): NewYearFact[] => facts.facts.filter((f) => !f.months || f.months.includes(month));
