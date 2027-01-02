/** The zodiac layer, the day a report is written for, the last look at a text, and the locks on what was quoted. No model. */
import { describe, expect, test } from 'vitest';
import {
  ALMANAC_YEAR, CONDITION, PASSAGES, SCENARIOS, SIGN_PARTS, TAI_SUI, YEAR_READING, ZODIAC, ZODIAC_CAP, ZiweiEngine, almanacOf, asOn, bodyClaim, calmed, caveatsIn, checkReport, checkTimeline,
  entityOf, frightening, noticeUntil, overBy, polished, relationsOf, repeats, scenariosFor, settled, signOf, weightOf, weightsOf, yearFacts, yearTurns, type BirthInput, type NewYearFacts,
} from '../src/index.js';
import { zodiacFact } from '../src/newyear/zodiac.js';
import { PASSAGE_LOCK, lockOf } from '../src/newyear/classics-lock.js';
import { SAMPLE_BIRTH, SAMPLE_PRESET, SAMPLE_REPORT } from '../../../apps/web/src/components/newyear/sample.js';

const LANGS = ['en', 'zh'] as const;
const engine = new ZiweiEngine(SAMPLE_PRESET);
const of = (input: Partial<BirthInput> = {}, asOf?: string): NewYearFacts => yearFacts(engine, { ...SAMPLE_BIRTH, ...input } as BirthInput, 2027, 'exact', undefined, asOf);
const LIN = of();

describe('the sign of a birth', () => {
  // in each: before both turning days, between them, after both; the Start of Spring to the minute, Beijing time
  test.each([
    ['1985-02-03 12:00', 'ziEarthly', 'ziEarthly'], ['1985-02-15 12:00', 'chouEarthly', 'ziEarthly'], ['1985-02-21 12:00', 'chouEarthly', 'chouEarthly'],
    ['2000-02-04 12:00', 'maoEarthly', 'maoEarthly'], ['2000-02-04 21:00', 'chenEarthly', 'maoEarthly'], ['2000-02-05 12:00', 'chenEarthly', 'chenEarthly'],
    // a Lunar New Year in January: it comes first, and the Start of Spring after it
    ['2023-01-25 12:00', 'yinEarthly', 'maoEarthly'], ['2023-02-05 12:00', 'maoEarthly', 'maoEarthly'],
    ['2027-02-04 09:00', 'wuEarthly', 'wuEarthly'], ['2027-02-05 12:00', 'weiEarthly', 'wuEarthly'], ['2027-02-06 12:00', 'weiEarthly', 'weiEarthly'],
  ])('%s', (at, sign, lunar) => expect(signOf(at)).toMatchObject({ sign, lunar }));

  test('is never the calendar year alone: in every year the two turns are found, and no sign comes before its own', () => {
    for (let y = 1901; y <= 2099; y++) {
      const t = yearTurns(y);
      expect(t.lichun.slice(0, 7), String(y)).toBe(`${y}-02`);
      const was = signOf(`${y}-01-01 12:00`), is = signOf(`${y}-03-01 12:00`);
      const n = (s: string) => ZODIAC.indexOf(s as never);
      expect(n(is.sign), String(y)).toBe((((y - 4) % 12) + 12) % 12);
      expect(n(was.sign), String(y)).toBe((((y - 5) % 12) + 12) % 12);
      expect(is.sign).toBe(is.lunar);
      // the turn itself: a minute before it and at it
      const before = new Date(Date.parse(`${t.lichun.slice(0, 16).replace(' ', 'T')}:00Z`) - 120_000).toISOString().slice(0, 16).replace('T', ' ');
      const after = new Date(Date.parse(`${t.lichun.slice(0, 16).replace(' ', 'T')}:00Z`) + 120_000).toISOString().slice(0, 16).replace('T', ' ');
      expect([signOf(before).sign, signOf(after).sign], String(y)).toEqual([was.sign, is.sign]);
    }
  });

  test('the notice stands from January 1 until the later of the two days has passed, whatever the year', () => {
    let later = 0;
    for (let y = 1901; y <= 2099; y++) {
      const until = noticeUntil(y);
      const t = yearTurns(y);
      if (`${t.newYear}`.slice(5) > '02-10') later++;
      expect(signOf(`${y}-01-01 12:00`).notice, String(y)).toBeDefined();
      expect(signOf(`${t.newYear.slice(0, 10)} 12:00`).notice, String(y)).toBeDefined();
      expect(until >= t.newYear.slice(0, 10) && until >= t.lichun.slice(0, 10), String(y)).toBe(true);
      expect(signOf(`${y}-03-01 12:00`).notice, String(y)).toBeUndefined();
    }
    expect(later).toBeGreaterThan(50); // why it does not end on February 10
  });

  test('a day whose hours fall on both sides is not decided without the time', () => {
    expect(signOf('2000-02-04 12:00', ['2000-02-04 00:00', '2000-02-04 23:59']).also).toBeDefined();
    expect(signOf('2000-02-03 12:00', ['2000-02-03 00:00', '2000-02-03 23:59']).also).toBeUndefined();
  });
});

