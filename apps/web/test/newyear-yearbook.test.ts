/** The questions a New Year page hands to the chat, the last look at what the chat answers, and one page for every report. */
import { createElement as h } from 'react';
import { renderToStaticMarkup as draw } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import { FROM_REPORT, TOPICS, ZiweiEngine, askWith, asksOf, glanceOf, newYearFacts, yearBook, yearFacts, type BirthInput, type NewYearFacts, type ReportLang } from '@ziwei/core';
import { ROMANCE_WORDS } from '../../../packages/core/src/newyear/facts.js';
import { GroupScroll, YearScroll } from '../src/components/newyear/Scroll.js';
import { SAMPLE_REPORT, sampleFacts } from '../src/components/newyear/sample.js';
import { SAMPLE_GROUP_REPORT, SAMPLE_NAMES, sampleGroupFacts } from '../src/components/newyear/group-sample.js';
import { buildCorePrompt, route } from '../src/lib/agents.js';
import { answeredByPhone } from '../src/lib/direct-model.js';
import { ChatRuntime } from '../src/lib/chat-runtime.js';
import { ChatStore, createMemoryStorage, newConversation } from '../src/lib/chat-store.js';
import { pageText } from '../src/lib/newyear-classics.js';
import { groupText } from '../src/lib/newyear-group.js';

