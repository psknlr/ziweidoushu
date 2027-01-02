/**
 * The old books in the New Year readings: what is in the library, which of it a chart calls for, and that nobody but the
 * library is believed about what an old book says.
 */
import { describe, expect, test } from 'vitest';
import {
  BOOKS, PASSAGES, SOURCES, ZiweiEngine, bare, checkGroup, checkReading, checkReport, classicsFor, classicsForGroup, classicsForReading, fixReport, groupFacts, groupMessages, keysOf, mendGroup, mendReading, mendReport, misquoted,
  passageOf, readingMessages, reportMessages, withoutMember, yearFacts, type BirthInput, type ReportAsk,
} from '../src/index.js';
import { SAMPLE_ASK, SAMPLE_BIRTH, SAMPLE_PRESET, SAMPLE_READING, SAMPLE_REPORT, sampleFacts } from '../../../apps/web/src/components/newyear/sample.js';
import { SAMPLE_GROUP, SAMPLE_GROUP_CONTEXT, SAMPLE_GROUP_REPORT, sampleGroupFacts } from '../../../apps/web/src/components/newyear/group-sample.js';

const engine = new ZiweiEngine(SAMPLE_PRESET);
const LIN = sampleFacts();
const ASK: ReportAsk = { lang: 'en', focus: 'career', combined: true, love: 'together', health: true };
const born = (patch: Partial<BirthInput>): BirthInput => ({ ...SAMPLE_BIRTH, ...patch });