describe('the tie of a sign to the year', () => {
  test('2027, a year of Wei', () => {
    const first = Object.fromEntries(ZODIAC.map((s) => [s.replace('Earthly', ''), relationsOf(s, 'weiEarthly')]));
    expect(first).toMatchObject({ wei: ['zhi'], zi: ['hai'], wu: ['liuHe'], mao: ['sanHe'], hai: ['sanHe'] });
    expect(first.chou).toEqual(expect.arrayContaining(['chong', 'xing']));
    expect(first.xu).toEqual(expect.arrayContaining(['xing', 'po']));
  });

  test.each([1985, 1988, 1990, 1991, 1994, 1997, 2003])('carries a small share, takes no side, and stands for the same thing as the year branch: %i', (year) => {
      const f = of({ year, month: 6, day: 12 });
      const z = f.facts.find((x) => x.id === 'bz.zodiac');
      expect(f.zodiac, String(year)).toBeDefined();
      if (!z) return;
      expect([z.lean, z.areas, z.system]).toEqual([undefined, [], 'bazi']);
      const same = f.facts.filter((x) => x.id !== z.id && f.zodiac!.refs.includes(x.id));
      expect(weightOf(z, f)).toBeLessThanOrEqual(ZODIAC_CAP);
      // taking it out changes no weight at all: it is the year branch again, and that was counted
      if (same.length) expect(weightsOf({ ...f, facts: f.facts.filter((x) => x !== z) })).toEqual(weightsOf(f));
      // not a voice of its own: no thread counts it beside the branch
      for (const t of f.threads!) for (const v of t.voices) expect(v.refs).not.toContain('bz.zodiac');
      for (const x of same) expect(entityOf(z), String(year)).toBe(entityOf(x));
  });
  test('no fact where the time leaves the sign open', () => expect(zodiacFact({ ...LIN.zodiac!, also: 'ziEarthly' }, {} as never)).toBeNull());
});

describe('the general readings', () => {
  const said = (lang: 'en' | 'zh') => [...YEAR_READING[lang].text, ...ZODIAC.flatMap((s) => { const r = almanacOf(s, ALMANAC_YEAR, lang)!; return [r.line, r.overview, ...SIGN_PARTS.map((k) => r[k]), r.step]; })];
  test('every sign has one in both languages, and no two share a sentence', () => {
    for (const lang of LANGS) {
      const all = said(lang).flatMap((t) => t.split(/(?<=[。！？])|(?<=[.!?])\s/)).map((t) => t.trim()).filter((t) => t.length > 6);
      expect(new Set(all).size).toBe(all.length);
      for (const s of ZODIAC) expect(almanacOf(s, ALMANAC_YEAR, lang)!.line.length).toBeLessThanOrEqual(lang === 'zh' ? 26 : 96);
    }
    expect(almanacOf('ziEarthly', 2028, 'en')).toBeNull();
  });
  test('claim no fate, no illness and no old book', () => {
    for (const lang of LANGS) {
      for (const t of [...said(lang), ...Object.values(TAI_SUI).map((x) => x.means[lang])]) {
        expect(bodyClaim(t, lang), t).toBeFalsy();
        expect(frightening(t, lang), t).toBeNull();
        expect(t).not.toMatch(/《|》|古书|典籍|classics? says?|according to|illness|disease|疾病|生病|必定|注定|will surely|destined/i);
      }
    }
  });
});

describe('the day a report is written for', () => {
  test('what has ended is said as over and weighs less; what comes weighs by how long it lasts', () => {
    const start = of({}, '2027-01-01'), june = of({}, '2027-06-15');
    const over = june.facts.filter((f) => overBy(f, '2027-06-15'));
    expect(over.length).toBeGreaterThan(0);
    for (const f of over) expect(weightOf(f, june), f.id).toBeLessThan(weightOf(start.facts.find((x) => x.id === f.id)!, start));
    for (const t of june.turns!) expect(!!t.past, `${t.ref} ${t.date}`).toBe(t.date <= '2027-06-15');
    expect(june.turns!.some((t) => t.past)).toBe(true);
    expect(start.turns!.every((t) => !t.past)).toBe(true);
  });
  test('ends on the day itself: over', () => { expect(overBy({ to: '2027-03-01' }, '2027-03-01')).toBe(true); expect(overBy({ to: '2027-03-02' }, '2027-03-01')).toBe(false); });
  test('facts kept before this, without a day, stay as they were', () => { const { asOf: _, ...old } = LIN; expect(asOn(old as NewYearFacts, undefined)).toBe(old); });
});

