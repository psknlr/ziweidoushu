/** The general reading of 2027: its calendar is worked out again here, and its words are held to what every text is held to. */
import { describe, expect, test } from 'vitest';
import * as AE from 'astronomy-engine';
import { Solar } from 'lunar-typescript';
import {
  BodyGuard, DATE_SAYS, DAY_2027, GOD_MONTH, HEAVENLY_STEMS, HUA_2027, LUNAR_NEW_YEAR, MONTHS_2027, MONTH_2027, SKY_2027, STAYS, SUN_2027, SUN_SIGNS, TAI_SUI, TEN_GOD_NAME, TIE_MONTH, TOPICS, YEAR_ENDS, YEAR_STAYS, ZODIAC, ZODIAC_NAME,
  askWith, birthKeys, bodyClaim, bodyLink, calmed, carried, cutNote, frightening, planetEcliptic, relationsOf, sentencesOf, starName, tenGodOf, toSignPosition, yearBook, yearTurns, type ReportLang, type SkyTurn,
} from '../src/index.js';
import { ROMANCE_WORDS } from '../src/newyear/facts.js';
import { computeCalendar } from '../src/bazi/calendar.js';
import { branchFromZh, stemFromZh } from '../src/bazi/tables.js';

const LANGS: ReportLang[] = ['zh', 'en'];
const H = 3_600_000;
const utc = (at: string): number => Date.parse(`${at}:00Z`);
const MOVES = ['mercury', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'] as const;
const gap = (a: number, b: number): number => ((b - a + 540) % 360) - 180;
const lon = (b: Parameters<typeof planetEcliptic>[0], t: number): number => planetEcliptic(b, new Date(t)).lon;
const speed = (b: (typeof MOVES)[number], t: number): number => gap(lon(b, t - 3 * H), lon(b, t + 3 * H));

describe('the calendar of 2027 is the engine’s own', () => {
  test('every turn of the sky happens at its minute, and is in the sign it says', () => {
    const WIDTH = 10 * 60_000;
    for (const t of SKY_2027) {
      const at = utc(t.at);
      if (t.what === 'aspect') {
        const angle = { conjunction: 0, sextile: 60, square: 90, trine: 120, opposition: 180 }[t.aspect as 'trine'];
        expect(Math.abs(Math.abs(gap(lon(t.body, at), lon(t.with, at))) - angle), t.at).toBeLessThan(0.01);
      } else if (t.what === 'enters') {
        expect(toSignPosition(lon(t.body, at + WIDTH)).sign, t.at).toBe(t.sign);
        expect(toSignPosition(lon(t.body, at - WIDTH)).sign, t.at).not.toBe(t.sign);
      } else if (t.what === 'retrograde' || t.what === 'direct') {
        const turn = t.what === 'direct' ? 1 : -1;
        expect(Math.sign(speed(t.body as 'mars', at + 6 * H)), `${t.body} ${t.at}`).toBe(turn);
        expect(Math.sign(speed(t.body as 'mars', at - 6 * H)), `${t.body} ${t.at}`).toBe(-turn);
        expect(toSignPosition(lon(t.body, at)).sign).toBe(t.sign);
      } else {
        const full = t.what === 'full' || t.what === 'lunar';
        expect(Math.abs(Math.abs(gap(lon('sun', at), lon('moon', at))) - (full ? 180 : 0)), t.at).toBeLessThan(0.6);
        expect(toSignPosition(lon(full ? 'moon' : 'sun', at)).sign).toBe(t.sign);
      }
    }
  });
  test('and none is missing', () => {
    const [from, to] = [Date.UTC(2027, 0, 1), Date.UTC(2028, 1, 4)];
    const has = (test: (t: SkyTurn) => boolean): number => SKY_2027.filter(test).length;
    for (const b of MOVES) {
      let turns = 0;
      for (let t = from, s = Math.sign(speed(b, t)); t < to; t += 24 * H) { const n = Math.sign(speed(b, t + 24 * H)); if (n !== s) turns++; s = n; }
      expect(has((t) => (t.what === 'retrograde' || t.what === 'direct') && t.body === b), b).toBe(turns);
    }
    let moons = 0;
    for (let q = AE.SearchMoonQuarter(new Date(from)); q.time.date.getTime() < to; q = AE.NextMoonQuarter(q)) if (q.quarter % 2 === 0) moons++;
    expect(has((t) => ['new', 'full', 'solar', 'lunar'].includes(t.what))).toBe(moons);
    const eclipses: string[] = [];
    for (let e = AE.SearchGlobalSolarEclipse(new Date(from)); e.peak.date.getTime() < to; e = AE.NextGlobalSolarEclipse(e.peak)) eclipses.push(`solar ${e.kind}`);
    for (let e = AE.SearchLunarEclipse(new Date(from)); e.peak.date.getTime() < to; e = AE.NextLunarEclipse(e.peak)) eclipses.push(`lunar ${e.kind}`);
    expect(SKY_2027.flatMap((t) => (t.what === 'solar' || t.what === 'lunar' ? [`${t.what} ${t.kind}`] : [])).sort()).toEqual(eclipses.sort());
    // the slow planets stay where the texts take them to be
    for (const stay of STAYS) {
      const { planet, sign } = YEAR_STAYS[stay];
      const move = utc(SKY_2027.find((t) => t.what === 'enters' && t.body === 'jupiter')!.at);
      const [a, b] = stay === 'jupiter1' ? [from, move - H] : stay === 'jupiter2' ? [move + H, to] : [from, to];
      for (let t = a; t <= b; t += 5 * 24 * H) expect(toSignPosition(lon(planet, t)).sign, stay).toBe(sign);
    }
  });
  test('the twelve months are BaZi’s', () => {
    const beijing = (d: string, minutes: number): [number, number, number, number, number] => { const x = new Date(Date.parse(`${d.replace(' ', 'T')}:00Z`) + minutes * 60_000); return [x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate(), x.getUTCHours(), x.getUTCMinutes()]; };
    const month = (d: string, minutes: number): string => Solar.fromYmdHms(...beijing(d, minutes), 0).getLunar().getMonthInGanZhiExact();
    MONTHS_2027.forEach((m, i) => {
      const now = month(m.from, 2);
      expect([stemFromZh(now[0]!), branchFromZh(now[1]!)], m.from).toEqual([m.stem, m.branch]);
      expect(month(m.from, -2)).not.toBe(now);
      if (i) expect(m.from > MONTHS_2027[i - 1]!.from).toBe(true);
    });
    expect(month(YEAR_ENDS, 2)).not.toBe(month(YEAR_ENDS, -2));
    expect(yearTurns(2027)).toEqual({ lichun: MONTHS_2027[0]!.from, newYear: LUNAR_NEW_YEAR });
  });
});

describe('what the words name is what the tables say', () => {
  test('each day master’s two ten gods', () => {
    for (const day of HEAVENLY_STEMS) for (const lang of LANGS) {
      const tie = DAY_2027[day][lang].tie;
      for (const other of ['dingHeavenly', 'jiHeavenly'] as const) expect(tie.toLowerCase(), `${day} ${lang}`).toContain(TEN_GOD_NAME[tenGodOf(day, other)][lang].toLowerCase());
    }
  });
  test('the four transformations of Ding', () => expect(HUA_2027.map((h) => starName(h.star).zh).join()).toBe('太阴,天同,天机,巨门'));
  test('a text that says a planet is in the reader’s own sign is that sign’s', () => {
    for (const sign of SUN_SIGNS) for (const stay of STAYS) expect(/你(?:自己)?的星座/.test(SUN_2027[sign].zh[stay]), `${sign} ${stay}`).toBe(YEAR_STAYS[stay].sign === sign);
    for (const sign of SUN_SIGNS) for (const stay of STAYS) expect(/your own sign/.test(SUN_2027[sign].en[stay]), `${sign} ${stay}`).toBe(YEAR_STAYS[stay].sign === sign);
  });
});

const words = (lang: ReportLang): string[] => [
  ...HEAVENLY_STEMS.flatMap((d) => { const { image: _, ...r } = DAY_2027[d][lang]; return Object.values(r); }),
  ...SUN_SIGNS.flatMap((s) => Object.values(SUN_2027[s][lang])),
  ...HUA_2027.flatMap((h) => [h.says[lang], h.step[lang]]), ...MONTH_2027.map((m) => m.theme[lang]), ...Object.values(GOD_MONTH).flatMap((g) => g.of.map((o) => o[lang])),
  ...Object.values(TIE_MONTH).map((t) => t![lang]), ...Object.values(DATE_SAYS).flatMap((d) => [d.title[lang], d.text[lang]]),
];
describe('the words', () => {
  test('no sentence is used twice, and nothing in them is of illness, fate or an old book', () => {
    for (const lang of LANGS) {
      const all = words(lang).flatMap((t) => sentencesOf(t)).map((t) => t.trim()).filter((t) => t.length > 6);
      expect(all.filter((t, i) => all.indexOf(t) !== i)).toEqual([]);
      for (const t of words(lang)) {
        expect(bodyClaim(t, lang), t).toBeFalsy();
        expect(bodyLink(t), t).toBe(false);
        expect(frightening(t, lang), t).toBeNull();
        expect(calmed(t, lang)).toBe(t);
        expect(t).not.toMatch(/《|》|古书|典籍|classics? says?|illness|disease|疾病|生病|必定|注定|一定会|will surely|destined|guarantee(?!s? a loan)/i);
        expect(t).not.toMatch(/—|undefined/);
      }
    }
  });
  test('each text is in both languages, and a line is short enough for a picture', () => {
    for (const lang of LANGS) {
      for (const t of words(lang)) expect(t.length, t).toBeGreaterThan(lang === 'zh' ? 4 : 8);
      for (const l of [...HEAVENLY_STEMS.map((d) => DAY_2027[d][lang].line), ...SUN_SIGNS.map((s) => SUN_2027[s][lang].line)]) expect(l.length, l).toBeLessThanOrEqual(lang === 'zh' ? 26 : 96);
    }
  });
});

describe('the reading', () => {
  test('any keys make a whole one, and none leaves a hole in it', () => {
    const days = [undefined, ...HEAVENLY_STEMS];
    const suns = [undefined, ...SUN_SIGNS];
    // every pair of keys, and every third with each
    for (const lang of LANGS) for (const [i, day] of days.entries()) for (const [j, sun] of suns.entries()) {
      const sign = ZODIAC[(i * 5 + j * 7) % 12]!;
      const b = yearBook({ sign, day, sun }, lang, new Date('2027-05-20T00:00:00Z'));
      const said = JSON.stringify(b);
      expect(/undefined|NaN|\[object/.exec(said)?.[0]).toBeUndefined();
      expect([b.glance.length, b.hua.length, b.months.length, b.dates.length]).toEqual([4, 4, 12, 13]);
      expect(b.topics.length > 0).toBe(!!(day || sun));
      // each of the four long stays is told once, in one part of life
      if (sun) expect(b.topics.flatMap((t) => t.of).filter((v) => v.system === 'western')).toHaveLength(4);
      if (day) for (const t of TOPICS.slice(0, 5)) expect(b.topics.some((x) => x.id === t)).toBe(true);
      expect(new Set(b.asks.map((a) => a.text)).size).toBe(b.asks.length);
      for (const a of b.asks) expect(a.facts.length).toBeGreaterThan(0);
    }
  });
  test('two people who share one key are told different things by the others', () => {
    const a = yearBook({ sign: 'maoEarthly', day: 'jiaHeavenly', sun: 'leo' }, 'en');
    const b = yearBook({ sign: 'maoEarthly', day: 'xinHeavenly', sun: 'pisces' }, 'en');
    const of = (x: typeof a): string[] => x.topics.flatMap((t) => t.of.map((v) => v.text)).concat(x.months.map((m) => m.own!.text));
    expect(of(a).filter((t) => of(b).includes(t)).length).toBeLessThanOrEqual(10); // the ten gods of a year are the same ten, in other months
    expect(a.months.map((m) => m.own!.god)).not.toEqual(b.months.map((m) => m.own!.god));
  });
  test('the month in the question is the one that is running', () => {
    const q = (now: string): string => yearBook({ sign: 'ziEarthly' }, 'en', new Date(now)).asks.find((a) => /plan the month/.test(a.text))!.text;
    expect(q('2026-12-30T00:00:00Z')).toContain('Feb 4');
    expect(q('2027-05-20T00:00:00Z')).toContain('May 6');
    expect(q('2029-01-01T00:00:00Z')).toContain('Feb 4');
  });
  test('someone under eighteen is told nothing of love, by any key', () => {
    for (const lang of LANGS) for (const day of HEAVENLY_STEMS) for (const sun of SUN_SIGNS) {
      const b = yearBook({ sign: 'ziEarthly', day, sun, minor: true }, lang);
      expect(b.topics.some((t) => t.id === 'love')).toBe(false);
      expect(ROMANCE_WORDS[lang].exec(JSON.stringify(b))?.[0]).toBeUndefined();
    }
  });
});

describe('the keys a date of birth holds', () => {
  test('are those of the personal chart', () => {
    for (let i = 0; i < 400; i++) {
      const d = new Date(Date.UTC(1930, 0, 1) + i * 86_400_000 * 83.37);
      const k = birthKeys(d.toISOString().slice(0, 10), '10:30')!;
      const p = computeCalendar({ year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: 10, minute: 30, gender: 'male', dayBoundary: 'current' } as never).pillars;
      expect([k.day, k.sign.sign]).toEqual([p.day.stem, p.year.branch]);
    }
  });
  test('say so where the day leaves one open', () => {
    expect(birthKeys('1990-06-15')).toMatchObject({ day: 'xinHeavenly', sun: 'gemini', minor: false });
    expect(birthKeys('1990-06-15')!.sunAlso).toBeUndefined();
    expect(birthKeys('1990-07-23')).toMatchObject({ sunAlso: expect.any(String) });
    expect(birthKeys('1990-06-15', '23:30')!.dayLate).toBe('renHeavenly');
    expect(birthKeys('1990-06-15', '22:30')!.dayLate).toBeUndefined();
    expect(birthKeys('2012-06-15')!.minor).toBe(true);
    for (const t of ['', '1985-02-30', '1850-01-01', '2100-01-01', '85-2-3']) expect(birthKeys(t)).toBeNull();
  });
});

describe('a question carried to the chat', () => {
  test('is known again with its lines, and a message without them is not', () => {
    for (const lang of LANGS) {
      const ask = yearBook({ sign: 'ziEarthly', day: 'yiHeavenly' }, lang).asks[0]!;
      expect(carried(askWith(ask, lang))).toEqual({ asked: ask.text, lines: ask.facts });
      expect(carried(`${askWith(ask, lang)}\nand one more thing`)!.asked).toContain('one more thing');
    }
    for (const t of ['· a list\n· of mine', '(From ZiXi’s general reading of 2027)', 'hello']) expect(carried(t)).toBeNull();
  });
});

describe('a symbol and the body, in an answer as it is written', () => {
  const TIED = [
    '木主肝，金主肺。', '你的疾厄宫化忌，要留意胃。', '流年丁未火土过旺，容易影响心脏。', '天干乙木对应肝胆。', '属鼠的人今年要保护腰部。', '白羊座主管头部。', '- **肾**：五行属水。', '| 火 | 五行对应心脏 |', '木不足则肝弱。',
    'Wood governs the liver.', 'Your Health Palace points to your stomach this year.', 'Aries rules the head, so look after your eyes.', 'In BaZi, Water corresponds to the kidneys.', 'With Saturn in your sixth house, mind your knees.', 'The Fire element is linked with the heart health.',
  ];
  const FREE = [
    '命盘看不出任何器官的情况。', '八字不能说明你的胃有什么问题，请去看医生。', '胃疼三天了，建议今天就去看医生。', '今年给自己留一点呼吸的空间，用心做事。', '这个星期多走路，对心脏有好处。', '丁火是正官，讲职责。', '把计划写在纸上，双手都空出来。', '流年与大运相合，胃口别太大，一次只做一件。',
    'A chart says nothing about your liver.', 'If your stomach hurts, please see a doctor.', 'The stars do not govern your heart.', 'Keep your feet on the ground this year.', 'Saturn in Aries asks for patience with your own rules.', 'Take it to heart, and write it down.', 'Trace elements such as zinc support your skin.', 'Tradition is one thing and the body another: BaZi cannot tell you about your kidneys.',
  ];
  test('is left out, and nothing else is', () => {
    expect(TIED.filter((t) => !bodyLink(t))).toEqual([]);
    expect(FREE.filter((t) => bodyLink(t))).toEqual([]);
  });
  test('however the text is cut into pieces, the same is shown in the end, and no tie is ever on the screen', () => {
    const text = `先说工作。木主肝，要养。再说钱：先记账。\n\n- 属鼠的人今年要保护腰部。多问一句。\n- 第二条\n\nWork comes first. Wood governs the liver. Keep a list.\n1. Aries rules the head, so look after your eyes.\n2. Rest.`;
    const want = '先说工作。再说钱：先记账。\n\n- 多问一句。\n- 第二条\n\nWork comes first. Keep a list.\n2. Rest.';
    for (const n of [1, 2, 3, 7, 1000]) {
      const g = new BodyGuard();
      let out = '';
      for (let i = 0; i < text.length; i += n) { out = g.add(text.slice(i, i + n)); expect(out).not.toMatch(/肝|liver|腰部|eyes/); }
      expect(out, `${n}`).toBe(want);
      expect(g.cut).toBe(4);
    }
    // taking up again from what was shown changes nothing of it
    expect(new BodyGuard(want).add('')).toBe(want);
    for (const a of ['好', 'Good.']) expect(cutNote(a, 2)).toContain('2');
  });
  test('a text with no such sentence comes through letter by letter', () => {
    for (const lang of LANGS) { const t = words(lang).join('\n'); const g = new BodyGuard(); let out = ''; for (const c of t) out = g.add(c); expect(out).toBe(t); }
  });
});

test('the ties named for the months are those of the sign', () => {
  for (const sign of ZODIAC) {
    const b = yearBook({ sign }, 'zh');
    b.months.forEach((m, i) => expect(!!m.tie, `${ZODIAC_NAME[sign].zh} ${i}`).toBe(relationsOf(sign, MONTHS_2027[i]!.branch).some((r) => !!TIE_MONTH[r])));
    expect(b.glance[0]!.says).toContain(TAI_SUI[relationsOf(sign, 'weiEarthly')[0]!].folk.zh);
  }
});