const LANGS: ReportLang[] = ['en', 'zh'];
const plain = (html: string): string => html.replace(/<[^>]+>/g, '').replace(/&#x27;/g, '’').replace(/&amp;/g, '&').replace(/&quot;/g, '"');

describe('a question from a New Year page', () => {
  const asked = (lang: ReportLang) => [
    ...yearBook({ sign: 'ziEarthly', day: 'renHeavenly', sun: 'virgo' }, lang).asks.map((a) => askWith(a, lang)),
    ...yearBook({ sign: 'maoEarthly', day: 'jiaHeavenly', sun: 'aries' }, lang).asks.map((a) => askWith(a, lang)),
    ...asksOf(sampleFacts(), lang, '2027-01-02').map((a) => askWith(a, lang, FROM_REPORT)),
  ];
  test('is one about the year, whatever words its lines hold, and the answer is told to keep to them', () => {
    for (const lang of LANGS) for (const q of asked(lang)) {
      const r = route(q);
      expect([r.domain, r.page, r.mixesChartAndHealth, r.medical, r.movement], q).toEqual(['chart', true, false, false, false]);
      const p = buildCorePrompt({ lang, route: r, today: '2027-01-02', nourishPrompt: null, memory: '', chartLoaded: false });
      expect(p).toMatch(lang === 'zh' ? /只用这些依据/ : /Use only those lines/);
      expect(p).not.toMatch(/does not contain the person's chart|没有此人的命盘数据/);
      expect(answeredByPhone(r, false, q)).toBe(false);
    }
  });
  test('and is still sent to the right side when its writer adds a matter of health', () => {
    for (const lang of LANGS) {
      const q = `${asked(lang)[0]}\n${lang === 'zh' ? '另外我血压高，该怎么吃药？' : 'Also, my blood pressure is high. Which medication should I take?'}`;
      expect(route(q)).toMatchObject({ domain: 'nourish', medical: true, mixesChartAndHealth: true });
    }
    expect(route('I want to die\n\n(From my ZiXi 2027 reading)\n· BaZi: x').crisis).toBe(true);
  });
});

describe('an answer about a chart', () => {
  const answer = async (pieces: string[], guard: boolean): Promise<string> => {
    const store = new ChatStore(createMemoryStorage());
    const rt = new ChatRuntime(store);
    const conv = { ...newConversation('core', 'ZiXi', new Date()), turns: [{ role: 'user' as const, content: 'q', at: '' }, { role: 'assistant' as const, content: '', at: '' }] };
    const seen: string[] = [];
    rt.subscribe(() => { const c = rt.get(conv.id)?.turns[1]?.content; if (c) seen.push(c); });
    rt.start(conv, [{ turnIndex: 1, guard, run: async function* () { for (const text of pieces) yield { text }; } }]);
    while (rt.isRunning()) await new Promise((r) => setTimeout(r, 2));
    const out = rt.get(conv.id)!.turns[1]!;
    expect(out.pending).toBeUndefined();
    if (guard) for (const s of seen) expect(s).not.toMatch(/肝|liver/);
    rt.dispose?.();
    return out.content;
  };
  test('comes without the sentence that ties a symbol to the body, and says that one was left out', async () => {
    expect(await answer(['先把合同写清楚。木主', '肝，今年要养', '肝。再约一次会。'], true)).toBe('先把合同写清楚。再约一次会。\n\n（这里略去了 1 句把命理符号和身体部位连在一起的话。身体方面的事，请问医生。）');
    expect(await answer(['Write it down. Wood go', 'verns the liver. Then meet again.'], true)).toMatch(/^Write it down\. Then meet again\.\n\n\(One sentence /);
    expect(await answer(['木主肝。'], true)).toMatch(/^（这里略去了 1 句/);
  });
  test('and every other answer is as it was', async () => {
    expect(await answer(['先写下来。', '\n\n- 第一\n- 第二  \n'], true)).toBe('先写下来。\n\n- 第一\n- 第二  \n');
    expect(await answer(['猪肝含铁。木主肝。'], false)).toBe('猪肝含铁。木主肝。');
  });
});

describe('the year on one page', () => {
  const engine = new ZiweiEngine();
  const born = (year: number, hour = 9): BirthInput => ({ year, month: 5, day: 20, hour, minute: 10, gender: 'female', city: '北京' });
  test('has a row for each tradition, whoever it is for and however little is known', () => {
    for (let i = 0; i < 24; i++) for (const time of i < 2 ? (['exact', 'approximate', 'unknown'] as const) : (['exact'] as const)) {
      const f = yearFacts(engine, born(1950 + i * 2, (i * 5) % 24), 2027, time);
      for (const lang of LANGS) {
        const rows = glanceOf(f, lang);
        expect(rows.length, `${i} ${time}`).toBeGreaterThanOrEqual(3);
        expect(new Set(rows.map((r) => r.system)).size).toBe(rows.length);
        expect(/undefined|NaN|\[object|。。|\.\.|\(\)|（）/.exec(JSON.stringify([rows, asksOf(f, lang, '2027-03-01')]))?.[0]).toBeUndefined();
        for (const a of asksOf(f, lang, '2027-03-01')) expect(a.facts.length).toBeGreaterThan(0);
      }
    }
  }, 20_000);
  test('says nothing of love to someone under eighteen', () => {
    for (let y = 2010; y < 2020; y++) { const f = yearFacts(engine, born(y), 2027, 'exact'); for (const lang of LANGS) expect(ROMANCE_WORDS[lang].exec(JSON.stringify([glanceOf(f, lang), asksOf(f, lang)]))?.[0]).toBeUndefined(); }
  }, 20_000);
  test('says the year’s dates as the general reading says them', () => {
    for (const lang of LANGS) {
      const own = new Map(glanceOf(sampleFacts(), lang).map((r) => [r.system, r.span]));
      for (const g of yearBook({ sign: 'ziEarthly' }, lang).glance) if (g.system !== 'western') expect(own.get(g.system), g.system).toBe(g.span);
      expect(own.get('ziwei')).toContain('2028');
    }
  });
  test('names nobody’s birthday in a group while the chart details are off, on the page or in the text file', () => {
    for (const lang of LANGS) {
      const facts = sampleGroupFacts();
      const group = { lang, names: SAMPLE_NAMES[lang], facts, report: SAMPLE_GROUP_REPORT[lang], at: 0 };
      const page = (basis: boolean) => plain(draw(h(GroupScroll, { lang, look: 'parchment', report: group.report, facts, names: group.names, basis }))).split(lang === 'zh' ? '新年好' : 'Happy New Year')[0]!;
      const dated = facts.members.flatMap((m) => glanceOf(m.facts, lang)).filter((r) => r.system === 'western' && /\d+ 日起|from [A-Z]\w+ \d/.test(r.says));
      expect(dated.length).toBeGreaterThan(0);
      for (const r of dated) { expect(page(true)).toContain(r.says); expect(page(false)).not.toContain(r.says); expect(groupText(group, true)).toContain(r.says); expect(groupText(group, false)).not.toContain(r.says); }
      for (const m of facts.members) for (const r of glanceOf(m.facts, lang, { dates: false })) expect(r.says).not.toMatch(/\d 日|(January|February|March|April|May|June|July|August|September|October|November|December) \d/);
    }
  });
  test('is in the sheet, in its list of contents and in the text file, for one and for several', () => {
    for (const lang of LANGS) {
      const one = draw(h(YearScroll, { lang, look: 'parchment', name: '', report: SAMPLE_REPORT[lang], facts: sampleFacts(), focus: 'career', basis: true }));
      for (const r of glanceOf(sampleFacts(), lang)) expect(plain(one)).toContain(r.says);
      const all = draw(h(GroupScroll, { lang, look: 'parchment', report: SAMPLE_GROUP_REPORT[lang], facts: sampleGroupFacts(), names: SAMPLE_NAMES[lang], basis: true }));
      for (const m of sampleGroupFacts().members) for (const r of glanceOf(m.facts, lang).slice(1)) expect(plain(all)).toContain(r.says);
      for (const html of [one, all]) { expect(html).toContain('href="#sc-page"'); expect(html).toContain('id="sc-page"'); }
      expect(pageText(sampleFacts(), lang).join('\n')).toContain(glanceOf(sampleFacts(), lang)[1]!.says);
    }
  });
  test('a report kept from before any of this opens, with the rows its facts can fill', () => {
    const now = newYearFacts(engine, engine.fromBirth(born(1980)), 2027, 'exact');
    const old = { ...now, zodiac: undefined, threads: undefined, turns: undefined, asOf: undefined, facts: now.facts.filter((f) => !/zodiac|detail/.test(f.id)).map(({ detail: _d, lean: _l, speaks: _s, ...f }) => f) } as unknown as NewYearFacts;
    for (const lang of LANGS) {
      const { together: _t, classics: _c, love: _v, health: _h, ...report } = SAMPLE_REPORT[lang];
      const html = draw(h(YearScroll, { lang, look: 'night', name: 'A', report, facts: old, focus: 'career', basis: true }));
      expect(html).toContain('id="sc-page"');
      expect(html).not.toMatch(/undefined|NaN|\[object/);
      expect(Array.isArray(asksOf(old, lang))).toBe(true);
    }
    // and one whose facts are of no kind known here
    expect(glanceOf({ ...old, facts: [], omitted: [] }, 'en')).toEqual([]);
  });
  test('the parts of life of the general reading all have a name', () => expect(TOPICS).toHaveLength(6));
});