describe('the calendar of a chart', () => {
  const EDGES = [[1985, 2, 3, 23], [1985, 2, 4, 5], [1985, 2, 20, 1], [2000, 2, 4, 20], [2000, 2, 4, 21], [1990, 12, 31, 23], [1976, 1, 1, 0], [2004, 2, 29, 12], [1984, 11, 23, 12]] as const;
  test.each(EDGES.flatMap(([y, m, d, h]) => (['quanshu-default', 'wenmo-zhongzhou'] as const).map((preset) => [`${y}-${m}-${d} ${h}:00`, preset, y, m, d, h] as const)))('holds at an edge: %s, %s', (_, preset, year, month, day, hour) => {
    expect(checkTimeline(yearFacts(new ZiweiEngine(preset), { ...SAMPLE_BIRTH, year, month, day, hour } as BirthInput, 2027, 'exact'))).toEqual([]);
  });
  test('a period that contradicts itself is found', () => {
    const f = LIN.facts.find((x) => x.from && x.to)!;
    const bad = { ...LIN, facts: LIN.facts.map((x) => (x === f ? { ...f, from: f.to!, to: f.from! } : x)) };
    expect(checkTimeline(bad).flatMap((x) => x.ids)).toContain(f.id);
  });
});

describe('the last look at a text', () => {
  test('codes, doubled headings and stutters are repaired where they stand', () => {
    expect(polished('This is q3 a good start.', 'letter', 'en')).not.toMatch(/q3/);
    expect(polished('先把话说清楚（q1）。', 'letter', 'zh')).not.toMatch(/q1/i);
    expect(polished('Write it in in the contract.', 'letter', 'en')).toBe('Write it in the contract.');
    expect(polished('Q1 2027 starts slowly.', 'letter', 'en')).toBe('Q1 2027 starts slowly.');
  });
  test('ordinary doubled words stay', () => {
    for (const t of ['She had had enough.', 'I know that that is hard.']) expect(polished(t, 'letter', 'en')).toBe(t);
    for (const t of ['慢慢来，常常看看。', '一天天好起来。']) expect(polished(t, 'letter', 'zh')).toBe(t);
  });
  test('a sentence said again in another part is a fault with its place, and the second one goes only where more is left', () => {
    const line = 'Put the terms of the partnership in writing before any money moves between you.';
    const fields = [{ path: 'letter.0', text: `${line} Then rest.` }, { path: 'threads.money.text', text: `${line} Ask for the numbers every month.` }, { path: 'actions.0.why', text: line }] as Parameters<typeof repeats>[0];
    expect(repeats(fields, 'en').length).toBeGreaterThan(0);
    const after = settled(fields, 'en');
    expect(after.find((f) => f.path === 'threads.money.text')?.text).toBe('Ask for the numbers every month.');
    expect(after.find((f) => f.path === 'actions.0.why')?.text ?? line).toBe(line); // never emptied
  });
  test('frightening words become plain ones, in both languages', () => {
    for (const [t, lang] of [['今年会破财，也要防犯小人。', 'zh'], ['An unlucky year: expect wealth loss.', 'en']] as const) { expect(calmed(t, lang)).not.toBe(t); expect(calmed(calmed(t, lang), lang)).toBe(calmed(t, lang)); }
    // a name from the almanac may stay; the threat beside it may not
    for (const [t, lang] of [['今年犯太岁，有血光之灾。', 'zh'], ['You offend Tai Sui: expect a disaster.', 'en']] as const) expect(frightening(t, lang)).not.toBeNull();
    for (const [t, lang] of [['民间说的犯太岁，说的是变动多一些。', 'zh'], ['You offend Tai Sui: an almanac’s name for a year of change.', 'en']] as const) expect(frightening(t, lang)).toBeNull();
  });
  test('the samples pass all of it', () => {
    for (const lang of LANGS) {
      const fields = Object.entries(SAMPLE_REPORT[lang]).flatMap(([k, v]) => (typeof v === 'string' ? [{ path: k, text: v }] : []));
      expect(caveatsIn(fields as never, lang)).toEqual([]);
      expect(checkReport(SAMPLE_REPORT[lang], LIN, { lang, focus: 'career' }).faults ?? []).toEqual([]);
    }
  });
});

describe('everyday scenes', () => {
  test('come only where both sides are in the chart, each once', () => {
    const at = new Set(LIN.facts.map((f) => f.id));
    const chosen = scenariosFor(LIN);
    expect(chosen.length).toBeGreaterThan(0);
    expect(new Set(chosen.map((c) => c.area)).size).toBe(chosen.length);
    for (const c of chosen) { expect(c.refs[0]).not.toBe(c.refs[1]); for (const r of c.refs) expect(at.has(r)).toBe(true); }
    expect(SCENARIOS.length).toBeGreaterThan(10);
    const others = [1988, 1991, 1997, 2001].map((year) => scenariosFor(of({ year, month: 7, day: 3, hour: 15 })).map((c) => c.id).join());
    expect(new Set([...others, chosen.map((c) => c.id).join()]).size).toBeGreaterThan(2);
  });
});

describe('what was quoted', () => {
  test('a quotation and its two renderings change together, and are looked at again when they do', () => {
    // a line that fails here was edited: read the quotation and both renderings side by side against the source, then write the new lock
    expect(Object.fromEntries(PASSAGES.map((p) => [p.id, lockOf(p)]))).toEqual(PASSAGE_LOCK);
  });
  test('every condition belongs to a passage', () => { for (const id of Object.keys(CONDITION)) expect(PASSAGES.some((p) => p.id === id), id).toBe(true); });
});