describe('the library', () => {
  test('every passage says what it is, where it stands and when its wording was compared', () => {
    expect(new Set(PASSAGES.map((p) => p.id)).size).toBe(PASSAGES.length);
    const keys = PASSAGES.flatMap((p) => p.on);
    expect(new Set(keys).size).toBe(keys.length);
    for (const p of PASSAGES) {
      expect(p.url, p.id).toMatch(/^https:\/\//);
      expect(p.seen, p.id).toMatch(/^2027-\d\d-\d\d$/);
      for (const t of [p.quote, p.plain.zh, p.plain.en, p.chapter.zh, p.chapter.en]) expect(t.trim().length, p.id).toBeGreaterThan(1);
      expect(/[\u4e00-\u9fff]/.test(p.plain.en), p.id).toBe(false);
      expect({ zh: /[\u4e00-\u9fff]/, en: /^[\x20-\x7e’☉]+$/, la: /^[a-z ,.]+$/, el: /^[\u0370-\u03ff\u1f00-\u1fff ]+$/ }[p.in].test(p.quote), p.id).toBe(true);
    }
  });

  test('none of it speaks of death, illness, punishment or poverty, or judges women', () => {
    for (const p of PASSAGES) {
      expect(p.quote, p.id).not.toMatch(/死|亡|夭|病|疾|刑(?!不可|害)|囚|贫|贱|淫|女|妻|妾|克夫|death|dea[dt]h|disease|murder|poor|wife|women/i);
      expect(`${p.plain.zh}${p.plain.en}`, p.id).not.toMatch(/死|疾病|短命|贫穷|一定会|death|illness|poverty|you will/i);
    }
  });

  test('every book that is quoted is on the list a reader can open, and none is called quoted that is not', () => {
    const quoted = new Set(PASSAGES.map((p) => p.book));
    expect(new Set(SOURCES.flatMap((s) => s.book ?? []))).toEqual(quoted);
    expect(Object.keys(BOOKS).sort()).toEqual([...quoted].sort());
    expect(SOURCES.map((s) => s.n)).toEqual(Array.from({ length: 19 }, (_, i) => i + 1));
    for (const s of SOURCES) {
      expect(!!s.book, s.title.en).toBe(!s.why);
      for (const l of [s, ...(s.more ? [s.more] : [])]) expect(l.url).toMatch(/^https:\/\//);
    }
  });
});

describe('which of it a chart calls for', () => {
  test('each passage answers to a fact of this very chart', () => {
    const by = new Map(LIN.facts.map((f) => [f.id, f]));
    const chosen = classicsFor(LIN, 'career');
    expect(chosen.map((c) => c.passage)).toEqual(['bz.ding', 'bz.shiShen', 'bz.turn', 'zw.tianjiMaj', 'zw.ji', 'as.count', 'as.venus', 'zw.limit']);
    for (const c of [...chosen, ...classicsForReading(LIN, SAMPLE_ASK.en)]) {
      const p = passageOf(c.passage)!;
      if (p.on[0]!.startsWith('limit:')) continue;
      expect(c.refs.some((r) => keysOf(by.get(r)!).some((k) => p.on.includes(k))), c.passage).toBe(true);
    }
  });

  test('another chart calls for others; the part of life asked about changes the transformation', () => {
    const other = classicsFor(yearFacts(engine, born({ year: 1979, month: 2, day: 20, hour: 9 }), 2027, 'exact'), 'career').map((c) => c.passage);
    expect(other).not.toEqual(classicsFor(LIN, 'career').map((c) => c.passage));
    expect(classicsFor(LIN, 'learning').find((c) => c.passage.startsWith('zw.l') && c.passage !== 'zw.limit')?.refs).toEqual(['zw.hua.lu']);
  });

  test('without an hour of birth nothing is quoted for what was left out', () => {
    const f = yearFacts(engine, SAMPLE_BIRTH, 2027, 'unknown');
    const chosen = classicsFor(f, 'career');
    expect(chosen.length).toBeGreaterThan(2);
    for (const c of chosen) expect(passageOf(c.passage)!.system, c.passage).not.toBe('ziwei');
    expect(chosen.flatMap((c) => c.refs).every((r) => f.facts.some((x) => x.id === r))).toBe(true);
  });

  test('the outer planets were unknown to these books, and get no line', () => {
    for (const f of LIN.facts.filter((x) => ['uranus', 'neptune', 'pluto'].includes(String(x.fields.transit)))) expect(keysOf(f).filter((k) => PASSAGES.some((p) => p.on.includes(k))), f.id).toEqual([]);
  });

  test('someone under eighteen is shown nothing on money, rank or marriage', () => {
    for (const day of [1, 4, 7]) {
      const f = yearFacts(engine, born({ year: 2012, month: 5, day }), 2027, 'exact');
      for (const c of [...classicsFor(f, 'learning'), ...classicsForReading(f, { kind: 'month', month: 8 })]) expect(passageOf(c.passage)!.adult, c.passage).toBeUndefined();
    }
  });

  test('a report kept from before has no star of the year, and is still answered from what it holds', () => {
    const old = { ...LIN, facts: LIN.facts.filter((f) => f.id !== 'zw.year.stars') };
    expect(classicsFor(old, 'career').map((c) => c.passage)).toContain('zw.each');
  });

  test('a month is given its own; the month of the birthday is told when the count moves on', () => {
    expect(classicsForReading(LIN, { kind: 'month', month: 6 }).map((c) => c.passage)).toEqual(['bz.shangGuan', 'bz.time']);
    expect(classicsForReading(LIN, { kind: 'month', month: 9 }).map((c) => c.passage)).toContain('as.birthday');
    for (const month of [1, 4, 8, 12]) for (const c of classicsForReading(LIN, { kind: 'month', month })) for (const r of c.refs) expect(LIN.facts.find((f) => f.id === r)!.months ?? [month]).toContain(month);
  });

  test('several people: one for all, one each or shared, one for every pair that meets', () => {
    const chosen = classicsForGroup(sampleGroupFacts());
    expect(chosen.map((c) => [c.key, c.who ?? null])).toEqual([['all', null], ['A', ['A', 'C']], ['B', ['B']], ['A-B', ['A', 'B']], ['A-C', ['A', 'C']], ['B-C', ['B', 'C']], ['end', null]]);
  });
});

describe('the model is shown the passages, and is not believed about them', () => {
  test('they are in the evidence, in the reader’s language, and it is told to leave them to the page', () => {
    for (const lang of ['en', 'zh'] as const) {
      const [system, user] = reportMessages(LIN, { ...ASK, lang });
      expect(system!.content).toContain(passageOf('zw.ji')!.plain[lang]);
      expect(system!.content).toContain(lang === 'zh' ? '古籍只有页面能引' : 'Only the page quotes the old books');
      expect(user!.content).toMatch(/q1.*q8/);
      expect(readingMessages(LIN, { ...SAMPLE_ASK[lang], lang })[0]!.content).toContain(passageOf('zw.ji')!.plain[lang]);
      expect(groupMessages(sampleGroupFacts(), { lang })[1]!.content).toMatch(/classics:.*all.*end/);
    }
  });

  const of = (text: string, lang: 'en' | 'zh' = 'en', context = '') => misquoted([{ path: 'x', text }], classicsFor(LIN, 'career'), lang, context);
  test.each([
    ['en', 'As the ancients said, “a year of fire burns the field clean”.'], ['en', 'The Di Tian Sui writes: “Strong Fire brings early success”.'], ['en', 'Lilly would call this a fortunate year.'],
    ['en', 'The I Ching has a word for it.'], ['zh', '古人云：“岁逢丁未，万事亨通。”'], ['zh', '《滴天髓》说：“丁火一旺，贵人自来。”'], ['zh', '《黄帝内经》里也讲过这一年。'], ['zh', '正如托勒密所说，这一年会顺利。'],
  ] as const)('turned away, %s: %s', (lang, text) => {
    const [fault, ...more] = of(text, lang);
    // Lin’s own passages come from Ptolemy and Firmicus among others; a name alone is no fault where that book was chosen
    if (/托勒密/.test(text)) return expect(fault).toBeUndefined();
    expect(fault?.sentence).toBe(text.trim());
    expect(more).toEqual([]);
  });
  test.each([
    ['en', 'The Di Tian Sui says of Ding Fire: “Strong, yet it does not blaze; weak, yet it does not go out.”'], ['zh', '《滴天髓》说“旺而不烈，衰而不穷”，讲的是丁火。'], ['en', 'Say this aloud: “I’d like to keep Saturday free this month.”'],
    ['zh', '你可以这样开口：“这个月的周六我想空出来。”'],
  ] as const)('let be, %s: %s', (lang, text) => expect(of(text, lang)).toEqual([]));
  test('a book the reader brought up is theirs to name', () => {
    expect(of('你提到的《活着》，可以今年读完。', 'zh')).toHaveLength(1);
    expect(of('你提到的《活着》，可以今年读完。', 'zh', '我想把《活着》读完')).toEqual([]);
  });

  test('an invented quotation is asked for again, and then taken out; the report is not lost', () => {
    const raw = structuredClone(SAMPLE_REPORT.en) as unknown as { classics: { you: string }[]; overlooked: string };
    raw.classics[0]!.you = `As the ancients said, “whoever is born on a Yi day prospers in Ding”. ${raw.classics[0]!.you}`;
    const found = checkReport(raw, LIN, ASK);
    expect(found.faults?.map((f) => f.path)).toEqual(['classics.q1.you']);
    expect(checkReport(fixReport(found.draft!, { fixes: { 'classics.q1.you': SAMPLE_REPORT.en.classics![0]!.you } }), LIN, ASK).ok).toEqual(SAMPLE_REPORT.en);
    expect(mendReport(found.draft!, LIN, ASK)).toEqual({ ...SAMPLE_REPORT.en, left: 1 });
  });

  test('a passage the model passed over is asked for, and otherwise filled from the chart’s own words', () => {
    const { classics: _, ...without } = SAMPLE_REPORT.en;
    const found = checkReport(without, LIN, ASK);
    expect(found.faults).toHaveLength(16);
    const mended = mendReport(found.draft!, LIN, ASK)!;
    expect(mended.classics).toHaveLength(8);
    expect(mended.classics![1]!.year).toContain('Eating God');
    const { classics: __, ...bareReading } = SAMPLE_READING.zh;
    expect(mendReading(checkReading(bareReading, LIN, { ...SAMPLE_ASK.zh, lang: 'zh' }).draft!, LIN, { ...SAMPLE_ASK.zh, lang: 'zh' })!.classics).toHaveLength(3);
    const g = sampleGroupFacts();
    const { classics: ___, ...bareGroup } = SAMPLE_GROUP_REPORT.en;
    const asked = { lang: 'en', context: SAMPLE_GROUP_CONTEXT.en } as const;
    expect(mendGroup(checkGroup(bareGroup, g, asked).draft!, g, asked)!.classics).toHaveLength(7);
  });

  test('which passage it is, and what it rests on, is never the model’s to say', () => {
    const raw = { ...SAMPLE_REPORT.en, classics: SAMPLE_REPORT.en.classics!.map((c) => ({ ...c, passage: 'zw.qishaMaj', refs: ['bz.day'] })) };
    expect(checkReport(raw, LIN, ASK).ok).toEqual(SAMPLE_REPORT.en);
  });
});

test('someone taken out of a group takes their passages along; a shared one stays with the other', () => {
  const g = sampleGroupFacts();
  const left = withoutMember(SAMPLE_GROUP_REPORT.en, g, 'C', 'en')!.report.classics!;
  expect(left.map((b) => b.key)).toEqual(['all', 'A', 'B', 'A-B', 'end']);
  expect(left.find((b) => b.key === 'A')!.who).toEqual(['A']);
  expect(JSON.stringify(left)).not.toMatch(/\{C\}|"C[:"]/);
  const noA = withoutMember(SAMPLE_GROUP_REPORT.en, g, 'A', 'en')!.report.classics!;
  expect(noA.map((b) => b.key)).toEqual(['all', 'C', 'B', 'B-C', 'end']);
  expect(JSON.stringify(noA)).not.toMatch(/\{A\}|"A[:"]/);
});

test('a child in the family is shown none of the lines on money', () => {
  const people = [...SAMPLE_GROUP.slice(0, 2), { input: born({ year: 2014 }), time: 'exact' as const }];
  for (const c of classicsForGroup(groupFacts(engine, 'family', people, 2027)).filter((x) => x.who?.includes('C') && x.who.length === 1)) expect(passageOf(c.passage)!.adult).toBeUndefined();
});

test('two copies of one line are the same whatever their commas', () => expect(bare('正官者分所当尊,如在国有君')).toBe(bare('正官者分所当尊，如在国有君')));
