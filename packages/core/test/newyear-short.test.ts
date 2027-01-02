/** The plain lines every reading opens with, and the phrases a text leans on too often. */
import { describe, expect, test } from 'vitest';
import { GOD_YEAR, ROOM, SLOW, ZiweiEngine, shortOf, staleIn, yearBook, yearFacts, type BirthInput, type ReportLang } from '../src/index.js';
import { ROMANCE_WORDS } from '../src/newyear/facts.js';

const LANGS: ReportLang[] = ['en', 'zh'];
const engine = new ZiweiEngine();
const born = (year: number, hour = 9, month = 5): BirthInput => ({ year, month, day: 20, hour, minute: 10, gender: 'female', city: '北京' });
const TERMS = /Hua (?:Lu|Quan|Ke|Ji)\b|Palace|Day Master|Rob Wealth|Eating God|Hurting Officer|\bhouse \d|化[禄权科忌]|宫|日主|劫财|食神|伤官|偏财|正官|七杀|小限|流年/;

describe('the year in short', () => {
  test('there is a line for every ten god and every palace, in both languages, and none twice', () => {
    expect(Object.keys(GOD_YEAR)).toHaveLength(10);
    expect(Object.keys(ROOM)).toHaveLength(12);
    expect(Object.keys(SLOW)).toHaveLength(12);
    for (const lang of LANGS) {
      const all = [GOD_YEAR, ROOM, SLOW].flatMap((m) => Object.values(m).map((b) => b[lang]));
      expect(new Set(all).size).toBe(34);
      for (const t of all) expect(t).not.toMatch(TERMS);
    }
  });
  test('whoever it is for: what kind of year comes first, in plain words, each line with what it rests on', () => {
    for (let i = 0; i < 24; i++) for (const time of i < 3 ? (['exact', 'approximate', 'unknown'] as const) : (['exact'] as const)) {
      const facts = yearFacts(engine, born(1950 + i * 2, (i * 5) % 24, 1 + (i % 12)), 2027, time);
      const ids = new Set(facts.facts.map((f) => f.id));
      for (const lang of LANGS) {
        const lines = shortOf(facts, lang);
        // without a birth time the day itself can be open, and then no kind of year is named
        if (time === 'exact') expect(lines[0]!.id).toBe('kind');
        expect(lines.length).toBeLessThanOrEqual(5);
        if (time === 'exact') expect(lines.map((l) => l.id)).toEqual(expect.arrayContaining(['kind', 'room', 'slow', 'turn']));
        for (const l of lines) {
          expect(l.refs.length, l.id).toBeGreaterThan(0);
          for (const r of l.refs) expect(ids.has(r), r).toBe(true);
          expect(/undefined|NaN|\[object|。。|\.\./.exec(l.text)?.[0]).toBeUndefined();
        }
        for (const l of lines.filter((x) => x.id === 'room' || x.id === 'slow' || x.id === 'kind')) expect(TERMS.exec(l.text)?.[0]).toBeUndefined();
        // a birthday is never given away where dates are left out
        for (const l of shortOf(facts, lang, { dates: false })) expect(l.text).not.toMatch(/\d 日|(?:January|February|March|April|May|June|July|August|September|October|November|December) \d/);
      }
    }
  }, 30_000);
  test('says nothing of love to someone under eighteen', () => {
    for (let y = 2010; y < 2020; y++) for (const hour of [1, 9, 17]) { const f = yearFacts(engine, born(y, hour), 2027, 'exact'); for (const lang of LANGS) expect(ROMANCE_WORDS[lang].exec(JSON.stringify(shortOf(f, lang)))?.[0]).toBeUndefined(); }
  }, 30_000);
});

describe('the general reading', () => {
  test('opens with a few plain lines, and keeps each date in the month it begins in', () => {
    for (const lang of LANGS) for (const keys of [{ sign: 'ziEarthly' as const }, { sign: 'maoEarthly' as const, day: 'yiHeavenly' as const, sun: 'leo' as const }]) {
      const b = yearBook(keys, lang);
      expect(b.short.length).toBeGreaterThan(0);
      for (const l of b.short) expect(l.text).not.toMatch(/undefined|NaN/);
      for (const m of b.months) for (const d of m.dates) expect(d.n).toBe(m.n);
      expect(b.months.flatMap((m) => m.dates)).toEqual(b.dates); // none is lost
    }
  });
});

describe('a phrase a text leans on', () => {
  const field = (text: string) => [{ path: 'letter.0', text }];
  test('is found once it comes too often, and only where a chart does the asking', () => {
    expect(staleIn(field('BaZi asks what is fair. '.repeat(6)), 'en')).toHaveLength(0);
    expect(staleIn(field('BaZi asks what is fair. '.repeat(9)), 'en')).toHaveLength(3);
    expect(staleIn(field('Before you agree, ask whoever set the date what it rests on. '.repeat(40)), 'en')).toHaveLength(0);
    expect(staleIn(field('八字问的是怎样分才公平。'.repeat(8)), 'zh')).toHaveLength(2);
    expect(staleIn(field('先问一声，再答应。'.repeat(40)), 'zh')).toHaveLength(0);
  });
});
