/** The zodiac on the page: the card at the head of a reading, the general readings anyone can open, and what is made of several sentences. */
import { createElement as h } from 'react';
import { renderToStaticMarkup as draw } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import { ALMANAC, ALMANAC_YEAR, CONDITION, TAI_SUI, TIER_NAME, ZODIAC, almanacOf, birthKeys, yearBook, type NewYearFacts } from '@ziwei/core';
import { GroupScroll, YearScroll } from '../src/components/newyear/Scroll.js';
import { Signs, signFor } from '../src/components/newyear/Signs.js';
import { GoOn, YearBookScroll } from '../src/components/newyear/YearBook.js';
import { Script, scriptOf } from '../src/components/newyear/Zodiac.js';
import { SAMPLE_REPORT, sampleFacts } from '../src/components/newyear/sample.js';
import { SAMPLE_GROUP_REPORT, SAMPLE_NAMES, sampleGroupFacts } from '../src/components/newyear/group-sample.js';
import { T } from '../src/components/newyear/words.js';
import { FRAMING, NOT_MEDICAL, reportText } from '../src/lib/newyear.js';
import { groupText } from '../src/lib/newyear-group.js';
import { aSaying, linesOf, pictureWords, signLines, yearLines } from '../src/lib/share-lines.js';

const LANGS = ['en', 'zh'] as const;
const plain = (html: string): string => html.replace(/<[^>]+>/g, '').replace(/&#x27;/g, '’').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const count = (s: string, of: string): number => s.split(of).length - 1;
const year = (lang: 'en' | 'zh', facts = sampleFacts()): string => plain(draw(h(YearScroll, { lang, look: 'bamboo', name: '', report: SAMPLE_REPORT[lang], facts, focus: 'career', basis: true })));
const without = (f: NewYearFacts): NewYearFacts => { const { zodiac: _, ...old } = f; return old; };

describe('the card at the head of a reading', () => {
  test('comes before the year at a glance, says it is a folk layer, and says the framing once', () => {
    for (const lang of LANGS) {
      const z = sampleFacts().zodiac!;
      const html = year(lang);
      const a = almanacOf(z.sign, ALMANAC_YEAR, lang)!;
      for (const t of [a.overview, TAI_SUI[z.relations[0]!].folk[lang], z.meets!.said[lang], TIER_NAME.folk_almanac[lang]]) expect(html).toContain(t);
      expect(html.indexOf(a.overview)).toBeLessThan(html.indexOf(SAMPLE_REPORT[lang].letter[0]!));
      expect(count(html, FRAMING[lang])).toBe(1);
      expect(count(html, NOT_MEDICAL[lang])).toBeLessThanOrEqual(1);
    }
  });
  test('a report kept before there was one opens as it was', () => {
    for (const lang of LANGS) {
      const html = year(lang, without(sampleFacts()));
      expect(html).not.toContain(TIER_NAME.folk_almanac[lang]);
      expect(html).toContain(SAMPLE_REPORT[lang].letter[0]!);
      expect(linesOf(SAMPLE_REPORT[lang], without(sampleFacts()), lang, '').some((l) => l.kind === 'sign')).toBe(false);
    }
  });
  test('in a group each person has a small one', () => {
    for (const lang of LANGS) {
      const facts = sampleGroupFacts();
      const html = plain(draw(h(GroupScroll, { lang, look: 'parchment', report: SAMPLE_GROUP_REPORT[lang], facts, names: SAMPLE_NAMES[lang], basis: false })));
      for (const m of facts.members) expect(html).toContain(m.facts.zodiac!.meets!.said[lang]);
      expect(html).not.toMatch(/\{[A-F]\}/);
      const text = groupText({ lang, report: SAMPLE_GROUP_REPORT[lang], facts, names: SAMPLE_NAMES[lang], at: 1_800_000_000_000 });
      expect(count(text, NOT_MEDICAL[lang])).toBeLessThanOrEqual(1);
      expect(text).toContain(FRAMING[lang]);
    }
  });
  test('the text file holds the same words', () => {
    for (const lang of LANGS) {
      const text = reportText({ lang, name: '', report: SAMPLE_REPORT[lang], facts: sampleFacts(), focus: 'career', at: 1_800_000_000_000, readings: [] } as never);
      expect(text).toContain(almanacOf(sampleFacts().zodiac!.sign, ALMANAC_YEAR, lang)!.overview);
      expect(text).toContain(FRAMING[lang]);
    }
  });
});

describe('the general readings', () => {
  test('every sign is a whole sheet, marked for what it is', () => {
    for (const lang of LANGS) for (const sign of ZODIAC) {
      const html = plain(draw(h(YearBookScroll, { sign, book: yearBook({ sign }, lang), lang, look: 'bamboo' })));
      const a = almanacOf(sign, ALMANAC_YEAR, lang)!;
      for (const t of [a.line, a.overview, a.work, a.money, a.people, a.pace, a.step, ALMANAC.tier === 'folk_almanac' ? ALMANAC.convention[lang] : '']) expect(html, `${sign} ${lang}`).toContain(t);
      expect(html).not.toMatch(/undefined|NaN|\[object/);
    }
  });
  test('the chooser opens with twelve signs and asks for no account', () => {
    const html = draw(h(Signs, { onFull: () => undefined })).match(/<div class="zo-grid".*?<\/div>/)![0];
    expect(count(html, 'aria-pressed=')).toBe(12);
    // whoever listens to the page hears the sign itself, in either language
    expect(count(html, 'aria-hidden="true"')).toBe(html.includes('<span>') ? 12 : 0);
    expect(count(html, 'aria-pressed="true"')).toBe(1);
  });
  test('a birth date finds the sign; near the turn it says so, and a day that is not one finds none', () => {
    expect(signFor('1985-02-15', '')).toMatchObject({ sign: 'chouEarthly', lunar: 'ziEarthly' });
    expect(signFor('1985-02-15', '')!.notice).toBeDefined();
    expect(signFor('1985-06-15', '')!.notice).toBeUndefined();
    expect(signFor('2000-02-04', '')!.also).toBeDefined();
    expect(signFor('2000-02-04', '12:00')!.also).toBeUndefined();
    for (const t of ['', '1985-02-30', '1850-01-01', '85-2-3']) expect(signFor(t, '')).toBeNull();
  });
});

describe('the year by four traditions', () => {
  const k = birthKeys('1990-06-15', '08:30')!;
  const book = (lang: 'en' | 'zh') => yearBook({ sign: k.sign.sign, day: k.day, sun: k.sun }, lang, new Date('2027-01-02T00:00:00Z'));
  test('everything the reading holds is on the sheet', () => {
    for (const lang of LANGS) {
      const b = book(lang);
      const html = plain(draw(h(YearBookScroll, { sign: k.sign.sign, book: b, lang, look: 'parchment' })));
      for (const t of [b.line, b.day!.tie, ...b.glance.flatMap((g) => [g.says, g.rests, g.span]), ...b.short.map((x) => x.text), ...b.topics.flatMap((x) => x.of.flatMap((v) => [v.text, ...(v.system === 'western' ? [v.from] : [])])), ...b.hua.flatMap((x) => [x.name, x.says, x.step]), ...b.months.flatMap((m) => [m.word, m.theme, m.span, m.own!.text, ...m.dates.map((d) => d.title)]), ...b.dates.flatMap((d) => [d.when, d.title, d.text])]) expect(html, lang).toContain(t);
      expect(html).not.toMatch(/undefined|NaN|\[object/);
      // every link of the list of contents leads to a part that is there
      const raw = draw(h(YearBookScroll, { sign: k.sign.sign, book: b, lang, look: 'parchment' }));
      for (const m of raw.matchAll(/href="#([\w-]+)"/g)) expect(raw).toContain(`id="${m[1]}"`);
    }
  });
  test('a question goes out with its lines only when it is pressed, and the page asks for no account', () => {
    const html = draw(h(GoOn, { asks: book('en').asks, lang: 'en', onAsk: () => undefined }));
    expect(count(html, '<button')).toBe(book('en').asks.length);
    expect(draw(h(Signs, { onFull: () => undefined }))).not.toContain('yb-asks'); // nowhere to ask: no questions
  });
  test('a picture of a day master names no person', () => {
    for (const lang of LANGS) { const [l] = yearLines(k.day, lang); expect(l!.id).toBe('title'); expect(pictureWords(l!, lang, { code: false, host: '' }).fine).toMatch(lang === 'zh' ? /八字通行读法/ : /general BaZi reading/); }
    expect(yearLines(undefined, 'en')).toEqual([]);
  });
});

describe('a picture and a list', () => {
  test('the overview of a sign says nothing of a person, and what it rests on', () => {
    for (const lang of LANGS) for (const sign of ZODIAC) {
      const [l] = signLines(sign, lang);
      expect(l, `${sign} ${lang}`).toBeDefined();
      const w = pictureWords(l!, lang, { code: false, host: '' });
      expect(w.phrased).toBe(true); // no clause of it is cut in two
      expect(w.line).toBe(almanacOf(sign, ALMANAC_YEAR, lang)!.line);
      expect(w.fine).toContain(lang === 'zh' ? '民间历书' : 'folk almanac');
    }
  });
  test('a list or a script is no quotation', () => {
    for (const t of ['1. Write it down. 2. Ask twice.', '- Ask first', 'Ask first. Then write it. Then wait.', '先问清楚。再写下来。最后再答应。']) expect(aSaying(t), t).toBe(false);
    for (const t of ['Teach what you know. Keep your weekends.', '先问清楚，再答应']) expect(aSaying(t), t).toBe(true);
  });
  test('several sentences to say become a list, and none of them is lost', () => {
    const en = 'I like the idea. Before I say yes, can we write down the hours? I can start in March.';
    const zh = '这件事我愿意做。开始之前，能不能先把时间写清楚？我三月可以开始。';
    for (const t of [en, zh]) { expect(scriptOf(t)).toHaveLength(3); expect(scriptOf(t).join('').replace(/\s/g, '')).toBe(t.replace(/\s/g, '')); expect(draw(h(Script, { of: t, lang: 'en' }))).toContain('<ol'); }
    expect(draw(h(Script, { of: '“Can we look at it on Monday?”', lang: 'en' }))).toContain('<blockquote');
  });
  test('every word of this layer is there in both languages', () => {
    for (const t of Object.values(CONDITION)) for (const lang of LANGS) expect(t!.asks[lang]).toBeTruthy();
    for (const [k, t] of Object.entries(T)) if (/^(?:sign|zodiac|framing|classicsMet|script)/.test(k)) for (const lang of LANGS) expect((t as Record<string, string>)[lang], k).toBeTruthy();
  });
});
